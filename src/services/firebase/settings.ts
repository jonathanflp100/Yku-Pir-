import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { DEFAULT_GLOBAL_SETTINGS } from '@/src/data/farmConfig';
import type { Cycle, GlobalSettings, RateHistoryEntry } from '@/src/types';
import { recordAuditLog } from './audit';
import { auth, db } from './config';
import { handleFirestoreError, OperationType } from './errors';

const SETTINGS_COLLECTION = 'settings';
const GLOBAL_DOC_ID = 'global';
const RATE_HISTORY_COLLECTION = 'rateHistory';

export async function getGlobalSettings(): Promise<GlobalSettings> {
  try {
    const snap = await getDoc(doc(db, SETTINGS_COLLECTION, GLOBAL_DOC_ID));
    if (!snap.exists()) {
      return DEFAULT_GLOBAL_SETTINGS;
    }
    const data = snap.data() as Partial<GlobalSettings>;
    return {
      defaultQuotaPriceUsd:
        typeof data.defaultQuotaPriceUsd === 'number'
          ? data.defaultQuotaPriceUsd
          : DEFAULT_GLOBAL_SETTINGS.defaultQuotaPriceUsd,
      usdToPyg:
        typeof data.usdToPyg === 'number' ? data.usdToPyg : DEFAULT_GLOBAL_SETTINGS.usdToPyg,
      usdToBrl:
        typeof data.usdToBrl === 'number' ? data.usdToBrl : DEFAULT_GLOBAL_SETTINGS.usdToBrl,
      ratesUpdatedAt: data.ratesUpdatedAt,
      reservationHours:
        typeof data.reservationHours === 'number'
          ? data.reservationHours
          : DEFAULT_GLOBAL_SETTINGS.reservationHours,
      defaultCompanyShare:
        typeof data.defaultCompanyShare === 'number'
          ? data.defaultCompanyShare
          : DEFAULT_GLOBAL_SETTINGS.defaultCompanyShare,
      bankInstructions: data.bankInstructions || DEFAULT_GLOBAL_SETTINGS.bankInstructions,
      whatsapp: data.whatsapp || DEFAULT_GLOBAL_SETTINGS.whatsapp,
      pagoparMode: data.pagoparMode === 'producao' ? 'producao' : 'sandbox',
      programClosed: data.programClosed === true,
      programClosedAt: data.programClosedAt ?? null,
      updatedAt: data.updatedAt,
    };
  } catch {
    return DEFAULT_GLOBAL_SETTINGS;
  }
}

export async function listRateHistory(): Promise<RateHistoryEntry[]> {
  try {
    const q = query(collection(db, RATE_HISTORY_COLLECTION), orderBy('changedAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<RateHistoryEntry, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, RATE_HISTORY_COLLECTION);
  }
}

export async function updateGlobalSettings(
  input: Omit<GlobalSettings, 'ratesUpdatedAt' | 'updatedAt'>,
  adminMeta?: { uid?: string; name?: string }
): Promise<void> {
  const path = `${SETTINGS_COLLECTION}/${GLOBAL_DOC_ID}`;
  try {
    const previous = await getGlobalSettings();
    const nextPayload = {
      defaultQuotaPriceUsd: Math.max(1, Math.round(Number(input.defaultQuotaPriceUsd) || 200)),
      usdToPyg: Math.max(1, Number(input.usdToPyg) || 7800),
      usdToBrl: Math.max(0.1, Number(input.usdToBrl) || 5.85),
      reservationHours: Math.max(1, Math.min(720, Math.round(Number(input.reservationHours) || 48))),
      defaultCompanyShare: Math.min(1, Math.max(0, Number(input.defaultCompanyShare) || 0.6)),
      bankInstructions: input.bankInstructions.trim().slice(0, 3000),
      whatsapp: input.whatsapp.trim().slice(0, 30),
      pagoparMode: input.pagoparMode === 'producao' ? 'producao' : 'sandbox',
      programClosed: previous.programClosed === true,
      programClosedAt: previous.programClosedAt ?? null,
      ratesUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, SETTINGS_COLLECTION, GLOBAL_DOC_ID), nextPayload);

    const rateChanged =
      previous.usdToPyg !== nextPayload.usdToPyg || previous.usdToBrl !== nextPayload.usdToBrl;
    const actorUid = adminMeta?.uid || auth.currentUser?.uid || 'admin';
    const actorName =
      adminMeta?.name ||
      auth.currentUser?.displayName ||
      auth.currentUser?.email ||
      actorUid;

    if (rateChanged) {
      await addDoc(collection(db, RATE_HISTORY_COLLECTION), {
        usdToPyg: nextPayload.usdToPyg,
        usdToBrl: nextPayload.usdToBrl,
        changedBy: actorUid.slice(0, 128),
        changedByName: String(actorName).trim().slice(0, 120),
        changedAt: serverTimestamp(),
      });
    }

    await recordAuditLog({
      action: 'update',
      entity: 'settings',
      entityId: GLOBAL_DOC_ID,
      before: {
        defaultQuotaPriceUsd: previous.defaultQuotaPriceUsd,
        usdToPyg: previous.usdToPyg,
        usdToBrl: previous.usdToBrl,
        reservationHours: previous.reservationHours,
        defaultCompanyShare: previous.defaultCompanyShare,
      },
      after: {
        defaultQuotaPriceUsd: nextPayload.defaultQuotaPriceUsd,
        usdToPyg: nextPayload.usdToPyg,
        usdToBrl: nextPayload.usdToBrl,
        reservationHours: nextPayload.reservationHours,
        defaultCompanyShare: nextPayload.defaultCompanyShare,
      },
      userId: actorUid,
      userName: actorName,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface ProgramTerminationStatus {
  programClosed: boolean;
  allCyclesPaid: boolean;
  openCyclesCount: number;
  pendingReservationsCount: number;
  openRecoveryCreditsCount: number;
  canCloseProgram: boolean;
}

export async function getProgramTerminationStatus(): Promise<ProgramTerminationStatus> {
  const [settings, cyclesSnap, pendingResSnap, openCreditsSnap] = await Promise.all([
    getGlobalSettings(),
    getDocs(collection(db, 'cycles')),
    getDocs(
      query(
        collection(db, 'reservations'),
        where('status', 'in', ['aguardando_pagamento', 'comprovante_enviado', 'divergente'])
      )
    ),
    getDocs(query(collection(db, 'recoveryCredits'), where('status', '==', 'aberto'))),
  ]);

  const cycles = cyclesSnap.docs.map((d) => d.data() as Cycle);
  const openCyclesCount = cycles.filter((c) => c.status !== 'pago').length;
  const allCyclesPaid = openCyclesCount === 0;
  const pendingReservationsCount = pendingResSnap.size;
  const openRecoveryCreditsCount = openCreditsSnap.size;
  const canCloseProgram =
    !settings.programClosed &&
    allCyclesPaid &&
    pendingReservationsCount === 0 &&
    openRecoveryCreditsCount === 0;

  return {
    programClosed: settings.programClosed === true,
    allCyclesPaid,
    openCyclesCount,
    pendingReservationsCount,
    openRecoveryCreditsCount,
    canCloseProgram,
  };
}

export async function terminateProgramByAdmin(adminMeta?: {
  uid?: string;
  name?: string;
}): Promise<void> {
  const status = await getProgramTerminationStatus();
  if (!status.canCloseProgram) {
    throw new Error('PROGRAM_CANNOT_CLOSE');
  }

  const path = `${SETTINGS_COLLECTION}/${GLOBAL_DOC_ID}`;
  try {
    const previous = await getGlobalSettings();
    const docRef = doc(db, SETTINGS_COLLECTION, GLOBAL_DOC_ID);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...previous,
        programClosed: true,
        programClosedAt: serverTimestamp(),
        ratesUpdatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        programClosed: true,
        programClosedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const actorUid = adminMeta?.uid || auth.currentUser?.uid || 'admin';
    const actorName =
      adminMeta?.name || auth.currentUser?.displayName || auth.currentUser?.email || actorUid;

    await recordAuditLog({
      action: 'update',
      entity: 'settings',
      entityId: GLOBAL_DOC_ID,
      before: { programClosed: false },
      after: { programClosed: true },
      justification: 'Encerramento formal do programa Ykuá Pirá',
      userId: actorUid,
      userName: actorName,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}


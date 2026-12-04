import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { MAX_QUOTAS_PER_TANK } from '@/src/data/farmConfig';
import type {
  Cycle,
  CycleTankAllocation,
  GlobalSettings,
  Holding,
  Reservation,
  TermAcceptance,
} from '@/src/types';
import { recordAuditLog } from './audit';
import { db, storage, auth } from './config';
import { syncConfirmedHoldingInCrm } from './crmSync';
import { handleFirestoreError, OperationType } from './errors';
import { sendNotificationToUsers } from './notifications';

const RESERVATIONS_COLLECTION = 'reservations';
const HOLDINGS_COLLECTION = 'holdings';
const TERM_ACCEPTANCES_COLLECTION = 'termAcceptances';
const CYCLES_COLLECTION = 'cycles';

export async function getTermAcceptance(
  userId: string,
  cycleId: string
): Promise<TermAcceptance | null> {
  const docId = `${userId}_${cycleId}`;
  const path = `${TERM_ACCEPTANCES_COLLECTION}/${docId}`;
  try {
    const snap = await getDoc(doc(db, TERM_ACCEPTANCES_COLLECTION, docId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<TermAcceptance, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getReservationById(
  reservationId: string
): Promise<Reservation | null> {
  const path = `${RESERVATIONS_COLLECTION}/${reservationId}`;
  try {
    const snap = await getDoc(doc(db, RESERVATIONS_COLLECTION, reservationId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Reservation, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listMyReservations(userId: string): Promise<Reservation[]> {
  try {
    const q = query(
      collection(db, RESERVATIONS_COLLECTION),
      where('userId', '==', userId)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Reservation, 'id'>),
    }));
    return items.sort(
      (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, RESERVATIONS_COLLECTION);
  }
}

export async function listMyHoldings(userId: string): Promise<Holding[]> {
  try {
    const q = query(
      collection(db, HOLDINGS_COLLECTION),
      where('userId', '==', userId)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Holding, 'id'>),
    }));
    return items.sort(
      (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, HOLDINGS_COLLECTION);
  }
}

export async function listAllReservationsForAdmin(): Promise<Reservation[]> {
  try {
    const q = query(collection(db, RESERVATIONS_COLLECTION), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Reservation, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, RESERVATIONS_COLLECTION);
  }
}

export async function listAllHoldingsForAdmin(): Promise<Holding[]> {
  try {
    const q = query(collection(db, HOLDINGS_COLLECTION), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Holding, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, HOLDINGS_COLLECTION);
  }
}

export async function listHoldingsByCycleForAdmin(cycleId: string): Promise<Holding[]> {
  try {
    const q = query(collection(db, HOLDINGS_COLLECTION), where('cycleId', '==', cycleId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Holding, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, HOLDINGS_COLLECTION);
  }
}

export interface CreateReservationParams {
  userId: string;
  cycleId: string;
  tankId: string;
  quotas: number;
  quotaPriceUsd: number;
  maxQuotasPerInvestor: number;
  reservationHours: number;
  acceptTermsNow: boolean;
  termsVersion?: string;
}

export async function createReservationTransaction(
  params: CreateReservationParams
): Promise<string> {
  const qty = Math.max(1, Math.round(params.quotas));
  if (qty > MAX_QUOTAS_PER_TANK) {
    throw new Error('MAX_QUOTAS_EXCEEDED');
  }

  // Verify investor's total quotas in this cycle (holdings + active reservations) before transaction
  const [myHoldings, myReservations] = await Promise.all([
    listMyHoldings(params.userId),
    listMyReservations(params.userId),
  ]);

  const nowMs = Date.now();
  const heldInCycle = myHoldings
    .filter((h) => h.cycleId === params.cycleId)
    .reduce((acc, h) => acc + h.quotas, 0);
  const reservedInCycle = myReservations
    .filter(
      (r) =>
        r.cycleId === params.cycleId &&
        (r.status === 'comprovante_enviado' ||
          (r.status === 'aguardando_pagamento' &&
            (!r.expiresAt || r.expiresAt.toMillis() > nowMs)))
    )
    .reduce((acc, r) => acc + r.quotas, 0);

  if (heldInCycle + reservedInCycle + qty > params.maxQuotasPerInvestor) {
    throw new Error('MAX_QUOTAS_EXCEEDED');
  }

  const settingsRef = doc(db, 'settings', 'global');
  const cycleRef = doc(db, CYCLES_COLLECTION, params.cycleId);
  const cycleTankRef = doc(
    db,
    CYCLES_COLLECTION,
    params.cycleId,
    'tanks',
    params.tankId
  );
  const reservationRef = doc(collection(db, RESERVATIONS_COLLECTION));
  const termRef = doc(
    db,
    TERM_ACCEPTANCES_COLLECTION,
    `${params.userId}_${params.cycleId}`
  );

  try {
    await runTransaction(db, async (tx) => {
      const [settingsSnap, cycleSnap, cycleTankSnap, termSnap] = await Promise.all([
        tx.get(settingsRef),
        tx.get(cycleRef),
        tx.get(cycleTankRef),
        params.acceptTermsNow ? tx.get(termRef) : Promise.resolve(null),
      ]);

      const settingsData = settingsSnap.exists()
        ? (settingsSnap.data() as Partial<GlobalSettings>)
        : undefined;
      if (settingsData?.programClosed === true) {
        throw new Error('PROGRAM_CLOSED');
      }

      if (!cycleSnap.exists()) {
        throw new Error('CYCLE_NOT_CAPTANDO');
      }
      const cycleData = cycleSnap.data() as Cycle;
      if (cycleData.status !== 'captando') {
        throw new Error('CYCLE_NOT_CAPTANDO');
      }
      if (qty > cycleData.maxQuotasPerInvestor) {
        throw new Error('MAX_QUOTAS_EXCEEDED');
      }

      if (!cycleTankSnap.exists()) {
        throw new Error('TANK_NOT_IN_CYCLE');
      }
      const allocation = cycleTankSnap.data() as CycleTankAllocation;
      const available =
        allocation.quotaLimit - allocation.quotasSold - allocation.quotasReserved;

      if (qty > available) {
        throw new Error('INSUFFICIENT_QUOTAS');
      }

      if (params.acceptTermsNow && termSnap && !termSnap.exists()) {
        tx.set(termRef, {
          userId: params.userId,
          cycleId: params.cycleId,
          acceptedAt: serverTimestamp(),
          termsVersion: params.termsVersion || 'v1',
        });
      }

      tx.update(cycleTankRef, {
        quotasReserved: allocation.quotasReserved + qty,
        lastReservationId: reservationRef.id,
      });

      const effectiveHours = Math.max(
        1,
        Math.floor(Number(settingsData?.reservationHours ?? params.reservationHours) || 48)
      );
      // Subtract 60s skew margin so client timestamp never exceeds server request.time + duration(h)
      const expiresAt = Timestamp.fromMillis(
        Date.now() + effectiveHours * 3600 * 1000 - 60 * 1000
      );

      tx.set(reservationRef, {
        userId: params.userId,
        cycleId: params.cycleId,
        tankId: params.tankId,
        quotas: qty,
        amountUsd: qty * cycleData.quotaPriceUsd,
        status: 'aguardando_pagamento',
        expiresAt,
        createdAt: serverTimestamp(),
      });
    });

    return reservationRef.id;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'INSUFFICIENT_QUOTAS' ||
        error.message === 'MAX_QUOTAS_EXCEEDED' ||
        error.message === 'TANK_NOT_IN_CYCLE' ||
        error.message === 'CYCLE_NOT_CAPTANDO' ||
        error.message === 'PROGRAM_CLOSED')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, RESERVATIONS_COLLECTION);
  }
}

export async function uploadProofAndSubmit(
  reservationId: string,
  userId: string,
  file: File
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `proofs/${userId}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  const proofUrl = await getDownloadURL(storageRef);

  const path = `${RESERVATIONS_COLLECTION}/${reservationId}`;
  try {
    await updateDoc(doc(db, RESERVATIONS_COLLECTION, reservationId), {
      proofUrl,
      proofFileName: safeName,
      status: 'comprovante_enviado',
    });
    return proofUrl;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function confirmReservationByAdmin(reservationId: string): Promise<void> {
  const reservationRef = doc(db, RESERVATIONS_COLLECTION, reservationId);
  const holdingRef = doc(collection(db, HOLDINGS_COLLECTION));
  let confirmedRes: Reservation | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const resSnap = await tx.get(reservationRef);
      if (!resSnap.exists()) throw new Error('RESERVATION_NOT_FOUND');
      const res = resSnap.data() as Reservation;
      if (res.status !== 'aguardando_pagamento' && res.status !== 'comprovante_enviado') {
        throw new Error('INVALID_RESERVATION_STATUS');
      }
      confirmedRes = res;

      const cycleTankRef = doc(db, CYCLES_COLLECTION, res.cycleId, 'tanks', res.tankId);
      const ctSnap = await tx.get(cycleTankRef);
      if (!ctSnap.exists()) throw new Error('TANK_NOT_IN_CYCLE');
      const ct = ctSnap.data() as CycleTankAllocation;

      if (ct.quotasSold + res.quotas > ct.quotaLimit) {
        throw new Error('QUOTA_LIMIT_EXCEEDED');
      }

      tx.update(cycleTankRef, {
        quotasReserved: Math.max(0, ct.quotasReserved - res.quotas),
        quotasSold: ct.quotasSold + res.quotas,
      });

      tx.update(reservationRef, {
        status: 'confirmada',
        confirmedAt: serverTimestamp(),
      });

      tx.set(holdingRef, {
        userId: res.userId,
        cycleId: res.cycleId,
        tankId: res.tankId,
        quotas: res.quotas,
        amountUsd: res.amountUsd,
        reservationId,
        createdAt: serverTimestamp(),
      });
    });

    if (confirmedRes) {
      const { userId, cycleId, tankId, quotas, amountUsd } = confirmedRes as Reservation;
      // Sync participantIds on cycle and existing Phase 3 documents so investor has immediate access
      try {
        await updateDoc(doc(db, CYCLES_COLLECTION, cycleId), {
          participantIds: arrayUnion(userId),
        });
        const phase3Cols = ['expenses', 'sales', 'biometrics', 'tankPosts', 'payouts'] as const;
        for (const colName of phase3Cols) {
          const snap = await getDocs(
            query(collection(db, colName), where('cycleId', '==', cycleId))
          );
          for (const d of snap.docs) {
            await updateDoc(doc(db, colName, d.id), {
              participantIds: arrayUnion(userId),
            });
          }
        }
      } catch {
        // Best-effort sync; primary reservation confirmation succeeded
      }

      await sendNotificationToUsers([userId], {
        type: 'reserva_confirmada',
        title: 'Cotas confirmadas!',
        body: `${quotas} cotas (US$ ${amountUsd.toFixed(2)}) confirmadas no ciclo.`,
        link: '/investidor/meus-investimentos',
        cycleId,
        tankId,
      });

      const adminUid = auth.currentUser?.uid;
      if (adminUid) {
        await syncConfirmedHoldingInCrm({
          userId,
          cycleId,
          quotas,
          amountUsd,
          adminUid,
        });
      }

      await recordAuditLog({
        action: 'update',
        entity: 'reservation',
        entityId: reservationId,
        cycleId,
        before: { status: (confirmedRes as Reservation).status },
        after: { status: 'confirmada', quotas, amountUsd, tankId, investorUid: userId },
      });
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'QUOTA_LIMIT_EXCEEDED' ||
        error.message === 'RESERVATION_NOT_FOUND' ||
        error.message === 'INVALID_RESERVATION_STATUS' ||
        error.message === 'TANK_NOT_IN_CYCLE')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `${RESERVATIONS_COLLECTION}/${reservationId}`);
  }
}

export async function rejectReservationByAdmin(
  reservationId: string,
  rejectReason: string
): Promise<void> {
  const reservationRef = doc(db, RESERVATIONS_COLLECTION, reservationId);

  try {
    await runTransaction(db, async (tx) => {
      const resSnap = await tx.get(reservationRef);
      if (!resSnap.exists()) throw new Error('RESERVATION_NOT_FOUND');
      const res = resSnap.data() as Reservation;
      if (res.status !== 'aguardando_pagamento' && res.status !== 'comprovante_enviado') {
        throw new Error('INVALID_RESERVATION_STATUS');
      }

      const cycleTankRef = doc(db, CYCLES_COLLECTION, res.cycleId, 'tanks', res.tankId);
      const ctSnap = await tx.get(cycleTankRef);
      if (ctSnap.exists()) {
        const ct = ctSnap.data() as CycleTankAllocation;
        tx.update(cycleTankRef, {
          quotasReserved: Math.max(0, ct.quotasReserved - res.quotas),
        });
      }

      tx.update(reservationRef, {
        status: 'recusada',
        rejectReason: rejectReason.trim().slice(0, 500),
      });
    });
    await recordAuditLog({
      action: 'update',
      entity: 'reservation',
      entityId: reservationId,
      before: { status: 'pendente' },
      after: { status: 'recusada', rejectReason: rejectReason.trim().slice(0, 500) },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${RESERVATIONS_COLLECTION}/${reservationId}`);
  }
}

export async function expireOverdueReservationsForAdmin(): Promise<number> {
  try {
    const q = query(
      collection(db, RESERVATIONS_COLLECTION),
      where('status', '==', 'aguardando_pagamento')
    );
    const snap = await getDocs(q);
    const nowMs = Date.now();
    let expiredCount = 0;

    for (const resDoc of snap.docs) {
      const data = resDoc.data() as Reservation;
      if (!data.expiresAt || data.expiresAt.toMillis() > nowMs || data.proofUrl) {
        continue;
      }

      const reservationRef = doc(db, RESERVATIONS_COLLECTION, resDoc.id);
      const cycleTankRef = doc(db, CYCLES_COLLECTION, data.cycleId, 'tanks', data.tankId);

      await runTransaction(db, async (tx) => {
        const freshRes = await tx.get(reservationRef);
        if (!freshRes.exists()) return;
        const freshData = freshRes.data() as Reservation;
        if (freshData.status !== 'aguardando_pagamento' || freshData.proofUrl) return;

        const ctSnap = await tx.get(cycleTankRef);
        if (ctSnap.exists()) {
          const ct = ctSnap.data() as CycleTankAllocation;
          tx.update(cycleTankRef, {
            quotasReserved: Math.max(0, ct.quotasReserved - freshData.quotas),
          });
        }
        tx.update(reservationRef, { status: 'expirada' });
      });
      expiredCount += 1;
    }

    return expiredCount;
  } catch {
    return 0;
  }
}

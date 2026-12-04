import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import type {
  CycleTankAllocation,
  Holding,
  PaymentEvent,
  Reservation,
  TermAcceptance,
} from '@/src/types';
import { recordAuditLog } from './audit';
import { auth, db, functions } from './config';
import { syncConfirmedHoldingInCrm } from './crmSync';
import { handleFirestoreError, OperationType } from './errors';
import { sendNotificationToUsers } from './notifications';

const RESERVATIONS_COLLECTION = 'reservations';
const HOLDINGS_COLLECTION = 'holdings';
const TERM_ACCEPTANCES_COLLECTION = 'termAcceptances';
const CYCLES_COLLECTION = 'cycles';
const PAYMENT_EVENTS_COLLECTION = 'paymentEvents';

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

export function subscribeReservationById(
  reservationId: string,
  onData: (res: Reservation | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, RESERVATIONS_COLLECTION, reservationId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
      } else {
        onData({ id: snap.id, ...(snap.data() as Omit<Reservation, 'id'>) });
      }
    },
    (err) => {
      onError?.(err);
    }
  );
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

export async function listPaymentEventsForAdmin(): Promise<PaymentEvent[]> {
  try {
    const q = query(collection(db, PAYMENT_EVENTS_COLLECTION), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PaymentEvent, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PAYMENT_EVENTS_COLLECTION);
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

export interface CreateReservationAndOrderInput {
  cycleId: string;
  tankId: string;
  quotas: number;
  acceptTermsNow: boolean;
  termsVersion?: string;
}

export interface CreateReservationAndOrderResponse {
  reservationId: string;
  checkoutUrl: string;
  providerOrderHash: string;
  amountUsd: number;
  amountPyg: number;
  rateUsed: number;
  mode: 'sandbox' | 'producao';
}

export async function callCreateReservationAndOrder(
  params: CreateReservationAndOrderInput
): Promise<CreateReservationAndOrderResponse> {
  const fn = httpsCallable<
    CreateReservationAndOrderInput & { originUrl?: string },
    CreateReservationAndOrderResponse
  >(functions, 'createReservationAndOrder');

  const originUrl =
    typeof window !== 'undefined' && window.location?.origin?.startsWith('https://')
      ? window.location.origin
      : undefined;

  try {
    const result = await fn({
      cycleId: params.cycleId,
      tankId: params.tankId,
      quotas: Math.max(1, Math.round(params.quotas)),
      acceptTermsNow: params.acceptTermsNow,
      termsVersion: params.termsVersion || 'v1',
      ...(originUrl ? { originUrl } : {}),
    });
    return result.data;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('PROGRAM_CLOSED')) throw new Error('PROGRAM_CLOSED');
    if (msg.includes('CYCLE_NOT_CAPTANDO')) throw new Error('CYCLE_NOT_CAPTANDO');
    if (msg.includes('MAX_QUOTAS_EXCEEDED')) throw new Error('MAX_QUOTAS_EXCEEDED');
    if (msg.includes('INSUFFICIENT_QUOTAS')) throw new Error('INSUFFICIENT_QUOTAS');
    if (msg.includes('USER_NOT_APPROVED')) throw new Error('USER_NOT_APPROVED');
    throw err;
  }
}

export async function confirmReservationByAdmin(
  reservationId: string,
  justification: string
): Promise<void> {
  const cleanJustification = justification.trim().slice(0, 1000);
  if (cleanJustification.length < 5) {
    throw new Error('JUSTIFICATION_REQUIRED');
  }

  const reservationRef = doc(db, RESERVATIONS_COLLECTION, reservationId);
  const holdingRef = doc(collection(db, HOLDINGS_COLLECTION));
  let confirmedRes: Reservation | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const resSnap = await tx.get(reservationRef);
      if (!resSnap.exists()) throw new Error('RESERVATION_NOT_FOUND');
      const res = resSnap.data() as Reservation;
      if (
        res.status !== 'aguardando_pagamento' &&
        res.status !== 'comprovante_enviado' &&
        res.status !== 'divergente'
      ) {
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
        manualJustification: cleanJustification,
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
        // Best-effort sync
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
        justification: cleanJustification,
      });
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'QUOTA_LIMIT_EXCEEDED' ||
        error.message === 'RESERVATION_NOT_FOUND' ||
        error.message === 'INVALID_RESERVATION_STATUS' ||
        error.message === 'TANK_NOT_IN_CYCLE' ||
        error.message === 'JUSTIFICATION_REQUIRED')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `${RESERVATIONS_COLLECTION}/${reservationId}`);
  }
}

export async function markReservationRefundedByAdmin(
  reservationId: string,
  note?: string
): Promise<void> {
  const adminUid = auth.currentUser?.uid || 'admin';
  const reservationRef = doc(db, RESERVATIONS_COLLECTION, reservationId);
  let beforeStatus = '';
  let cycleId = '';

  try {
    await runTransaction(db, async (tx) => {
      const resSnap = await tx.get(reservationRef);
      if (!resSnap.exists()) throw new Error('RESERVATION_NOT_FOUND');
      const res = resSnap.data() as Reservation;
      beforeStatus = res.status;
      cycleId = res.cycleId;

      if (res.status !== 'pago_sem_cota' && res.status !== 'divergente') {
        throw new Error('INVALID_RESERVATION_STATUS');
      }

      // If reservation was divergente while still awaiting payment, release reserved quotas
      if (res.status === 'divergente') {
        const ctRef = doc(db, CYCLES_COLLECTION, res.cycleId, 'tanks', res.tankId);
        const ctSnap = await tx.get(ctRef);
        if (ctSnap.exists()) {
          const ct = ctSnap.data() as CycleTankAllocation;
          tx.update(ctRef, {
            quotasReserved: Math.max(0, ct.quotasReserved - res.quotas),
          });
        }
      }

      tx.update(reservationRef, {
        status: 'recusada',
        refundMarkedAt: serverTimestamp(),
        refundMarkedBy: adminUid,
        rejectReason:
          (note && note.trim()) ||
          res.rejectReason ||
          'Estorno realizado pelo administrador',
      });
    });

    await recordAuditLog({
      action: 'update',
      entity: 'reservation',
      entityId: reservationId,
      cycleId,
      before: { status: beforeStatus },
      after: { status: 'recusada', refunded: true, refundMarkedBy: adminUid },
      justification: note?.trim() || 'Marcado como estornado pelo administrador',
    });
  } catch (error) {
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
      if (
        res.status !== 'aguardando_pagamento' &&
        res.status !== 'comprovante_enviado' &&
        res.status !== 'divergente'
      ) {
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
      before: { status: 'aguardando_pagamento' },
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

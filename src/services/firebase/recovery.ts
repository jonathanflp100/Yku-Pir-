import {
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
import type {
  RecoveryCredit,
  RecoveryCreditPayment,
  RecoveryPaymentSource,
} from '@/src/types';
import {
  assertRecoverySourceIsCompanyOnly,
  calculateRecoveryShortfalls,
  type InvestorShortfallInput,
} from '@/src/utils/calculations';
import { recordAuditLog } from './audit';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';
import { sendNotificationToUsers } from './notifications';
import { createCompanyLedgerEntry, listCompanyLedger } from './units';
import { calculateCompanyLedgerSummary } from '@/src/utils/calculations';

const RECOVERY_CREDITS_COLLECTION = 'recoveryCredits';

export async function listRecoveryCreditsForAdmin(): Promise<RecoveryCredit[]> {
  try {
    const q = query(collection(db, RECOVERY_CREDITS_COLLECTION), orderBy('createdAt', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<RecoveryCredit, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, RECOVERY_CREDITS_COLLECTION);
  }
}

export async function listOpenRecoveryCreditsForAdmin(): Promise<RecoveryCredit[]> {
  try {
    const q = query(
      collection(db, RECOVERY_CREDITS_COLLECTION),
      where('status', '==', 'aberto'),
      orderBy('createdAt', 'asc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<RecoveryCredit, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, RECOVERY_CREDITS_COLLECTION);
  }
}

export async function listMyRecoveryCredits(userId: string): Promise<RecoveryCredit[]> {
  try {
    const q = query(
      collection(db, RECOVERY_CREDITS_COLLECTION),
      where('userId', '==', userId),
      orderBy('createdAt', 'asc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<RecoveryCredit, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, RECOVERY_CREDITS_COLLECTION);
  }
}

export async function createRecoveryCreditsForCycleShortfalls(params: {
  cycleId: string;
  cycleName: string;
  investors: InvestorShortfallInput[];
  createdBy: string;
}): Promise<string[]> {
  const shortfalls = calculateRecoveryShortfalls(params.investors);
  if (shortfalls.length === 0) return [];

  const createdIds: string[] = [];

  try {
    for (const s of shortfalls) {
      const creditId = `${params.cycleId}_${s.userId}`;
      const creditRef = doc(db, RECOVERY_CREDITS_COLLECTION, creditId);
      const existing = await getDoc(creditRef);
      if (existing.exists()) {
        createdIds.push(creditId);
        continue;
      }

      const docPayload = {
        userId: s.userId,
        originCycleId: params.cycleId,
        originCycleName: params.cycleName.trim().slice(0, 160),
        amountUsd: s.shortfallUsd,
        paidUsd: 0,
        status: 'aberto',
        payments: [],
        lastPaymentSource: null,
        createdAt: serverTimestamp(),
        settledAt: null,
      };

      await setDoc(creditRef, docPayload);
      createdIds.push(creditId);

      await recordAuditLog({
        action: 'create',
        entity: 'recoveryCredit',
        entityId: creditId,
        cycleId: params.cycleId,
        visibleToParticipantIds: [s.userId],
        before: null,
        after: {
          userId: s.userId,
          originCycleId: params.cycleId,
          amountUsd: s.shortfallUsd,
        },
        justification: `Saldo a recuperar registrado no fechamento de ${params.cycleName}`,
        userId: params.createdBy,
      });

      await sendNotificationToUsers([s.userId], {
        type: 'recuperacao_credito',
        title: `Saldo a recuperar · ${params.cycleName}`,
        body: `O ciclo encerrou abaixo do valor aportado. Saldo a recuperar de US$ ${s.shortfallUsd.toFixed(2)} registrado para cobertura futura com recursos da empresa.`,
        link: '/investidor/extrato',
        cycleId: params.cycleId,
      });
    }

    return createdIds;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, RECOVERY_CREDITS_COLLECTION);
  }
}

async function applyRecoveryPaymentInternal(params: {
  creditId: string;
  amountUsd: number;
  source: RecoveryPaymentSource;
  cycleId?: string | null;
  cycleName?: string | null;
  ledgerEntryId?: string | null;
  date: string;
  note: string;
  createdBy: string;
}): Promise<number> {
  assertRecoverySourceIsCompanyOnly(params.source);

  const creditRef = doc(db, RECOVERY_CREDITS_COLLECTION, params.creditId);
  const snap = await getDoc(creditRef);
  if (!snap.exists()) {
    throw new Error('RECOVERY_CREDIT_NOT_FOUND');
  }
  const credit = snap.data() as RecoveryCredit;
  const remaining = Number(Math.max(0, credit.amountUsd - credit.paidUsd).toFixed(2));
  const applyUsd = Number(Math.min(remaining, Math.max(0, params.amountUsd)).toFixed(2));
  if (applyUsd <= 0) return 0;

  const newPaidUsd = Number(Math.min(credit.amountUsd, credit.paidUsd + applyUsd).toFixed(2));
  const isSettled = credit.amountUsd - newPaidUsd <= 0.005;

  const paymentEntry: RecoveryCreditPayment = {
    id: `recpay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    date: params.date.trim().slice(0, 20),
    amountUsd: applyUsd,
    source: params.source,
    cycleId: params.cycleId || null,
    cycleName: params.cycleName || null,
    ledgerEntryId: params.ledgerEntryId || null,
    note: params.note.trim().slice(0, 240),
    createdBy: params.createdBy,
  };

  const nextPayments = [...(credit.payments || []), paymentEntry];

  await updateDoc(creditRef, {
    paidUsd: isSettled ? credit.amountUsd : newPaidUsd,
    status: isSettled ? 'quitado' : 'aberto',
    payments: nextPayments,
    lastPaymentSource: params.source,
    settledAt: isSettled ? serverTimestamp() : null,
  });

  await recordAuditLog({
    action: 'update',
    entity: 'recoveryCredit',
    entityId: params.creditId,
    cycleId: params.cycleId || credit.originCycleId,
    visibleToParticipantIds: [credit.userId],
    before: { paidUsd: credit.paidUsd, status: credit.status },
    after: {
      paidUsd: isSettled ? credit.amountUsd : newPaidUsd,
      status: isSettled ? 'quitado' : 'aberto',
      appliedUsd: applyUsd,
      source: params.source,
    },
    justification: params.note,
    userId: params.createdBy,
  });

  await sendNotificationToUsers([credit.userId], {
    type: 'recuperacao_credito',
    title: params.note,
    body: `Recebido US$ ${applyUsd.toFixed(2)} para abater seu saldo a recuperar de ${credit.originCycleName}.`,
    link: '/investidor/extrato',
    cycleId: params.cycleId || credit.originCycleId,
  });

  return applyUsd;
}

export async function applyRecoveryPaymentFromCompanyShare(params: {
  creditId: string;
  amountUsd: number;
  closingCycleId: string;
  closingCycleName: string;
  date: string;
  createdBy: string;
}): Promise<number> {
  assertRecoverySourceIsCompanyOnly('parte_empresa_ciclo');
  try {
    return await applyRecoveryPaymentInternal({
      creditId: params.creditId,
      amountUsd: params.amountUsd,
      source: 'parte_empresa_ciclo',
      cycleId: params.closingCycleId,
      cycleName: params.closingCycleName,
      ledgerEntryId: null,
      date: params.date,
      note: `Recuperação do ${params.closingCycleName}`,
      createdBy: params.createdBy,
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'RECOVERY_CREDIT_NOT_FOUND') {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `${RECOVERY_CREDITS_COLLECTION}/${params.creditId}`);
  }
}

export async function payRecoveryCreditsFromCompanyLedger(params: {
  allocations: Array<{ creditId: string; applyUsd: number }>;
  date: string;
  createdBy: string;
  note?: string;
}): Promise<number> {
  assertRecoverySourceIsCompanyOnly('caixa_empresa');

  const validAllocations = params.allocations.filter((a) => Number(a.applyUsd) > 0);
  if (validAllocations.length === 0) return 0;

  const totalRequested = Number(
    validAllocations.reduce((acc, a) => acc + Number(a.applyUsd), 0).toFixed(2)
  );

  const ledgerEntries = await listCompanyLedger();
  const summary = calculateCompanyLedgerSummary(ledgerEntries);
  if (totalRequested > summary.balanceUsd + 0.005) {
    throw new Error('INSUFFICIENT_COMPANY_BALANCE');
  }

  let totalPaid = 0;

  try {
    for (const item of validAllocations) {
      const creditSnap = await getDoc(doc(db, RECOVERY_CREDITS_COLLECTION, item.creditId));
      if (!creditSnap.exists()) continue;
      const credit = creditSnap.data() as RecoveryCredit;
      const remaining = Number(Math.max(0, credit.amountUsd - credit.paidUsd).toFixed(2));
      const toPay = Number(Math.min(remaining, Math.max(0, item.applyUsd)).toFixed(2));
      if (toPay <= 0) continue;

      const label =
        params.note?.trim() || `Recuperação · ${credit.originCycleName} (Caixa da Empresa)`;

      const ledgerId = await createCompanyLedgerEntry({
        date: params.date,
        type: 'saida',
        origin: 'recuperacao_credito',
        unitId: null,
        cycleId: credit.originCycleId,
        amountUsd: toPay,
        description: label,
        createdBy: params.createdBy,
      });

      const paid = await applyRecoveryPaymentInternal({
        creditId: item.creditId,
        amountUsd: toPay,
        source: 'caixa_empresa',
        cycleId: credit.originCycleId,
        cycleName: credit.originCycleName,
        ledgerEntryId: ledgerId,
        date: params.date,
        note: label,
        createdBy: params.createdBy,
      });

      totalPaid = Number((totalPaid + paid).toFixed(2));
    }

    return totalPaid;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'INSUFFICIENT_COMPANY_BALANCE' ||
        error.message === 'RECOVERY_CREDIT_NOT_FOUND')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, RECOVERY_CREDITS_COLLECTION);
  }
}

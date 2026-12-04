import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import type {
  CycleClosingSummary,
  Holding,
  Payout,
  PayoutItem,
  PayoutType,
} from '@/src/types';
import type { InvestorPayoutDistributionOutput, InvestorShortfallInput } from '@/src/utils/calculations';
import { recordAuditLog } from './audit';
import { db, storage } from './config';
import { handleFirestoreError, OperationType } from './errors';
import { getCycleParticipantIds } from './finance';
import { sendNotificationToUsers } from './notifications';
import {
  applyRecoveryPaymentFromCompanyShare,
  createRecoveryCreditsForCycleShortfalls,
} from './recovery';
import { syncPublicStatsCache } from './showcase';
import { createCompanyLedgerEntry } from './units';

const PAYOUTS_COLLECTION = 'payouts';
const CYCLES_COLLECTION = 'cycles';
const HOLDINGS_COLLECTION = 'holdings';

export async function uploadPayoutProof(cycleId: string, file: File): Promise<{ url: string; fileName: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `payoutProofs/${cycleId}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  return { url, fileName: safeName };
}

export async function listPayoutsForAdmin(cycleId?: string): Promise<Payout[]> {
  try {
    const q = cycleId
      ? query(collection(db, PAYOUTS_COLLECTION), where('cycleId', '==', cycleId))
      : query(collection(db, PAYOUTS_COLLECTION));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Payout, 'id'>),
    }));
    return items.sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PAYOUTS_COLLECTION);
  }
}

export async function listMyCyclePayouts(userId: string, cycleId?: string): Promise<Payout[]> {
  try {
    const q = query(
      collection(db, PAYOUTS_COLLECTION),
      where('participantIds', 'array-contains', userId)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Payout, 'id'>) }))
      .filter((p) => (!cycleId ? true : p.cycleId === cycleId));
    return items.sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PAYOUTS_COLLECTION);
  }
}

export async function listPayoutItemsForAdmin(payoutId: string): Promise<PayoutItem[]> {
  const path = `${PAYOUTS_COLLECTION}/${payoutId}/items`;
  try {
    const snap = await getDocs(collection(db, PAYOUTS_COLLECTION, payoutId, 'items'));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PayoutItem, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getMyPayoutItem(
  payoutId: string,
  userId: string
): Promise<PayoutItem | null> {
  const path = `${PAYOUTS_COLLECTION}/${payoutId}/items/${userId}`;
  try {
    const snap = await getDoc(doc(db, PAYOUTS_COLLECTION, payoutId, 'items', userId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<PayoutItem, 'id'>) };
  } catch {
    return null;
  }
}

export async function createPayoutWithItems(params: {
  cycleId: string;
  tankId: string | null;
  type: PayoutType;
  totalUsd: number;
  date: string;
  note?: string;
  createdBy: string;
  items: InvestorPayoutDistributionOutput[];
}): Promise<string> {
  try {
    const participantIds = await getCycleParticipantIds(params.cycleId);
    const payoutDoc: Record<string, unknown> = {
      cycleId: params.cycleId,
      tankId: params.tankId || null,
      type: params.type,
      totalUsd: Number(params.totalUsd.toFixed(2)),
      date: params.date.trim().slice(0, 20),
      status: params.items.length === 0 ? 'pago' : 'rascunho',
      participantIds,
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
    };
    if (params.note && params.note.trim()) {
      payoutDoc.note = params.note.trim().slice(0, 500);
    }

    const created = await addDoc(collection(db, PAYOUTS_COLLECTION), payoutDoc);

    for (const item of params.items) {
      await setDoc(doc(db, PAYOUTS_COLLECTION, created.id, 'items', item.userId), {
        userId: item.userId,
        quotas: item.quotas,
        amountUsd: item.amountUsd,
        capitalUsd: item.capitalUsd,
        profitUsd: item.profitUsd,
        portion: item.portion,
        status: 'pendente',
        paidAt: null,
      });
    }

    await recordAuditLog({
      action: 'create',
      entity: 'payout',
      entityId: created.id,
      cycleId: params.cycleId,
      before: null,
      after: payoutDoc,
    });

    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, PAYOUTS_COLLECTION);
  }
}

export async function markPayoutItemPaid(params: {
  payoutId: string;
  cycleId: string;
  cycleName: string;
  userId: string;
  proofFile?: File;
}): Promise<void> {
  const itemPath = `${PAYOUTS_COLLECTION}/${params.payoutId}/items/${params.userId}`;
  try {
    let proofUrl: string | undefined;
    let proofFileName: string | undefined;

    if (params.proofFile) {
      const uploaded = await uploadPayoutProof(params.cycleId, params.proofFile);
      proofUrl = uploaded.url;
      proofFileName = uploaded.fileName;
    }

    const updatePayload: Record<string, unknown> = {
      status: 'pago',
      paidAt: serverTimestamp(),
    };
    if (proofUrl) updatePayload.proofUrl = proofUrl;
    if (proofFileName) updatePayload.proofFileName = proofFileName;

    await updateDoc(doc(db, PAYOUTS_COLLECTION, params.payoutId, 'items', params.userId), updatePayload);

    const allItems = await listPayoutItemsForAdmin(params.payoutId);
    const allPaid = allItems.length > 0 && allItems.every((i) => i.status === 'pago');

    const payoutSnap = await getDoc(doc(db, PAYOUTS_COLLECTION, params.payoutId));
    const payoutData = payoutSnap.data() as Payout | undefined;

    if (allPaid) {
      await updateDoc(doc(db, PAYOUTS_COLLECTION, params.payoutId), { status: 'pago' });

      // If final payout is 100% paid -> set cycle status = 'pago' and close all holdings
      if (payoutData?.type === 'final') {
        await finalizeCyclePaidStatus(params.cycleId);
      }
    }

    await recordAuditLog({
      action: 'update',
      entity: 'payoutItem',
      entityId: `${params.payoutId}_${params.userId}`,
      cycleId: params.cycleId,
      before: { status: 'pendente' },
      after: { status: 'pago', proofFileName: proofFileName || null },
    });

    const thisItem = allItems.find((i) => i.userId === params.userId);
    await sendNotificationToUsers([params.userId], {
      type: 'pagamento_realizado',
      title: `Pagamento realizado · ${params.cycleName}`,
      body: `Transferência de US$ ${(thisItem?.amountUsd || 0).toFixed(2)} confirmada (${thisItem?.portion === 'lucro' ? 'Lucro' : 'Capital'}).`,
      link: '/investidor/extrato',
      cycleId: params.cycleId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, itemPath);
  }
}

export async function finalizeCyclePaidStatus(cycleId: string): Promise<void> {
  try {
    await updateDoc(doc(db, CYCLES_COLLECTION, cycleId), { status: 'pago' });

    const [holdingsSnap, payoutsList] = await Promise.all([
      getDocs(query(collection(db, HOLDINGS_COLLECTION), where('cycleId', '==', cycleId))),
      listPayoutsForAdmin(cycleId),
    ]);

    const itemsByUser: Record<string, number> = {};
    for (const p of payoutsList) {
      if (!p.id) continue;
      const items = await listPayoutItemsForAdmin(p.id);
      for (const it of items) {
        if (it.status === 'pago') {
          itemsByUser[it.userId] = (itemsByUser[it.userId] || 0) + it.amountUsd;
        }
      }
    }

    const totalQuotasByUser: Record<string, number> = {};
    const holdings = holdingsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Holding, 'id'>),
    }));
    for (const h of holdings) {
      totalQuotasByUser[h.userId] = (totalQuotasByUser[h.userId] || 0) + h.quotas;
    }

    for (const h of holdings) {
      const userTotalPaid = itemsByUser[h.userId] || 0;
      const userQuotas = totalQuotasByUser[h.userId] || 1;
      const holdingReceived = Number(((userTotalPaid * h.quotas) / userQuotas).toFixed(2));
      const returnPct = h.amountUsd > 0 ? Number((((holdingReceived / h.amountUsd) - 1) * 100).toFixed(2)) : 0;

      await updateDoc(doc(db, HOLDINGS_COLLECTION, h.id!), {
        closed: true,
        receivedUsd: holdingReceived,
        returnPct,
        closedAt: serverTimestamp(),
      });
    }

    await syncPublicStatsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${CYCLES_COLLECTION}/${cycleId}`);
  }
}

export async function closeCycleByAdmin(params: {
  cycleId: string;
  cycleName: string;
  closingSummary: Omit<CycleClosingSummary, 'closedAt' | 'finalPayoutId'>;
  finalItems: InvestorPayoutDistributionOutput[];
  closedBy: string;
  date: string;
  investorOutcomes?: InvestorShortfallInput[];
  recoveryAllocations?: Array<{ creditId: string; applyUsd: number }>;
}): Promise<string | null> {
  try {
    let finalPayoutId: string | null = null;
    if (params.closingSummary.finalPayoutUsd > 0 && params.finalItems.length > 0) {
      finalPayoutId = await createPayoutWithItems({
        cycleId: params.cycleId,
        tankId: null,
        type: 'final',
        totalUsd: params.closingSummary.finalPayoutUsd,
        date: params.date,
        note: `Fechamento final · ${params.cycleName}`,
        createdBy: params.closedBy,
        items: params.finalItems,
      });
    }

    await updateDoc(doc(db, CYCLES_COLLECTION, params.cycleId), {
      status: finalPayoutId ? 'fechamento' : 'pago',
      closing: {
        ...params.closingSummary,
        finalPayoutId: finalPayoutId || '',
        closedAt: serverTimestamp(),
      },
    });

    if (!finalPayoutId) {
      await finalizeCyclePaidStatus(params.cycleId);
    }

    // Create recoveryCredits for any investor whose realized payouts < invested capital
    if (params.investorOutcomes && params.investorOutcomes.length > 0) {
      await createRecoveryCreditsForCycleShortfalls({
        cycleId: params.cycleId,
        cycleName: params.cycleName,
        investors: params.investorOutcomes,
        createdBy: params.closedBy,
      });
    }

    // Priority: apply confirmed company share to open recoveryCredits before sending leftover to Caixa da Empresa
    let companyRemainingUsd = Math.max(0, Number(params.closingSummary.companyTotalUsd) || 0);
    if (companyRemainingUsd > 0 && params.recoveryAllocations && params.recoveryAllocations.length > 0) {
      for (const alloc of params.recoveryAllocations) {
        if (companyRemainingUsd <= 0) break;
        const requested = Math.min(companyRemainingUsd, Math.max(0, Number(alloc.applyUsd) || 0));
        if (requested <= 0) continue;
        const applied = await applyRecoveryPaymentFromCompanyShare({
          creditId: alloc.creditId,
          amountUsd: requested,
          closingCycleId: params.cycleId,
          closingCycleName: params.cycleName,
          date: params.date,
          createdBy: params.closedBy,
        });
        companyRemainingUsd = Number(Math.max(0, companyRemainingUsd - applied).toFixed(2));
      }
    }

    // Transfer only leftover company share to Caixa da Empresa (companyLedger)
    if (companyRemainingUsd > 0) {
      await createCompanyLedgerEntry({
        date: params.date,
        type: 'entrada',
        origin: 'parte_empresa_ciclo',
        unitId: 'unit-piscicultura',
        cycleId: params.cycleId,
        amountUsd: companyRemainingUsd,
        description: `Participação da empresa no fechamento de ${params.cycleName}`,
        createdBy: params.closedBy,
      });
    }

    const participantIds = await getCycleParticipantIds(params.cycleId);
    await recordAuditLog({
      action: 'update',
      entity: 'cycle',
      entityId: params.cycleId,
      cycleId: params.cycleId,
      visibleToParticipantIds: participantIds,
      before: { status: 'fechamento' },
      after: {
        status: finalPayoutId ? 'fechamento' : 'pago',
        closing: params.closingSummary,
      },
      justification: `Fechamento do ciclo ${params.cycleName}`,
    });

    await sendNotificationToUsers(participantIds, {
      type: 'ciclo_fechado',
      title: `Ciclo fechado · ${params.cycleName}`,
      body: `Apuração final concluída: retorno de ${params.closingSummary.returnPct.toFixed(1)}%.`,
      link: '/investidor/meus-investimentos',
      cycleId: params.cycleId,
    });

    return finalPayoutId;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${CYCLES_COLLECTION}/${params.cycleId}`);
  }
}

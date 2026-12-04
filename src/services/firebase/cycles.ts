import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type {
  AllocationRule,
  BudgetItem,
  Cycle,
  CycleModel,
  CycleScenarios,
  CycleStatus,
  CycleTankAllocation,
  FundAllocationItem,
  Tank,
} from '@/src/types';
import { MAX_QUOTAS_PER_TANK } from '@/src/data/farmConfig';
import { INTERNAL_UNIT_BLOCK_MSG } from '@/src/utils/calculations';
import { recordAuditLog } from './audit';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';
import { sendNotificationToUsers } from './notifications';
import { getGlobalSettings } from './settings';
import { syncPublicStatsCache } from './showcase';

const CYCLES_COLLECTION = 'cycles';

export interface SaveCycleInput {
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  quotaPriceUsd: number;
  model: CycleModel;
  companyShare: number;
  structureFeeUsdPerKg: number;
  budgetUsd: number;
  budgetItems: BudgetItem[];
  fundAllocation: FundAllocationItem[];
  scenarios: CycleScenarios;
  maxQuotasPerInvestor: number;
  status: CycleStatus;
  termsText: string;
  capOverBudgetJustification?: string;
  allocationRule?: AllocationRule;
  manualAllocation?: Record<string, number>;
  auditJustification?: string;
}

export async function listCycles(): Promise<Cycle[]> {
  try {
    const q = query(collection(db, CYCLES_COLLECTION), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Cycle, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CYCLES_COLLECTION);
  }
}

export async function getCycle(cycleId: string): Promise<Cycle | null> {
  const path = `${CYCLES_COLLECTION}/${cycleId}`;
  try {
    const snap = await getDoc(doc(db, CYCLES_COLLECTION, cycleId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Cycle, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listCycleTanks(cycleId: string): Promise<CycleTankAllocation[]> {
  const path = `${CYCLES_COLLECTION}/${cycleId}/tanks`;
  try {
    const snap = await getDocs(collection(db, CYCLES_COLLECTION, cycleId, 'tanks'));
    return snap.docs.map((d) => d.data() as CycleTankAllocation);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCycleWithTanks(
  cycleId: string | null,
  input: SaveCycleInput,
  tanks: CycleTankAllocation[]
): Promise<string> {
  try {
    // Never allow tanks belonging to an internal unit to enter investor cycles
    for (const item of tanks) {
      const tSnap = await getDoc(doc(db, 'tanks', item.tankId));
      if (tSnap.exists()) {
        const tankData = tSnap.data() as Tank;
        if (tankData.visibility === 'interna') {
          throw new Error(INTERNAL_UNIT_BLOCK_MSG);
        }
      }
    }

    const isNew = !cycleId;
    if (isNew) {
      const settings = await getGlobalSettings();
      if (settings.programClosed) {
        throw new Error('PROGRAM_CLOSED');
      }
    }
    for (const item of tanks) {
      if (Math.round(Number(item.quotaLimit) || 1) > MAX_QUOTAS_PER_TANK) {
        throw new Error('QUOTA_LIMIT_MAX_100');
      }
    }

    const cycleRef = isNew
      ? doc(collection(db, CYCLES_COLLECTION))
      : doc(db, CYCLES_COLLECTION, cycleId);
    const targetId = cycleRef.id;

    const prevCycle = isNew ? null : await getCycle(targetId);
    const prevAllocations = isNew ? [] : await listCycleTanks(targetId);

    const payload: Record<string, unknown> = {
      name: input.name.trim().slice(0, 140),
      description: input.description.trim().slice(0, 3000),
      startDate: input.startDate.trim().slice(0, 20),
      endDate: input.endDate.trim().slice(0, 20),
      quotaPriceUsd: Math.max(1, Math.round(Number(input.quotaPriceUsd) || 200)),
      model: input.model,
      companyShare: Math.min(1, Math.max(0, Number(input.companyShare) || 0)),
      structureFeeUsdPerKg:
        input.model === 'lote' ? Math.max(0, Number(input.structureFeeUsdPerKg) || 0) : 0,
      budgetUsd: Math.max(0, Number(input.budgetUsd) || 0),
      budgetItems: input.budgetItems.slice(0, 40).map((b) => ({
        category: b.category.trim().slice(0, 100),
        amountUsd: Math.max(0, Number(b.amountUsd) || 0),
      })),
      fundAllocation: input.fundAllocation.slice(0, 20).map((f) => ({
        item: f.item.trim().slice(0, 100),
        percentage: Math.max(0, Math.min(100, Number(f.percentage) || 0)),
      })),
      scenarios: {
        ruim: Math.max(0, Number(input.scenarios.ruim) || 0),
        medio: Math.max(0, Number(input.scenarios.medio) || 0),
        bom: Math.max(0, Number(input.scenarios.bom) || 0),
      },
      maxQuotasPerInvestor: Math.max(1, Math.round(Number(input.maxQuotasPerInvestor) || 1)),
      status: input.status,
      termsText: input.termsText.trim().slice(0, 15000),
      allocationRule: input.allocationRule || 'por_cotas',
    };

    if (input.manualAllocation) {
      const cleanedManual: Record<string, number> = {};
      for (const [k, v] of Object.entries(input.manualAllocation)) {
        cleanedManual[k] = Math.max(0, Math.min(100, Number(v) || 0));
      }
      payload.manualAllocation = cleanedManual;
    }

    if (input.capOverBudgetJustification && input.capOverBudgetJustification.trim().length > 0) {
      payload.capOverBudgetJustification = input.capOverBudgetJustification.trim().slice(0, 1500);
    }

    // Check if published cycle financial parameters changed -> requires justification & notifies investors
    let criticalPublishedEdit = false;
    if (prevCycle && prevCycle.status !== 'rascunho') {
      const tankLimitChanged = tanks.some((nextT) => {
        const prevT = prevAllocations.find((p) => p.tankId === nextT.tankId);
        return !prevT || prevT.quotaLimit !== nextT.quotaLimit;
      });
      criticalPublishedEdit =
        prevCycle.quotaPriceUsd !== payload.quotaPriceUsd ||
        prevCycle.maxQuotasPerInvestor !== payload.maxQuotasPerInvestor ||
        prevCycle.companyShare !== payload.companyShare ||
        prevCycle.budgetUsd !== payload.budgetUsd ||
        JSON.stringify(prevCycle.fundAllocation) !== JSON.stringify(payload.fundAllocation) ||
        tankLimitChanged;

      if (criticalPublishedEdit && (!input.auditJustification || !input.auditJustification.trim())) {
        throw new Error(
          'Alterar termos, cotas ou orçamento de um ciclo já publicado exige justificativa obrigatória.'
        );
      }
    }

    if (isNew) {
      payload.participantIds = [];
      payload.createdAt = serverTimestamp();
      payload.publishedAt = input.status === 'rascunho' ? null : serverTimestamp();
      await setDoc(cycleRef, payload);
    } else {
      await updateDoc(cycleRef, payload);
    }

    // Sync subcollection tanks
    const nextTankIds = new Set(tanks.map((t) => t.tankId));

    for (const prev of prevAllocations) {
      if (!nextTankIds.has(prev.tankId) && prev.quotasSold === 0 && prev.quotasReserved === 0) {
        await deleteDoc(doc(db, CYCLES_COLLECTION, targetId, 'tanks', prev.tankId));
      }
    }

    const updatedTanksPayload: Record<string, unknown>[] = [];
    for (const item of tanks) {
      const prev = prevAllocations.find((e) => e.tankId === item.tankId);
      const sold = prev ? prev.quotasSold : item.quotasSold || 0;
      const reserved = prev ? prev.quotasReserved : item.quotasReserved || 0;
      const minLimit = input.status !== 'rascunho' ? sold + reserved : 1;
      const quotaLimit = Math.max(minLimit, Math.round(Number(item.quotaLimit) || 1));

      const allocDoc = {
        tankId: item.tankId,
        quotaLimit,
        quotasSold: sold,
        quotasReserved: reserved,
        expectedKg: Math.max(0, Number(item.expectedKg) || 0),
      };
      updatedTanksPayload.push(allocDoc);
      await setDoc(doc(db, CYCLES_COLLECTION, targetId, 'tanks', item.tankId), allocDoc);
    }

    const participantIds = prevCycle?.participantIds || [];
    await recordAuditLog({
      action: isNew ? 'create' : 'update',
      entity: 'cycle',
      entityId: targetId,
      cycleId: targetId,
      visibleToParticipantIds: participantIds,
      before: prevCycle
        ? {
            name: prevCycle.name,
            quotaPriceUsd: prevCycle.quotaPriceUsd,
            companyShare: prevCycle.companyShare,
            budgetUsd: prevCycle.budgetUsd,
            maxQuotasPerInvestor: prevCycle.maxQuotasPerInvestor,
            status: prevCycle.status,
            tanks: prevAllocations,
          }
        : null,
      after: {
        name: payload.name,
        quotaPriceUsd: payload.quotaPriceUsd,
        companyShare: payload.companyShare,
        budgetUsd: payload.budgetUsd,
        maxQuotasPerInvestor: payload.maxQuotasPerInvestor,
        status: payload.status,
        tanks: updatedTanksPayload,
      },
      justification: input.auditJustification,
    });

    if (criticalPublishedEdit && participantIds.length > 0) {
      await sendNotificationToUsers(participantIds, {
        type: 'comunicado',
        title: `Atualização no ciclo ${input.name}`,
        body: `Condições do ciclo foram ajustadas. Justificativa: ${input.auditJustification?.trim()}`,
        link: '/investidor/meus-investimentos',
        cycleId: targetId,
      });
    }

    return targetId;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === INTERNAL_UNIT_BLOCK_MSG ||
        error.message === 'PROGRAM_CLOSED' ||
        error.message === 'QUOTA_LIMIT_MAX_100' ||
        error.message.includes('justificativa obrigatória'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, CYCLES_COLLECTION);
  }
}

export async function updateCycleStatus(
  cycleId: string,
  nextStatus: CycleStatus,
  capOverBudgetJustification?: string,
  auditJustification?: string
): Promise<void> {
  const path = `${CYCLES_COLLECTION}/${cycleId}`;
  try {
    const prevCycle = await getCycle(cycleId);
    const payload: Record<string, unknown> = { status: nextStatus };
    if (nextStatus === 'captando') {
      payload.publishedAt = serverTimestamp();
    }
    if (capOverBudgetJustification !== undefined) {
      payload.capOverBudgetJustification = capOverBudgetJustification.trim().slice(0, 1500);
    }
    await updateDoc(doc(db, CYCLES_COLLECTION, cycleId), payload);

    await recordAuditLog({
      action: 'update',
      entity: 'cycle',
      entityId: cycleId,
      cycleId,
      visibleToParticipantIds: prevCycle?.participantIds || [],
      before: prevCycle ? { status: prevCycle.status } : null,
      after: { status: nextStatus },
      justification: auditJustification || capOverBudgetJustification,
    });

    if (nextStatus === 'pago') {
      await syncPublicStatsCache();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCycleAllocationRule(
  cycleId: string,
  allocationRule: AllocationRule,
  manualAllocation?: Record<string, number>
): Promise<void> {
  const path = `${CYCLES_COLLECTION}/${cycleId}`;
  try {
    const prevCycle = await getCycle(cycleId);
    const payload: Record<string, unknown> = { allocationRule };
    if (manualAllocation) {
      const cleaned: Record<string, number> = {};
      for (const [k, v] of Object.entries(manualAllocation)) {
        cleaned[k] = Math.max(0, Math.min(100, Number(v) || 0));
      }
      payload.manualAllocation = cleaned;
    }
    await updateDoc(doc(db, CYCLES_COLLECTION, cycleId), payload);
    await recordAuditLog({
      action: 'update',
      entity: 'cycle',
      entityId: cycleId,
      cycleId,
      visibleToParticipantIds: prevCycle?.participantIds || [],
      before: prevCycle ? { allocationRule: prevCycle.allocationRule } : null,
      after: payload,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function duplicateCycle(sourceCycleId: string, copySuffix = '(Cópia)'): Promise<string> {
  const source = await getCycle(sourceCycleId);
  if (!source) {
    throw new Error('Cycle not found');
  }
  const sourceTanks = await listCycleTanks(sourceCycleId);

  return saveCycleWithTanks(
    null,
    {
      name: `${source.name} ${copySuffix}`.slice(0, 140),
      description: source.description,
      startDate: source.startDate,
      endDate: source.endDate,
      quotaPriceUsd: source.quotaPriceUsd,
      model: source.model,
      companyShare: source.companyShare,
      structureFeeUsdPerKg: source.structureFeeUsdPerKg,
      budgetUsd: source.budgetUsd,
      budgetItems: source.budgetItems,
      fundAllocation: source.fundAllocation,
      scenarios: source.scenarios,
      maxQuotasPerInvestor: source.maxQuotasPerInvestor,
      status: 'rascunho',
      termsText: source.termsText,
      capOverBudgetJustification: source.capOverBudgetJustification,
      allocationRule: source.allocationRule || 'por_cotas',
      manualAllocation: source.manualAllocation,
    },
    sourceTanks.map((t) => ({
      tankId: t.tankId,
      quotaLimit: t.quotaLimit,
      quotasSold: 0,
      quotasReserved: 0,
      expectedKg: t.expectedKg,
    }))
  );
}

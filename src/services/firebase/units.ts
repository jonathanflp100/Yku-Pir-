import {
  addDoc,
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
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import type {
  CompanyLedgerEntry,
  CurrencyCode,
  CycleAdvance,
  EggProduction,
  FarmUnit,
  HenHouse,
  InternalBatch,
  LedgerEntryType,
  LedgerOrigin,
  OperatorExpense,
  Tank,
} from '@/src/types';
import {
  assertCycleFinanceTargetNotInternal,
  convertCurrencyToUsd,
} from '@/src/utils/calculations';
import { recordAuditLog } from './audit';
import { db, storage } from './config';
import { handleFirestoreError, OperationType } from './errors';
import { createExpense, getCycleParticipantIds } from './finance';
import { sendNotificationToUsers } from './notifications';

const UNITS_COL = 'units';
const HEN_HOUSES_COL = 'henHouses';
const EGGS_COL = 'eggProduction';
const BATCHES_COL = 'internalBatches';
const LEDGER_COL = 'companyLedger';
const ADVANCES_COL = 'cycleAdvances';
const OP_EXPENSES_COL = 'operatorExpenses';
const TANKS_COL = 'tanks';

export const DEFAULT_FARM_UNITS: Array<Omit<FarmUnit, 'createdAt'> & { id: string }> = [
  {
    id: 'unit-piscicultura',
    name: 'Piscicultura',
    kind: 'piscicultura',
    visibility: 'publica',
    description: 'Tanques principais alimentados por nascentes abertos aos ciclos de cotistas.',
    active: true,
  },
  {
    id: 'unit-granja',
    name: 'Granja Ykuá Ryguasu',
    kind: 'granja',
    visibility: 'interna',
    description: 'Unidade interna de galinhas poedeiras financiada exclusivamente pelo Caixa da Empresa.',
    active: true,
  },
  {
    id: 'unit-engorda-curta',
    name: 'Engorda curta de juvenis',
    kind: 'engorda_curta',
    visibility: 'interna',
    description: 'Unidade interna de recria/engorda de peixes comprados com ~500 g em tanques próprios.',
    active: true,
  },
];

export async function ensureDefaultUnits(): Promise<FarmUnit[]> {
  try {
    const snap = await getDocs(collection(db, UNITS_COL));
    if (snap.empty) {
      for (const u of DEFAULT_FARM_UNITS) {
        const { id, ...data } = u;
        await setDoc(doc(db, UNITS_COL, id), {
          ...data,
          createdAt: serverTimestamp(),
        });
      }
      const refreshed = await getDocs(collection(db, UNITS_COL));
      return refreshed.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FarmUnit, 'id'>) }));
    }
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FarmUnit, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, UNITS_COL);
  }
}

export async function listUnits(): Promise<FarmUnit[]> {
  return ensureDefaultUnits();
}

export async function createUnit(input: Omit<FarmUnit, 'id' | 'createdAt'>): Promise<string> {
  try {
    const payload = {
      name: input.name.trim().slice(0, 120),
      kind: input.kind,
      visibility: input.kind === 'piscicultura' ? input.visibility : 'interna',
      description: input.description.trim().slice(0, 1000),
      active: Boolean(input.active),
      createdAt: serverTimestamp(),
    };
    const created = await addDoc(collection(db, UNITS_COL), payload);
    await recordAuditLog({
      action: 'create',
      entity: 'unit',
      entityId: created.id,
      before: null,
      after: payload,
    });
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, UNITS_COL);
  }
}

export async function updateUnit(
  unitId: string,
  input: Omit<FarmUnit, 'id' | 'createdAt'>
): Promise<void> {
  const path = `${UNITS_COL}/${unitId}`;
  try {
    const prevSnap = await getDoc(doc(db, UNITS_COL, unitId));
    const prevData = prevSnap.exists() ? (prevSnap.data() as Record<string, unknown>) : null;
    const payload = {
      name: input.name.trim().slice(0, 120),
      kind: input.kind,
      visibility: input.visibility,
      description: input.description.trim().slice(0, 1000),
      active: Boolean(input.active),
    };
    await updateDoc(doc(db, UNITS_COL, unitId), payload);
    await recordAuditLog({
      action: 'update',
      entity: 'unit',
      entityId: unitId,
      before: prevData,
      after: payload,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ==========================================
// GRANJA: HEN HOUSES & EGG PRODUCTION
// ==========================================

export async function listHenHouses(): Promise<HenHouse[]> {
  try {
    const snap = await getDocs(collection(db, HEN_HOUSES_COL));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<HenHouse, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, HEN_HOUSES_COL);
  }
}

export async function createHenHouse(input: Omit<HenHouse, 'id' | 'createdAt'>): Promise<string> {
  try {
    const payload = {
      unitId: input.unitId,
      name: input.name.trim().slice(0, 120),
      birds: Math.max(0, Math.round(Number(input.birds) || 0)),
      breed: input.breed.trim().slice(0, 120),
      housedAt: input.housedAt.trim().slice(0, 20),
      phase: input.phase,
      equipment: input.equipment.map((e) => e.trim()).filter(Boolean).slice(0, 30),
      active: Boolean(input.active),
      createdAt: serverTimestamp(),
    };
    const created = await addDoc(collection(db, HEN_HOUSES_COL), payload);
    await recordAuditLog({
      action: 'create',
      entity: 'henHouse',
      entityId: created.id,
      before: null,
      after: payload,
    });
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, HEN_HOUSES_COL);
  }
}

export async function updateHenHouse(
  henHouseId: string,
  input: Omit<HenHouse, 'id' | 'createdAt'>
): Promise<void> {
  const path = `${HEN_HOUSES_COL}/${henHouseId}`;
  try {
    const prevSnap = await getDoc(doc(db, HEN_HOUSES_COL, henHouseId));
    const prevData = prevSnap.exists() ? (prevSnap.data() as Record<string, unknown>) : null;
    const payload = {
      unitId: input.unitId,
      name: input.name.trim().slice(0, 120),
      birds: Math.max(0, Math.round(Number(input.birds) || 0)),
      breed: input.breed.trim().slice(0, 120),
      housedAt: input.housedAt.trim().slice(0, 20),
      phase: input.phase,
      equipment: input.equipment.map((e) => e.trim()).filter(Boolean).slice(0, 30),
      active: Boolean(input.active),
    };
    await updateDoc(doc(db, HEN_HOUSES_COL, henHouseId), payload);
    await recordAuditLog({
      action: 'update',
      entity: 'henHouse',
      entityId: henHouseId,
      before: prevData,
      after: payload,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listEggProduction(henHouseId?: string): Promise<EggProduction[]> {
  try {
    const q = henHouseId
      ? query(collection(db, EGGS_COL), where('henHouseId', '==', henHouseId))
      : query(collection(db, EGGS_COL));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<EggProduction, 'id'>) }))
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, EGGS_COL);
  }
}

export async function createEggProduction(
  input: Omit<EggProduction, 'id' | 'createdAt'>
): Promise<string> {
  try {
    const payload: Record<string, unknown> = {
      henHouseId: input.henHouseId,
      date: input.date.trim().slice(0, 20),
      collected: Math.max(0, Math.round(Number(input.collected) || 0)),
      broken: Math.max(0, Math.round(Number(input.broken) || 0)),
      sold: Math.max(0, Math.round(Number(input.sold) || 0)),
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
    };
    if (input.notes && input.notes.trim()) {
      payload.notes = input.notes.trim().slice(0, 600);
    }
    const created = await addDoc(collection(db, EGGS_COL), payload);
    await recordAuditLog({
      action: 'create',
      entity: 'eggProduction',
      entityId: created.id,
      before: null,
      after: payload,
    });
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, EGGS_COL);
  }
}

export async function deleteEggProduction(entryId: string): Promise<void> {
  const path = `${EGGS_COL}/${entryId}`;
  try {
    const prevSnap = await getDoc(doc(db, EGGS_COL, entryId));
    await deleteDoc(doc(db, EGGS_COL, entryId));
    await recordAuditLog({
      action: 'delete',
      entity: 'eggProduction',
      entityId: entryId,
      before: prevSnap.exists() ? (prevSnap.data() as Record<string, unknown>) : null,
      after: null,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==========================================
// ENGORDA CURTA DE JUVENIS (INTERNAL BATCHES)
// ==========================================

export async function listInternalBatches(): Promise<InternalBatch[]> {
  try {
    const snap = await getDocs(collection(db, BATCHES_COL));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<InternalBatch, 'id'>) }))
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, BATCHES_COL);
  }
}

export async function createInternalBatch(
  input: Omit<InternalBatch, 'id' | 'createdAt'>
): Promise<string> {
  try {
    const payload: Record<string, unknown> = {
      unitId: input.unitId,
      tankId: input.tankId,
      name: input.name.trim().slice(0, 140),
      startDate: input.startDate.trim().slice(0, 20),
      initialCount: Math.max(1, Math.round(Number(input.initialCount) || 1)),
      initialWeightG: Math.max(1, Number(input.initialWeightG) || 500),
      juvenilePriceUsd: Math.max(0, Number(input.juvenilePriceUsd) || 0),
      targetWeightG: Math.max(1, Number(input.targetWeightG) || 1200),
      status: input.status || 'ativo',
      createdAt: serverTimestamp(),
    };
    if (input.notes && input.notes.trim()) {
      payload.notes = input.notes.trim().slice(0, 1000);
    }
    const created = await addDoc(collection(db, BATCHES_COL), payload);
    await recordAuditLog({
      action: 'create',
      entity: 'internalBatch',
      entityId: created.id,
      before: null,
      after: payload,
    });
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, BATCHES_COL);
  }
}

export async function updateInternalBatch(
  batchId: string,
  input: Partial<Omit<InternalBatch, 'id' | 'createdAt'>>
): Promise<void> {
  const path = `${BATCHES_COL}/${batchId}`;
  try {
    const prevSnap = await getDoc(doc(db, BATCHES_COL, batchId));
    const prevData = prevSnap.exists() ? (prevSnap.data() as Record<string, unknown>) : null;
    await updateDoc(doc(db, BATCHES_COL, batchId), input as Record<string, unknown>);
    await recordAuditLog({
      action: 'update',
      entity: 'internalBatch',
      entityId: batchId,
      before: prevData,
      after: input as Record<string, unknown>,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ==========================================
// CAIXA DA EMPRESA & APORTES AO CICLO
// ==========================================

export async function uploadCompanyLedgerReceipt(
  file: File
): Promise<{ url: string; fileName: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `companyLedger/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  return { url, fileName: safeName };
}

export async function listCompanyLedger(): Promise<CompanyLedgerEntry[]> {
  try {
    const q = query(collection(db, LEDGER_COL), orderBy('date', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CompanyLedgerEntry, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, LEDGER_COL);
  }
}

export async function createCompanyLedgerEntry(input: {
  date: string;
  type: LedgerEntryType;
  origin: LedgerOrigin;
  unitId?: string | null;
  cycleId?: string | null;
  amountUsd: number;
  description: string;
  receiptUrl?: string;
  receiptFileName?: string;
  createdBy: string;
}): Promise<string> {
  try {
    const payload: Record<string, unknown> = {
      date: input.date.trim().slice(0, 20),
      type: input.type,
      origin: input.origin,
      unitId: input.unitId || null,
      cycleId: input.cycleId || null,
      amountUsd: Math.max(0.01, Number(input.amountUsd) || 0),
      description: input.description.trim().slice(0, 400),
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
    };
    if (input.receiptUrl) payload.receiptUrl = input.receiptUrl.slice(0, 2000);
    if (input.receiptFileName) payload.receiptFileName = input.receiptFileName.slice(0, 255);

    const created = await addDoc(collection(db, LEDGER_COL), payload);
    await recordAuditLog({
      action: 'create',
      entity: 'companyLedger',
      entityId: created.id,
      before: null,
      after: payload,
    });
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, LEDGER_COL);
  }
}

export async function deleteCompanyLedgerEntry(entryId: string): Promise<void> {
  const path = `${LEDGER_COL}/${entryId}`;
  try {
    const prevSnap = await getDoc(doc(db, LEDGER_COL, entryId));
    await deleteDoc(doc(db, LEDGER_COL, entryId));
    await recordAuditLog({
      action: 'delete',
      entity: 'companyLedger',
      entityId: entryId,
      before: prevSnap.exists() ? (prevSnap.data() as Record<string, unknown>) : null,
      after: null,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listCycleAdvancesForAdmin(cycleId?: string): Promise<CycleAdvance[]> {
  try {
    const q = cycleId
      ? query(collection(db, ADVANCES_COL), where('cycleId', '==', cycleId))
      : query(collection(db, ADVANCES_COL));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CycleAdvance, 'id'>) }))
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ADVANCES_COL);
  }
}

export async function listMyCycleAdvances(
  userId: string,
  cycleId?: string
): Promise<CycleAdvance[]> {
  try {
    const q = query(
      collection(db, ADVANCES_COL),
      where('participantIds', 'array-contains', userId)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CycleAdvance, 'id'>) }))
      .filter((a) => (!cycleId ? true : a.cycleId === cycleId))
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ADVANCES_COL);
  }
}

export async function createCycleAdvanceFromLedger(params: {
  cycleId: string;
  cycleName: string;
  date: string;
  amountUsd: number;
  description: string;
  createdBy: string;
}): Promise<{ ledgerEntryId: string; advanceId: string }> {
  const participantIds = await getCycleParticipantIds(params.cycleId);
  const ledgerEntryId = await createCompanyLedgerEntry({
    date: params.date,
    type: 'saida',
    origin: 'aporte_empresa_ao_ciclo',
    unitId: null,
    cycleId: params.cycleId,
    amountUsd: params.amountUsd,
    description: `Aporte da empresa ao ciclo (${params.cycleName}): ${params.description}`,
    createdBy: params.createdBy,
  });

  const advancePayload = {
    cycleId: params.cycleId,
    date: params.date.trim().slice(0, 20),
    amountUsd: Math.max(0.01, Number(params.amountUsd) || 0),
    description: params.description.trim().slice(0, 400),
    ledgerEntryId,
    participantIds,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
  };

  try {
    const createdAdv = await addDoc(collection(db, ADVANCES_COL), advancePayload);
    await recordAuditLog({
      action: 'create',
      entity: 'cycleAdvance',
      entityId: createdAdv.id,
      cycleId: params.cycleId,
      before: null,
      after: advancePayload,
    });

    if (participantIds.length > 0) {
      await sendNotificationToUsers(participantIds, {
        type: 'comunicado',
        title: `Aporte da empresa no ${params.cycleName}`,
        body: `A empresa aportou US$ ${advancePayload.amountUsd.toFixed(2)} no caixa do ciclo.`,
        link: '/investidor/extrato',
        cycleId: params.cycleId,
      });
    }

    return { ledgerEntryId, advanceId: createdAdv.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ADVANCES_COL);
  }
}

// ==========================================
// OPERATOR PENDING EXPENSES & APPROVAL
// ==========================================

export async function uploadOperatorReceipt(
  userId: string,
  file: File
): Promise<{ url: string; fileName: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `operatorReceipts/${userId}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  return { url, fileName: safeName };
}

export async function submitOperatorExpense(input: {
  date: string;
  targetKind: 'ciclo' | 'unidade_interna';
  cycleId?: string | null;
  tankId?: string | null;
  unitId?: string | null;
  categoryId?: string | null;
  description: string;
  amount: number;
  currency: CurrencyCode;
  usdToPyg: number;
  receiptUrl?: string;
  receiptFileName?: string;
  createdBy: string;
  createdByName: string;
}): Promise<string> {
  if (input.targetKind === 'ciclo' && input.tankId) {
    const tankSnap = await getDoc(doc(db, TANKS_COL, input.tankId));
    if (tankSnap.exists()) {
      const tank = tankSnap.data() as Tank;
      assertCycleFinanceTargetNotInternal(tank.visibility);
    }
  }

  const { amountUsd, rateUsed } = convertCurrencyToUsd(
    input.amount,
    input.currency,
    input.usdToPyg
  );

  const payload: Record<string, unknown> = {
    date: input.date.trim().slice(0, 20),
    targetKind: input.targetKind,
    cycleId: input.targetKind === 'ciclo' ? input.cycleId || null : null,
    tankId: input.targetKind === 'ciclo' ? input.tankId || null : null,
    unitId: input.targetKind === 'unidade_interna' ? input.unitId || null : null,
    categoryId: input.categoryId || null,
    description: input.description.trim().slice(0, 400),
    amount: Math.max(0.01, Number(input.amount) || 0),
    currency: input.currency,
    amountUsd: Math.max(0.01, amountUsd),
    rateUsed,
    status: 'pendente',
    createdBy: input.createdBy,
    createdByName: input.createdByName.trim().slice(0, 120),
    createdAt: serverTimestamp(),
  };
  if (input.receiptUrl) payload.receiptUrl = input.receiptUrl.slice(0, 2000);
  if (input.receiptFileName) payload.receiptFileName = input.receiptFileName.slice(0, 255);

  try {
    const created = await addDoc(collection(db, OP_EXPENSES_COL), payload);
    await recordAuditLog({
      action: 'create',
      entity: 'operatorExpense',
      entityId: created.id,
      cycleId: input.cycleId || null,
      before: null,
      after: payload,
      userId: input.createdBy,
      userName: input.createdByName,
    });
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, OP_EXPENSES_COL);
  }
}

export async function listOperatorExpensesForUser(uid: string): Promise<OperatorExpense[]> {
  try {
    const q = query(collection(db, OP_EXPENSES_COL), where('createdBy', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<OperatorExpense, 'id'>) }))
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, OP_EXPENSES_COL);
  }
}

export async function listAllOperatorExpenses(): Promise<OperatorExpense[]> {
  try {
    const snap = await getDocs(collection(db, OP_EXPENSES_COL));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<OperatorExpense, 'id'>) }))
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, OP_EXPENSES_COL);
  }
}

export async function approveOperatorExpense(params: {
  expense: OperatorExpense;
  targetKind: 'ciclo' | 'unidade_interna';
  cycleId?: string | null;
  tankId?: string | null;
  unitId?: string | null;
  categoryId?: string | null;
  adminUid: string;
  usdToPyg: number;
}): Promise<void> {
  const { expense, targetKind, adminUid } = params;
  if (!expense.id) throw new Error('OP_EXPENSE_ID_MISSING');

  if (targetKind === 'unidade_interna') {
    await createCompanyLedgerEntry({
      date: expense.date,
      type: 'saida',
      origin: 'gasto_unidade_interna',
      unitId: params.unitId || expense.unitId || 'unit-granja',
      cycleId: null,
      amountUsd: expense.amountUsd,
      description: `${expense.description} (Operador: ${expense.createdByName || expense.createdBy})`,
      receiptUrl: expense.receiptUrl,
      receiptFileName: expense.receiptFileName,
      createdBy: adminUid,
    });
  } else {
    const targetCycleId = params.cycleId || expense.cycleId;
    if (!targetCycleId) {
      throw new Error('Selecione o ciclo de destino para aprovar este gasto.');
    }
    await createExpense({
      date: expense.date,
      cycleId: targetCycleId,
      tankId: params.tankId ?? expense.tankId ?? null,
      categoryId: params.categoryId || expense.categoryId || 'outros',
      description: expense.description,
      amount: expense.amount,
      currency: expense.currency,
      usdToPyg: params.usdToPyg,
      receiptUrl: expense.receiptUrl,
      receiptFileName: expense.receiptFileName,
      createdBy: adminUid,
    });
  }

  await updateDoc(doc(db, OP_EXPENSES_COL, expense.id), {
    status: 'aprovado',
    reviewedBy: adminUid,
    targetKind,
    cycleId: targetKind === 'ciclo' ? params.cycleId || expense.cycleId || null : null,
    tankId: targetKind === 'ciclo' ? params.tankId ?? expense.tankId ?? null : null,
    unitId: targetKind === 'unidade_interna' ? params.unitId || expense.unitId || null : null,
  });

  await recordAuditLog({
    action: 'update',
    entity: 'operatorExpense',
    entityId: expense.id,
    cycleId: targetKind === 'ciclo' ? params.cycleId || expense.cycleId || null : null,
    before: { status: expense.status },
    after: { status: 'aprovado', targetKind },
  });
}

export async function rejectOperatorExpense(params: {
  expenseId: string;
  adminUid: string;
  rejectReason: string;
}): Promise<void> {
  await updateDoc(doc(db, OP_EXPENSES_COL, params.expenseId), {
    status: 'recusado',
    reviewedBy: params.adminUid,
    rejectReason: params.rejectReason.trim().slice(0, 500),
  });
  await recordAuditLog({
    action: 'update',
    entity: 'operatorExpense',
    entityId: params.expenseId,
    before: { status: 'pendente' },
    after: { status: 'recusado', rejectReason: params.rejectReason },
  });
}

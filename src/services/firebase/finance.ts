import {
  addDoc,
  collection,
  deleteDoc,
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
  CurrencyCode,
  Expense,
  ExpenseCategory,
  Holding,
  Sale,
  Tank,
} from '@/src/types';
import {
  assertCycleFinanceTargetNotInternal,
  convertCurrencyToUsd,
  INTERNAL_UNIT_BLOCK_MSG,
} from '@/src/utils/calculations';
import { recordAuditLog } from './audit';
import { db, storage } from './config';
import { handleFirestoreError, OperationType } from './errors';
import { syncPublicStatsCache } from './showcase';

const CATEGORIES_COLLECTION = 'expenseCategories';
const EXPENSES_COLLECTION = 'expenses';
const SALES_COLLECTION = 'sales';
const HOLDINGS_COLLECTION = 'holdings';

export const DEFAULT_EXPENSE_CATEGORIES: Array<ExpenseCategory & { id: string }> = [
  { id: 'alevinos', name: 'Alevinos/juvenis', isInvestment: false, usefulLifeCycles: 1, active: true },
  { id: 'racao', name: 'Ração', isInvestment: false, usefulLifeCycles: 1, active: true },
  { id: 'funcionarios', name: 'Funcionários (salários e encargos)', isInvestment: false, usefulLifeCycles: 1, active: true },
  { id: 'arrendamento', name: 'Arrendamento', isInvestment: false, usefulLifeCycles: 1, active: true },
  { id: 'energia', name: 'Energia e combustível', isInvestment: false, usefulLifeCycles: 1, active: true },
  { id: 'manutencao', name: 'Manutenção', isInvestment: false, usefulLifeCycles: 1, active: true },
  { id: 'medicamentos', name: 'Medicamentos e análises da água', isInvestment: false, usefulLifeCycles: 1, active: true },
  { id: 'despesca', name: 'Despesca, gelo, embalagens e transporte', isInvestment: false, usefulLifeCycles: 1, active: true },
  { id: 'equipamentos', name: 'Equipamentos e tecnologia (aeradores, respiradores, refletores)', isInvestment: true, usefulLifeCycles: 5, active: true },
  { id: 'outros', name: 'Outros', isInvestment: false, usefulLifeCycles: 1, active: true },
];

export async function getCycleParticipantIds(cycleId: string): Promise<string[]> {
  try {
    const q = query(collection(db, HOLDINGS_COLLECTION), where('cycleId', '==', cycleId));
    const snap = await getDocs(q);
    const ids = snap.docs.map((d) => (d.data() as Holding).userId).filter(Boolean);
    return Array.from(new Set(ids));
  } catch {
    return [];
  }
}

export async function listExpenseCategories(): Promise<ExpenseCategory[]> {
  try {
    const snap = await getDocs(collection(db, CATEGORIES_COLLECTION));
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ExpenseCategory, 'id'>),
    }));
    if (items.length === 0) return DEFAULT_EXPENSE_CATEGORIES;
    return items.sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CATEGORIES_COLLECTION);
  }
}

export async function ensureDefaultExpenseCategories(): Promise<void> {
  try {
    for (const cat of DEFAULT_EXPENSE_CATEGORIES) {
      const { id, ...data } = cat;
      await setDoc(doc(db, CATEGORIES_COLLECTION, id), data, { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, CATEGORIES_COLLECTION);
  }
}

export async function uploadExpenseReceipt(cycleId: string, file: File): Promise<{ url: string; fileName: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `receipts/${cycleId}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  return { url, fileName: safeName };
}

export async function uploadSaleInvoice(cycleId: string, file: File): Promise<{ url: string; fileName: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `invoices/${cycleId}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  return { url, fileName: safeName };
}

export async function listExpensesForAdmin(cycleId?: string): Promise<Expense[]> {
  try {
    const q = cycleId
      ? query(collection(db, EXPENSES_COLLECTION), where('cycleId', '==', cycleId))
      : query(collection(db, EXPENSES_COLLECTION));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Expense, 'id'>),
    }));
    return items.sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, EXPENSES_COLLECTION);
  }
}

export async function listMyCycleExpenses(userId: string, cycleId?: string): Promise<Expense[]> {
  try {
    const q = query(
      collection(db, EXPENSES_COLLECTION),
      where('participantIds', 'array-contains', userId)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Expense, 'id'>) }))
      .filter((e) => (!cycleId ? true : e.cycleId === cycleId));
    return items.sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, EXPENSES_COLLECTION);
  }
}

export interface SaveExpenseInput {
  date: string;
  cycleId: string;
  tankId: string | null;
  categoryId: string;
  description: string;
  amount: number;
  currency: CurrencyCode;
  usdToPyg: number;
  receiptUrl?: string;
  receiptFileName?: string;
  createdBy: string;
}

async function ensureTankIsPublicForCycleExpense(tankId: string | null) {
  if (!tankId) return;
  const tankSnap = await getDoc(doc(db, 'tanks', tankId));
  if (tankSnap.exists()) {
    const t = tankSnap.data() as Tank;
    assertCycleFinanceTargetNotInternal(t.visibility);
  }
}

export async function createExpense(input: SaveExpenseInput): Promise<string> {
  try {
    await ensureTankIsPublicForCycleExpense(input.tankId);
    const participantIds = await getCycleParticipantIds(input.cycleId);
    const { amountUsd, rateUsed } = convertCurrencyToUsd(
      input.amount,
      input.currency,
      input.usdToPyg
    );
    const payload: Record<string, unknown> = {
      date: input.date.trim().slice(0, 20),
      cycleId: input.cycleId,
      tankId: input.tankId || null,
      categoryId: input.categoryId,
      description: input.description.trim().slice(0, 400),
      amount: Math.max(0.01, Number(input.amount) || 0),
      currency: input.currency,
      amountUsd: Math.max(0.01, amountUsd),
      rateUsed,
      participantIds,
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
    };
    if (input.receiptUrl) payload.receiptUrl = input.receiptUrl.slice(0, 2000);
    if (input.receiptFileName) payload.receiptFileName = input.receiptFileName.slice(0, 255);

    const created = await addDoc(collection(db, EXPENSES_COLLECTION), payload);
    await recordAuditLog({
      action: 'create',
      entity: 'expense',
      entityId: created.id,
      cycleId: input.cycleId,
      before: null,
      after: payload,
    });
    return created.id;
  } catch (error) {
    if (error instanceof Error && error.message === INTERNAL_UNIT_BLOCK_MSG) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, EXPENSES_COLLECTION);
  }
}

export async function updateExpense(expenseId: string, input: SaveExpenseInput): Promise<void> {
  const path = `${EXPENSES_COLLECTION}/${expenseId}`;
  try {
    await ensureTankIsPublicForCycleExpense(input.tankId);
    const prevSnap = await getDoc(doc(db, EXPENSES_COLLECTION, expenseId));
    const prevData = prevSnap.exists() ? (prevSnap.data() as Record<string, unknown>) : null;
    const participantIds = await getCycleParticipantIds(input.cycleId);
    const { amountUsd, rateUsed } = convertCurrencyToUsd(
      input.amount,
      input.currency,
      input.usdToPyg
    );
    const payload: Record<string, unknown> = {
      date: input.date.trim().slice(0, 20),
      cycleId: input.cycleId,
      tankId: input.tankId || null,
      categoryId: input.categoryId,
      description: input.description.trim().slice(0, 400),
      amount: Math.max(0.01, Number(input.amount) || 0),
      currency: input.currency,
      amountUsd: Math.max(0.01, amountUsd),
      rateUsed,
      participantIds,
    };
    if (input.receiptUrl) payload.receiptUrl = input.receiptUrl.slice(0, 2000);
    if (input.receiptFileName) payload.receiptFileName = input.receiptFileName.slice(0, 255);

    await updateDoc(doc(db, EXPENSES_COLLECTION, expenseId), payload);
    await recordAuditLog({
      action: 'update',
      entity: 'expense',
      entityId: expenseId,
      cycleId: input.cycleId,
      before: prevData,
      after: payload,
    });
  } catch (error) {
    if (error instanceof Error && error.message === INTERNAL_UNIT_BLOCK_MSG) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExpense(expenseId: string): Promise<void> {
  const path = `${EXPENSES_COLLECTION}/${expenseId}`;
  try {
    const prevSnap = await getDoc(doc(db, EXPENSES_COLLECTION, expenseId));
    const prevData = prevSnap.exists() ? (prevSnap.data() as Record<string, unknown>) : null;
    await deleteDoc(doc(db, EXPENSES_COLLECTION, expenseId));
    await recordAuditLog({
      action: 'delete',
      entity: 'expense',
      entityId: expenseId,
      cycleId: (prevData?.cycleId as string) || null,
      before: prevData,
      after: null,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listSalesForAdmin(cycleId?: string): Promise<Sale[]> {
  try {
    const q = cycleId
      ? query(collection(db, SALES_COLLECTION), where('cycleId', '==', cycleId))
      : query(collection(db, SALES_COLLECTION));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Sale, 'id'>),
    }));
    return items.sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SALES_COLLECTION);
  }
}

export async function listMyCycleSales(userId: string, cycleId?: string): Promise<Sale[]> {
  try {
    const q = query(
      collection(db, SALES_COLLECTION),
      where('participantIds', 'array-contains', userId)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) }))
      .filter((s) => (!cycleId ? true : s.cycleId === cycleId));
    return items.sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SALES_COLLECTION);
  }
}

export interface SaveSaleInput {
  date: string;
  cycleId: string;
  tankId: string;
  buyerName: string;
  buyerId?: string;
  kg: number;
  pricePerKg: number;
  currency: CurrencyCode;
  usdToPyg: number;
  invoiceUrl?: string;
  invoiceFileName?: string;
  createdBy: string;
}

export async function createSale(input: SaveSaleInput): Promise<string> {
  try {
    const participantIds = await getCycleParticipantIds(input.cycleId);
    const rawTotal = Math.max(0.01, (Number(input.kg) || 0) * (Number(input.pricePerKg) || 0));
    const { amountUsd: totalUsd, rateUsed } = convertCurrencyToUsd(
      rawTotal,
      input.currency,
      input.usdToPyg
    );
    const payload: Record<string, unknown> = {
      date: input.date.trim().slice(0, 20),
      cycleId: input.cycleId,
      tankId: input.tankId,
      buyerName: input.buyerName.trim().slice(0, 140),
      product: 'peixe',
      kg: Math.max(0.01, Number(input.kg) || 0),
      pricePerKg: Math.max(0.01, Number(input.pricePerKg) || 0),
      currency: input.currency,
      totalUsd: Math.max(0.01, totalUsd),
      rateUsed,
      participantIds,
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
    };
    if (input.buyerId) payload.buyerId = input.buyerId.trim().slice(0, 128);
    if (input.invoiceUrl) payload.invoiceUrl = input.invoiceUrl.slice(0, 2000);
    if (input.invoiceFileName) payload.invoiceFileName = input.invoiceFileName.slice(0, 255);

    const created = await addDoc(collection(db, SALES_COLLECTION), payload);
    await recordAuditLog({
      action: 'create',
      entity: 'sale',
      entityId: created.id,
      cycleId: input.cycleId,
      before: null,
      after: payload,
    });
    await syncPublicStatsCache();
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, SALES_COLLECTION);
  }
}

export async function updateSale(saleId: string, input: SaveSaleInput): Promise<void> {
  const path = `${SALES_COLLECTION}/${saleId}`;
  try {
    const prevSnap = await getDoc(doc(db, SALES_COLLECTION, saleId));
    const prevData = prevSnap.exists() ? (prevSnap.data() as Record<string, unknown>) : null;
    const participantIds = await getCycleParticipantIds(input.cycleId);
    const rawTotal = Math.max(0.01, (Number(input.kg) || 0) * (Number(input.pricePerKg) || 0));
    const { amountUsd: totalUsd, rateUsed } = convertCurrencyToUsd(
      rawTotal,
      input.currency,
      input.usdToPyg
    );
    const payload: Record<string, unknown> = {
      date: input.date.trim().slice(0, 20),
      cycleId: input.cycleId,
      tankId: input.tankId,
      buyerName: input.buyerName.trim().slice(0, 140),
      product: 'peixe',
      kg: Math.max(0.01, Number(input.kg) || 0),
      pricePerKg: Math.max(0.01, Number(input.pricePerKg) || 0),
      currency: input.currency,
      totalUsd: Math.max(0.01, totalUsd),
      rateUsed,
      participantIds,
    };
    if (input.buyerId) payload.buyerId = input.buyerId.trim().slice(0, 128);
    if (input.invoiceUrl) payload.invoiceUrl = input.invoiceUrl.slice(0, 2000);
    if (input.invoiceFileName) payload.invoiceFileName = input.invoiceFileName.slice(0, 255);

    await updateDoc(doc(db, SALES_COLLECTION, saleId), payload);
    await recordAuditLog({
      action: 'update',
      entity: 'sale',
      entityId: saleId,
      cycleId: input.cycleId,
      before: prevData,
      after: payload,
    });
    await syncPublicStatsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSale(saleId: string): Promise<void> {
  const path = `${SALES_COLLECTION}/${saleId}`;
  try {
    const prevSnap = await getDoc(doc(db, SALES_COLLECTION, saleId));
    const prevData = prevSnap.exists() ? (prevSnap.data() as Record<string, unknown>) : null;
    await deleteDoc(doc(db, SALES_COLLECTION, saleId));
    await recordAuditLog({
      action: 'delete',
      entity: 'sale',
      entityId: saleId,
      cycleId: (prevData?.cycleId as string) || null,
      before: prevData,
      after: null,
    });
    await syncPublicStatsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

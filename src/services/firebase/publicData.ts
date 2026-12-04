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
} from 'firebase/firestore';
import { DEFAULT_PUBLIC_STATS } from '@/src/data/farmConfig';
import type { Language, Lead, PublicStats, VisitRequest } from '@/src/types';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';

const LEADS_COLLECTION = 'leads';
const VISITS_COLLECTION = 'visitRequests';
const PUBLIC_STATS_COLLECTION = 'publicStats';
const FARM_STATS_DOC_ID = 'farm';

function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export async function getPublicStats(): Promise<PublicStats> {
  const path = `${PUBLIC_STATS_COLLECTION}/${FARM_STATS_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, PUBLIC_STATS_COLLECTION, FARM_STATS_DOC_ID));
    if (!snap.exists()) {
      return DEFAULT_PUBLIC_STATS;
    }
    const data = snap.data() as Partial<PublicStats>;
    return {
      hectares: typeof data.hectares === 'number' ? data.hectares : DEFAULT_PUBLIC_STATS.hectares,
      activeTanks:
        typeof data.activeTanks === 'number' ? data.activeTanks : DEFAULT_PUBLIC_STATS.activeTanks,
      kgProduced:
        typeof data.kgProduced === 'number' ? data.kgProduced : DEFAULT_PUBLIC_STATS.kgProduced,
      visitsCompleted:
        typeof data.visitsCompleted === 'number'
          ? data.visitsCompleted
          : DEFAULT_PUBLIC_STATS.visitsCompleted,
    };
  } catch {
    // Public fallback if Firestore hasn't been seeded or is unreachable
    return DEFAULT_PUBLIC_STATS;
  }
}

export async function updatePublicStatsByAdmin(stats: PublicStats): Promise<void> {
  const path = `${PUBLIC_STATS_COLLECTION}/${FARM_STATS_DOC_ID}`;
  try {
    await setDoc(doc(db, PUBLIC_STATS_COLLECTION, FARM_STATS_DOC_ID), {
      hectares: Math.max(0, Math.min(100000, Number(stats.hectares) || 0)),
      activeTanks: Math.max(0, Math.min(10000, Number(stats.activeTanks) || 0)),
      kgProduced: Math.max(0, Math.min(100000000, Number(stats.kgProduced) || 0)),
      visitsCompleted: Math.max(0, Math.min(1000000, Number(stats.visitsCompleted) || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CreateLeadInput {
  name: string;
  whatsapp: string;
  email: string;
  message: string;
  language: Language;
}

export async function createLead(input: CreateLeadInput): Promise<string> {
  try {
    const docRef = await addDoc(collection(db, LEADS_COLLECTION), {
      name: clampText(input.name, 120),
      whatsapp: clampText(input.whatsapp, 30),
      email: clampText(input.email, 254),
      message: clampText(input.message, 2000),
      language: input.language,
      status: 'novo',
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, LEADS_COLLECTION);
  }
}

export async function listLeadsForAdmin(): Promise<Lead[]> {
  try {
    const q = query(collection(db, LEADS_COLLECTION), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Lead, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, LEADS_COLLECTION);
  }
}

export async function updateLeadStatusByAdmin(
  id: string,
  status: 'novo' | 'contatado'
): Promise<void> {
  const path = `${LEADS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, LEADS_COLLECTION, id), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface CreateVisitRequestInput {
  name: string;
  whatsapp: string;
  preferredDate: string;
  peopleCount: number;
  notes?: string;
  language: Language;
}

export async function createVisitRequest(input: CreateVisitRequestInput): Promise<string> {
  try {
    const payload: Record<string, unknown> = {
      name: clampText(input.name, 120),
      whatsapp: clampText(input.whatsapp, 30),
      preferredDate: clampText(input.preferredDate, 20),
      peopleCount: Math.max(1, Math.min(50, Math.round(Number(input.peopleCount) || 1))),
      language: input.language,
      status: 'pendente',
      createdAt: serverTimestamp(),
    };

    if (input.notes && input.notes.trim().length > 0) {
      payload.notes = clampText(input.notes, 1000);
    }

    const docRef = await addDoc(collection(db, VISITS_COLLECTION), payload);
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, VISITS_COLLECTION);
  }
}

export async function listVisitsForAdmin(): Promise<VisitRequest[]> {
  try {
    const q = query(collection(db, VISITS_COLLECTION), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<VisitRequest, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, VISITS_COLLECTION);
  }
}

export async function updateVisitStatusByAdmin(
  id: string,
  status: 'pendente' | 'confirmada' | 'cancelada'
): Promise<void> {
  const path = `${VISITS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, VISITS_COLLECTION, id), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

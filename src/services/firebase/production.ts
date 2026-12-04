import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import type {
  Biometric,
  Holding,
  TankPost,
  TankPostMediaItem,
  TankPostType,
} from '@/src/types';
import { recordAuditLog } from './audit';
import { db, storage } from './config';
import { handleFirestoreError, OperationType } from './errors';
import { getCycleParticipantIds } from './finance';
import { sendNotificationToUsers } from './notifications';

const BIOMETRICS_COLLECTION = 'biometrics';
const TANK_POSTS_COLLECTION = 'tankPosts';
const HOLDINGS_COLLECTION = 'holdings';

async function getTankInvestorIds(cycleId: string, tankId: string): Promise<string[]> {
  try {
    const q = query(collection(db, HOLDINGS_COLLECTION), where('cycleId', '==', cycleId));
    const snap = await getDocs(q);
    const ids = snap.docs
      .map((d) => d.data() as Holding)
      .filter((h) => h.tankId === tankId)
      .map((h) => h.userId);
    return Array.from(new Set(ids));
  } catch {
    return [];
  }
}

export async function uploadProductionMedia(
  cycleId: string,
  tankId: string,
  file: File
): Promise<TankPostMediaItem> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `production/${cycleId}/${tankId}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  const kind = file.type.startsWith('video/') ? 'video' : 'image';
  return { url, kind, name: safeName };
}

export async function listBiometricsForAdmin(cycleId?: string): Promise<Biometric[]> {
  try {
    const q = cycleId
      ? query(collection(db, BIOMETRICS_COLLECTION), where('cycleId', '==', cycleId))
      : query(collection(db, BIOMETRICS_COLLECTION));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Biometric, 'id'>),
    }));
    return items.sort((a, b) => a.date.localeCompare(b.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, BIOMETRICS_COLLECTION);
  }
}

export async function listMyCycleBiometrics(userId: string, cycleId?: string): Promise<Biometric[]> {
  try {
    const q = query(
      collection(db, BIOMETRICS_COLLECTION),
      where('participantIds', 'array-contains', userId)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Biometric, 'id'>) }))
      .filter((b) => (!cycleId ? true : b.cycleId === cycleId));
    return items.sort((a, b) => a.date.localeCompare(b.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, BIOMETRICS_COLLECTION);
  }
}

export interface CreateBiometricInput {
  cycleId: string;
  tankId: string;
  tankName: string;
  date: string;
  avgWeightG: number;
  estimatedCount: number;
  feedKg: number;
  mortalityPct: number;
  notes?: string;
  photos: string[];
  createdBy: string;
}

export async function createBiometric(input: CreateBiometricInput): Promise<string> {
  try {
    const participantIds = await getCycleParticipantIds(input.cycleId);
    const payload: Record<string, unknown> = {
      cycleId: input.cycleId,
      tankId: input.tankId,
      date: input.date.trim().slice(0, 20),
      avgWeightG: Math.max(0, Number(input.avgWeightG) || 0),
      estimatedCount: Math.max(0, Math.round(Number(input.estimatedCount) || 0)),
      feedKg: Math.max(0, Number(input.feedKg) || 0),
      mortalityPct: Math.min(100, Math.max(0, Number(input.mortalityPct) || 0)),
      photos: input.photos.slice(0, 10),
      participantIds,
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
    };
    if (input.notes && input.notes.trim()) {
      payload.notes = input.notes.trim().slice(0, 1000);
    }

    const created = await addDoc(collection(db, BIOMETRICS_COLLECTION), payload);

    const tankInvestorIds = await getTankInvestorIds(input.cycleId, input.tankId);
    await sendNotificationToUsers(tankInvestorIds, {
      type: 'nova_biometria',
      title: `Nova biometria · ${input.tankName}`,
      body: `Peso médio ${input.avgWeightG}g · Ração ${input.feedKg} kg (${input.date})`,
      link: '/investidor/meus-investimentos',
      cycleId: input.cycleId,
      tankId: input.tankId,
    });

    await recordAuditLog({
      action: 'create',
      entity: 'biometric',
      entityId: created.id,
      cycleId: input.cycleId,
      before: null,
      after: {
        tankId: input.tankId,
        date: payload.date,
        avgWeightG: payload.avgWeightG,
        estimatedCount: payload.estimatedCount,
        feedKg: payload.feedKg,
      },
      userId: input.createdBy,
    });

    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, BIOMETRICS_COLLECTION);
  }
}

export async function deleteBiometric(biometricId: string): Promise<void> {
  const path = `${BIOMETRICS_COLLECTION}/${biometricId}`;
  try {
    await deleteDoc(doc(db, BIOMETRICS_COLLECTION, biometricId));
    await recordAuditLog({
      action: 'delete',
      entity: 'biometric',
      entityId: biometricId,
      before: { id: biometricId },
      after: null,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listTankPostsForAdmin(cycleId?: string): Promise<TankPost[]> {
  try {
    const q = cycleId
      ? query(collection(db, TANK_POSTS_COLLECTION), where('cycleId', '==', cycleId))
      : query(collection(db, TANK_POSTS_COLLECTION));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TankPost, 'id'>),
    }));
    return items.sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, TANK_POSTS_COLLECTION);
  }
}

export async function listMyCycleTankPosts(userId: string, cycleId?: string): Promise<TankPost[]> {
  try {
    const q = query(
      collection(db, TANK_POSTS_COLLECTION),
      where('participantIds', 'array-contains', userId)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TankPost, 'id'>) }))
      .filter((p) => (!cycleId ? true : p.cycleId === cycleId));
    return items.sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, TANK_POSTS_COLLECTION);
  }
}

export interface CreateTankPostInput {
  cycleId: string;
  tankId: string;
  tankName: string;
  date: string;
  title: string;
  text: string;
  media: TankPostMediaItem[];
  type: TankPostType;
  createdBy: string;
}

export async function createTankPost(input: CreateTankPostInput): Promise<string> {
  try {
    const participantIds = await getCycleParticipantIds(input.cycleId);
    const payload = {
      cycleId: input.cycleId,
      tankId: input.tankId,
      date: input.date.trim().slice(0, 20),
      title: input.title.trim().slice(0, 160),
      text: input.text.trim().slice(0, 3000),
      media: input.media.slice(0, 10),
      type: input.type,
      participantIds,
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
    };

    const created = await addDoc(collection(db, TANK_POSTS_COLLECTION), payload);

    const tankInvestorIds = await getTankInvestorIds(input.cycleId, input.tankId);
    await sendNotificationToUsers(tankInvestorIds, {
      type: 'novo_post',
      title: `${input.tankName}: ${input.title}`,
      body: input.text.trim().slice(0, 140),
      link: '/investidor/meus-investimentos',
      cycleId: input.cycleId,
      tankId: input.tankId,
    });

    await recordAuditLog({
      action: 'create',
      entity: 'tankPost',
      entityId: created.id,
      cycleId: input.cycleId,
      before: null,
      after: {
        tankId: input.tankId,
        date: payload.date,
        title: payload.title,
        type: payload.type,
      },
      userId: input.createdBy,
    });

    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, TANK_POSTS_COLLECTION);
  }
}

export async function deleteTankPost(postId: string): Promise<void> {
  const path = `${TANK_POSTS_COLLECTION}/${postId}`;
  try {
    await deleteDoc(doc(db, TANK_POSTS_COLLECTION, postId));
    await recordAuditLog({
      action: 'delete',
      entity: 'tankPost',
      entityId: postId,
      before: { id: postId },
      after: null,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

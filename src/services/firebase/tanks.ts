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
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import type {
  Tank,
  TankShape,
  TankSpecies,
  TankStatus,
  UnitKind,
  UnitVisibility,
} from '@/src/types';
import { calculateTankArea } from '@/src/utils/calculations';
import { recordAuditLog } from './audit';
import { db, storage } from './config';
import { handleFirestoreError, OperationType } from './errors';
import { syncPublicStatsCache } from './showcase';

const TANKS_COLLECTION = 'tanks';

export interface SaveTankInput {
  name: string;
  species: TankSpecies;
  coverUrl: string;
  description: string;
  shape: TankShape;
  diameterM?: number;
  lengthM?: number;
  widthM?: number;
  equipment: string[];
  status: TankStatus;
  unitId?: string;
  unit?: UnitKind;
  visibility?: UnitVisibility;
}

function buildTankPayload(input: SaveTankInput) {
  const areaM2 = calculateTankArea(
    input.shape,
    input.diameterM,
    input.lengthM,
    input.widthM
  );

  const unit: UnitKind = input.unit || 'piscicultura';
  const visibility: UnitVisibility =
    input.visibility || (unit === 'piscicultura' ? 'publica' : 'interna');

  const payload: Record<string, unknown> = {
    name: input.name.trim().slice(0, 100),
    species: input.species,
    coverUrl: input.coverUrl.trim().slice(0, 1500),
    description: input.description.trim().slice(0, 1500),
    shape: input.shape,
    areaM2: Math.max(0.01, areaM2),
    equipment: input.equipment
      .map((e) => e.trim())
      .filter(Boolean)
      .slice(0, 25),
    status: input.status,
    unit,
    visibility,
  };

  if (input.unitId && input.unitId.trim()) {
    payload.unitId = input.unitId.trim().slice(0, 128);
  }

  if (input.shape === 'circular') {
    payload.diameterM = Math.max(0, Number(input.diameterM) || 0);
  } else {
    payload.lengthM = Math.max(0, Number(input.lengthM) || 0);
    payload.widthM = Math.max(0, Number(input.widthM) || 0);
  }

  return payload;
}

export async function listPublicTanks(): Promise<Tank[]> {
  try {
    const q = query(collection(db, TANKS_COLLECTION), where('visibility', '==', 'publica'));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Tank, 'id'>),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, TANKS_COLLECTION);
  }
}

export async function listTanks(): Promise<Tank[]> {
  try {
    const q = query(collection(db, TANKS_COLLECTION), orderBy('name', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Tank, 'id'>),
    }));
  } catch (error) {
    // Fallback to public tanks if called from non-staff context
    try {
      return await listPublicTanks();
    } catch {
      handleFirestoreError(error, OperationType.LIST, TANKS_COLLECTION);
    }
  }
}

export async function getTank(tankId: string): Promise<Tank | null> {
  const path = `${TANKS_COLLECTION}/${tankId}`;
  try {
    const snap = await getDoc(doc(db, TANKS_COLLECTION, tankId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Tank, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createTank(input: SaveTankInput, customId?: string): Promise<string> {
  try {
    const payload = {
      ...buildTankPayload(input),
      createdAt: serverTimestamp(),
    };
    let createdId = customId;
    if (customId) {
      await setDoc(doc(db, TANKS_COLLECTION, customId), payload);
    } else {
      const created = await addDoc(collection(db, TANKS_COLLECTION), payload);
      createdId = created.id;
    }
    await recordAuditLog({
      action: 'create',
      entity: 'tank',
      entityId: createdId!,
      before: null,
      after: payload,
    });
    await syncPublicStatsCache();
    return createdId!;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, TANKS_COLLECTION);
  }
}

export async function updateTank(tankId: string, input: SaveTankInput): Promise<void> {
  const path = `${TANKS_COLLECTION}/${tankId}`;
  try {
    const prevSnap = await getDoc(doc(db, TANKS_COLLECTION, tankId));
    const prevData = prevSnap.exists() ? (prevSnap.data() as Record<string, unknown>) : null;
    const payload = buildTankPayload(input);
    await updateDoc(doc(db, TANKS_COLLECTION, tankId), payload);
    await recordAuditLog({
      action: 'update',
      entity: 'tank',
      entityId: tankId,
      before: prevData,
      after: payload,
    });
    await syncPublicStatsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function uploadTankCover(tankId: string, file: File): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `tanks/${tankId}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}

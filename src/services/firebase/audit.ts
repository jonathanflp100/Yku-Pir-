import {
  addDoc,
  collection,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import type { AuditAction, AuditLogEntry } from '@/src/types';
import { auth, db } from './config';
import { handleFirestoreError, OperationType } from './errors';

const AUDIT_COLLECTION = 'auditLog';

function sanitizeValue(val: unknown, depth = 0): unknown {
  if (depth > 4) return null;
  if (val === null || val === undefined) return null;
  if (typeof val === 'string') return val.slice(0, 600);
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  if (typeof val === 'object') {
    const asObj = val as Record<string, unknown>;
    if (typeof asObj.toDate === 'function') {
      try {
        return (asObj.toDate as () => Date)().toISOString();
      } catch {
        return null;
      }
    }
    if (Array.isArray(val)) {
      return val.slice(0, 30).map((item) => sanitizeValue(item, depth + 1));
    }
    const clean: Record<string, unknown> = {};
    let count = 0;
    for (const [k, v] of Object.entries(asObj)) {
      if (count >= 40) break;
      if (v === undefined) continue;
      clean[k] = sanitizeValue(v, depth + 1);
      count++;
    }
    return clean;
  }
  return String(val).slice(0, 200);
}

function sanitizeRecord(obj: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!obj) return null;
  return sanitizeValue(obj, 0) as Record<string, unknown>;
}

export async function recordAuditLog(params: {
  action: AuditAction;
  entity: string;
  entityId: string;
  cycleId?: string | null;
  visibleToParticipantIds?: string[];
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  justification?: string;
  userId?: string;
  userName?: string;
}): Promise<void> {
  const uid = params.userId || auth.currentUser?.uid;
  if (!uid) return;
  const userName =
    params.userName ||
    auth.currentUser?.displayName ||
    auth.currentUser?.email ||
    uid;

  try {
    const payload: Record<string, unknown> = {
      at: serverTimestamp(),
      userId: uid.slice(0, 128),
      userName: String(userName).trim().slice(0, 120) || 'Admin',
      action: params.action,
      entity: params.entity.trim().slice(0, 64),
      entityId: params.entityId.trim().slice(0, 128),
      cycleId: params.cycleId ? params.cycleId.trim().slice(0, 128) : null,
      visibleToParticipantIds:
        params.entity === 'cycle' || params.entity === 'cycleTank'
          ? (params.visibleToParticipantIds || []).slice(0, 500)
          : [],
      before: sanitizeRecord(params.before),
      after: sanitizeRecord(params.after),
    };
    if (params.justification && params.justification.trim()) {
      payload.justification = params.justification.trim().slice(0, 1000);
    }

    await addDoc(collection(db, AUDIT_COLLECTION), payload);
  } catch {
    // Audit should never silently break the primary save if network briefly drops,
    // though Firestore rules validate all fields strictly.
  }
}

export async function listAuditLogsForAdmin(): Promise<AuditLogEntry[]> {
  try {
    const q = query(collection(db, AUDIT_COLLECTION), orderBy('at', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AuditLogEntry, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, AUDIT_COLLECTION);
  }
}

export async function listCycleAuditLogsForInvestor(
  userId: string,
  cycleId: string
): Promise<AuditLogEntry[]> {
  try {
    const q = query(
      collection(db, AUDIT_COLLECTION),
      where('visibleToParticipantIds', 'array-contains', userId)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogEntry, 'id'>) }))
      .filter(
        (entry) =>
          entry.cycleId === cycleId &&
          (entry.entity === 'cycle' || entry.entity === 'cycleTank')
      );
    return items.sort((a, b) => {
      const am = a.at?.toMillis?.() || 0;
      const bm = b.at?.toMillis?.() || 0;
      return bm - am;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, AUDIT_COLLECTION);
  }
}

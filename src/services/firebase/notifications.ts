import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import type { AppNotification, NotificationType } from '@/src/types';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';

export interface SendNotificationPayload {
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  cycleId?: string;
  tankId?: string;
}

export async function sendNotificationToUsers(
  userIds: string[],
  payload: SendNotificationPayload
): Promise<void> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  for (const uid of uniqueIds) {
    const colPath = `notifications/${uid}/items`;
    try {
      const docPayload: Record<string, unknown> = {
        type: payload.type,
        title: payload.title.trim().slice(0, 160),
        body: payload.body.trim().slice(0, 500),
        read: false,
        createdAt: serverTimestamp(),
      };
      if (payload.link) docPayload.link = payload.link.slice(0, 300);
      if (payload.cycleId) docPayload.cycleId = payload.cycleId;
      if (payload.tankId) docPayload.tankId = payload.tankId;

      await addDoc(collection(db, 'notifications', uid, 'items'), docPayload);
    } catch {
      // Do not fail primary admin operation if an individual notification write fails
      void colPath;
    }
  }
}

export async function listMyNotifications(userId: string): Promise<AppNotification[]> {
  const path = `notifications/${userId}/items`;
  try {
    const q = query(collection(db, 'notifications', userId, 'items'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AppNotification, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeMyNotifications(
  userId: string,
  onUpdate: (items: AppNotification[]) => void
): Unsubscribe {
  const q = query(collection(db, 'notifications', userId, 'items'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AppNotification, 'id'>),
      }));
      onUpdate(items);
    },
    () => {
      onUpdate([]);
    }
  );
}

export async function markNotificationRead(userId: string, itemId: string): Promise<void> {
  const path = `notifications/${userId}/items/${itemId}`;
  try {
    await updateDoc(doc(db, 'notifications', userId, 'items', itemId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(
  userId: string,
  items: AppNotification[]
): Promise<void> {
  const unread = items.filter((i) => !i.read && i.id);
  for (const item of unread) {
    await markNotificationRead(userId, item.id!);
  }
}

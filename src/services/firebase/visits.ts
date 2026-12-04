import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { FARM_CONFIG } from '@/src/data/farmConfig';
import type {
  VisitBooking,
  VisitBookingStatus,
  VisitRequest,
  VisitSlot,
} from '@/src/types';
import { recordAuditLog } from './audit';
import { db, storage } from './config';
import { addContactInteraction, createContact, listContacts, listDeals, listPipelines, moveDealStage } from './crm';
import { handleFirestoreError, OperationType } from './errors';
import { syncPublicStatsCache } from './showcase';

const SLOTS_COL = 'visitSlots';
const VISITS_COL = 'visits';
const LEGACY_VISITS_COL = 'visitRequests';

export async function listVisitSlots(activeOnly = false): Promise<VisitSlot[]> {
  try {
    const q = query(collection(db, SLOTS_COL), orderBy('date', 'asc'));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<VisitSlot, 'id'>) }))
      .filter((s) => (!activeOnly ? true : s.active))
      .sort((a, b) =>
        a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date)
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SLOTS_COL);
  }
}

export async function createVisitSlot(input: {
  date: string;
  startTime: string;
  endTime: string;
  capacity: number;
  meetingPoint: string;
  mapsUrl: string;
  notes?: string;
  active?: boolean;
}): Promise<string> {
  try {
    const payload: Record<string, unknown> = {
      date: input.date.trim().slice(0, 20),
      startTime: input.startTime.trim().slice(0, 10),
      endTime: input.endTime.trim().slice(0, 10),
      capacity: Math.max(1, Math.min(500, Math.round(Number(input.capacity) || 15))),
      booked: 0,
      meetingPoint: input.meetingPoint.trim().slice(0, 300),
      mapsUrl: input.mapsUrl.trim().slice(0, 1000),
      active: input.active ?? true,
      createdAt: serverTimestamp(),
    };
    if (input.notes && input.notes.trim()) {
      payload.notes = input.notes.trim().slice(0, 600);
    }
    const created = await addDoc(collection(db, SLOTS_COL), payload);
    await recordAuditLog({
      action: 'create',
      entity: 'visitSlot',
      entityId: created.id,
      before: null,
      after: payload,
    });
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, SLOTS_COL);
  }
}

export async function createRecurringVisitSlots(params: {
  startDate: string;
  weekday: number; // 0 = Sun .. 6 = Sat
  weeks: number;
  startTime: string;
  endTime: string;
  capacity: number;
  meetingPoint: string;
  mapsUrl: string;
  notes?: string;
}): Promise<string[]> {
  const createdIds: string[] = [];
  const base = new Date(`${params.startDate}T12:00:00`);
  if (Number.isNaN(base.getTime())) return createdIds;

  // Advance to first matching weekday
  while (base.getDay() !== params.weekday) {
    base.setDate(base.getDate() + 1);
  }

  const count = Math.max(1, Math.min(26, Math.round(params.weeks)));
  for (let i = 0; i < count; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i * 7);
    const iso = d.toISOString().slice(0, 10);
    const id = await createVisitSlot({
      date: iso,
      startTime: params.startTime,
      endTime: params.endTime,
      capacity: params.capacity,
      meetingPoint: params.meetingPoint,
      mapsUrl: params.mapsUrl,
      notes: params.notes,
      active: true,
    });
    createdIds.push(id);
  }
  return createdIds;
}

export async function updateVisitSlot(
  slotId: string,
  patch: Partial<Omit<VisitSlot, 'id' | 'createdAt'>>
): Promise<void> {
  const path = `${SLOTS_COL}/${slotId}`;
  try {
    await updateDoc(doc(db, SLOTS_COL, slotId), patch as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVisitSlot(slotId: string): Promise<void> {
  const path = `${SLOTS_COL}/${slotId}`;
  try {
    await deleteDoc(doc(db, SLOTS_COL, slotId));
    await recordAuditLog({
      action: 'delete',
      entity: 'visitSlot',
      entityId: slotId,
      before: null,
      after: null,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function bookVisitSlot(input: {
  slotId: string;
  userId?: string | null;
  name: string;
  whatsapp: string;
  people: number;
  peopleNames: string[];
  interests: string[];
  notes?: string;
}): Promise<{ visitId: string; slot: VisitSlot }> {
  const peopleCount = Math.max(1, Math.min(50, Math.round(Number(input.people) || 1)));

  const result = await runTransaction(db, async (tx) => {
    const slotRef = doc(db, SLOTS_COL, input.slotId);
    const slotSnap = await tx.get(slotRef);
    if (!slotSnap.exists()) {
      throw new Error('SLOT_NOT_FOUND');
    }
    const slotData = slotSnap.data() as VisitSlot;
    if (!slotData.active) {
      throw new Error('SLOT_INACTIVE');
    }
    const nextBooked = (slotData.booked || 0) + peopleCount;
    if (nextBooked > slotData.capacity) {
      throw new Error('SLOT_FULL');
    }

    tx.update(slotRef, { booked: nextBooked });

    const visitRef = doc(collection(db, VISITS_COL));
    const visitPayload: Record<string, unknown> = {
      slotId: input.slotId,
      slotDate: slotData.date,
      slotStartTime: slotData.startTime,
      slotEndTime: slotData.endTime,
      contactId: null,
      userId: input.userId || null,
      name: input.name.trim().slice(0, 140),
      whatsapp: input.whatsapp.trim().slice(0, 40),
      people: peopleCount,
      peopleNames: input.peopleNames.map((n) => n.trim().slice(0, 120)).filter(Boolean).slice(0, 50),
      interests: input.interests.map((i) => i.trim().slice(0, 128)).filter(Boolean).slice(0, 30),
      status: 'agendada',
      photos: [],
      createdAt: serverTimestamp(),
    };
    if (input.notes && input.notes.trim()) {
      visitPayload.notes = input.notes.trim().slice(0, 1000);
    }
    tx.set(visitRef, visitPayload);

    return {
      visitId: visitRef.id,
      slot: { ...slotData, id: input.slotId, booked: nextBooked },
    };
  });

  // Best-effort CRM sync if an admin session creates or later views
  try {
    await syncBookingToCrm({
      visitId: result.visitId,
      userId: input.userId || null,
      name: input.name,
      whatsapp: input.whatsapp,
      slotDate: result.slot.date,
      slotTime: result.slot.startTime,
      stageNameTarget: 'Visita agendada',
    });
  } catch {
    // Public visitors do not have CRM write permission; admin syncs when viewing visits.
  }

  return result;
}

export async function listVisitsForStaff(): Promise<VisitBooking[]> {
  try {
    const q = query(collection(db, VISITS_COL), orderBy('slotDate', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<VisitBooking, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, VISITS_COL);
  }
}

export async function listMyVisits(userId: string): Promise<VisitBooking[]> {
  try {
    const q = query(collection(db, VISITS_COL), where('userId', '==', userId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<VisitBooking, 'id'>) }))
      .sort((a, b) => b.slotDate.localeCompare(a.slotDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, VISITS_COL);
  }
}

export async function uploadVisitPhoto(visitId: string, file: File): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `visits/${visitId}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}

export async function updateVisitStatus(params: {
  visit: VisitBooking;
  status: VisitBookingStatus;
  photos?: string[];
  actorUid?: string;
}): Promise<void> {
  if (!params.visit.id) return;
  const path = `${VISITS_COL}/${params.visit.id}`;
  try {
    const payload: Record<string, unknown> = {
      status: params.status,
      photos: params.photos ?? params.visit.photos ?? [],
    };
    await updateDoc(doc(db, VISITS_COL, params.visit.id), payload);

    await recordAuditLog({
      action: 'update',
      entity: 'visit',
      entityId: params.visit.id,
      before: { status: params.visit.status, photos: params.visit.photos },
      after: payload,
      userId: params.actorUid,
    });

    if (params.status === 'realizada') {
      try {
        await syncBookingToCrm({
          visitId: params.visit.id,
          userId: params.visit.userId || null,
          name: params.visit.name,
          whatsapp: params.visit.whatsapp,
          slotDate: params.visit.slotDate,
          slotTime: params.visit.slotStartTime,
          stageNameTarget: 'Visitou',
          actorUid: params.actorUid,
        });
      } catch {
        // Operator doesn't have CRM write access; admin can still sync later.
      }
      try {
        await syncPublicStatsCache();
      } catch {
        // Ignore for operator if publicStats requires admin
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function syncBookingToCrm(params: {
  visitId: string;
  userId: string | null;
  name: string;
  whatsapp: string;
  slotDate: string;
  slotTime: string;
  stageNameTarget: 'Visita agendada' | 'Visitou';
  actorUid?: string;
}) {
  const contacts = await listContacts();
  const normWa = params.whatsapp.replace(/\D/g, '');
  let contact = contacts.find(
    (c) =>
      (params.userId && c.userId === params.userId) ||
      (normWa.length >= 7 && c.whatsapp.replace(/\D/g, '').endsWith(normWa.slice(-8)))
  );

  if (!contact) {
    const contactId = await createContact({
      name: params.name,
      types: ['lead'],
      whatsapp: params.whatsapp,
      phone: params.whatsapp,
      source: 'visita',
      tags: ['visita-fazenda'],
      ownerId: params.actorUid || 'admin',
      userId: params.userId,
      visitId: params.visitId,
    });
    await updateDoc(doc(db, VISITS_COL, params.visitId), { contactId });
    contact = { id: contactId, name: params.name } as unknown as NonNullable<typeof contact>;
  }

  if (contact?.id) {
    await addContactInteraction(contact.id, {
      type: 'visita',
      date: params.slotDate,
      summary:
        params.stageNameTarget === 'Visitou'
          ? `Visita realizada na fazenda em ${params.slotDate} às ${params.slotTime}.`
          : `Visita agendada para ${params.slotDate} às ${params.slotTime}.`,
      createdBy: params.actorUid || 'admin',
    });

    const [pipelines, deals] = await Promise.all([listPipelines(), listDeals()]);
    const invPipeline = pipelines.find((p) => p.kind === 'investidores');
    const targetStage = invPipeline?.stages.find((s) =>
      s.nome.toLowerCase().includes(params.stageNameTarget.toLowerCase())
    );
    const deal = deals.find((d) => d.contactId === contact!.id && d.status === 'aberto');
    if (deal && targetStage && deal.stageId !== targetStage.id) {
      await moveDealStage({
        deal,
        targetStage,
        actorUid: params.actorUid || 'admin',
      });
    }
  }
}

export async function migrateLegacyVisitRequests(): Promise<number> {
  const snap = await getDocs(collection(db, LEGACY_VISITS_COL));
  if (snap.empty) return 0;

  const [existingVisitsSnap, slots] = await Promise.all([
    getDocs(collection(db, VISITS_COL)),
    listVisitSlots(false),
  ]);
  const existingKeys = new Set(
    existingVisitsSnap.docs.map((d) => {
      const v = d.data() as VisitBooking;
      return `${v.name.toLowerCase()}|${v.slotDate}`;
    })
  );

  let migrated = 0;
  for (const docSnap of snap.docs) {
    const req = { id: docSnap.id, ...(docSnap.data() as Omit<VisitRequest, 'id'>) };
    const key = `${req.name.toLowerCase()}|${req.preferredDate}`;
    if (existingKeys.has(key)) continue;

    let slot = slots.find((s) => s.date === req.preferredDate);
    if (!slot) {
      const slotId = await createVisitSlot({
        date: req.preferredDate,
        startTime: '09:00',
        endTime: '11:30',
        capacity: Math.max(15, req.peopleCount || 5),
        meetingPoint: `Portaria Fazenda Ykuá Pirá (${FARM_CONFIG.regionPt})`,
        mapsUrl: `https://maps.google.com/?q=${FARM_CONFIG.coordinates.lat},${FARM_CONFIG.coordinates.lng}`,
        notes: 'Migrado da agenda anterior',
        active: true,
      });
      const fetched = await getDoc(doc(db, SLOTS_COL, slotId));
      slot = { id: slotId, ...(fetched.data() as Omit<VisitSlot, 'id'>) };
      slots.push(slot);
    }

    const statusMap: Record<VisitRequest['status'], VisitBookingStatus> = {
      pendente: 'agendada',
      confirmada: 'confirmada',
      cancelada: 'cancelada',
    };

    await addDoc(collection(db, VISITS_COL), {
      slotId: slot.id!,
      slotDate: req.preferredDate,
      slotStartTime: slot.startTime,
      slotEndTime: slot.endTime,
      contactId: null,
      userId: null,
      name: req.name,
      whatsapp: req.whatsapp,
      people: req.peopleCount || 1,
      peopleNames: [req.name],
      interests: [],
      notes: req.notes || '',
      status: statusMap[req.status] || 'agendada',
      photos: [],
      createdAt: req.createdAt || serverTimestamp(),
    });
    migrated++;
  }
  return migrated;
}

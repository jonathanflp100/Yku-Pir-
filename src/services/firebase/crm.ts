import {
  addDoc,
  arrayUnion,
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
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import type {
  Announcement,
  Contact,
  ContactAttachment,
  ContactType,
  CrmTask,
  Deal,
  DealStatus,
  Holding,
  Interaction,
  InteractionType,
  MessageTemplate,
  Order,
  OrderStatus,
  Pipeline,
  PipelineStage,
  UserProfile,
} from '@/src/types';
import { recordAuditLog } from './audit';
import { db, storage } from './config';
import { handleFirestoreError, OperationType } from './errors';
import { createSale } from './finance';
import { sendNotificationToUsers } from './notifications';
import { createCompanyLedgerEntry } from './units';

const CONTACTS_COL = 'contacts';
const PIPELINES_COL = 'pipelines';
const DEALS_COL = 'deals';
const TASKS_COL = 'tasks';
const TEMPLATES_COL = 'messageTemplates';
const ANNOUNCEMENTS_COL = 'announcements';
const ORDERS_COL = 'orders';

export const DEFAULT_INVESTOR_PIPELINE_ID = 'pipeline-investidores';
export const DEFAULT_SALES_PIPELINE_ID = 'pipeline-vendas';

export const DEFAULT_INVESTOR_STAGES: PipelineStage[] = [
  { id: 'inv-novo-lead', nome: 'Novo lead', cor: '#3EC1C9', ordem: 1 },
  { id: 'inv-primeiro-contato', nome: 'Primeiro contato', cor: '#0E7C86', ordem: 2 },
  { id: 'inv-visita-agendada', nome: 'Visita agendada', cor: '#F28C28', ordem: 3 },
  { id: 'inv-visitou', nome: 'Visitou', cor: '#F28C28', ordem: 4 },
  { id: 'inv-cadastrado', nome: 'Cadastrado', cor: '#08324A', ordem: 5 },
  { id: 'inv-aprovado', nome: 'Cadastro aprovado', cor: '#0E7C86', ordem: 6 },
  { id: 'inv-ativo', nome: 'Investidor ativo', cor: '#2BB673', ordem: 7, isWon: true },
  { id: 'inv-recorrente', nome: 'Recorrente', cor: '#2BB673', ordem: 8, isWon: true },
  { id: 'inv-perdido', nome: 'Perdido', cor: '#E85D4A', ordem: 9, isLost: true },
];

export const DEFAULT_SALES_STAGES: PipelineStage[] = [
  { id: 'ven-prospeccao', nome: 'Prospecção', cor: '#3EC1C9', ordem: 1 },
  { id: 'ven-amostra', nome: 'Amostra/degustação', cor: '#F28C28', ordem: 2 },
  { id: 'ven-negociacao', nome: 'Negociação', cor: '#0E7C86', ordem: 3 },
  { id: 'ven-cliente-ativo', nome: 'Cliente ativo', cor: '#2BB673', ordem: 4, isWon: true },
  { id: 'ven-recorrente', nome: 'Pedido recorrente', cor: '#2BB673', ordem: 5, isWon: true },
  { id: 'ven-perdido', nome: 'Perdido', cor: '#E85D4A', ordem: 6, isLost: true },
];

function cleanStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

// ==========================================
// CONTACTS & INTERACTIONS
// ==========================================

export async function listContacts(): Promise<Contact[]> {
  try {
    const q = query(collection(db, CONTACTS_COL), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Contact, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CONTACTS_COL);
  }
}

export async function getContactById(contactId: string): Promise<Contact | null> {
  const path = `${CONTACTS_COL}/${contactId}`;
  try {
    const snap = await getDoc(doc(db, CONTACTS_COL, contactId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Contact, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface SaveContactInput {
  name: string;
  types: ContactType[];
  phone?: string;
  whatsapp?: string;
  email?: string;
  country?: string;
  city?: string;
  document?: string;
  company?: string;
  buyerKind?: Contact['buyerKind'];
  supplierKind?: Contact['supplierKind'];
  source: Contact['source'];
  tags: string[];
  ownerId: string;
  userId?: string | null;
  leadId?: string | null;
  visitId?: string | null;
  notes?: string;
  attachments?: ContactAttachment[];
}

export async function createContact(input: SaveContactInput): Promise<string> {
  try {
    const payload: Record<string, unknown> = {
      name: cleanStr(input.name, 140),
      types: input.types.length > 0 ? input.types : ['lead'],
      phone: cleanStr(input.phone, 40),
      whatsapp: cleanStr(input.whatsapp, 40),
      email: cleanStr(input.email, 254),
      country: cleanStr(input.country, 80),
      city: cleanStr(input.city, 100),
      document: cleanStr(input.document, 40),
      company: cleanStr(input.company, 140),
      buyerKind: input.buyerKind || '',
      supplierKind: input.supplierKind || '',
      source: input.source || 'outro',
      tags: input.tags.map((t) => cleanStr(t, 40)).filter(Boolean).slice(0, 30),
      ownerId: cleanStr(input.ownerId, 128),
      userId: input.userId || null,
      leadId: input.leadId || null,
      visitId: input.visitId || null,
      notes: cleanStr(input.notes, 4000),
      attachments: input.attachments || [],
      createdAt: serverTimestamp(),
      lastInteractionAt: null,
    };

    const refDoc = await addDoc(collection(db, CONTACTS_COL), payload);
    return refDoc.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, CONTACTS_COL);
  }
}

export async function updateContact(
  contactId: string,
  input: Partial<SaveContactInput>
): Promise<void> {
  const path = `${CONTACTS_COL}/${contactId}`;
  try {
    const existing = await getContactById(contactId);
    if (!existing) throw new Error('CONTACT_NOT_FOUND');

    const payload: Record<string, unknown> = {
      name: input.name !== undefined ? cleanStr(input.name, 140) : existing.name,
      types:
        input.types !== undefined
          ? input.types.length > 0
            ? input.types
            : ['lead']
          : existing.types,
      phone: input.phone !== undefined ? cleanStr(input.phone, 40) : existing.phone || '',
      whatsapp:
        input.whatsapp !== undefined ? cleanStr(input.whatsapp, 40) : existing.whatsapp || '',
      email: input.email !== undefined ? cleanStr(input.email, 254) : existing.email || '',
      country: input.country !== undefined ? cleanStr(input.country, 80) : existing.country || '',
      city: input.city !== undefined ? cleanStr(input.city, 100) : existing.city || '',
      document:
        input.document !== undefined ? cleanStr(input.document, 40) : existing.document || '',
      company: input.company !== undefined ? cleanStr(input.company, 140) : existing.company || '',
      buyerKind: input.buyerKind !== undefined ? input.buyerKind : existing.buyerKind || '',
      supplierKind:
        input.supplierKind !== undefined ? input.supplierKind : existing.supplierKind || '',
      source: input.source !== undefined ? input.source : existing.source,
      tags:
        input.tags !== undefined
          ? input.tags.map((t) => cleanStr(t, 40)).filter(Boolean).slice(0, 30)
          : existing.tags || [],
      ownerId: input.ownerId !== undefined ? cleanStr(input.ownerId, 128) : existing.ownerId,
      userId: input.userId !== undefined ? input.userId : existing.userId ?? null,
      leadId: input.leadId !== undefined ? input.leadId : existing.leadId ?? null,
      visitId: input.visitId !== undefined ? input.visitId : existing.visitId ?? null,
      notes: input.notes !== undefined ? cleanStr(input.notes, 4000) : existing.notes || '',
      attachments:
        input.attachments !== undefined ? input.attachments : existing.attachments || [],
    };

    await updateDoc(doc(db, CONTACTS_COL, contactId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteContact(contactId: string): Promise<void> {
  const path = `${CONTACTS_COL}/${contactId}`;
  try {
    await deleteDoc(doc(db, CONTACTS_COL, contactId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function bulkUpdateContacts(
  contactIds: string[],
  action: { addTag?: string; ownerId?: string }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const id of contactIds) {
      const refDoc = doc(db, CONTACTS_COL, id);
      const patch: Record<string, unknown> = {};
      if (action.addTag && action.addTag.trim()) {
        patch.tags = arrayUnion(cleanStr(action.addTag, 40));
      }
      if (action.ownerId && action.ownerId.trim()) {
        patch.ownerId = cleanStr(action.ownerId, 128);
      }
      if (Object.keys(patch).length > 0) {
        batch.update(refDoc, patch);
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, CONTACTS_COL);
  }
}

export async function mergeContacts(primaryId: string, secondaryId: string): Promise<void> {
  if (primaryId === secondaryId) return;
  const [primary, secondary] = await Promise.all([
    getContactById(primaryId),
    getContactById(secondaryId),
  ]);
  if (!primary || !secondary) throw new Error('CONTACT_NOT_FOUND');

  const mergedTypes = Array.from(new Set([...primary.types, ...secondary.types]));
  const mergedTags = Array.from(new Set([...(primary.tags || []), ...(secondary.tags || [])]));
  const mergedAttachments = [...(primary.attachments || []), ...(secondary.attachments || [])];
  const mergedNotes = [primary.notes, secondary.notes].filter(Boolean).join('\n---\n');

  await updateContact(primaryId, {
    types: mergedTypes,
    phone: primary.phone || secondary.phone,
    whatsapp: primary.whatsapp || secondary.whatsapp,
    email: primary.email || secondary.email,
    country: primary.country || secondary.country,
    city: primary.city || secondary.city,
    document: primary.document || secondary.document,
    company: primary.company || secondary.company,
    buyerKind: primary.buyerKind || secondary.buyerKind || '',
    supplierKind: primary.supplierKind || secondary.supplierKind || '',
    tags: mergedTags,
    userId: primary.userId || secondary.userId || null,
    leadId: primary.leadId || secondary.leadId || null,
    visitId: primary.visitId || secondary.visitId || null,
    notes: mergedNotes,
    attachments: mergedAttachments,
  });

  // Move interactions, deals, tasks, orders from secondary -> primary
  const secInteractions = await listContactInteractions(secondaryId);
  for (const inter of secInteractions) {
    await addDoc(collection(db, CONTACTS_COL, primaryId, 'interactions'), {
      type: inter.type,
      date: inter.date,
      summary: inter.summary,
      createdBy: inter.createdBy,
      attachments: inter.attachments || [],
      createdAt: inter.createdAt || serverTimestamp(),
    });
  }

  const [dealsSnap, tasksSnap, ordersSnap] = await Promise.all([
    getDocs(query(collection(db, DEALS_COL), where('contactId', '==', secondaryId))),
    getDocs(query(collection(db, TASKS_COL), where('contactId', '==', secondaryId))),
    getDocs(query(collection(db, ORDERS_COL), where('contactId', '==', secondaryId))),
  ]);

  const batch = writeBatch(db);
  dealsSnap.docs.forEach((d) => batch.update(d.ref, { contactId: primaryId }));
  tasksSnap.docs.forEach((d) => batch.update(d.ref, { contactId: primaryId }));
  ordersSnap.docs.forEach((d) => batch.update(d.ref, { contactId: primaryId }));
  batch.delete(doc(db, CONTACTS_COL, secondaryId));
  await batch.commit();
}

export async function uploadContactAttachment(
  contactId: string,
  file: File
): Promise<ContactAttachment> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `crm/${contactId}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  return {
    url,
    name: safeName,
    uploadedAt: new Date().toISOString().slice(0, 10),
  };
}

export async function listContactInteractions(contactId: string): Promise<Interaction[]> {
  const path = `${CONTACTS_COL}/${contactId}/interactions`;
  try {
    const q = query(collection(db, CONTACTS_COL, contactId, 'interactions'), orderBy('date', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Interaction, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addContactInteraction(
  contactId: string,
  input: {
    type: InteractionType;
    date: string;
    summary: string;
    createdBy: string;
    attachments?: ContactAttachment[];
  }
): Promise<string> {
  const path = `${CONTACTS_COL}/${contactId}/interactions`;
  try {
    const refDoc = await addDoc(collection(db, CONTACTS_COL, contactId, 'interactions'), {
      type: input.type,
      date: cleanStr(input.date, 32),
      summary: cleanStr(input.summary, 2000),
      createdBy: cleanStr(input.createdBy, 128),
      attachments: input.attachments || [],
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, CONTACTS_COL, contactId), {
      lastInteractionAt: serverTimestamp(),
    });
    return refDoc.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ==========================================
// PIPELINES & DEALS (KANBAN)
// ==========================================

export async function ensureDefaultPipelines(): Promise<Pipeline[]> {
  try {
    const snap = await getDocs(collection(db, PIPELINES_COL));
    const existing = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Pipeline, 'id'>) }));

    const hasInvestor = existing.some((p) => p.kind === 'investidores');
    const hasSales = existing.some((p) => p.kind === 'vendas');

    if (!hasInvestor) {
      await setDoc(doc(db, PIPELINES_COL, DEFAULT_INVESTOR_PIPELINE_ID), {
        name: 'Funil de Investidores',
        kind: 'investidores',
        stages: DEFAULT_INVESTOR_STAGES,
        createdAt: serverTimestamp(),
      });
    }
    if (!hasSales) {
      await setDoc(doc(db, PIPELINES_COL, DEFAULT_SALES_PIPELINE_ID), {
        name: 'Funil de Vendas (Peixes)',
        kind: 'vendas',
        stages: DEFAULT_SALES_STAGES,
        createdAt: serverTimestamp(),
      });
    }

    const refreshed = await getDocs(collection(db, PIPELINES_COL));
    return refreshed.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Pipeline, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PIPELINES_COL);
  }
}

export async function listPipelines(): Promise<Pipeline[]> {
  return ensureDefaultPipelines();
}

export async function createPipeline(input: {
  name: string;
  kind?: Pipeline['kind'];
  stages: PipelineStage[];
}): Promise<string> {
  try {
    const docRef = await addDoc(collection(db, PIPELINES_COL), {
      name: cleanStr(input.name, 120),
      kind: input.kind || 'personalizado',
      stages: input.stages,
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, PIPELINES_COL);
  }
}

export async function updatePipeline(
  pipelineId: string,
  input: { name: string; stages: PipelineStage[] }
): Promise<void> {
  const path = `${PIPELINES_COL}/${pipelineId}`;
  try {
    await updateDoc(doc(db, PIPELINES_COL, pipelineId), {
      name: cleanStr(input.name, 120),
      stages: input.stages,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listDeals(): Promise<Deal[]> {
  try {
    const snap = await getDocs(collection(db, DEALS_COL));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Deal, 'id'>) }))
      .sort((a, b) => a.position - b.position);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, DEALS_COL);
  }
}

export async function createDeal(input: {
  pipelineId: string;
  stageId: string;
  contactId: string;
  title: string;
  valueUsd: number;
  expectedDate?: string;
  ownerId: string;
  status?: DealStatus;
  position?: number;
}): Promise<string> {
  try {
    const docRef = await addDoc(collection(db, DEALS_COL), {
      pipelineId: cleanStr(input.pipelineId, 128),
      stageId: cleanStr(input.stageId, 128),
      contactId: cleanStr(input.contactId, 128),
      title: cleanStr(input.title, 160),
      valueUsd: Math.max(0, Number(input.valueUsd) || 0),
      expectedDate: cleanStr(input.expectedDate, 20),
      ownerId: cleanStr(input.ownerId, 128),
      status: input.status || 'aberto',
      lostReason: '',
      position: input.position ?? Date.now(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, DEALS_COL);
  }
}

export async function updateDeal(
  dealId: string,
  patch: Partial<Pick<Deal, 'title' | 'valueUsd' | 'expectedDate' | 'ownerId' | 'position'>>
): Promise<void> {
  const path = `${DEALS_COL}/${dealId}`;
  try {
    await updateDoc(doc(db, DEALS_COL, dealId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moveDealStage(params: {
  deal: Deal;
  targetStage: PipelineStage;
  actorUid: string;
  lostReason?: string;
}): Promise<void> {
  const { deal, targetStage, actorUid, lostReason } = params;
  if (!deal.id) return;
  if (targetStage.isLost && (!lostReason || lostReason.trim().length < 2)) {
    throw new Error('LOST_REASON_REQUIRED');
  }

  const nextStatus: DealStatus = targetStage.isLost
    ? 'perdido'
    : targetStage.isWon
    ? 'ganho'
    : 'aberto';

  const path = `${DEALS_COL}/${deal.id}`;
  try {
    await updateDoc(doc(db, DEALS_COL, deal.id), {
      stageId: targetStage.id,
      status: nextStatus,
      lostReason: targetStage.isLost ? cleanStr(lostReason, 400) : '',
      updatedAt: serverTimestamp(),
    });

    const summary = targetStage.isLost
      ? `Card "${deal.title}" movido para "${targetStage.nome}" (Motivo: ${cleanStr(lostReason, 200)})`
      : `Card "${deal.title}" movido para a etapa "${targetStage.nome}"`;

    await addContactInteraction(deal.contactId, {
      type: 'etapa',
      date: new Date().toISOString().slice(0, 10),
      summary,
      createdBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDeal(dealId: string): Promise<void> {
  const path = `${DEALS_COL}/${dealId}`;
  try {
    await deleteDoc(doc(db, DEALS_COL, dealId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==========================================
// TASKS
// ==========================================

export async function listTasks(): Promise<CrmTask[]> {
  try {
    const snap = await getDocs(collection(db, TASKS_COL));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CrmTask, 'id'>) }))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, TASKS_COL);
  }
}

export async function createTask(input: {
  title: string;
  description?: string;
  contactId?: string | null;
  dealId?: string | null;
  dueDate: string;
  priority: CrmTask['priority'];
  ownerId: string;
}): Promise<string> {
  try {
    const docRef = await addDoc(collection(db, TASKS_COL), {
      title: cleanStr(input.title, 160),
      description: cleanStr(input.description, 1500),
      contactId: input.contactId || null,
      dealId: input.dealId || null,
      dueDate: cleanStr(input.dueDate, 20),
      priority: input.priority || 'media',
      ownerId: cleanStr(input.ownerId, 128),
      done: false,
      doneAt: null,
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, TASKS_COL);
  }
}

export async function toggleTaskDone(taskId: string, done: boolean): Promise<void> {
  const path = `${TASKS_COL}/${taskId}`;
  try {
    await updateDoc(doc(db, TASKS_COL, taskId), {
      done,
      doneAt: done ? serverTimestamp() : null,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(taskId: string): Promise<void> {
  const path = `${TASKS_COL}/${taskId}`;
  try {
    await deleteDoc(doc(db, TASKS_COL, taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==========================================
// TEMPLATES & ANNOUNCEMENTS
// ==========================================

export async function listMessageTemplates(): Promise<MessageTemplate[]> {
  try {
    const snap = await getDocs(collection(db, TEMPLATES_COL));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MessageTemplate, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, TEMPLATES_COL);
  }
}

export async function saveMessageTemplate(input: {
  id?: string;
  name: string;
  language: MessageTemplate['language'];
  body: string;
}): Promise<string> {
  try {
    if (input.id) {
      await setDoc(doc(db, TEMPLATES_COL, input.id), {
        name: cleanStr(input.name, 120),
        language: input.language,
        body: cleanStr(input.body, 2500),
        updatedAt: serverTimestamp(),
      });
      return input.id;
    }
    const created = await addDoc(collection(db, TEMPLATES_COL), {
      name: cleanStr(input.name, 120),
      language: input.language,
      body: cleanStr(input.body, 2500),
      updatedAt: serverTimestamp(),
    });
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, TEMPLATES_COL);
  }
}

export async function deleteMessageTemplate(templateId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, TEMPLATES_COL, templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${TEMPLATES_COL}/${templateId}`);
  }
}

export async function listAnnouncements(): Promise<Announcement[]> {
  try {
    const q = query(collection(db, ANNOUNCEMENTS_COL), orderBy('sentAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Announcement, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ANNOUNCEMENTS_COL);
  }
}

export async function sendSegmentedAnnouncement(params: {
  title: string;
  body: string;
  segment: string;
  sentBy: string;
  contacts: Contact[];
  holdings: Holding[];
  users: UserProfile[];
}): Promise<{
  announcementId: string;
  accountRecipientsCount: number;
  manualWhatsappContacts: Contact[];
}> {
  const { title, body, segment, sentBy, contacts, holdings, users } = params;

  let targetContacts: Contact[] = [];
  const extraUserIds = new Set<string>();

  if (segment === 'todos_investidores') {
    targetContacts = contacts.filter((c) => c.types.includes('investidor'));
    users
      .filter((u) => u.role === 'investor' && u.status === 'aprovado')
      .forEach((u) => extraUserIds.add(u.uid));
  } else if (segment.startsWith('ciclo:')) {
    const cycleId = segment.slice('ciclo:'.length);
    const holderUids = new Set(holdings.filter((h) => h.cycleId === cycleId).map((h) => h.userId));
    holderUids.forEach((uid) => extraUserIds.add(uid));
    targetContacts = contacts.filter((c) => c.userId && holderUids.has(c.userId));
  } else if (segment.startsWith('tanque:')) {
    const tankId = segment.slice('tanque:'.length);
    const holderUids = new Set(holdings.filter((h) => h.tankId === tankId).map((h) => h.userId));
    holderUids.forEach((uid) => extraUserIds.add(uid));
    targetContacts = contacts.filter((c) => c.userId && holderUids.has(c.userId));
  } else if (segment.startsWith('tipo:')) {
    const cType = segment.slice('tipo:'.length) as ContactType;
    targetContacts = contacts.filter((c) => c.types.includes(cType));
  }

  targetContacts.forEach((c) => {
    if (c.userId) extraUserIds.add(c.userId);
  });

  const userIds = Array.from(extraUserIds);
  if (userIds.length > 0) {
    await sendNotificationToUsers(userIds, {
      type: 'comunicado',
      title,
      body: body.slice(0, 500),
      link: '/investidor',
    });
  }

  const manualWhatsappContacts = targetContacts.filter((c) => !c.userId);
  const totalRecipients = Math.max(userIds.length + manualWhatsappContacts.length, targetContacts.length);

  try {
    const refDoc = await addDoc(collection(db, ANNOUNCEMENTS_COL), {
      title: cleanStr(title, 160),
      body: cleanStr(body, 2000),
      segment: cleanStr(segment, 160),
      sentAt: serverTimestamp(),
      sentBy: cleanStr(sentBy, 128),
      recipientsCount: totalRecipients,
    });

    return {
      announcementId: refDoc.id,
      accountRecipientsCount: userIds.length,
      manualWhatsappContacts,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ANNOUNCEMENTS_COL);
  }
}

// ==========================================
// ORDERS (PEDIDOS DE COMPRADORES)
// ==========================================

export async function listOrders(): Promise<Order[]> {
  try {
    const q = query(collection(db, ORDERS_COL), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Order, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ORDERS_COL);
  }
}

export async function createOrder(input: {
  contactId: string;
  items: Order['items'];
  currency: Order['currency'];
  usdToPyg: number;
  deliveryDate: string;
  destino?: 'ciclo_cotistas' | 'unidade_interna';
  cycleId: string;
  tankId: string;
  unitId?: string | null;
  notes?: string;
}): Promise<string> {
  const rawTotal = input.items.reduce(
    (acc, item) => acc + (Number(item.quantidade) || 0) * (Number(item.preco) || 0),
    0
  );
  const totalUsd =
    input.currency === 'PYG'
      ? Number((rawTotal / Math.max(1, input.usdToPyg)).toFixed(2))
      : Number(rawTotal.toFixed(2));
  const destino = input.destino || 'ciclo_cotistas';

  try {
    const payload = {
      contactId: cleanStr(input.contactId, 128),
      items: input.items,
      totalUsd: Math.max(0.01, totalUsd),
      currency: input.currency,
      deliveryDate: cleanStr(input.deliveryDate, 20),
      status: 'novo',
      destino,
      cycleId: destino === 'ciclo_cotistas' ? cleanStr(input.cycleId, 128) : '',
      tankId: destino === 'ciclo_cotistas' ? cleanStr(input.tankId, 128) : '',
      unitId: destino === 'unidade_interna' ? cleanStr(input.unitId || 'unit-granja', 128) : null,
      saleId: null,
      ledgerEntryId: null,
      notes: cleanStr(input.notes, 1000),
      createdAt: serverTimestamp(),
    };
    const docRef = await addDoc(collection(db, ORDERS_COL), payload);
    await recordAuditLog({
      action: 'create',
      entity: 'order',
      entityId: docRef.id,
      cycleId: destino === 'ciclo_cotistas' ? input.cycleId || null : null,
      before: null,
      after: payload,
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ORDERS_COL);
  }
}

export async function markOrderStatus(params: {
  order: Order;
  newStatus: OrderStatus;
  buyerName: string;
  usdToPyg: number;
  adminUid: string;
}): Promise<{ saleId?: string; ledgerEntryId?: string }> {
  const { order, newStatus, buyerName, usdToPyg, adminUid } = params;
  if (!order.id) throw new Error('ORDER_ID_MISSING');

  let createdSaleId: string | undefined;
  let createdLedgerEntryId: string | undefined;
  const destino = order.destino || 'ciclo_cotistas';

  if (newStatus === 'pago') {
    if (destino === 'unidade_interna' && !order.ledgerEntryId) {
      const itemsLabel = order.items
        .map((i) => `${i.quantidade} ${i.unidade} ${i.produto}`)
        .join(', ');
      createdLedgerEntryId = await createCompanyLedgerEntry({
        date: order.deliveryDate || new Date().toISOString().slice(0, 10),
        type: 'entrada',
        origin: 'venda_unidade_interna',
        unitId: order.unitId || 'unit-granja',
        cycleId: null,
        amountUsd: order.totalUsd,
        description: `Pedido #${order.id.slice(0, 6)} · ${buyerName || 'Comprador CRM'} (${itemsLabel})`,
        createdBy: adminUid,
      });
    } else if (destino !== 'unidade_interna' && !order.saleId) {
      const kgSum = order.items.reduce((acc, it) => acc + (Number(it.quantidade) || 0), 0);
      const kg = Math.max(1, kgSum);
      const rawAmountInCurrency =
        order.currency === 'PYG' ? order.totalUsd * Math.max(1, usdToPyg) : order.totalUsd;
      const pricePerKg = Number((rawAmountInCurrency / kg).toFixed(4));

      createdSaleId = await createSale({
        date: order.deliveryDate || new Date().toISOString().slice(0, 10),
        cycleId: order.cycleId,
        tankId: order.tankId,
        buyerName: buyerName || 'Comprador CRM',
        buyerId: order.contactId,
        kg,
        pricePerKg,
        currency: order.currency,
        usdToPyg,
        createdBy: adminUid,
      });
    }
  }

  const path = `${ORDERS_COL}/${order.id}`;
  try {
    const patch: Record<string, unknown> = { status: newStatus };
    if (createdSaleId) {
      patch.saleId = createdSaleId;
    }
    if (createdLedgerEntryId) {
      patch.ledgerEntryId = createdLedgerEntryId;
    }
    await updateDoc(doc(db, ORDERS_COL, order.id), patch);

    if (newStatus === 'pago') {
      await addContactInteraction(order.contactId, {
        type: 'nota',
        date: new Date().toISOString().slice(0, 10),
        summary: `Pedido #${order.id.slice(0, 6)} marcado como PAGO (US$ ${order.totalUsd.toFixed(
          2
        )})${
          createdSaleId
            ? ` · Venda financeira ${createdSaleId} criada.`
            : createdLedgerEntryId
            ? ` · Entrada lançada no Caixa da Empresa (${createdLedgerEntryId}).`
            : '.'
        }`,
        createdBy: adminUid,
      });
    }

    await recordAuditLog({
      action: 'update',
      entity: 'order',
      entityId: order.id,
      cycleId: destino === 'ciclo_cotistas' ? order.cycleId || null : null,
      before: { status: order.status },
      after: patch,
    });

    return { saleId: createdSaleId, ledgerEntryId: createdLedgerEntryId };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrder(orderId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, ORDERS_COL, orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${ORDERS_COL}/${orderId}`);
  }
}

import { collection, doc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import type { Contact, Deal, Holding, Lead, UserProfile, VisitRequest } from '@/src/types';
import { findDuplicateContact } from '@/src/utils/crmHelpers';
import { db } from './config';
import {
  DEFAULT_INVESTOR_PIPELINE_ID,
  DEFAULT_INVESTOR_STAGES,
  addContactInteraction,
  createContact,
  createDeal,
  ensureDefaultPipelines,
  listContacts,
  listDeals,
  moveDealStage,
  updateContact,
} from './crm';

function findStage(stageId: string) {
  return (
    DEFAULT_INVESTOR_STAGES.find((s) => s.id === stageId) || DEFAULT_INVESTOR_STAGES[0]
  );
}

/**
 * Idempotent synchronization executed by authenticated Admins to materialize
 * non-admin records (public leads, visitRequests, and new investor signups)
 * into strictly admin-only CRM collections (`contacts` & `deals`).
 */
export async function syncSystemRecordsToCrm(adminUid: string): Promise<{
  createdContacts: number;
  createdDeals: number;
}> {
  if (!adminUid) return { createdContacts: 0, createdDeals: 0 };

  await ensureDefaultPipelines();

  const [contacts, deals, usersSnap, leadsSnap, visitsSnap, holdingsSnap] = await Promise.all([
    listContacts(),
    listDeals(),
    getDocs(collection(db, 'users')),
    getDocs(collection(db, 'leads')),
    getDocs(collection(db, 'visitRequests')),
    getDocs(collection(db, 'holdings')),
  ]);

  const mutableContacts: Contact[] = [...contacts];
  const mutableDeals: Deal[] = [...deals];
  const holdings = holdingsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<Holding, 'id'>),
  }));

  let createdContacts = 0;
  let createdDeals = 0;

  const ensureDealForContact = async (
    contact: Contact,
    stageId: string,
    title: string,
    valueUsd = 200
  ) => {
    if (!contact.id) return;
    const exists = mutableDeals.some(
      (d) =>
        d.contactId === contact.id &&
        d.pipelineId === DEFAULT_INVESTOR_PIPELINE_ID &&
        d.status !== 'perdido'
    );
    if (exists) return;

    const stage = findStage(stageId);
    const dealId = await createDeal({
      pipelineId: DEFAULT_INVESTOR_PIPELINE_ID,
      stageId: stage.id,
      contactId: contact.id,
      title,
      valueUsd,
      expectedDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      ownerId: adminUid,
      status: stage.isWon ? 'ganho' : stage.isLost ? 'perdido' : 'aberto',
    });
    mutableDeals.push({
      id: dealId,
      pipelineId: DEFAULT_INVESTOR_PIPELINE_ID,
      stageId: stage.id,
      contactId: contact.id,
      title,
      valueUsd,
      expectedDate: '',
      ownerId: adminUid,
      status: stage.isWon ? 'ganho' : 'aberto',
      position: Date.now(),
    });
    createdDeals += 1;
  };

  // 1. Sync Users (investors)
  const users = usersSnap.docs.map((d) => d.data() as UserProfile);
  for (const u of users) {
    if (u.role !== 'investor') continue;

    const userHoldings = holdings.filter((h) => h.userId === u.uid);
    const investedUsd = userHoldings.reduce((acc, h) => acc + h.amountUsd, 0);
    const targetStageId =
      userHoldings.length >= 2
        ? 'inv-recorrente'
        : userHoldings.length === 1
        ? 'inv-ativo'
        : u.status === 'aprovado'
        ? 'inv-aprovado'
        : u.status === 'recusado'
        ? 'inv-perdido'
        : 'inv-cadastrado';

    let match =
      mutableContacts.find((c) => c.userId === u.uid) ||
      findDuplicateContact({ email: u.email, whatsapp: u.whatsapp, userId: u.uid }, mutableContacts);

    if (!match) {
      const tags = userHoldings.length >= 2 ? ['recorrente'] : [];
      const contactId = await createContact({
        name: u.fullName,
        types: ['investidor'],
        phone: u.whatsapp,
        whatsapp: u.whatsapp,
        email: u.email,
        country: u.country,
        city: u.city,
        document: `${u.documentType} ${u.documentNumber}`,
        source: 'site',
        tags,
        ownerId: adminUid,
        userId: u.uid,
        notes: `Sincronizado automaticamente do cadastro (${u.status}).`,
      });
      match = {
        id: contactId,
        name: u.fullName,
        types: ['investidor'],
        phone: u.whatsapp,
        whatsapp: u.whatsapp,
        email: u.email,
        country: u.country,
        city: u.city,
        document: `${u.documentType} ${u.documentNumber}`,
        source: 'site',
        tags,
        ownerId: adminUid,
        userId: u.uid,
      };
      mutableContacts.push(match);
      createdContacts += 1;
    } else if (!match.userId && match.id) {
      await updateContact(match.id, {
        userId: u.uid,
        types: Array.from(new Set([...match.types, 'investidor'])),
      });
      match.userId = u.uid;
    }

    if (targetStageId !== 'inv-perdido') {
      await ensureDealForContact(
        match,
        targetStageId,
        `Investidor · ${u.fullName}`,
        investedUsd > 0 ? investedUsd : 400
      );
    }
  }

  // 2. Sync Public Contact Leads
  const leads = leadsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Lead, 'id'>) }));
  for (const lead of leads) {
    if (!lead.id) continue;
    let match =
      mutableContacts.find((c) => c.leadId === lead.id) ||
      findDuplicateContact({ email: lead.email, whatsapp: lead.whatsapp }, mutableContacts);

    if (!match) {
      const contactId = await createContact({
        name: lead.name,
        types: ['lead'],
        phone: lead.whatsapp,
        whatsapp: lead.whatsapp,
        email: lead.email,
        country: 'Paraguai',
        city: '',
        document: '',
        source: 'site',
        tags: ['contato-site'],
        ownerId: adminUid,
        leadId: lead.id,
        notes: lead.message,
      });
      match = {
        id: contactId,
        name: lead.name,
        types: ['lead'],
        phone: lead.whatsapp,
        whatsapp: lead.whatsapp,
        email: lead.email,
        country: 'Paraguai',
        city: '',
        document: '',
        source: 'site',
        tags: ['contato-site'],
        ownerId: adminUid,
        leadId: lead.id,
      };
      mutableContacts.push(match);
      createdContacts += 1;
    } else if (!match.leadId && match.id) {
      await updateContact(match.id, { leadId: lead.id });
      match.leadId = lead.id;
    }

    await ensureDealForContact(
      match,
      lead.status === 'contatado' ? 'inv-primeiro-contato' : 'inv-novo-lead',
      `Lead site · ${lead.name}`,
      200
    );
  }

  // 3. Sync Public Visit Requests
  const visits = visitsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<VisitRequest, 'id'>),
  }));
  for (const visit of visits) {
    if (!visit.id) continue;
    let match =
      mutableContacts.find((c) => c.visitId === visit.id) ||
      findDuplicateContact({ whatsapp: visit.whatsapp }, mutableContacts);

    if (!match) {
      const contactId = await createContact({
        name: visit.name,
        types: ['lead'],
        phone: visit.whatsapp,
        whatsapp: visit.whatsapp,
        email: '',
        country: 'Paraguai',
        city: '',
        document: '',
        source: 'visita',
        tags: ['visita-fazenda'],
        ownerId: adminUid,
        visitId: visit.id,
        notes: `Solicitação de visita para ${visit.preferredDate} (${visit.peopleCount} pessoas). ${
          visit.notes || ''
        }`,
      });
      match = {
        id: contactId,
        name: visit.name,
        types: ['lead'],
        phone: visit.whatsapp,
        whatsapp: visit.whatsapp,
        email: '',
        country: 'Paraguai',
        city: '',
        document: '',
        source: 'visita',
        tags: ['visita-fazenda'],
        ownerId: adminUid,
        visitId: visit.id,
      };
      mutableContacts.push(match);
      createdContacts += 1;
    } else if (!match.visitId && match.id) {
      await updateContact(match.id, { visitId: visit.id });
      match.visitId = visit.id;
    }

    if (visit.status !== 'cancelada') {
      await ensureDealForContact(
        match,
        'inv-visita-agendada',
        `Visita fazenda (${visit.preferredDate}) · ${visit.name}`,
        400
      );
    }
  }

  return { createdContacts, createdDeals };
}

/**
 * Automatic hook when an Admin approves or rejects an investor registration.
 */
export async function syncApprovedUserInCrm(
  userId: string,
  status: 'aprovado' | 'recusado' | 'em_analise',
  adminUid: string,
  rejectionReason?: string
): Promise<void> {
  if (!adminUid) return;
  try {
    await ensureDefaultPipelines();
    const q = query(collection(db, 'contacts'), where('userId', '==', userId));
    const snap = await getDocs(q);
    let contactId = snap.docs[0]?.id;

    if (!contactId) {
      // Fall back to full sync so contact is created from users/{uid}
      await syncSystemRecordsToCrm(adminUid);
      const retry = await getDocs(query(collection(db, 'contacts'), where('userId', '==', userId)));
      contactId = retry.docs[0]?.id;
    }
    if (!contactId) return;

    const dealsSnap = await getDocs(
      query(
        collection(db, 'deals'),
        where('contactId', '==', contactId),
        where('pipelineId', '==', DEFAULT_INVESTOR_PIPELINE_ID)
      )
    );
    const dealDoc = dealsSnap.docs[0];
    if (!dealDoc) return;

    const deal = { id: dealDoc.id, ...(dealDoc.data() as Omit<Deal, 'id'>) };
    if (status === 'aprovado' && deal.status === 'aberto') {
      await moveDealStage({
        deal,
        targetStage: findStage('inv-aprovado'),
        actorUid: adminUid,
      });
    } else if (status === 'recusado') {
      await moveDealStage({
        deal,
        targetStage: findStage('inv-perdido'),
        actorUid: adminUid,
        lostReason: rejectionReason || 'Cadastro recusado na análise',
      });
    }
  } catch {
    // Non-blocking CRM automation
  }
}

/**
 * Automatic hook when an Admin confirms a quota reservation.
 * 1st confirmed participation -> "Investidor ativo"; 2nd+ -> tag "recorrente" + "Recorrente".
 */
export async function syncConfirmedHoldingInCrm(params: {
  userId: string;
  cycleId: string;
  quotas: number;
  amountUsd: number;
  adminUid: string;
}): Promise<void> {
  const { userId, cycleId, quotas, amountUsd, adminUid } = params;
  if (!adminUid) return;

  try {
    await ensureDefaultPipelines();
    let contactSnap = await getDocs(query(collection(db, 'contacts'), where('userId', '==', userId)));
    if (contactSnap.empty) {
      await syncSystemRecordsToCrm(adminUid);
      contactSnap = await getDocs(query(collection(db, 'contacts'), where('userId', '==', userId)));
    }
    const contactDoc = contactSnap.docs[0];
    if (!contactDoc) return;

    const contactId = contactDoc.id;
    const contactData = contactDoc.data() as Contact;

    const holdingsSnap = await getDocs(
      query(collection(db, 'holdings'), where('userId', '==', userId))
    );
    const totalHoldings = holdingsSnap.size;
    const isRecurrent = totalHoldings >= 2;

    if (isRecurrent && !(contactData.tags || []).includes('recorrente')) {
      await updateContact(contactId, {
        tags: Array.from(new Set([...(contactData.tags || []), 'recorrente'])),
        types: Array.from(new Set([...(contactData.types || []), 'investidor'])),
      });
    }

    const dealsSnap = await getDocs(
      query(
        collection(db, 'deals'),
        where('contactId', '==', contactId),
        where('pipelineId', '==', DEFAULT_INVESTOR_PIPELINE_ID)
      )
    );

    const targetStage = findStage(isRecurrent ? 'inv-recorrente' : 'inv-ativo');
    const totalInvested = holdingsSnap.docs.reduce(
      (acc, d) => acc + ((d.data() as Holding).amountUsd || 0),
      0
    );

    if (dealsSnap.empty) {
      await createDeal({
        pipelineId: DEFAULT_INVESTOR_PIPELINE_ID,
        stageId: targetStage.id,
        contactId,
        title: `Investidor · ${contactData.name}`,
        valueUsd: totalInvested || amountUsd,
        expectedDate: new Date().toISOString().slice(0, 10),
        ownerId: adminUid,
        status: 'ganho',
      });
    } else {
      const firstDealDoc = dealsSnap.docs[0];
      const deal = { id: firstDealDoc.id, ...(firstDealDoc.data() as Omit<Deal, 'id'>) };
      await updateDoc(doc(db, 'deals', deal.id!), {
        valueUsd: totalInvested || amountUsd,
      });
      await moveDealStage({
        deal,
        targetStage,
        actorUid: adminUid,
      });
    }

    await addContactInteraction(contactId, {
      type: 'nota',
      date: new Date().toISOString().slice(0, 10),
      summary: `Reserva confirmada no ciclo ${cycleId}: ${quotas} cotas (US$ ${amountUsd.toFixed(2)}). ${
        isRecurrent ? 'Marcado como investidor recorrente.' : 'Primeira participação ativa.'
      }`,
      createdBy: adminUid,
    });
  } catch {
    // Non-blocking CRM automation
  }
}

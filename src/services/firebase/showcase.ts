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
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { DEFAULT_PUBLIC_STATS, FARM_CONFIG } from '@/src/data/farmConfig';
import { es } from '@/src/i18n/es';
import { pt } from '@/src/i18n/pt';
import type {
  Cycle,
  PublicStats,
  PublicUpdate,
  Sale,
  SiteShowcaseContent,
  Tank,
  VisitBooking,
} from '@/src/types';
import { recordAuditLog } from './audit';
import { db, storage } from './config';
import { handleFirestoreError, OperationType } from './errors';

const SITE_CONTENT_COL = 'siteContent';
const PUBLIC_DOC_ID = 'public';
const PUBLIC_UPDATES_COL = 'publicUpdates';
const PUBLIC_STATS_COL = 'publicStats';

export const DEFAULT_SITE_CONTENT: SiteShowcaseContent = {
  heroEyebrowPt: pt.home.heroEyebrow,
  heroEyebrowEs: es.home.heroEyebrow,
  heroTitlePt: pt.home.heroTitle,
  heroTitleEs: es.home.heroTitle,
  heroSubtitlePt: pt.home.heroSubtitle,
  heroSubtitleEs: es.home.heroSubtitle,
  heroImageUrl: FARM_CONFIG.images.hero,
  springImageUrl: FARM_CONFIG.images.spring,
  aeratorsImageUrl: FARM_CONFIG.images.aerators,
  farmStoryTitlePt: pt.farm.storyTitle,
  farmStoryTitleEs: es.farm.storyTitle,
  farmStoryBodyPt: pt.farm.storyParagraphs.join('\n\n'),
  farmStoryBodyEs: es.farm.storyParagraphs.join('\n\n'),
  commitments: pt.home.commitments.map((c, idx) => ({
    titlePt: c.title,
    titleEs: es.home.commitments[idx]?.title || c.title,
    descriptionPt: c.description,
    descriptionEs: es.home.commitments[idx]?.description || c.description,
  })),
  faqItems: pt.faq.items.map((item, idx) => ({
    questionPt: item.question,
    questionEs: es.faq.items[idx]?.question || item.question,
    answerPt: item.answer,
    answerEs: es.faq.items[idx]?.answer || item.answer,
  })),
  legalDisclaimerPt: pt.footer.legalDisclaimer,
  legalDisclaimerEs: es.footer.legalDisclaimer,
  instagramUrl: FARM_CONFIG.contact.instagram,
  youtubeUrl: FARM_CONFIG.contact.youtube,
  whatsappNumber: FARM_CONFIG.contact.whatsappNumber,
  whatsappDisplay: FARM_CONFIG.contact.whatsappDisplay,
  mapLat: FARM_CONFIG.coordinates.lat,
  mapLng: FARM_CONFIG.coordinates.lng,
  mapZoom: FARM_CONFIG.coordinates.zoom,
};

export async function getSiteContent(): Promise<SiteShowcaseContent> {
  try {
    const snap = await getDoc(doc(db, SITE_CONTENT_COL, PUBLIC_DOC_ID));
    if (!snap.exists()) return DEFAULT_SITE_CONTENT;
    const data = snap.data() as Partial<SiteShowcaseContent>;
    return {
      ...DEFAULT_SITE_CONTENT,
      ...data,
      commitments:
        Array.isArray(data.commitments) && data.commitments.length > 0
          ? data.commitments
          : DEFAULT_SITE_CONTENT.commitments,
      faqItems:
        Array.isArray(data.faqItems) && data.faqItems.length > 0
          ? data.faqItems
          : DEFAULT_SITE_CONTENT.faqItems,
    };
  } catch {
    return DEFAULT_SITE_CONTENT;
  }
}

export async function saveSiteContent(
  input: Omit<SiteShowcaseContent, 'updatedAt'>
): Promise<void> {
  const path = `${SITE_CONTENT_COL}/${PUBLIC_DOC_ID}`;
  try {
    const prevSnap = await getDoc(doc(db, SITE_CONTENT_COL, PUBLIC_DOC_ID));
    const payload = {
      ...input,
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, SITE_CONTENT_COL, PUBLIC_DOC_ID), payload);
    await recordAuditLog({
      action: prevSnap.exists() ? 'update' : 'create',
      entity: 'siteContent',
      entityId: PUBLIC_DOC_ID,
      before: prevSnap.exists() ? (prevSnap.data() as Record<string, unknown>) : null,
      after: payload,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function uploadShowcaseMedia(
  folder: 'hero' | 'spring' | 'aerators' | 'updates',
  file: File
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `showcase/${folder}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}

export async function listPublicUpdates(): Promise<PublicUpdate[]> {
  try {
    const q = query(collection(db, PUBLIC_UPDATES_COL), orderBy('date', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PublicUpdate, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function createPublicUpdate(
  input: Omit<PublicUpdate, 'id' | 'createdAt'>
): Promise<string> {
  try {
    const payload = {
      date: input.date.trim().slice(0, 20),
      titlePt: input.titlePt.trim().slice(0, 200),
      titleEs: input.titleEs.trim().slice(0, 200),
      bodyPt: input.bodyPt.trim().slice(0, 2500),
      bodyEs: input.bodyEs.trim().slice(0, 2500),
      type: input.type,
      media: input.media.slice(0, 10),
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
    };
    const created = await addDoc(collection(db, PUBLIC_UPDATES_COL), payload);
    await recordAuditLog({
      action: 'create',
      entity: 'publicUpdate',
      entityId: created.id,
      before: null,
      after: payload,
    });
    return created.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, PUBLIC_UPDATES_COL);
  }
}

export async function deletePublicUpdate(updateId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, PUBLIC_UPDATES_COL, updateId));
    await recordAuditLog({
      action: 'delete',
      entity: 'publicUpdate',
      entityId: updateId,
      before: null,
      after: null,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${PUBLIC_UPDATES_COL}/${updateId}`);
  }
}

export async function savePublicStatsWithToggles(input: PublicStats): Promise<void> {
  const path = `${PUBLIC_STATS_COL}/farm`;
  try {
    const payload: Record<string, unknown> = {
      hectares: Math.max(0, Number(input.hectares) || 15),
      activeTanks: Math.max(0, Number(input.activeTanks) || 0),
      kgProduced: Math.max(0, Number(input.kgProduced) || 0),
      visitsCompleted: Math.max(0, Number(input.visitsCompleted) || 0),
      concludedCycles: Math.max(0, Number(input.concludedCycles) || 0),
      hiddenMetrics: input.hiddenMetrics || {},
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, PUBLIC_STATS_COL, 'farm'), payload, { merge: true });
    await recordAuditLog({
      action: 'update',
      entity: 'publicStats',
      entityId: 'farm',
      before: null,
      after: payload,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncPublicStatsCache(): Promise<void> {
  try {
    const [statsSnap, publicTanksSnap, cyclesSnap, salesSnap, visitsSnap] = await Promise.all([
      getDoc(doc(db, PUBLIC_STATS_COL, 'farm')),
      getDocs(query(collection(db, 'tanks'), where('visibility', '==', 'publica'))),
      getDocs(collection(db, 'cycles')),
      getDocs(collection(db, 'sales')),
      getDocs(collection(db, 'visits')),
    ]);

    const current = statsSnap.exists()
      ? (statsSnap.data() as PublicStats)
      : DEFAULT_PUBLIC_STATS;

    const activePublicTanks = publicTanksSnap.docs
      .map((d) => d.data() as Tank)
      .filter((t) => t.status === 'ativo').length;

    const concludedCycles = cyclesSnap.docs
      .map((d) => d.data() as Cycle)
      .filter((c) => c.status === 'pago').length;

    const kgSoldInCycles = salesSnap.docs
      .map((d) => d.data() as Sale)
      .reduce((acc, s) => acc + (Number(s.kg) || 0), 0);

    const completedVisits = visitsSnap.docs
      .map((d) => d.data() as VisitBooking)
      .filter((v) => v.status === 'realizada').length;

    await setDoc(
      doc(db, PUBLIC_STATS_COL, 'farm'),
      {
        hectares: current.hectares || 15,
        activeTanks: activePublicTanks || current.activeTanks || 0,
        kgProduced: Math.max(kgSoldInCycles, current.kgProduced || 0),
        visitsCompleted: Math.max(completedVisits, 126 + completedVisits),
        concludedCycles,
        hiddenMetrics: current.hiddenMetrics || {},
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Only admin calls this reliably after admin actions; ignore gracefully otherwise.
  }
}

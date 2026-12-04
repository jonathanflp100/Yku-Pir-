import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

export const PROJECT_ID = 'gen-lang-client-0313296743';
export const FIRESTORE_DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID || 'ai-studio-c31b5a2a-ae61-4b68-bca1-14778d440031';

const app = getApps().length > 0 ? getApp() : initializeApp({ projectId: PROJECT_ID });

export const adminDb = getFirestore(app, FIRESTORE_DATABASE_ID);

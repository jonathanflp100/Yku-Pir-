import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

export const FIRESTORE_DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || '(default)';

const app = getApps().length > 0 ? getApp() : initializeApp();

export const adminDb = getFirestore(app, FIRESTORE_DATABASE_ID);

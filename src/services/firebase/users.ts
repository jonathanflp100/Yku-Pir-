import { deleteApp, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import firebaseConfig from '@/firebase-applet-config.json';
import type { DocumentType, Language, UserProfile, UserRole, UserStatus } from '@/src/types';
import { recordAuditLog } from './audit';
import { db, storage, auth } from './config';
import { syncApprovedUserInCrm } from './crmSync';
import { handleFirestoreError, OperationType } from './errors';

const USERS_COLLECTION = 'users';

function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export interface CreateUserProfileInput {
  uid: string;
  email: string;
  fullName: string;
  documentType: DocumentType;
  documentNumber: string;
  country: string;
  city: string;
  whatsapp: string;
  payoutDetails: string;
  photoURL?: string;
  preferredLang?: Language;
}

export interface UpdateUserProfileInput {
  fullName: string;
  documentType: DocumentType;
  documentNumber: string;
  country: string;
  city: string;
  whatsapp: string;
  payoutDetails: string;
  photoURL?: string;
  preferredLang?: Language;
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `${USERS_COLLECTION}/${uid}`;
  try {
    const snap = await getDoc(doc(db, USERS_COLLECTION, uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `${USERS_COLLECTION}/${uid}`;
  return onSnapshot(
    doc(db, USERS_COLLECTION, uid),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
      } else {
        onData(snapshot.data() as UserProfile);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export async function createUserProfile(input: CreateUserProfileInput): Promise<void> {
  const path = `${USERS_COLLECTION}/${input.uid}`;
  try {
    const payload: Record<string, unknown> = {
      uid: clampText(input.uid, 128),
      email: clampText(input.email, 254),
      fullName: clampText(input.fullName, 120),
      documentType: input.documentType,
      documentNumber: clampText(input.documentNumber, 40),
      country: clampText(input.country, 80),
      city: clampText(input.city, 100),
      whatsapp: clampText(input.whatsapp, 30),
      payoutDetails: clampText(input.payoutDetails, 400),
      role: 'investor',
      status: 'em_analise',
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (input.photoURL && input.photoURL.trim().length > 0) {
      payload.photoURL = clampText(input.photoURL, 1000);
    }
    if (input.preferredLang) {
      payload.preferredLang = input.preferredLang;
    }

    await setDoc(doc(db, USERS_COLLECTION, input.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  input: UpdateUserProfileInput
): Promise<void> {
  const path = `${USERS_COLLECTION}/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      fullName: clampText(input.fullName, 120),
      documentType: input.documentType,
      documentNumber: clampText(input.documentNumber, 40),
      country: clampText(input.country, 80),
      city: clampText(input.city, 100),
      whatsapp: clampText(input.whatsapp, 30),
      payoutDetails: clampText(input.payoutDetails, 400),
      updatedAt: serverTimestamp(),
    };

    if (input.photoURL !== undefined) {
      payload.photoURL = clampText(input.photoURL, 1000);
    }
    if (input.preferredLang) {
      payload.preferredLang = input.preferredLang;
    }

    await updateDoc(doc(db, USERS_COLLECTION, uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function uploadUserAvatar(uid: string, file: File): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `avatars/${uid}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}

export async function listUsersForAdmin(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, USERS_COLLECTION), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, USERS_COLLECTION);
  }
}

export async function updateUserStatusByAdmin(
  uid: string,
  status: UserStatus,
  rejectionReason?: string
): Promise<void> {
  const path = `${USERS_COLLECTION}/${uid}`;
  try {
    const prevSnap = await getDoc(doc(db, USERS_COLLECTION, uid));
    const prevStatus = prevSnap.exists() ? (prevSnap.data() as UserProfile).status : null;

    const payload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (status === 'recusado' && rejectionReason) {
      payload.rejectionReason = clampText(rejectionReason, 500);
    } else if (status === 'aprovado') {
      payload.rejectionReason = '';
    }
    await updateDoc(doc(db, USERS_COLLECTION, uid), payload);
    const adminUid = auth.currentUser?.uid;
    if (adminUid) {
      await syncApprovedUserInCrm(uid, status, adminUid, rejectionReason);
    }
    await recordAuditLog({
      action: 'update',
      entity: 'user',
      entityId: uid,
      before: prevStatus ? { status: prevStatus } : null,
      after: { status, rejectionReason: rejectionReason || '' },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserRoleAndActiveByAdmin(
  uid: string,
  patch: { role?: UserRole; active?: boolean }
): Promise<void> {
  const path = `${USERS_COLLECTION}/${uid}`;
  try {
    const prevSnap = await getDoc(doc(db, USERS_COLLECTION, uid));
    const prevData = prevSnap.exists() ? (prevSnap.data() as UserProfile) : null;
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.role !== undefined) updatePayload.role = patch.role;
    if (patch.active !== undefined) updatePayload.active = patch.active;

    await updateDoc(doc(db, USERS_COLLECTION, uid), updatePayload);
    await recordAuditLog({
      action: 'update',
      entity: 'user',
      entityId: uid,
      before: prevData
        ? { role: prevData.role, active: prevData.active !== false }
        : null,
      after: {
        role: patch.role ?? prevData?.role,
        active: patch.active ?? (prevData?.active !== false),
      },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createStaffUserAccount(input: {
  email: string;
  password: string;
  fullName: string;
  whatsapp: string;
  documentType: DocumentType;
  documentNumber: string;
  country: string;
  city: string;
  role: 'admin' | 'operador';
}): Promise<string> {
  const secApp = initializeApp(firebaseConfig, `staff-creator-${Date.now()}`);
  try {
    const secAuth = getAuth(secApp);
    const cred = await createUserWithEmailAndPassword(
      secAuth,
      input.email.trim(),
      input.password
    );
    const newUid = cred.user.uid;
    await signOut(secAuth);

    const profilePayload = {
      uid: newUid,
      email: clampText(input.email, 254),
      fullName: clampText(input.fullName, 120),
      documentType: input.documentType,
      documentNumber: clampText(input.documentNumber, 40),
      country: clampText(input.country, 80),
      city: clampText(input.city, 100),
      whatsapp: clampText(input.whatsapp, 30),
      payoutDetails: '',
      role: input.role,
      status: 'aprovado',
      active: true,
      preferredLang: 'pt',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, USERS_COLLECTION, newUid), profilePayload);
    await recordAuditLog({
      action: 'create',
      entity: 'user',
      entityId: newUid,
      before: null,
      after: {
        email: profilePayload.email,
        fullName: profilePayload.fullName,
        role: profilePayload.role,
        status: profilePayload.status,
        active: true,
      },
    });
    return newUid;
  } finally {
    await deleteApp(secApp).catch(() => undefined);
  }
}

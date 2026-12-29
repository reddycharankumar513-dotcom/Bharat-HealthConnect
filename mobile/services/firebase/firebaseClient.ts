import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, Auth, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { initializeFirestore, getFirestore, Firestore } from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra || {}) as Record<string, string>;

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || extra.firebaseAuthDomain || '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || extra.firebaseProjectId || '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || extra.firebaseStorageBucket || '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '',
};

const RAW_DB_ID = (
  process.env.EXPO_PUBLIC_FIREBASE_DATABASE_ID ||
  extra.firebaseDatabaseId ||
  ''
).trim();

export const NAMED_FIRESTORE_DB_ID =
  !RAW_DB_ID || RAW_DB_ID === 'default' || RAW_DB_ID === '(default)' ? '(default)' : RAW_DB_ID;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;

export function isMobileFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

export function getMobileFirebaseApp(): FirebaseApp | null {
  if (!isMobileFirebaseConfigured()) return null;
  if (appInstance) {
    const appProj = String((appInstance.options as any)?.projectId || '').trim();
    if (appProj === String(firebaseConfig.projectId || '').trim()) {
      return appInstance;
    }
    appInstance = null;
    authInstance = null;
    dbInstance = null;
    storageInstance = null;
  }
  const existing = getApps().find(
    (c) => String((c.options as any)?.projectId || '').trim() === String(firebaseConfig.projectId || '').trim()
  );
  appInstance = existing || initializeApp(firebaseConfig, getApps().length > 0 ? `bhc-mobile-${firebaseConfig.projectId}` : undefined);
  return appInstance;
}

export function getMobileAuth(): Auth | null {
  const app = getMobileFirebaseApp();
  if (!app) return null;
  if (!authInstance) {
    authInstance = getAuth(app);
  }
  return authInstance;
}

export function getMobileFirestore(): Firestore | null {
  const app = getMobileFirebaseApp();
  if (!app) return null;
  if (!dbInstance) {
    const isDefault = NAMED_FIRESTORE_DB_ID === '(default)';
    try {
      dbInstance = isDefault ? initializeFirestore(app, {}) : initializeFirestore(app, {}, NAMED_FIRESTORE_DB_ID);
    } catch {
      dbInstance = isDefault ? getFirestore(app) : getFirestore(app, NAMED_FIRESTORE_DB_ID);
    }
  }
  return dbInstance;
}

export function getMobileStorage(): FirebaseStorage | null {
  const app = getMobileFirebaseApp();
  if (!app) return null;
  if (!storageInstance) {
    storageInstance = getStorage(app);
  }
  return storageInstance;
}

export async function signInMobileWithFirebaseEmail(email: string, password: string): Promise<string | null> {
  const auth = getMobileAuth();
  if (!auth) return null;
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user.getIdToken();
}

export async function sendMobileFirebasePasswordReset(email: string): Promise<boolean> {
  const auth = getMobileAuth();
  if (!auth) return false;
  await sendPasswordResetEmail(auth, email);
  return true;
}

export async function signOutMobileFirebase(): Promise<void> {
  const auth = getMobileAuth();
  if (auth) {
    await signOut(auth).catch(() => {});
  }
}

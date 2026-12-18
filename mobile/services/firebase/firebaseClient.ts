import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, Auth, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { initializeFirestore, getFirestore, Firestore } from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra || {}) as Record<string, string>;

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'gen-lang-client-0992758110.firebaseapp.com',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || extra.firebaseProjectId || 'gen-lang-client-0992758110',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || 'gen-lang-client-0992758110.firebasestorage.app',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '',
};

export const NAMED_FIRESTORE_DB_ID =
  process.env.EXPO_PUBLIC_FIREBASE_DATABASE_ID ||
  extra.firebaseDatabaseId ||
  'ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb';

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;

export function isMobileFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

export function getMobileFirebaseApp(): FirebaseApp | null {
  if (!isMobileFirebaseConfigured()) return null;
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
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
    try {
      dbInstance = initializeFirestore(app, {}, NAMED_FIRESTORE_DB_ID);
    } catch {
      dbInstance = getFirestore(app, NAMED_FIRESTORE_DB_ID);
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

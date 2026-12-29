import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail as fbSendPasswordReset,
  sendEmailVerification as fbSendEmailVerification,
  signOut as fbSignOut,
  connectAuthEmulator,
} from 'firebase/auth';
import { getFirestore, Firestore, doc, onSnapshot, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage, FirebaseStorage, connectStorageEmulator } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';

/**
 * Unified Client-Side Firebase SDK Integration:
 *  - Firebase Authentication (Email/Password, Google Sign-In, Email Verification, Password Reset)
 *  - Cloud Firestore + Real-time onSnapshot listeners
 *  - Private Firebase Cloud Storage
 *  - Firebase App Check (when VITE_FIREBASE_APP_CHECK_SITE_KEY is configured)
 *  - Local Firebase Emulator Suite wiring (when VITE_FIREBASE_USE_EMULATOR === 'true')
 */

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const RAW_DB_ID = (import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID as string | undefined)?.trim();
const FIRESTORE_DATABASE_ID = !RAW_DB_ID || RAW_DB_ID === 'default' ? '(default)' : RAW_DB_ID;

let app: FirebaseApp | null = null;
let firestore: Firestore | null = null;
let auth: Auth | null = null;
let storage: FirebaseStorage | null = null;
let emulatorsConnected = false;

export function isClientFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

export function getFirebaseClientApp(): FirebaseApp | null {
  if (!isClientFirebaseConfigured()) return null;
  if (app) return app;
  try {
    const existing = getApps().find(
      (candidate) => String(candidate.options?.projectId || '').trim() === String(firebaseConfig.projectId || '').trim()
    );
    app = existing || initializeApp(firebaseConfig, getApps().length > 0 ? `bhc-web-${firebaseConfig.projectId}` : undefined);
    const appCheckKey = import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY as string | undefined;
    if (appCheckKey && typeof window !== 'undefined') {
      try {
        initializeAppCheck(app, {
          provider: new ReCaptchaV3Provider(appCheckKey),
          isTokenAutoRefreshEnabled: true,
        });
      } catch {
        // Avoid duplicate App Check initialization in HMR
      }
    }
    return app;
  } catch {
    return null;
  }
}

export function getClientFirestore(): Firestore | null {
  const fbApp = getFirebaseClientApp();
  if (!fbApp) return null;
  if (!firestore) {
    firestore =
      FIRESTORE_DATABASE_ID && FIRESTORE_DATABASE_ID !== '(default)'
        ? getFirestore(fbApp, FIRESTORE_DATABASE_ID)
        : getFirestore(fbApp);
    if (import.meta.env.VITE_FIREBASE_USE_EMULATOR === 'true' && !emulatorsConnected) {
      connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
    }
  }
  return firestore;
}

export function getClientAuth(): Auth | null {
  const fbApp = getFirebaseClientApp();
  if (!fbApp) return null;
  if (!auth) {
    auth = getAuth(fbApp);
    if (import.meta.env.VITE_FIREBASE_USE_EMULATOR === 'true' && !emulatorsConnected) {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    }
  }
  return auth;
}

export function getClientStorage(): FirebaseStorage | null {
  const fbApp = getFirebaseClientApp();
  if (!fbApp) return null;
  if (!storage) {
    storage = getStorage(fbApp);
    if (import.meta.env.VITE_FIREBASE_USE_EMULATOR === 'true' && !emulatorsConnected) {
      connectStorageEmulator(storage, '127.0.0.1', 9199);
      emulatorsConnected = true;
    }
  }
  return storage;
}

export async function signInWithFirebaseGoogle(): Promise<{ idToken: string } | null> {
  const fbAuth = getClientAuth();
  if (!fbAuth) return null;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(fbAuth, provider);
  const idToken = await cred.user.getIdToken();
  return { idToken };
}

export async function signInWithFirebaseEmail(email: string, password: string): Promise<string | null> {
  const fbAuth = getClientAuth();
  if (!fbAuth) return null;
  const cred = await signInWithEmailAndPassword(fbAuth, email, password);
  return cred.user.getIdToken();
}

export async function registerWithFirebaseEmail(email: string, password: string): Promise<string | null> {
  const fbAuth = getClientAuth();
  if (!fbAuth) return null;
  const cred = await createUserWithEmailAndPassword(fbAuth, email, password);
  await fbSendEmailVerification(cred.user);
  return cred.user.getIdToken();
}

export async function triggerFirebasePasswordReset(email: string): Promise<boolean> {
  const fbAuth = getClientAuth();
  if (!fbAuth) return false;
  await fbSendPasswordReset(fbAuth, email);
  return true;
}

export async function signOutFirebaseClient(): Promise<void> {
  const fbAuth = getClientAuth();
  if (fbAuth) await fbSignOut(fbAuth);
}

export function subscribeEmergencyRequestFirestore(
  requestId: string,
  onData: (data: Record<string, any>) => void
): () => void {
  const db = getClientFirestore();
  if (!db || !requestId) return () => {};
  return onSnapshot(
    doc(db, 'emergencyRequests', requestId),
    (snapshot) => {
      if (snapshot.exists()) {
        onData(snapshot.data());
      }
    },
    () => {
      // Quietly rely on SSE fallback
    }
  );
}

import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from 'firebase/auth';
import { initializeFirestore, getFirestore, Firestore } from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';
import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra || {}) as Record<string, string>;

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || extra.firebaseApiKey || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || extra.firebaseAuthDomain || '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || extra.firebaseProjectId || '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || extra.firebaseStorageBucket || '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || extra.firebaseAppId || '',
};

const GOOGLE_WEB_CLIENT_ID = (
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  extra.googleWebClientId ||
  ''
).trim();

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
let googleConfigured = false;

export function isMobileFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

export function isGoogleSignInConfigured(): boolean {
  return Boolean(isMobileFirebaseConfigured() && GOOGLE_WEB_CLIENT_ID);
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

export async function signInMobileWithGoogle(): Promise<string> {
  const auth = getMobileAuth();
  if (!auth) {
    throw new Error('Firebase web configuration (EXPO_PUBLIC_FIREBASE_API_KEY / PROJECT_ID) is not configured.');
  }
  if (!GOOGLE_WEB_CLIENT_ID) {
    throw new Error('Google Sign-In requires EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID from Firebase Android/Web OAuth settings.');
  }

  if (!googleConfigured) {
    GoogleSignin.configure({
      webClientId: GOOGLE_WEB_CLIENT_ID,
      offlineAccess: false,
      scopes: ['profile', 'email'],
    });
    googleConfigured = true;
  }

  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    const idToken = response?.data?.idToken;
    if (!idToken) {
      throw new Error('Google Sign-In did not return an ID token. Verify Android SHA-1 and Web Client ID in Firebase Console.');
    }
    const credential = GoogleAuthProvider.credential(idToken);
    const firebaseCred = await signInWithCredential(auth, credential);
    return await firebaseCred.user.getIdToken(true);
  } catch (err: any) {
    if (isErrorWithCode(err)) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED) {
        throw new Error('Google Sign-In was cancelled.');
      }
      if (err.code === statusCodes.IN_PROGRESS) {
        throw new Error('Google Sign-In is already in progress.');
      }
      if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Google Play Services is unavailable or needs updating on this Android device.');
      }
    }
    throw new Error(err?.message || 'Google Sign-In failed.');
  }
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
  await GoogleSignin.signOut().catch(() => {});
}

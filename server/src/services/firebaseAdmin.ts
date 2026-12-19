import type { App } from 'firebase-admin/app';
import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { Messaging } from 'firebase-admin/messaging';
import type { Storage } from 'firebase-admin/storage';
import { getEnvConfig } from '../config/env.js';

/**
 * Singleton Firebase Admin SDK initializer for Vercel Serverless & Express APIs.
 * Supports:
 *  - Split Vercel environment variables: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY (newline-normalized)
 *  - Named Firestore Database ID via FIREBASE_DATABASE_ID (e.g. ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb)
 *  - Or JSON credentials: FIREBASE_SERVICE_ACCOUNT_JSON
 *  - Or Local Firebase Emulator Suite: FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST
 *
 * Uses lazy `require(...)` inside try/catch so serverless cold starts never crash if a sub-SDK is unused or misconfigured.
 */

let firebaseApp: App | null = null;
let firestoreDb: Firestore | null = null;
let authInstance: Auth | null = null;
let storageInstance: Storage | null = null;
let messagingInstance: Messaging | null = null;
let initError: string | null = null;
let initAttempted = false;

export function normalizePrivateKey(raw?: string): string | undefined {
  if (!raw) return undefined;
  let cleaned = raw.trim();
  if ((cleaned.startsWith('"') && cleaned.endsWith('"')) || (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
    cleaned = cleaned.slice(1, -1);
  }
  return cleaned.replace(/\\n/g, '\n');
}

export function isFirebaseAdminConfigured(): boolean {
  return Boolean(
    process.env.FIRESTORE_EMULATOR_HOST?.trim() ||
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() ||
      (process.env.FIREBASE_PROJECT_ID?.trim() &&
        process.env.FIREBASE_CLIENT_EMAIL?.trim() &&
        process.env.FIREBASE_PRIVATE_KEY?.trim())
  );
}

export function ensureFirebaseAdminApp(): App | null {
  if (firebaseApp) return firebaseApp;
  if (initAttempted) return null;
  initAttempted = true;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { cert, getApps, initializeApp } = require('firebase-admin/app') as typeof import('firebase-admin/app');

    if (getApps().length > 0) {
      firebaseApp = getApps()[0];
      return firebaseApp;
    }

    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
    const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);
    const storageBucket = process.env.FIREBASE_STORAGE_BUCKET?.trim();
    const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();

    if (serviceAccountRaw) {
      const parsed = JSON.parse(serviceAccountRaw);
      if (parsed.private_key) {
        parsed.private_key = normalizePrivateKey(parsed.private_key);
      }
      firebaseApp = initializeApp({
        credential: cert(parsed),
        projectId: parsed.project_id || projectId,
        ...(storageBucket ? { storageBucket } : {}),
      });
    } else if (projectId && clientEmail && privateKey) {
      firebaseApp = initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
        projectId,
        ...(storageBucket ? { storageBucket } : {}),
      });
    } else if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      firebaseApp = initializeApp({
        projectId: projectId || 'bharat-healthconnect-local',
        ...(storageBucket ? { storageBucket } : {}),
      });
    } else {
      initError =
        'Firebase credentials not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY (or FIRESTORE_EMULATOR_HOST locally).';
      return null;
    }

    return firebaseApp;
  } catch (err: any) {
    initError = err?.message || 'Failed to initialize Firebase Admin SDK.';
    console.error('[FirebaseAdmin] Initialization failed:', initError);
    return null;
  }
}

export function getFirestoreDatabaseId(): string {
  return process.env.FIREBASE_DATABASE_ID?.trim() || getEnvConfig().FIREBASE_DATABASE_ID || '(default)';
}

export function getFirestoreDb(): Firestore | null {
  const app = ensureFirebaseAdminApp();
  if (!app) return null;
  if (!firestoreDb) {
    const dbId = getFirestoreDatabaseId();
    const settings = {
      ignoreUndefinedProperties: true,
      ...(process.env.FIRESTORE_EMULATOR_HOST ? {} : { preferRest: true }),
    };
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { getFirestore, initializeFirestore } = require('firebase-admin/firestore') as typeof import('firebase-admin/firestore');
      try {
        firestoreDb =
          dbId && dbId !== '(default)'
            ? initializeFirestore(app, settings, dbId)
            : initializeFirestore(app, settings);
      } catch {
        firestoreDb = dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore(app);
      }
    } catch (err: any) {
      initError = err?.message || 'Failed to load Firebase Firestore client.';
      console.error('[FirebaseAdmin] Firestore load failed:', initError);
      return null;
    }
  }
  return firestoreDb;
}

export function getFirebaseAuth(): Auth | null {
  const app = ensureFirebaseAdminApp();
  if (!app) return null;
  if (!authInstance) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { getAuth } = require('firebase-admin/auth') as typeof import('firebase-admin/auth');
      authInstance = getAuth(app);
    } catch (err: any) {
      initError = `Auth load failed: ${err?.message || 'Unknown Firebase Auth error'}`;
      console.error('[FirebaseAdmin] Auth load failed:', err?.message);
      return null;
    }
  }
  return authInstance;
}

export function getFirebaseStorage(): Storage | null {
  const app = ensureFirebaseAdminApp();
  if (!app || !process.env.FIREBASE_STORAGE_BUCKET?.trim()) return null;
  if (!storageInstance) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { getStorage } = require('firebase-admin/storage') as typeof import('firebase-admin/storage');
      storageInstance = getStorage(app);
    } catch (err: any) {
      console.error('[FirebaseAdmin] Storage load failed:', err?.message);
      return null;
    }
  }
  return storageInstance;
}

export function getFirebaseMessaging(): Messaging | null {
  const app = ensureFirebaseAdminApp();
  if (!app) return null;
  if (!messagingInstance) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { getMessaging } = require('firebase-admin/messaging') as typeof import('firebase-admin/messaging');
      messagingInstance = getMessaging(app);
    } catch (err: any) {
      console.error('[FirebaseAdmin] Messaging load failed:', err?.message);
      return null;
    }
  }
  return messagingInstance;
}

export function getFirebaseDiagnostics() {
  const app = ensureFirebaseAdminApp();
  const isEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
  const authReady = app ? Boolean(getFirebaseAuth()) : false;
  return {
    provider: 'FIREBASE_FIRESTORE',
    configured: Boolean(app),
    authReady,
    mode: isEmulator ? 'FIREBASE_EMULATOR_SUITE' : app ? 'CLOUD_FIRESTORE_LIVE' : 'MEMORY_DEV_FALLBACK',
    projectId: process.env.FIREBASE_PROJECT_ID || (isEmulator ? 'bharat-healthconnect-local' : null),
    databaseId: getFirestoreDatabaseId(),
    storageBucketConfigured: Boolean(process.env.FIREBASE_STORAGE_BUCKET?.trim()),
    initError,
  };
}

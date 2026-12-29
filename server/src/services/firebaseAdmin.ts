import type { App } from 'firebase-admin/app';
import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { Messaging } from 'firebase-admin/messaging';
import type { Storage } from 'firebase-admin/storage';
import { getEnvConfig } from '../config/env.js';

/**
 * Singleton Firebase Admin SDK initializer for Vercel Serverless & Express APIs.
 *
 * Security & Reliability Guarantees:
 *  - Normalizes default database ID to "(default)" unless an explicit custom database ID is provided.
 *  - Validates credential JSON, client_email project domain, storageBucket, authDomain & existing Apps against FIREBASE_PROJECT_ID.
 *  - Rejects conflicting old/new Firebase credentials cleanly without silent cross-project contamination.
 *  - Fails fast on permanent configuration errors while permitting bounded cooldown recovery on transient failures.
 *  - Distinguishes SDK initialization from live bounded Firestore connectivity checks.
 *  - Sanitizes all error strings so private keys, service-account emails, or tokens are never exposed in logs/APIs.
 *  - Binds Firestore, Auth, Storage, and Messaging to the exact same verified Firebase App instance.
 */

const DEFAULT_DB_ID = '(default)';
const TRANSIENT_COOLDOWN_MS = 5000;
const CONNECTIVITY_CACHE_TTL_MS = 15000;
const MAX_TRANSIENT_RETRIES = 3;

let firebaseApp: App | null = null;
let verifiedProjectId: string | null = null;
let verifiedDatabaseId: string = DEFAULT_DB_ID;
let firestoreDb: Firestore | null = null;
let authInstance: Auth | null = null;
let storageInstance: Storage | null = null;
let messagingInstance: Messaging | null = null;

let initError: string | null = null;
let permanentConfigError: string | null = null;
let lastTransientFailureAt = 0;
let transientAttempts = 0;

let cachedConnectivity: {
  connected: boolean;
  latencyMs: number | null;
  checkedAt: string;
  checkedAtMs: number;
  error: string | null;
} | null = null;

export function sanitizeFirebaseError(raw: unknown): string {
  const text = typeof raw === 'string' ? raw : (raw as any)?.message || String(raw || 'Unknown Firebase error');
  return text
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
    .replace(/"private_key"\s*:\s*"[^"]*"/gi, '"private_key":"[REDACTED]"')
    .replace(/"client_email"\s*:\s*"[^"]*"/gi, '"client_email":"[REDACTED]"')
    .replace(/[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.iam\.gserviceaccount\.com/gi, '[REDACTED_SA_EMAIL]')
    .replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, 'Bearer [REDACTED]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_API_KEY]')
    .slice(0, 320);
}

export function normalizePrivateKey(raw?: string): string | undefined {
  if (!raw) return undefined;
  let cleaned = raw.trim();
  if ((cleaned.startsWith('"') && cleaned.endsWith('"')) || (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
    cleaned = cleaned.slice(1, -1);
  }
  return cleaned.replace(/\\n/g, '\n');
}

export function normalizeDatabaseId(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed === 'default' || trimmed === DEFAULT_DB_ID) {
    return DEFAULT_DB_ID;
  }
  return trimmed;
}

export function getFirestoreDatabaseId(): string {
  const raw = process.env.FIREBASE_DATABASE_ID ?? getEnvConfig().FIREBASE_DATABASE_ID;
  return normalizeDatabaseId(raw);
}

export function isProductionRuntime(): boolean {
  return process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
}

function extractProjectFromServiceAccountEmail(email?: string): string | null {
  if (!email) return null;
  const m = email.trim().match(/@([a-z0-9-]+)\.iam\.gserviceaccount\.com$/i);
  return m ? m[1] : null;
}

function extractProjectFromBucket(bucket?: string): string | null {
  if (!bucket) return null;
  const b = bucket.trim().replace(/^gs:\/\//i, '');
  const m = b.match(/^([a-z0-9-]+)\.(firebasestorage\.app|appspot\.com)$/i);
  return m ? m[1] : null;
}

function extractProjectFromAuthDomain(authDomain?: string): string | null {
  if (!authDomain) return null;
  const m = authDomain.trim().match(/^([a-z0-9-]+)\.firebaseapp\.com$/i);
  return m ? m[1] : null;
}

export interface ValidatedFirebaseCredentials {
  mode: 'service_account_json' | 'split_env' | 'emulator';
  projectId: string;
  databaseId: string;
  storageBucket?: string;
  parsedJson?: Record<string, any>;
  clientEmail?: string;
  privateKey?: string;
}

export function validateFirebaseCredentialsConfig():
  | { ok: true; config: ValidatedFirebaseCredentials }
  | { ok: false; error: string; permanent: boolean } {
  const isEmulator = Boolean(
    process.env.FIRESTORE_EMULATOR_HOST?.trim() || process.env.FIREBASE_AUTH_EMULATOR_HOST?.trim()
  );
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);
  const storageBucket = process.env.FIREBASE_STORAGE_BUCKET?.trim();
  const authDomain = process.env.FIREBASE_AUTH_DOMAIN?.trim();
  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  const databaseId = getFirestoreDatabaseId();

  // Detect conflicting legacy database ID left over alongside a different project
  if (
    envProjectId &&
    envProjectId !== 'gen-lang-client-0992758110' &&
    databaseId.startsWith('ai-studio-')
  ) {
    return {
      ok: false,
      permanent: true,
      error: `FIREBASE_CONFIG_CONFLICT: Legacy Firestore database ID cannot be paired with target project "${envProjectId}".`,
    };
  }

  if (serviceAccountRaw) {
    let parsed: any;
    try {
      parsed = JSON.parse(serviceAccountRaw);
    } catch {
      return {
        ok: false,
        permanent: true,
        error: 'FIREBASE_CONFIG_INVALID: FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.',
      };
    }

    if (parsed.private_key) {
      parsed.private_key = normalizePrivateKey(parsed.private_key);
    }

    const jsonProject = String(parsed.project_id || '').trim();
    const jsonEmail = String(parsed.client_email || '').trim();
    const jsonKey = String(parsed.private_key || '').trim();

    if (!jsonProject || !jsonEmail || !jsonKey) {
      return {
        ok: false,
        permanent: true,
        error: 'FIREBASE_CONFIG_INVALID: FIREBASE_SERVICE_ACCOUNT_JSON must contain project_id, client_email, and private_key.',
      };
    }

    if (envProjectId && jsonProject !== envProjectId) {
      return {
        ok: false,
        permanent: true,
        error: `FIREBASE_CONFIG_MISMATCH: FIREBASE_SERVICE_ACCOUNT_JSON project_id "${jsonProject}" does not match FIREBASE_PROJECT_ID "${envProjectId}".`,
      };
    }

    if (clientEmail && clientEmail !== jsonEmail) {
      return {
        ok: false,
        permanent: true,
        error: 'FIREBASE_CONFIG_CONFLICT: FIREBASE_CLIENT_EMAIL conflicts with FIREBASE_SERVICE_ACCOUNT_JSON.',
      };
    }

    const bucketProject = extractProjectFromBucket(storageBucket);
    if (bucketProject && bucketProject !== jsonProject) {
      return {
        ok: false,
        permanent: true,
        error: `FIREBASE_CONFIG_CONFLICT: FIREBASE_STORAGE_BUCKET project "${bucketProject}" does not match credential project "${jsonProject}".`,
      };
    }

    const authDomainProject = extractProjectFromAuthDomain(authDomain);
    if (authDomainProject && authDomainProject !== jsonProject) {
      return {
        ok: false,
        permanent: true,
        error: `FIREBASE_CONFIG_CONFLICT: FIREBASE_AUTH_DOMAIN project "${authDomainProject}" does not match credential project "${jsonProject}".`,
      };
    }

    return {
      ok: true,
      config: {
        mode: 'service_account_json',
        projectId: jsonProject,
        databaseId,
        storageBucket,
        parsedJson: parsed,
      },
    };
  }

  if (envProjectId || clientEmail || privateKey) {
    if (!envProjectId || !clientEmail || !privateKey) {
      if (isEmulator) {
        return {
          ok: true,
          config: {
            mode: 'emulator',
            projectId: envProjectId || 'bharat-healthconnect-local',
            databaseId,
            storageBucket,
          },
        };
      }
      return {
        ok: false,
        permanent: true,
        error: 'FIREBASE_CONFIG_INCOMPLETE: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY must all be set together.',
      };
    }

    if (!privateKey.includes('BEGIN') || !privateKey.includes('PRIVATE KEY')) {
      return {
        ok: false,
        permanent: true,
        error: 'FIREBASE_CONFIG_INVALID: FIREBASE_PRIVATE_KEY does not appear to be a valid PEM private key.',
      };
    }

    const emailProject = extractProjectFromServiceAccountEmail(clientEmail);
    if (emailProject && emailProject !== envProjectId) {
      return {
        ok: false,
        permanent: true,
        error: `FIREBASE_CONFIG_MISMATCH: Service account email belongs to project "${emailProject}", expected "${envProjectId}".`,
      };
    }

    const bucketProject = extractProjectFromBucket(storageBucket);
    if (bucketProject && bucketProject !== envProjectId) {
      return {
        ok: false,
        permanent: true,
        error: `FIREBASE_CONFIG_CONFLICT: FIREBASE_STORAGE_BUCKET project "${bucketProject}" does not match FIREBASE_PROJECT_ID "${envProjectId}".`,
      };
    }

    const authDomainProject = extractProjectFromAuthDomain(authDomain);
    if (authDomainProject && authDomainProject !== envProjectId) {
      return {
        ok: false,
        permanent: true,
        error: `FIREBASE_CONFIG_CONFLICT: FIREBASE_AUTH_DOMAIN project "${authDomainProject}" does not match FIREBASE_PROJECT_ID "${envProjectId}".`,
      };
    }

    return {
      ok: true,
      config: {
        mode: 'split_env',
        projectId: envProjectId,
        databaseId,
        storageBucket,
        clientEmail,
        privateKey,
      },
    };
  }

  if (isEmulator) {
    return {
      ok: true,
      config: {
        mode: 'emulator',
        projectId: envProjectId || 'bharat-healthconnect-local',
        databaseId,
        storageBucket,
      },
    };
  }

  return {
    ok: false,
    permanent: !isProductionRuntime() ? true : true,
    error:
      'FIREBASE_NOT_CONFIGURED: Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY (or FIRESTORE_EMULATOR_HOST locally).',
  };
}

export function isFirebaseAdminConfigured(): boolean {
  return validateFirebaseCredentialsConfig().ok;
}

function resetSubInstances(): void {
  firestoreDb = null;
  authInstance = null;
  storageInstance = null;
  messagingInstance = null;
  cachedConnectivity = null;
}

export function resetFirebaseAdminForTests(): void {
  firebaseApp = null;
  verifiedProjectId = null;
  verifiedDatabaseId = DEFAULT_DB_ID;
  initError = null;
  permanentConfigError = null;
  lastTransientFailureAt = 0;
  transientAttempts = 0;
  resetSubInstances();
}

function isPermanentInitError(err: any): boolean {
  const msg = String(err?.message || '');
  return (
    msg.startsWith('FIREBASE_CONFIG_') ||
    msg.startsWith('FIREBASE_NOT_CONFIGURED') ||
    /invalid PEM|Failed to parse private key|Unable to parse/i.test(msg)
  );
}

export function ensureFirebaseAdminApp(): App | null {
  const validation = validateFirebaseCredentialsConfig();
  if (!validation.ok) {
    initError = validation.error;
    permanentConfigError = validation.permanent ? validation.error : null;
    if (firebaseApp && verifiedProjectId) {
      // Configuration became invalid/conflicting after boot; refuse stale reuse
      firebaseApp = null;
      verifiedProjectId = null;
      resetSubInstances();
    }
    return null;
  }

  const { config } = validation;

  // If already initialized, verify projectId & databaseId still match expected config
  if (firebaseApp) {
    const appProj = String((firebaseApp.options as any)?.projectId || '').trim();
    if (appProj === config.projectId && verifiedDatabaseId === config.databaseId) {
      return firebaseApp;
    }
    firebaseApp = null;
    verifiedProjectId = null;
    resetSubInstances();
  }

  // Fail fast for permanent errors unless config changed
  if (permanentConfigError && !validation.ok) {
    return null;
  }

  // Bounded cooldown recovery for transient errors
  if (lastTransientFailureAt > 0) {
    if (transientAttempts >= MAX_TRANSIENT_RETRIES) {
      return null;
    }
    if (Date.now() - lastTransientFailureAt < TRANSIENT_COOLDOWN_MS) {
      return null;
    }
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { cert, deleteApp, getApps, initializeApp } = require('firebase-admin/app') as typeof import('firebase-admin/app');

    const existingApps = getApps();
    if (existingApps.length > 0) {
      const matching = existingApps.find(
        (candidate) => String((candidate.options as any)?.projectId || '').trim() === config.projectId
      );
      if (matching) {
        firebaseApp = matching;
        verifiedProjectId = config.projectId;
        verifiedDatabaseId = config.databaseId;
        initError = null;
        permanentConfigError = null;
        transientAttempts = 0;
        lastTransientFailureAt = 0;
        return firebaseApp;
      }

      // Existing Firebase app belongs to a different project — reject silent reuse and replace cleanly
      const mismatchedProj = String((existingApps[0].options as any)?.projectId || 'unknown');
      if (typeof deleteApp === 'function') {
        deleteApp(existingApps[0]).catch(() => {});
      }
      initError = `FIREBASE_APP_MISMATCH: Replaced stale Firebase app initialized for "${mismatchedProj}" instead of "${config.projectId}".`;
    }

    const appName = `bhc-${config.projectId}-${Date.now()}`;
    if (config.mode === 'service_account_json' && config.parsedJson) {
      firebaseApp = initializeApp(
        {
          credential: cert(config.parsedJson),
          projectId: config.projectId,
          ...(config.storageBucket ? { storageBucket: config.storageBucket } : {}),
        },
        existingApps.length > 0 ? appName : undefined
      );
    } else if (config.mode === 'split_env' && config.clientEmail && config.privateKey) {
      firebaseApp = initializeApp(
        {
          credential: cert({
            projectId: config.projectId,
            clientEmail: config.clientEmail,
            privateKey: config.privateKey,
          }),
          projectId: config.projectId,
          ...(config.storageBucket ? { storageBucket: config.storageBucket } : {}),
        },
        existingApps.length > 0 ? appName : undefined
      );
    } else {
      firebaseApp = initializeApp(
        {
          projectId: config.projectId,
          ...(config.storageBucket ? { storageBucket: config.storageBucket } : {}),
        },
        existingApps.length > 0 ? appName : undefined
      );
    }

    verifiedProjectId = config.projectId;
    verifiedDatabaseId = config.databaseId;
    initError = null;
    permanentConfigError = null;
    transientAttempts = 0;
    lastTransientFailureAt = 0;
    return firebaseApp;
  } catch (err: any) {
    const cleanMsg = sanitizeFirebaseError(err);
    initError = cleanMsg;
    if (isPermanentInitError(err)) {
      permanentConfigError = cleanMsg;
    } else {
      lastTransientFailureAt = Date.now();
      transientAttempts++;
    }
    console.error('[FirebaseAdmin] Initialization failed:', cleanMsg);
    return null;
  }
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
          dbId && dbId !== DEFAULT_DB_ID
            ? initializeFirestore(app, settings, dbId)
            : initializeFirestore(app, settings);
      } catch {
        firestoreDb = dbId && dbId !== DEFAULT_DB_ID ? getFirestore(app, dbId) : getFirestore(app);
      }
    } catch (err: any) {
      initError = sanitizeFirebaseError(err);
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
      initError = `Auth load failed: ${sanitizeFirebaseError(err)}`;
      console.error('[FirebaseAdmin] Auth load failed:', initError);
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
      console.error('[FirebaseAdmin] Storage load failed:', sanitizeFirebaseError(err));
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
      console.error('[FirebaseAdmin] Messaging load failed:', sanitizeFirebaseError(err));
      return null;
    }
  }
  return messagingInstance;
}

/**
 * Bounded Firestore connectivity check (cached for 15s to protect free-tier quota).
 * Distinguishes SDK initialization from live database reachability.
 */
export async function checkFirestoreConnectivity(opts: {
  timeoutMs?: number;
  force?: boolean;
} = {}): Promise<{
  connected: boolean;
  latencyMs: number | null;
  checkedAt: string;
  error: string | null;
}> {
  if (!opts.force && cachedConnectivity && Date.now() - cachedConnectivity.checkedAtMs < CONNECTIVITY_CACHE_TTL_MS) {
    return {
      connected: cachedConnectivity.connected,
      latencyMs: cachedConnectivity.latencyMs,
      checkedAt: cachedConnectivity.checkedAt,
      error: cachedConnectivity.error,
    };
  }

  const started = Date.now();
  const fsDb = getFirestoreDb();
  if (!fsDb) {
    const res = {
      connected: false,
      latencyMs: null,
      checkedAt: new Date().toISOString(),
      checkedAtMs: Date.now(),
      error: initError || 'Firestore client is not initialized.',
    };
    cachedConnectivity = res;
    return res;
  }

  const timeoutMs = Math.min(8000, Math.max(1000, opts.timeoutMs ?? 4000));
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    await Promise.race([
      fsDb.collection('medicalCategories').limit(1).get(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`FIRESTORE_CONNECTIVITY_TIMEOUT (${timeoutMs}ms)`)), timeoutMs);
      }),
    ]);
    if (timer) clearTimeout(timer);
    const res = {
      connected: true,
      latencyMs: Date.now() - started,
      checkedAt: new Date().toISOString(),
      checkedAtMs: Date.now(),
      error: null,
    };
    cachedConnectivity = res;
    return res;
  } catch (err: any) {
    if (timer) clearTimeout(timer);
    const res = {
      connected: false,
      latencyMs: Date.now() - started,
      checkedAt: new Date().toISOString(),
      checkedAtMs: Date.now(),
      error: sanitizeFirebaseError(err),
    };
    cachedConnectivity = res;
    return res;
  }
}

export function getFirebaseDiagnostics() {
  const validation = validateFirebaseCredentialsConfig();
  const app = validation.ok ? ensureFirebaseAdminApp() : null;
  const isEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
  const authReady = app ? Boolean(getFirebaseAuth()) : false;
  const messagingReady = app ? Boolean(getFirebaseMessaging()) : false;
  const prod = isProductionRuntime();

  let mode: string;
  if (isEmulator && app) {
    mode = 'FIREBASE_EMULATOR_SUITE';
  } else if (app && cachedConnectivity?.connected === true) {
    mode = 'CLOUD_FIRESTORE_LIVE';
  } else if (app && cachedConnectivity?.connected === false) {
    mode = 'CLOUD_FIRESTORE_UNREACHABLE';
  } else if (app) {
    mode = 'CLOUD_FIRESTORE_SDK_INITIALIZED';
  } else if (prod) {
    mode = 'PRODUCTION_UNCONFIGURED_BLOCKED';
  } else {
    mode = 'MEMORY_DEV_FALLBACK';
  }

  return {
    provider: 'FIREBASE_FIRESTORE',
    sdkInitialized: Boolean(app),
    configured: Boolean(app),
    firestoreConnected: cachedConnectivity?.connected ?? null,
    connectivityLatencyMs: cachedConnectivity?.latencyMs ?? null,
    connectivityCheckedAt: cachedConnectivity?.checkedAt ?? null,
    authReady,
    messagingReady,
    mode,
    projectId: verifiedProjectId || process.env.FIREBASE_PROJECT_ID?.trim() || (isEmulator ? 'bharat-healthconnect-local' : null),
    databaseId: getFirestoreDatabaseId(),
    storageBucketConfigured: Boolean(process.env.FIREBASE_STORAGE_BUCKET?.trim()),
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET?.trim() || null,
    initError: initError || (!validation.ok ? validation.error : cachedConnectivity?.error || null),
    productionMemoryFallbackAllowed: !prod,
  };
}

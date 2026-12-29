import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkFirestoreConnectivity,
  ensureFirebaseAdminApp,
  getFirebaseAuth,
  getFirebaseDiagnostics,
  getFirebaseMessaging,
  getFirebaseStorage,
  getFirestoreDatabaseId,
  getFirestoreDb,
  normalizeDatabaseId,
  resetFirebaseAdminForTests,
  sanitizeFirebaseError,
  validateFirebaseCredentialsConfig,
} from '../services/firebaseAdmin.js';
import { db } from '../db.js';

const FIREBASE_ENV_KEYS = [
  'FIREBASE_PROJECT_ID',
  'FIREBASE_CLIENT_EMAIL',
  'FIREBASE_PRIVATE_KEY',
  'FIREBASE_SERVICE_ACCOUNT_JSON',
  'FIREBASE_DATABASE_ID',
  'FIREBASE_STORAGE_BUCKET',
  'FIREBASE_AUTH_DOMAIN',
  'FIRESTORE_EMULATOR_HOST',
  'FIREBASE_AUTH_EMULATOR_HOST',
  'VERCEL',
  'NODE_ENV',
];

function snapshotEnv(): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const k of FIREBASE_ENV_KEYS) out[k] = process.env[k];
  return out;
}

function restoreEnv(snap: Record<string, string | undefined>) {
  for (const k of FIREBASE_ENV_KEYS) {
    if (snap[k] === undefined) delete process.env[k];
    else process.env[k] = snap[k];
  }
  resetFirebaseAdminForTests();
}

test('Phase 4 Firebase Admin Configuration & Safety Regressions', async (t) => {
  const original = snapshotEnv();
  t.after(() => restoreEnv(original));

  await t.test('1. Normalizes empty and "default" database ID to "(default)" while preserving custom named DBs', () => {
    assert.equal(normalizeDatabaseId(undefined), '(default)');
    assert.equal(normalizeDatabaseId(''), '(default)');
    assert.equal(normalizeDatabaseId('default'), '(default)');
    assert.equal(normalizeDatabaseId('(default)'), '(default)');
    assert.equal(normalizeDatabaseId('custom-db-id'), 'custom-db-id');

    process.env.FIREBASE_DATABASE_ID = 'default';
    assert.equal(getFirestoreDatabaseId(), '(default)');
  });

  await t.test('2. Validates FIREBASE_SERVICE_ACCOUNT_JSON against FIREBASE_PROJECT_ID and rejects mismatches', () => {
    restoreEnv(original);
    process.env.FIREBASE_PROJECT_ID = 'healthconnect-8d343';
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      project_id: 'gen-lang-client-0992758110',
      client_email: 'sa@gen-lang-client-0992758110.iam.gserviceaccount.com',
      private_key: '-----BEGIN PRIVATE KEY-----\nFAKE\n-----END PRIVATE KEY-----\n',
    });

    const v = validateFirebaseCredentialsConfig();
    assert.equal(v.ok, false);
    if (!v.ok) {
      assert.equal(v.permanent, true);
      assert.match(v.error, /FIREBASE_CONFIG_MISMATCH/);
    }
    assert.equal(ensureFirebaseAdminApp(), null);
  });

  await t.test('3. Rejects conflicting bucket, authDomain, clientEmail, or legacy ai-studio database ID', () => {
    restoreEnv(original);
    process.env.FIREBASE_PROJECT_ID = 'healthconnect-8d343';
    process.env.FIREBASE_CLIENT_EMAIL = 'firebase@healthconnect-8d343.iam.gserviceaccount.com';
    process.env.FIREBASE_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\nFAKE\n-----END PRIVATE KEY-----\n';
    process.env.FIREBASE_STORAGE_BUCKET = 'gen-lang-client-0992758110.firebasestorage.app';

    const bucketMismatch = validateFirebaseCredentialsConfig();
    assert.equal(bucketMismatch.ok, false);
    if (!bucketMismatch.ok) assert.match(bucketMismatch.error, /FIREBASE_STORAGE_BUCKET/);

    delete process.env.FIREBASE_STORAGE_BUCKET;
    process.env.FIREBASE_AUTH_DOMAIN = 'gen-lang-client-0992758110.firebaseapp.com';
    const domainMismatch = validateFirebaseCredentialsConfig();
    assert.equal(domainMismatch.ok, false);
    if (!domainMismatch.ok) assert.match(domainMismatch.error, /FIREBASE_AUTH_DOMAIN/);

    delete process.env.FIREBASE_AUTH_DOMAIN;
    process.env.FIREBASE_DATABASE_ID = 'ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb';
    const legacyDbConflict = validateFirebaseCredentialsConfig();
    assert.equal(legacyDbConflict.ok, false);
    if (!legacyDbConflict.ok) assert.match(legacyDbConflict.error, /Legacy Firestore database ID/);
  });

  await t.test('4. Rejects service account email belonging to old project when targeting healthconnect-8d343', () => {
    restoreEnv(original);
    process.env.FIREBASE_PROJECT_ID = 'healthconnect-8d343';
    process.env.FIREBASE_CLIENT_EMAIL = 'firebase@gen-lang-client-0992758110.iam.gserviceaccount.com';
    process.env.FIREBASE_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\nFAKE\n-----END PRIVATE KEY-----\n';

    const v = validateFirebaseCredentialsConfig();
    assert.equal(v.ok, false);
    if (!v.ok) assert.match(v.error, /FIREBASE_CONFIG_MISMATCH/);
  });

  await t.test('5. Allows recovery when config transitions from invalid to valid emulator setup (no sticky initAttempted)', () => {
    restoreEnv(original);
    delete process.env.FIRESTORE_EMULATOR_HOST;
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

    // Step 1: invalid config returns null
    assert.equal(ensureFirebaseAdminApp(), null);

    // Step 2: provide valid emulator configuration -> succeeds cleanly
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
    process.env.FIREBASE_PROJECT_ID = 'healthconnect-8d343';
    process.env.FIREBASE_STORAGE_BUCKET = 'healthconnect-8d343.firebasestorage.app';
    process.env.FIREBASE_DATABASE_ID = '(default)';

    const app = ensureFirebaseAdminApp();
    assert.ok(app, 'Expected Firebase App to initialize cleanly after env recovery');
    assert.equal(getFirestoreDatabaseId(), '(default)');
  });

  await t.test('6. Binds Firestore, Auth, Storage, and Messaging to the same verified App and verifies project match', () => {
    restoreEnv(original);
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
    process.env.FIREBASE_PROJECT_ID = 'healthconnect-8d343';
    process.env.FIREBASE_STORAGE_BUCKET = 'healthconnect-8d343.firebasestorage.app';
    process.env.FIREBASE_DATABASE_ID = '(default)';

    const app = ensureFirebaseAdminApp();
    const fsDb = getFirestoreDb();
    const auth = getFirebaseAuth();
    const storage = getFirebaseStorage();
    const messaging = getFirebaseMessaging();

    assert.ok(app);
    assert.ok(fsDb);
    assert.ok(auth);
    assert.ok(storage);
    assert.ok(messaging);
    assert.equal((fsDb as any)._settings?.projectId || (app as any).options?.projectId, 'healthconnect-8d343');
    assert.equal((auth as any).app, app);
    assert.equal((storage as any).app, app);
    assert.equal((messaging as any).app, app);

    // Switching FIREBASE_PROJECT_ID refuses silent reuse of the previous App instance
    process.env.FIREBASE_PROJECT_ID = 'other-project-99999';
    process.env.FIREBASE_STORAGE_BUCKET = 'other-project-99999.firebasestorage.app';
    const nextApp = ensureFirebaseAdminApp();
    assert.ok(nextApp);
    assert.equal(String((nextApp.options as any).projectId), 'other-project-99999');
  });

  await t.test('7. Sanitizes private keys, service-account emails, and API tokens from errors & diagnostics', () => {
    const dirty =
      'Error with -----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgk\n-----END PRIVATE KEY----- and firebase@healthconnect-8d343.iam.gserviceaccount.com Bearer abc.def.ghi AIzaSyTestKey123456789012345';
    const clean = sanitizeFirebaseError(dirty);
    assert.ok(!clean.includes('MIIEvQIBADANBgk'));
    assert.ok(!clean.includes('iam.gserviceaccount.com'));
    assert.ok(!clean.includes('abc.def.ghi'));
    assert.ok(!clean.includes('AIzaSyTestKey'));
    assert.ok(clean.includes('[REDACTED_PRIVATE_KEY]'));
    assert.ok(clean.includes('[REDACTED_SA_EMAIL]'));
  });

  await t.test('8. Disables unsafe production memory fallback when Firebase fails in production mode', async () => {
    restoreEnv(original);
    process.env.NODE_ENV = 'production';
    process.env.FIREBASE_PROJECT_ID = 'healthconnect-8d343';
    process.env.FIREBASE_CLIENT_EMAIL = 'firebase@healthconnect-8d343.iam.gserviceaccount.com';
    process.env.FIREBASE_PRIVATE_KEY = 'NOT_A_VALID_PEM_KEY';
    delete process.env.FIRESTORE_EMULATOR_HOST;

    const diag = getFirebaseDiagnostics();
    assert.equal(diag.sdkInitialized, false);
    assert.equal(diag.mode, 'PRODUCTION_UNCONFIGURED_BLOCKED');
    assert.equal(diag.productionMemoryFallbackAllowed, false);

    await assert.rejects(
      () => db.user.findMany({ take: 1 }),
      /FIREBASE_NOT_CONFIGURED|FIREBASE_CONFIG_INVALID/
    );
  });

  await t.test('9. Distinguishes SDK initialization from bounded Firestore connectivity check', async () => {
    restoreEnv(original);
    delete process.env.FIRESTORE_EMULATOR_HOST;
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;

    const conn = await checkFirestoreConnectivity({ timeoutMs: 1000, force: true });
    assert.equal(conn.connected, false);
    assert.ok(conn.error);
  });

  await t.test('10. Serverless SSE endpoints end cleanly in snapshot mode (preventing Vercel /index 300s timeout)', async () => {
    restoreEnv(original);
    process.env.NODE_ENV = 'test';
    delete process.env.FIRESTORE_EMULATOR_HOST;
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

    const mod = await import('../index.js');
    const app = (mod as any).default || mod;
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const port = (server.address() as any).port;
    try {
      const [sseMon, sseSos, healthRes, readyRes] = await Promise.all([
        fetch(`http://127.0.0.1:${port}/api/v1/monitoring/stream?snapshot=1`),
        fetch(`http://127.0.0.1:${port}/api/emergency/stream?snapshot=1`),
        fetch(`http://127.0.0.1:${port}/api/health`),
        fetch(`http://127.0.0.1:${port}/api/health/ready`),
      ]);
      assert.equal(sseMon.status, 200);
      assert.match(await sseMon.text(), /event: CONNECTED/);
      assert.equal(sseSos.status, 200);
      assert.match(await sseSos.text(), /event: CONNECTED/);
      assert.equal(healthRes.status, 200);
      const hj: any = await healthRes.json();
      assert.equal(hj.databaseProvider, 'FIREBASE_FIRESTORE');
      assert.ok('sdkInitialized' in hj.firebase);
      assert.ok([200, 503].includes(readyRes.status));
    } finally {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  await t.test('11. Phase 2 security & route regressions: unshadowed /beds/*, JWT guard, SOS token gate, payment/billing RBAC', async () => {
    restoreEnv(original);
    process.env.NODE_ENV = 'test';
    delete process.env.VERCEL;
    delete process.env.JWT_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    delete process.env.FIRESTORE_EMULATOR_HOST;
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

    const { getJwtSecret } = await import('../config/env.js');
    const devSecret = getJwtSecret();
    assert.ok(devSecret.length >= 64);
    assert.notEqual(devSecret, 'bharat_healthconnect_secure_jwt_token_secret_2026_innovation');

    process.env.NODE_ENV = 'production';
    assert.throws(() => getJwtSecret(), /JWT_SECRET environment variable/);
    process.env.NODE_ENV = 'test';

    const { ensureFirestoreSeeded } = await import('../seedFirestore.js');
    await ensureFirestoreSeeded();

    const mod = await import('../index.js');
    const app = (mod as any).default || mod;
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const port = (server.address() as any).port;
    const base = `http://127.0.0.1:${port}`;
    try {
      const [admLogin, patLogin] = await Promise.all([
        fetch(`${base}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: 'admin@bharathealth.in', password: 'Demo@1234' }),
        }),
        fetch(`${base}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: 'patient@bharathealth.in', password: 'Demo@1234' }),
        }),
      ]);
      assert.equal(admLogin.status, 200);
      assert.equal(patLogin.status, 200);
      const admTok = ((await admLogin.json()) as any).token;
      const patTok = ((await patLogin.json()) as any).token;

      const [admRes, icuRes, txUnauth, autoBillPat, webhookNoSecret] = await Promise.all([
        fetch(`${base}/api/beds/admissions?status=ADMITTED`, { headers: { Authorization: `Bearer ${admTok}` } }),
        fetch(`${base}/api/beds/icu-dashboard`, { headers: { Authorization: `Bearer ${admTok}` } }),
        fetch(`${base}/api/pharmacy/transactions`),
        fetch(`${base}/api/billing/auto-generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patTok}` },
          body: JSON.stringify({ source: 'APPOINTMENT', sourceId: 'x', patientId: 'y' }),
        }),
        fetch(`${base}/api/payments/webhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'payment.captured' }),
        }),
      ]);

      assert.equal(admRes.status, 200);
      assert.equal(icuRes.status, 200);
      assert.equal(txUnauth.status, 401);
      assert.equal(autoBillPat.status, 403);
      assert.equal(webhookNoSecret.status, 503);

      const sosCreate = await fetch(`${base}/api/emergency/sos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callerName: 'Phase 2 Security Test',
          callerPhone: '+91 90000 22222',
          emergencyType: 'CARDIAC',
          lat: 17.42,
          lng: 78.41,
          idempotencyKey: `p2-sec-${Date.now()}`,
        }),
      });
      assert.equal(sosCreate.status, 201);
      const sosJson: any = await sosCreate.json();
      const sosRef = sosJson.request.sosRef;
      const sosToken = sosJson.request.trackingToken;
      assert.ok(sosRef && sosToken);

      const trackNoTok = await fetch(`${base}/api/emergency/track/${sosRef}`);
      assert.equal(trackNoTok.status, 401);

      const trackWithTok = await fetch(`${base}/api/emergency/track/${sosRef}`, {
        headers: { 'X-SOS-Token': sosToken },
      });
      assert.equal(trackWithTok.status, 200);
    } finally {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

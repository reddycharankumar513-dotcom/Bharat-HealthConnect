import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { getFirebaseAuth, getFirebaseDiagnostics, getFirebaseStorage, getFirestoreDb } from '../services/firebaseAdmin.js';
import { getGlobalDbMetrics } from '../db.js';

/**
 * Bharat HealthConnect – Firebase Migration Verification & Bounded Backup Utility
 *
 * Uses Firestore aggregation (.count()) when checking collection inventory so verification
 * consumes minimal Firestore read quota. Never logs or writes private keys or secrets.
 */
async function main() {
  const args = new Set(process.argv.slice(2));
  const doBackup = args.has('--backup');
  const diag = getFirebaseDiagnostics();

  console.log('=== Firebase Migration Status ===');
  console.log(JSON.stringify({
    projectId: diag.projectId,
    databaseId: diag.databaseId,
    mode: diag.mode,
    configured: diag.configured,
    storageBucketConfigured: diag.storageBucketConfigured,
    initError: diag.initError,
  }, null, 2));

  const fsDb = getFirestoreDb();
  if (!fsDb) {
    console.error('Firestore is not initialized. Check FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, and FIREBASE_DATABASE_ID.');
    process.exit(1);
  }

  const collections = await fsDb.listCollections();
  const counts: Record<string, number> = {};
  for (let i = 0; i < collections.length; i += 12) {
    const slice = collections.slice(i, i + 12);
    await Promise.all(
      slice.map(async (col) => {
        try {
          const snap = await col.count().get();
          counts[col.id] = snap.data().count;
        } catch {
          counts[col.id] = -1;
        }
      })
    );
  }

  const totalDocs = Object.values(counts).reduce((acc, n) => acc + (n > 0 ? n : 0), 0);
  console.log(`Firestore Collections (${collections.length}): total ~${totalDocs} documents`);
  for (const [name, count] of Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`  - ${name}: ${count}`);
  }

  // Check Firebase Auth readiness (non-destructive)
  const auth = getFirebaseAuth();
  if (auth) {
    try {
      const list = await auth.listUsers(5);
      console.log(`Firebase Auth: READY (sample users returned: ${list.users.length})`);
    } catch (err: any) {
      console.log(`Firebase Auth: NOT_READY (${err?.code || err?.message || 'unknown'})`);
    }
  } else {
    console.log('Firebase Auth: NOT_INITIALIZED');
  }

  // Check Cloud Storage bucket existence (non-destructive)
  const storage = getFirebaseStorage();
  if (storage) {
    try {
      const [exists] = await storage.bucket().exists();
      console.log(`Firebase Storage (${storage.bucket().name}): ${exists ? 'EXISTS' : 'BUCKET_NOT_FOUND'}`);
    } catch (err: any) {
      console.log(`Firebase Storage: CHECK_FAILED (${err?.message || 'unknown'})`);
    }
  } else {
    console.log('Firebase Storage: NOT_CONFIGURED');
  }

  if (doBackup) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outDir = path.resolve(process.cwd(), 'backups', `firestore-${diag.projectId || 'local'}-${stamp}`);
    fs.mkdirSync(outDir, { recursive: true });
    for (const col of collections) {
      const docs: Record<string, any>[] = [];
      let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | undefined;
      while (true) {
        let q = col.orderBy('__name__').limit(250);
        if (lastDoc) q = q.startAfter(lastDoc);
        const snap = await q.get();
        if (snap.empty) break;
        for (const d of snap.docs) {
          const data = d.data();
          // Strip sensitive password hashes during backup export
          if (data && typeof data === 'object' && 'passwordHash' in data) {
            delete data.passwordHash;
          }
          docs.push({ id: d.id, ...data });
        }
        if (snap.docs.length < 250) break;
        lastDoc = snap.docs[snap.docs.length - 1];
      }
      fs.writeFileSync(path.join(outDir, `${col.id}.json`), JSON.stringify(docs, null, 2));
    }
    fs.writeFileSync(path.join(outDir, '_manifest.json'), JSON.stringify({
      projectId: diag.projectId,
      databaseId: diag.databaseId,
      exportedAt: new Date().toISOString(),
      collections: counts,
    }, null, 2));
    console.log(`Backup written to: ${outDir}`);
  }

  console.log('DB Metrics:', JSON.stringify(getGlobalDbMetrics()));
}

main().catch((err) => {
  console.error('Migration check failed:', err?.message || err);
  process.exit(1);
});

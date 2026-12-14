import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { getFirestoreDb } from '../services/firebaseAdmin.js';
import { FIRESTORE_SCHEMA_META } from '../firestoreSchemaMeta.js';

/**
 * Legacy PostgreSQL JSON Backup -> Cloud Firestore Migration Tool
 *
 * Usage:
 *   npx tsx src/scripts/migratePgToFirestore.ts <path-to-exported-pg-dump.json>
 *
 * Expected JSON format:
 *   {
 *     "users": [ { "id": "...", ... } ],
 *     "hospitals": [ { "id": "...", ... } ],
 *     ...
 *   }
 */
async function main() {
  const inputFile = process.argv[2];
  if (!inputFile) {
    console.log('Usage: npx tsx src/scripts/migratePgToFirestore.ts <backup.json>');
    process.exit(0);
  }

  const resolved = path.resolve(process.cwd(), inputFile);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Backup file not found: ${resolved}`);
  }

  const firestore = getFirestoreDb();
  if (!firestore) {
    throw new Error('Firebase Admin SDK is not configured. Set FIREBASE_* env vars or FIRESTORE_EMULATOR_HOST.');
  }

  const payload = JSON.parse(fs.readFileSync(resolved, 'utf-8')) as Record<string, any[]>;
  const knownCollections = new Set(Object.values(FIRESTORE_SCHEMA_META).map((m) => m.collection));

  let totalMigrated = 0;
  for (const [collectionName, rows] of Object.entries(payload)) {
    if (!Array.isArray(rows) || rows.length === 0) continue;
    const targetCollection = knownCollections.has(collectionName)
      ? collectionName
      : FIRESTORE_SCHEMA_META[collectionName]?.collection || collectionName;

    const batchSize = 400;
    for (let i = 0; i < rows.length; i += batchSize) {
      const chunk = rows.slice(i, i + batchSize);
      const batch = firestore.batch();
      for (const row of chunk) {
        const docId = String(row.id || row.uid || row.code || crypto.randomUUID());
        const ref = firestore.collection(targetCollection).doc(docId);
        batch.set(ref, { ...row, id: docId }, { merge: true });
        totalMigrated++;
      }
      await batch.commit();
    }
    console.log(`Migrated ${rows.length} records -> ${targetCollection}`);
  }

  console.log(`Migration completed cleanly. Total documents written: ${totalMigrated}`);
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});

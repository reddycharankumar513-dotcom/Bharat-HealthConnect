import * as SQLite from 'expo-sqlite';
import { OfflineModelPack, OfflineSyncItem } from '@/types';

const DB_NAME = 'bharat_healthconnect_offline.db';
let dbHandle: SQLite.SQLiteDatabase | null = null;

// In-memory fallback for headless Jest tests when native SQLite isn't linked
const memSyncQueue = new Map<string, OfflineSyncItem>();
const memCachedRecords = new Map<string, { dataJson: string; expiresAt: string; consentGranted: boolean }>();
const memModelPacks = new Map<string, OfflineModelPack>();

async function getDb(): Promise<SQLite.SQLiteDatabase | null> {
  if (dbHandle) return dbHandle;
  try {
    dbHandle = await SQLite.openDatabaseAsync(DB_NAME);
    await dbHandle.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS offline_queue (
        id TEXT PRIMARY KEY NOT NULL,
        idempotencyKey TEXT UNIQUE NOT NULL,
        method TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        payloadJson TEXT NOT NULL,
        category TEXT NOT NULL,
        status TEXT NOT NULL,
        attempts INTEGER DEFAULT 0,
        lastError TEXT,
        createdAt TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cached_records (
        cacheKey TEXT PRIMARY KEY NOT NULL,
        dataJson TEXT NOT NULL,
        expiresAt TEXT NOT NULL,
        consentGranted INTEGER NOT NULL DEFAULT 0,
        updatedAt TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS downloaded_models (
        id TEXT PRIMARY KEY NOT NULL,
        installState TEXT NOT NULL,
        progressPct REAL NOT NULL DEFAULT 0,
        localUri TEXT,
        version TEXT NOT NULL,
        sha256 TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `);
    return dbHandle;
  } catch {
    return null;
  }
}

export const BUNDLED_WHO_ICMR_FIRST_AID = [
  {
    id: 'emergency-chest-pain',
    title: 'Suspected Cardiac Chest Pain / Emergency',
    steps: [
      'Dial 112 or 108 immediately via phone dialer even when internet is offline.',
      'Have the person sit calmly and loosen tight clothing.',
      'Do NOT drive yourself if experiencing crushing chest pain, cold sweats, or arm/jaw radiation.',
    ],
    source: 'WHO Emergency Triage / MoHFW India 108 Protocol',
  },
  {
    id: 'ors-diarrhea-hydration',
    title: 'WHO Low-Osmolarity ORS Hydration Guidance',
    steps: [
      'Dissolve 1 WHO standard ORS packet in 1 litre clean drinking water.',
      'Give frequent small sips after each loose stool.',
      'Seek urgent care if bloody stools, inability to drink, sunken eyes, or persistent vomiting appear.',
    ],
    source: 'WHO Diarrhoeal Treatment Guidelines',
  },
  {
    id: 'dengue-warning-signs',
    title: 'MoHFW Dengue Warning Signs',
    steps: [
      'Watch for severe abdominal pain, persistent vomiting, mucosal bleeding, or lethargy.',
      'Avoid NSAIDs/aspirin (e.g. ibuprofen) in suspected dengue; consult a licensed doctor promptly.',
    ],
    source: 'MoHFW NCVBDC National Dengue Guidelines',
  },
];

export async function enqueueOfflineOperation(item: OfflineSyncItem): Promise<void> {
  const db = await getDb();
  if (!db) {
    memSyncQueue.set(item.id, item);
    return;
  }
  await db.runAsync(
    `INSERT OR REPLACE INTO offline_queue (id, idempotencyKey, method, endpoint, payloadJson, category, status, attempts, lastError, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [item.id, item.idempotencyKey, item.method, item.endpoint, item.payloadJson, item.category, item.status, item.attempts, item.lastError ?? null, item.createdAt]
  );
}

export async function listOfflineQueue(): Promise<OfflineSyncItem[]> {
  const db = await getDb();
  if (!db) return Array.from(memSyncQueue.values());
  return await db.getAllAsync<OfflineSyncItem>('SELECT * FROM offline_queue ORDER BY createdAt DESC');
}

export async function updateOfflineQueueStatus(
  id: string,
  status: OfflineSyncItem['status'],
  attempts: number,
  lastError?: string | null
): Promise<void> {
  const db = await getDb();
  if (!db) {
    const existing = memSyncQueue.get(id);
    if (existing) memSyncQueue.set(id, { ...existing, status, attempts, lastError });
    return;
  }
  await db.runAsync('UPDATE offline_queue SET status = ?, attempts = ?, lastError = ? WHERE id = ?', [status, attempts, lastError ?? null, id]);
}

export async function saveConsentedOfflineRecord(cacheKey: string, data: unknown, ttlHours = 48): Promise<void> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlHours * 3600 * 1000).toISOString();
  const json = JSON.stringify(data);
  const db = await getDb();
  if (!db) {
    memCachedRecords.set(cacheKey, { dataJson: json, expiresAt, consentGranted: true });
    return;
  }
  await db.runAsync(
    `INSERT OR REPLACE INTO cached_records (cacheKey, dataJson, expiresAt, consentGranted, updatedAt)
     VALUES (?, ?, ?, 1, ?)`,
    [cacheKey, json, expiresAt, now.toISOString()]
  );
}

export async function readConsentedOfflineRecord<T = any>(cacheKey: string): Promise<T | null> {
  const nowIso = new Date().toISOString();
  const db = await getDb();
  if (!db) {
    const row = memCachedRecords.get(cacheKey);
    if (!row || !row.consentGranted || row.expiresAt <= nowIso) {
      memCachedRecords.delete(cacheKey);
      return null;
    }
    return JSON.parse(row.dataJson) as T;
  }
  const row = await db.getFirstAsync<{ dataJson: string; expiresAt: string; consentGranted: number }>(
    'SELECT dataJson, expiresAt, consentGranted FROM cached_records WHERE cacheKey = ?',
    [cacheKey]
  );
  if (!row || !row.consentGranted || row.expiresAt <= nowIso) {
    if (row) await db.runAsync('DELETE FROM cached_records WHERE cacheKey = ?', [cacheKey]);
    return null;
  }
  return JSON.parse(row.dataJson) as T;
}

export async function purgeSensitiveOfflineRecords(): Promise<void> {
  memCachedRecords.clear();
  memSyncQueue.clear();
  const db = await getDb();
  if (db) {
    await db.execAsync('DELETE FROM cached_records; DELETE FROM offline_queue;');
  }
}

export async function saveModelPackState(pack: OfflineModelPack): Promise<void> {
  memModelPacks.set(pack.id, pack);
  const db = await getDb();
  if (!db) return;
  await db.runAsync(
    `INSERT OR REPLACE INTO downloaded_models (id, installState, progressPct, localUri, version, sha256, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [pack.id, pack.installState, pack.progressPct, pack.localUri ?? null, pack.version, pack.sha256, new Date().toISOString()]
  );
}

export async function loadSavedModelPackStates(): Promise<Record<string, Partial<OfflineModelPack>>> {
  const db = await getDb();
  if (!db) {
    const out: Record<string, Partial<OfflineModelPack>> = {};
    for (const [k, v] of memModelPacks.entries()) out[k] = v;
    return out;
  }
  const rows = await db.getAllAsync<{ id: string; installState: OfflineModelPack['installState']; progressPct: number; localUri?: string }>(
    'SELECT id, installState, progressPct, localUri FROM downloaded_models'
  );
  const out: Record<string, Partial<OfflineModelPack>> = {};
  for (const r of rows) out[r.id] = r;
  return out;
}

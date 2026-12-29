import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { gcm } from '@noble/ciphers/aes';
import { OfflineModelPack, OfflineSyncItem } from '@/types';

const DB_NAME = 'bharat_healthconnect_offline.db';
const OFFLINE_AES_KEY_STORE = 'bhc_offline_sqlite_aes_key_v1';
const ENC_PREFIX = 'enc:v1:';

let dbHandle: SQLite.SQLiteDatabase | null = null;
let cachedAesKey: Uint8Array | null = null;

// In-memory fallback for headless Jest tests when native SQLite isn't linked
const memSyncQueue = new Map<string, OfflineSyncItem>();
const memCachedRecords = new Map<string, { dataJson: string; expiresAt: string; consentGranted: boolean }>();
const memModelPacks = new Map<string, OfflineModelPack>();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function utf8Encode(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i) & 0xff;
  return bytes;
}

function utf8Decode(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
  return String.fromCharCode(...bytes);
}

async function getOrCreateAesKey(): Promise<Uint8Array> {
  if (cachedAesKey && cachedAesKey.length === 32) return cachedAesKey;
  try {
    const existingHex = await SecureStore.getItemAsync(OFFLINE_AES_KEY_STORE);
    if (existingHex && existingHex.length === 64) {
      cachedAesKey = hexToBytes(existingHex);
      return cachedAesKey;
    }
  } catch {
    // fallback in headless runtimes
  }
  const fresh = Crypto.getRandomBytes(32);
  cachedAesKey = fresh;
  try {
    await SecureStore.setItemAsync(OFFLINE_AES_KEY_STORE, bytesToHex(fresh));
  } catch {
    // memory-only key fallback for Jest when SecureStore throws
  }
  return fresh;
}

async function encryptPayload(plaintext: string): Promise<string> {
  const key = await getOrCreateAesKey();
  const nonce = Crypto.getRandomBytes(12);
  const cipher = gcm(key, nonce).encrypt(utf8Encode(plaintext));
  return `${ENC_PREFIX}${bytesToHex(nonce)}:${bytesToHex(cipher)}`;
}

async function decryptPayload(stored: string): Promise<string | null> {
  if (!stored || !stored.startsWith(ENC_PREFIX)) return null;
  const body = stored.slice(ENC_PREFIX.length);
  const sep = body.indexOf(':');
  if (sep <= 0) return null;
  try {
    const key = await getOrCreateAesKey();
    const nonce = hexToBytes(body.slice(0, sep));
    const cipher = hexToBytes(body.slice(sep + 1));
    const plain = gcm(key, nonce).decrypt(cipher);
    return utf8Decode(plain);
  } catch {
    return null;
  }
}

export function isEncryptedRecordString(val: string): boolean {
  return typeof val === 'string' && val.startsWith(ENC_PREFIX);
}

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
  const encryptedPayload = await encryptPayload(item.payloadJson);
  const storedItem: OfflineSyncItem = { ...item, payloadJson: encryptedPayload };
  const db = await getDb();
  if (!db) {
    memSyncQueue.set(item.id, storedItem);
    return;
  }
  await db.runAsync(
    `INSERT OR REPLACE INTO offline_queue (id, idempotencyKey, method, endpoint, payloadJson, category, status, attempts, lastError, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      storedItem.id,
      storedItem.idempotencyKey,
      storedItem.method,
      storedItem.endpoint,
      storedItem.payloadJson,
      storedItem.category,
      storedItem.status,
      storedItem.attempts,
      storedItem.lastError ?? null,
      storedItem.createdAt,
    ]
  );
}

export async function listOfflineQueue(): Promise<OfflineSyncItem[]> {
  const db = await getDb();
  const rows = !db
    ? Array.from(memSyncQueue.values())
    : await db.getAllAsync<OfflineSyncItem>('SELECT * FROM offline_queue ORDER BY createdAt DESC');

  const out: OfflineSyncItem[] = [];
  for (const r of rows) {
    if (r.payloadJson.startsWith(ENC_PREFIX)) {
      const dec = await decryptPayload(r.payloadJson);
      out.push({ ...r, payloadJson: dec || '{}' });
    } else {
      out.push(r);
    }
  }
  return out;
}

export async function inspectRawOfflineStorageForAudit(cacheKey: string): Promise<string | null> {
  const db = await getDb();
  if (!db) {
    return memCachedRecords.get(cacheKey)?.dataJson ?? null;
  }
  const row = await db.getFirstAsync<{ dataJson: string }>('SELECT dataJson FROM cached_records WHERE cacheKey = ?', [cacheKey]);
  return row?.dataJson ?? null;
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
  await db.runAsync('UPDATE offline_queue SET status = ?, attempts = ?, lastError = ? WHERE id = ?', [
    status,
    attempts,
    lastError ?? null,
    id,
  ]);
}

export async function saveConsentedOfflineRecord(cacheKey: string, data: unknown, ttlHours = 48): Promise<void> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlHours * 3600 * 1000).toISOString();
  const encryptedJson = await encryptPayload(JSON.stringify(data));
  const db = await getDb();
  if (!db) {
    memCachedRecords.set(cacheKey, { dataJson: encryptedJson, expiresAt, consentGranted: true });
    return;
  }
  await db.runAsync(
    `INSERT OR REPLACE INTO cached_records (cacheKey, dataJson, expiresAt, consentGranted, updatedAt)
     VALUES (?, ?, ?, 1, ?)`,
    [cacheKey, encryptedJson, expiresAt, now.toISOString()]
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
    const dec = await decryptPayload(row.dataJson);
    if (!dec) {
      memCachedRecords.delete(cacheKey);
      return null;
    }
    return JSON.parse(dec) as T;
  }
  const row = await db.getFirstAsync<{ dataJson: string; expiresAt: string; consentGranted: number }>(
    'SELECT dataJson, expiresAt, consentGranted FROM cached_records WHERE cacheKey = ?',
    [cacheKey]
  );
  if (!row || !row.consentGranted || row.expiresAt <= nowIso) {
    if (row) await db.runAsync('DELETE FROM cached_records WHERE cacheKey = ?', [cacheKey]);
    return null;
  }
  const dec = await decryptPayload(row.dataJson);
  if (!dec) {
    await db.runAsync('DELETE FROM cached_records WHERE cacheKey = ?', [cacheKey]);
    return null;
  }
  return JSON.parse(dec) as T;
}

export async function purgeSensitiveOfflineRecords(): Promise<void> {
  memCachedRecords.clear();
  memSyncQueue.clear();
  cachedAesKey = null;
  try {
    await SecureStore.deleteItemAsync(OFFLINE_AES_KEY_STORE);
  } catch {}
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
  const rows = await db.getAllAsync<{
    id: string;
    installState: OfflineModelPack['installState'];
    progressPct: number;
    localUri?: string;
  }>('SELECT id, installState, progressPct, localUri FROM downloaded_models');
  const out: Record<string, Partial<OfflineModelPack>> = {};
  for (const r of rows) out[r.id] = r;
  return out;
}

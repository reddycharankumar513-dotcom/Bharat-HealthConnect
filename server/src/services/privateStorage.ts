import fs from 'fs';
import path from 'path';
import { getFirebaseStorage } from './firebaseAdmin.js';

/**
 * Private Healthcare Object Storage Service
 * Stores medical reports, diagnostic PDFs, and clinical images inside private Firebase Cloud Storage
 * when FIREBASE_STORAGE_BUCKET is configured; never exposes public unauthenticated URLs.
 * Falls back cleanly to private local/tmp server directories when storage bucket is unset.
 */
export async function savePrivateMedicalFile(params: {
  objectPath: string;
  localFilePath: string;
  contentType: string;
}): Promise<{ storageProvider: 'FIREBASE_CLOUD_STORAGE' | 'LOCAL_PRIVATE_FS'; key: string }> {
  const storage = getFirebaseStorage();
  if (storage) {
    try {
      const bucket = storage.bucket();
      await bucket.upload(params.localFilePath, {
        destination: params.objectPath,
        metadata: {
          contentType: params.contentType,
          cacheControl: 'private, no-store, max-age=0',
        },
        public: false,
      });
      return { storageProvider: 'FIREBASE_CLOUD_STORAGE', key: params.objectPath };
    } catch (err: any) {
      console.warn('[PrivateStorage] Cloud Storage upload warning, keeping local private key:', err?.message);
    }
  }
  return { storageProvider: 'LOCAL_PRIVATE_FS', key: params.localFilePath };
}

export async function readPrivateMedicalFileBuffer(objectOrLocalPath: string): Promise<Buffer | null> {
  const storage = getFirebaseStorage();
  if (storage && !path.isAbsolute(objectOrLocalPath)) {
    try {
      const [buf] = await storage.bucket().file(objectOrLocalPath).download();
      return buf;
    } catch {
      // Fallback to local path
    }
  }
  if (fs.existsSync(objectOrLocalPath)) {
    return fs.readFileSync(objectOrLocalPath);
  }
  return null;
}

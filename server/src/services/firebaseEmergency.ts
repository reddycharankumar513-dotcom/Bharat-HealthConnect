import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, Firestore, getFirestore, Transaction } from 'firebase-admin/firestore';

/**
 * Firebase Admin Firestore bridge for real-time Emergency SOS dispatch & tracking.
 * Lazily initializes ONLY when credentials are supplied via environment variables:
 *   - FIREBASE_SERVICE_ACCOUNT_JSON (JSON string of service account credentials)
 *   - OR FIREBASE_PROJECT_ID + Google Application Default Credentials
 * Critical dispatch in Bharat HealthConnect operates through transactional PostgreSQL/SQLite
 * independently of Firebase availability, and mirrors atomically to Firestore when configured.
 */

let firestoreInstance: Firestore | null = null;
let firebaseInitAttempted = false;
let firebaseInitError: string | null = null;

export function getFirebaseAdminFirestore(): Firestore | null {
  if (firestoreInstance) return firestoreInstance;
  if (firebaseInitAttempted) return null;
  firebaseInitAttempted = true;

  try {
    const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();

    if (!rawJson && !projectId) {
      firebaseInitError = 'Firebase credentials not configured (FIREBASE_SERVICE_ACCOUNT_JSON / FIREBASE_PROJECT_ID unset).';
      return null;
    }

    if (getApps().length === 0) {
      if (rawJson) {
        const parsed = JSON.parse(rawJson);
        initializeApp({
          credential: cert(parsed),
          projectId: parsed.project_id || projectId,
        });
      } else if (projectId) {
        initializeApp({
          projectId,
        });
      }
    }

    firestoreInstance = getFirestore();
    return firestoreInstance;
  } catch (err: any) {
    firebaseInitError = err?.message || 'Failed to initialize Firebase Admin SDK.';
    console.warn('[FirebaseEmergency] Fallback to primary database:', firebaseInitError);
    return null;
  }
}

export function getFirebaseStatus(): {
  configured: boolean;
  collections: string[];
  mode: 'FIRESTORE_MIRROR_ACTIVE' | 'DATABASE_PRIMARY_ONLY';
  notice: string;
} {
  const db = getFirebaseAdminFirestore();
  const collections = [
    'emergencyRequests',
    'ambulanceProviders',
    'ambulances',
    'ambulanceDrivers',
    'ambulanceLocations',
    'dispatchAttempts',
    'ambulanceAssignments',
    'ambulanceTrips',
    'emergencyContacts',
    'hospitalEmergencyUnits',
    'emergencyNotifications',
    'emergencyAuditLogs',
  ];
  return {
    configured: Boolean(db),
    collections,
    mode: db ? 'FIRESTORE_MIRROR_ACTIVE' : 'DATABASE_PRIMARY_ONLY',
    notice: db
      ? 'Firebase Admin Firestore mirror active for real-time emergency collections.'
      : firebaseInitError || 'Firebase Admin credentials unset; running transactional DB + SSE stream.',
  };
}

export async function syncEmergencyDoc(
  collectionName: string,
  docId: string,
  payload: Record<string, any>
): Promise<boolean> {
  const db = getFirebaseAdminFirestore();
  if (!db) return false;
  try {
    await db
      .collection(collectionName)
      .doc(docId)
      .set(
        {
          ...payload,
          syncedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    return true;
  } catch (err: any) {
    console.warn(`[FirebaseEmergency] Sync warning (${collectionName}/${docId}):`, err?.message);
    return false;
  }
}

export async function runFirestoreAtomicDispatchTransaction(params: {
  attemptId: string;
  requestId: string;
  ambulanceId: string;
  assignmentId: string;
  tripId: string;
  operatorUserId?: string | null;
  providerId?: string | null;
  etaMinutes?: number | null;
}): Promise<{ ok: boolean; reason?: string; skipped?: boolean }> {
  const db = getFirebaseAdminFirestore();
  if (!db) return { ok: true, skipped: true };

  try {
    const result = await db.runTransaction(async (tx: Transaction) => {
      const reqRef = db.collection('emergencyRequests').doc(params.requestId);
      const ambRef = db.collection('ambulances').doc(params.ambulanceId);
      const attemptRef = db.collection('dispatchAttempts').doc(params.attemptId);

      const [reqSnap, ambSnap] = await Promise.all([tx.get(reqRef), tx.get(ambRef)]);
      if (reqSnap.exists && reqSnap.data()?.assignedAmbulanceId) {
        return { ok: false, reason: 'Request already assigned in Firestore.' };
      }
      if (ambSnap.exists && ambSnap.data()?.status !== 'AVAILABLE') {
        return { ok: false, reason: 'Ambulance is no longer AVAILABLE in Firestore.' };
      }

      const now = FieldValue.serverTimestamp();
      tx.set(
        reqRef,
        {
          state: 'AMBULANCE_ASSIGNED',
          status: 'AMBULANCE_ASSIGNED',
          assignedAmbulanceId: params.ambulanceId,
          updatedAt: now,
        },
        { merge: true }
      );
      tx.set(ambRef, { status: 'DISPATCHED', updatedAt: now }, { merge: true });
      tx.set(attemptRef, { status: 'ACCEPTED', respondedAt: now }, { merge: true });
      tx.set(db.collection('ambulanceAssignments').doc(params.assignmentId), {
        requestId: params.requestId,
        ambulanceId: params.ambulanceId,
        providerId: params.providerId || null,
        operatorUserId: params.operatorUserId || null,
        etaMinutes: params.etaMinutes ?? null,
        assignedAt: now,
      });
      tx.set(db.collection('ambulanceTrips').doc(params.tripId), {
        requestId: params.requestId,
        ambulanceId: params.ambulanceId,
        stage: 'AMBULANCE_ASSIGNED',
        locationSharingActive: true,
        updatedAt: now,
      });
      return { ok: true };
    });
    return result;
  } catch (err: any) {
    console.warn('[FirebaseEmergency] Transaction error:', err?.message);
    return { ok: false, reason: err?.message || 'Firestore transaction failed.' };
  }
}

export async function clearFirestoreLiveLocation(ambulanceId: string): Promise<void> {
  const db = getFirebaseAdminFirestore();
  if (!db) return;
  try {
    await db
      .collection('ambulanceLocations')
      .doc(ambulanceId)
      .set(
        {
          trackingActive: false,
          authorizedPatientUid: null,
          clearedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
  } catch {
    // non-fatal
  }
}

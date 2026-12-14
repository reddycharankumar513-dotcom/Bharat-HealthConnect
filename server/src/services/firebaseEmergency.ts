import type { Transaction } from 'firebase-admin/firestore';
import { getFirebaseDiagnostics, getFirestoreDb } from './firebaseAdmin.js';

/**
 * Firebase Admin Firestore bridge for real-time Emergency SOS telemetry & dispatch.
 * Reuses the singleton Firebase Admin SDK initialized in firebaseAdmin.ts.
 */
export function getFirebaseAdminFirestore() {
  return getFirestoreDb();
}

export function getFirebaseStatus(): {
  configured: boolean;
  collections: string[];
  mode: string;
  notice: string;
} {
  const diag = getFirebaseDiagnostics();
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
    configured: diag.configured,
    collections,
    mode: diag.mode,
    notice: diag.configured
      ? `Firebase Cloud Firestore active (${diag.mode}) for all emergency & operational collections.`
      : diag.initError || 'Firebase Admin running in offline memory dev fallback.',
  };
}

function getServerTimestamp() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { FieldValue } = require('firebase-admin/firestore') as typeof import('firebase-admin/firestore');
  return FieldValue.serverTimestamp();
}

export async function syncEmergencyDoc(
  collectionName: string,
  docId: string,
  payload: Record<string, any>
): Promise<boolean> {
  const fsDb = getFirestoreDb();
  if (!fsDb) return false;
  try {
    await fsDb
      .collection(collectionName)
      .doc(docId)
      .set(
        {
          ...payload,
          syncedAt: getServerTimestamp(),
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
  const fsDb = getFirestoreDb();
  if (!fsDb) return { ok: true, skipped: true };

  try {
    const result = await fsDb.runTransaction(async (tx: Transaction) => {
      const reqRef = fsDb.collection('emergencyRequests').doc(params.requestId);
      const ambRef = fsDb.collection('ambulances').doc(params.ambulanceId);
      const attemptRef = fsDb.collection('dispatchAttempts').doc(params.attemptId);

      const [reqSnap, ambSnap] = await Promise.all([tx.get(reqRef), tx.get(ambRef)]);
      if (reqSnap.exists && reqSnap.data()?.assignedAmbulanceId) {
        return { ok: false, reason: 'Request already assigned in Firestore.' };
      }
      if (ambSnap.exists && ambSnap.data()?.status !== 'AVAILABLE') {
        return { ok: false, reason: 'Ambulance is no longer AVAILABLE in Firestore.' };
      }

      const now = getServerTimestamp();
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
      tx.set(fsDb.collection('ambulanceAssignments').doc(params.assignmentId), {
        requestId: params.requestId,
        ambulanceId: params.ambulanceId,
        providerId: params.providerId || null,
        operatorUserId: params.operatorUserId || null,
        etaMinutes: params.etaMinutes ?? null,
        assignedAt: now,
      });
      tx.set(fsDb.collection('ambulanceTrips').doc(params.tripId), {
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
  const fsDb = getFirestoreDb();
  if (!fsDb) return;
  try {
    await fsDb
      .collection('ambulanceLocations')
      .doc(ambulanceId)
      .set(
        {
          trackingActive: false,
          authorizedPatientUid: null,
          clearedAt: getServerTimestamp(),
        },
        { merge: true }
      );
  } catch {
    // non-fatal
  }
}

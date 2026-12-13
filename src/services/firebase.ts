import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getFirestore, Firestore, doc, onSnapshot } from 'firebase/firestore';

/**
 * Client-side Firebase Firestore SDK connector.
 * Automatically activates real-time Firestore listeners when VITE_FIREBASE_* environment
 * variables are configured. Otherwise cleanly defers to Bharat HealthConnect SSE + REST.
 */

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let app: FirebaseApp | null = null;
let firestore: Firestore | null = null;

export function isClientFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

export function getClientFirestore(): Firestore | null {
  if (!isClientFirebaseConfigured()) return null;
  if (firestore) return firestore;
  try {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    firestore = getFirestore(app);
    return firestore;
  } catch {
    return null;
  }
}

export function subscribeEmergencyRequestFirestore(
  requestId: string,
  onData: (data: Record<string, any>) => void
): () => void {
  const db = getClientFirestore();
  if (!db || !requestId) return () => {};
  return onSnapshot(
    doc(db, 'emergencyRequests', requestId),
    (snapshot) => {
      if (snapshot.exists()) {
        onData(snapshot.data());
      }
    },
    () => {
      // Fall back quietly to SSE stream
    }
  );
}

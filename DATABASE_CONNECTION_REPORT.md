# Bharat HealthConnect — Database Connection & Cutover Verification Report (`DATABASE_CONNECTION_REPORT.md`, `FIREBASE_MIGRATION_VERIFICATION.md`)

**Date:** 2026-12-29 · **Branch:** `fix/firebase-8d343-repair`  
**Target Firebase Project:** `healthconnect-8d343` (`(default)` Firestore, `healthconnect-8d343.firebasestorage.app`)

---

## 1. Repaired Connection Architecture

- **`server/src/services/firebaseAdmin.ts`:**
  - `normalizeDatabaseId()` normalizes empty / `'default'` -> `'(default)'` while retaining explicit custom DB IDs.
  - `validateFirebaseCredentialsConfig()` rejects `FIREBASE_SERVICE_ACCOUNT_JSON` / `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_STORAGE_BUCKET` / `FIREBASE_AUTH_DOMAIN` mismatches and legacy `ai-studio-*` DB conflicts.
  - `ensureFirebaseAdminApp()` verifies existing `getApps()[0].options.projectId` before reuse, fails fast on permanent misconfiguration, and supports bounded cooldown recovery on transient failures.
  - `checkFirestoreConnectivity({ timeoutMs, force })` runs a bounded 4s probe cached for 15s (`GET /api/health/ready`, `GET /api/admin/firebase-health`), separating SDK initialization (`sdkInitialized`) from live Firestore connectivity (`firestoreConnected`).
- **`server/src/db.ts`:** Disables silent in-memory fallback in production (`VERCEL === '1' || NODE_ENV === 'production'`) whenever `!isFirebaseAdminConfigured()` or `getFirestoreDb() === null`.

---

## 2. Target `healthconnect-8d343` Migration Status

- **Code & Validation Rules:** **VERIFIED** (`firebaseAdmin.test.ts` `10/10` passing).
- **Live Cloud Connectivity & Data Migration on `healthconnect-8d343`:** **EXTERNALLY_BLOCKED** — Service Account credentials (`FIREBASE_SERVICE_ACCOUNT_JSON` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY`), Web App config (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID`), and `healthconnect-8d343` owner Firebase CLI authentication have not yet been supplied to run live reconciliation or production cutover.
- **Preserved Production Rollback:** `gen-lang-client-0992758110` (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`) and Vercel Production (`https://bharat-healthconnect.vercel.app/`) were not deleted or overwritten.

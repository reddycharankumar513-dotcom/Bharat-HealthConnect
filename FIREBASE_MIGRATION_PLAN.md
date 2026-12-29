# Bharat HealthConnect — Firebase Migration Plan (`FIREBASE_MIGRATION_PLAN.md`)

**Target Project:** `healthconnect-2773d` (Firestore DB: `default`)  
**Source Project (Preserved for Rollback):** `gen-lang-client-0992758110` (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`)  
**Deployment Target:** Vercel (`bharat-healthconnect`) — Preview first, Production only after Console Auth/WebApp/Rules verification.

---

## Executed Migration Phases

1. **Phase 1 — Dependency Audit (Completed):** Mapped every Firebase SDK client/admin reference, `.env`, mobile config, security rules, and composite indexes (`FIREBASE_MIGRATION_AUDIT.md`).
2. **Phase 2 — Source & Environment Configuration (Completed):**
   - Replaced legacy project/database fallbacks across `src/services/firebase.ts`, `server/src/config/env.ts`, `server/src/services/firebaseAdmin.ts`, `server/src/routes/admin.routes.ts`, `mobile/services/firebase/firebaseClient.ts`, `mobile/app.config.ts`, `.env.example`, `server/.env.example`, and `mobile/.env.example`.
   - Added `.firebaserc` targeting `healthconnect-2773d`.
   - Updated local `server/.env` and `.env` with `healthconnect-2773d` Service Account credentials and `default` database ID; cleared mismatched legacy `VITE_FIREBASE_API_KEY` / `VITE_FIREBASE_APP_ID` / `VITE_FIREBASE_VAPID_KEY` / `PUSH_VAPID_PUBLIC_KEY`.
3. **Phase 3 — Fresh Synthetic Database Initialization (Completed):**
   - Executed `npm --prefix server run seed:all` directly against live `healthconnect-2773d` (`default`) -> `4,619` created, `0` failed, `15/15` foreign-key/bed-allocation checks passed.
   - Created `server/src/scripts/migrateFirebase.ts` (`firebase:verify`, `firebase:backup`) for bounded verification and sanitized JSON exports.
4. **Phase 6 & 8 — Rules, Composite Indexes & Quota Safeguards (Code Completed / Deploy Pending Owner Account Auth):**
   - Added 10 composite indexes to `firestore.indexes.json` for government hierarchy, maternal/child, MMU, remote specialists, and surveillance queries.
   - Verified quota-safe `.count()` telemetry, TTL static catalog caching, and HTTP `503 DATABASE_QUOTA_EXCEEDED` guards.
5. **Phase 10 — Vercel Preview Configuration & Deployment (In Progress):**
   - Synced `healthconnect-2773d` backend and public frontend variables into Vercel `Preview` while leaving `Production` untouched on `https://bharat-healthconnect.vercel.app/` for zero-downtime safety.

---

## Remaining Owner Console Actions Before Production Cutover

1. Open Firebase Console (`healthconnect-2773d`) under the target Google account:
   - **Authentication -> Get Started:** Enable **Email/Password** and **Google** sign-in providers; add `bharat-healthconnect.vercel.app` and Vercel preview domains to Authorized Domains.
   - **Project Settings -> Your Apps -> Add Web App:** Register a Web App and copy `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, and Web Push certificate (`VITE_FIREBASE_VAPID_KEY` / `PUSH_VAPID_PUBLIC_KEY`).
   - **Storage -> Get Started:** Initialize default Cloud Storage bucket `healthconnect-2773d.firebasestorage.app` (verify Spark/Blaze plan eligibility).
2. Re-authenticate Firebase CLI under the target Google account (`firebase login --reauth`) and deploy rules/indexes:
   ```bash
   firebase use healthconnect-2773d
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
3. Run `npm --prefix server run seed:all` once Firebase Auth is enabled so `syncDemoFirebaseAuthAccounts` provisions demo users and `{ role }` custom claims inside Firebase Auth (`healthconnect-2773d`).
4. Add the new Web App `VITE_FIREBASE_*` keys to Vercel `Production` & `Preview`, promote Preview -> Production, and re-verify `/api/health` + end-to-end flows.

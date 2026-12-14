# Bharat HealthConnect — Bug & Remediation Report

Every confirmed defect discovered during the audit and its exact source trace, fix, and verification status are recorded below.

---

### BUG-001 — Vercel Backend Firebase Admin Unconfigured on Production
- **Affected module:** Backend Authentication & Cloud Firestore Repository
- **Severity:** Critical
- **File and line number:** `server/src/db.ts:76-82` (`assertVercelFirebaseConfigured`, `loadAllCollectionDocs`), `server/src/db.ts:514-540` (`findFirst`/`findUnique`), `server/src/routes/auth.routes.ts:29` (`POST /api/auth/login`) -> compiled stack `db.js:76`, `db.js:80`, `db.js:498`, `routes/auth.routes.js:25`
- **Reproduction steps:** Send `POST https://bharat-healthconnect.vercel.app/api/auth/login` with valid credentials while `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` are unset on Vercel.
- **Root cause:** Vercel Project Environment Variables lack Firebase Admin Service Account credentials (`FIREBASE_PROJECT_ID` was `null` on live `/api/health`); only public Web Client `apiKey` & `projectId` were supplied in chat.
- **Expected behavior:** Backend initializes Firebase Admin SDK against named Firestore DB `ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb` and authenticates users cleanly.
- **Actual behavior:** Fail-closed guard throws `FIREBASE_NOT_CONFIGURED`, returning HTTP `503`.
- **Applied fix:** Preserved fail-closed guard (per security rule against fake auth); added `FIREBASE_DATABASE_ID` named DB support (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`), Zod env validation in `server/src/config/env.ts`, diagnostic visibility in `/api/health`, synced all 34 environment variables (including Firebase Admin Service Account + `VITE_FIREBASE_*`) into Vercel `production` & `preview`, seeded live Cloud Firestore (`npm run seed`), and redeployed.
- **Test result:** Live `GET https://bharat-healthconnect.vercel.app/api/health` returns `200` (`configured: true`, `mode: "CLOUD_FIRESTORE_LIVE"`, `projectId: "gen-lang-client-0992758110"`, `databaseId: "ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb"`, `initError: null`); `POST /api/auth/login` for `patient@bharathealth.in` and `admin@bharathealth.in` both return HTTP `200`.
- **Remaining dependencies:** None (Working on live Vercel production).

---

### BUG-002 — Maintenance & Housekeeping Bed Verification Endpoint Mismatch (HTTP 404)
- **Affected module:** Dashboard #27 — Maintenance & Housekeeping
- **Severity:** High
- **File and line number:** `src/pages/hospital/MaintenanceHousekeepingDashboard.tsx:83` vs `server/src/routes/bed.routes.ts:1171`
- **Reproduction steps:** Click **Verify Cleaning** on a housekeeping task inside `/maintenance`.
- **Root cause:** Frontend called `PATCH /api/beds/cleaning/${taskId}` whereas the Express router expects `PATCH /api/beds/cleaning/${taskId}/status`.
- **Expected behavior:** Task transitions to `VERIFIED` and atomically releases the bed back to `AVAILABLE`.
- **Actual behavior:** Express returned HTTP `404` (`Cannot PATCH /api/beds/cleaning/...`).
- **Applied fix:** Updated `MaintenanceHousekeepingDashboard.tsx:83` to call `api.patch(\`/beds/cleaning/${taskId}/status\`, { status: 'VERIFIED' })`.
- **Test result:** Verified via Vitest HTTP E2E test (`tests/platform.vitest.test.ts` #5) & TypeScript build (`rc: 0`).
- **Remaining dependencies:** None (Working).

---

### BUG-003 — Laboratory Technician Sample Stage Endpoint & Rejection Status Mismatch (HTTP 404 / 400)
- **Affected module:** Dashboard #14 — Laboratory Technician Bench
- **Severity:** High
- **File and line number:** `src/pages/laboratory/LabTechnicianDashboard.tsx:35,132` vs `server/src/routes/lab.routes.ts:236,256`
- **Reproduction steps:** Click **Accept Sample**, **Run Analyzer**, **Submit Results**, or **Reject** in `/laboratory/technician`.
- **Root cause:** Frontend called `PATCH /api/lab/bookings/${bookingId}/status` while the backend exposes `PUT /api/lab/bookings/${bookingId}/sample-status`. Additionally, clicking **Reject** sent `SAMPLE_REJECTED`, which was absent from `validStatuses` in `lab.routes.ts:256`.
- **Expected behavior:** Booking & sample statuses update cleanly across all 4 technician actions.
- **Actual behavior:** All 4 actions failed with HTTP `404` (`PATCH /status`) or `400` (`SAMPLE_REJECTED` rejected).
- **Applied fix:** Updated `LabTechnicianDashboard.tsx:35` to `api.put(\`/lab/bookings/${bookingId}/sample-status\`, { status })` and added `'SAMPLE_REJECTED'` -> `Sample.status = 'REJECTED'` support in `server/src/routes/lab.routes.ts:256-280`.
- **Test result:** Verified via Vitest HTTP E2E test (`PUT /api/lab/bookings/:id/sample-status`) & server test suite (`rc: 0`).
- **Remaining dependencies:** None (Working).

---

### BUG-004 — Broken Navigation Links on Pharmacy Inventory Page
- **Affected module:** Dashboard #10/#11 — Pharmacy Inventory & POS Navigation
- **Severity:** Medium
- **File and line number:** `src/pages/pharmacy/PharmacyInventoryPage.tsx:119,126` & `src/App.tsx:182-187`
- **Reproduction steps:** Click **QR Counter Sale** (`/pharmacy/scanner`) or **Stock Ledger** (`/pharmacy/ledger`) on `/pharmacy/inventory`.
- **Root cause:** Target routes were not registered in `src/App.tsx` (actual routes were `/pharmacy` and `/pharmacy/transactions`), causing catch-all redirect to `/`.
- **Expected behavior:** Buttons navigate to Pharmacist QR Counter and Stock Movement Ledger.
- **Actual behavior:** Redirected unexpectedly to the landing page (`/`).
- **Applied fix:** Updated `<Link>` destinations in `PharmacyInventoryPage.tsx` to `/pharmacy` and `/pharmacy/transactions` AND added route aliases `/pharmacy/scanner` and `/pharmacy/ledger` in `src/App.tsx`.
- **Test result:** Verified via Vitest route parity test & Vite build (`rc: 0`).
- **Remaining dependencies:** None (Working).

---

### BUG-005 — Missing Catch-All Deny Rule & Cross-Patient Lab Report Read Scope in Firebase Rules
- **Affected module:** Firebase Cloud Firestore & Storage Security Rules
- **Severity:** High
- **File and line number:** `firestore.rules:252-257`, `storage.rules:14-35`
- **Reproduction steps:** Attempt direct client Firestore query against an unlisted collection (e.g., `auditLogs` or `labResults`) or direct client Storage read on `/lab-reports/{orgId}/{file}` as any `PATIENT` user.
- **Root cause:** `firestore.rules` lacked an explicit catch-all `match /{document=**} { allow read, write: if false; }` block, and `storage.rules` permitted any user with role `PATIENT` or `DOCTOR` to pass `allow read` on `/lab-reports` and `/medical-images` without checking ownership/consent metadata.
- **Expected behavior:** Strict deny-by-default across all unenumerated Firestore collections and ownership/consent enforcement on private Storage files.
- **Actual behavior:** Client Storage rules lacked `resource.metadata.patientUid == request.auth.uid` and `consentGranted == 'true'` metadata guards.
- **Applied fix:** Added explicit catch-all deny rule to `firestore.rules:256-259` and tightened `storage.rules:15-30` metadata ownership & consent predicates.
- **Test result:** Rules audited and validated statically; live Firebase Rules Emulator unit evaluation remains **Not Tested** locally due to JDK 17 (requires JDK 21+ for `firebase-tools` emulator).
- **Remaining dependencies:** Deploy updated `firestore.rules` and `storage.rules` via Firebase CLI.

---

### BUG-006 — Legacy Email/Password DB Query Before Firebase Auth on LoginPage
- **Affected module:** Authentication Flow (`LoginPage.tsx`, `ForgotPasswordPage.tsx`)
- **Severity:** Medium
- **File and line number:** `src/pages/auth/LoginPage.tsx:70-95`, `src/pages/auth/ForgotPasswordPage.tsx:20-35`
- **Reproduction steps:** Sign in with Email/Password on `/login` when Firebase Client SDK is active.
- **Root cause:** `LoginPage.tsx` called `POST /api/auth/login` (legacy bcrypt database query) directly instead of signing in via Firebase Auth (`signInWithFirebaseEmail`) + `/api/auth/firebase-session`.
- **Expected behavior:** Firebase Authentication verifies email/password credentials and exchanges an ID token with `/api/auth/firebase-session` when Client SDK is configured.
- **Actual behavior:** Bypassed client Firebase Auth SDK completely for email/password logins.
- **Applied fix:** Updated `LoginPage.tsx` to invoke `signInWithFirebaseEmail` -> `POST /api/auth/firebase-session` first when Firebase Client SDK is configured and identifier is an email, retaining safe fallback only for unmigrated/phone accounts; added `triggerFirebasePasswordReset` in `ForgotPasswordPage.tsx`.
- **Test result:** Verified TypeScript build, backend session flows (`rc: 0`), and live Vercel `POST /api/auth/login` (`200`).
- **Remaining dependencies:** None (Working on live Vercel production; phone/unmigrated accounts fall back safely to verified bcrypt flow).

---

### BUG-007 — Dependency Security Vulnerabilities (`react-router`, `uuid`)
- **Affected module:** Root Frontend & Backend Dependencies
- **Severity:** High (`react-router` DoS / prototype pollution), Moderate (`uuid` buffer bounds)
- **File and line number:** `package-lock.json` (`react-router` 7.0.0–7.18.4), `server/package.json` (`uuid`), `server/src/routes/lab.routes.ts:5`, `server/src/routes/ai.routes.ts:5`, `server/src/ai/workflowEngine.ts:1`
- **Reproduction steps:** Run `npm audit` in root and `server/`.
- **Root cause:** Vulnerable transitive `react-router` version and `uuid <11.1.1`.
- **Expected behavior:** Zero known npm vulnerabilities.
- **Actual behavior:** `2 high` in root, `1 moderate` in server.
- **Applied fix:** Ran `npm audit fix` at root; replaced all 3 `uuidv4()` usages in backend source with Node.js native `crypto.randomUUID()` and uninstalled `uuid` & `@types/uuid` from `server/`.
- **Test result:** `npm audit` reports **0 vulnerabilities** on both `root` and `server/`.
- **Remaining dependencies:** None (Working).

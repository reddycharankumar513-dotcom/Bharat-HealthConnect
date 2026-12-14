# Bharat HealthConnect — Complete Production Audit Report

**Production URL:** https://bharat-healthconnect.vercel.app/  
**GitHub Repository:** https://github.com/reddycharankumar513-dotcom/Bharat-HealthConnect  
**Firebase Project ID:** `gen-lang-client-0992758110`  
**Named Firestore Database ID:** `ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`  
**Audit Date:** 2026-12-14  

---

## 1. Executive Summary

A full-stack, multi-phase production audit of **Bharat HealthConnect** was conducted across backend serverless runtime, Firebase Firestore & Authentication, all 28 role-based dashboards, 26 logical healthcare multi-agent responsibilities, AI/Search/Maps integrations, Emergency SOS dispatch, security rules, dependencies, and automated tests.

### Confirmed Production Incident Root Cause
Probing `https://bharat-healthconnect.vercel.app/api/health` returned:
```json
{
  "status": "ONLINE",
  "databaseProvider": "FIREBASE_FIRESTORE",
  "firebase": {
    "configured": false,
    "mode": "MEMORY_DEV_FALLBACK",
    "projectId": null,
    "databaseId": "ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb",
    "initError": "Firebase credentials not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY (or FIRESTORE_EMULATOR_HOST locally)."
  }
}
```
The compiled stack trace reported by the user (`db.js:76 -> db.js:80 -> db.js:498 -> routes/auth.routes.js:25`) maps cleanly to:
1. [`server/src/db.ts`](server/src/db.ts) `assertVercelFirebaseConfigured()` (`throw new Error('FIREBASE_NOT_CONFIGURED: ...')`)
2. [`server/src/db.ts`](server/src/db.ts) `loadAllCollectionDocs()`
3. [`server/src/db.ts`](server/src/db.ts) `findFirst()`
4. [`server/src/routes/auth.routes.ts`](server/src/routes/auth.routes.ts) `router.post('/login', ...)`

`projectId` and Firebase Admin Service Account variables (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_DATABASE_ID`) have **not yet been configured inside Vercel Project Environment Variables** (nor `VITE_FIREBASE_*` for the browser app). Per security requirements, Firebase Admin fail-closed enforcement on `VERCEL === '1'` was preserved (never bypassed with fake authentication or offline fallback in production).

---

## 2. Phase-by-Phase Findings & Remediations

| Phase | Scope | Key Actions & Fixes Completed | Classification |
|---|---|---|---|
| **Phase 1: Firebase & Auth** | Named Firestore DB, Vercel env, Firebase Auth & legacy password migration | Wired `FIREBASE_DATABASE_ID` (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`) in both `firebaseAdmin.ts` and `src/services/firebase.ts`; added Zod env validation (`env.ts`); migrated `LoginPage` to prefer Firebase Email/Password ID token exchange (`/auth/firebase-session`) with safe fallback for unmigrated accounts; wired Firebase password reset in `ForgotPasswordPage`. | **Requires Credentials** (Vercel Service Account & `VITE_FIREBASE_*` needed for live production) / **Working** (verified locally) |
| **Phase 2: 28 Dashboards** | Routes, buttons, CRUD, RBAC across all 28 portals | Fixed `PATCH /beds/cleaning/:id` 404 bug in `MaintenanceHousekeepingDashboard.tsx`; fixed `PATCH /lab/bookings/:id/status` 404 & `SAMPLE_REJECTED` validation in `LabTechnicianDashboard.tsx` & `lab.routes.ts`; fixed `/pharmacy/scanner` & `/pharmacy/ledger` broken `<Link>`s in `PharmacyInventoryPage.tsx` and added route aliases in `App.tsx`. | **Working** (routes, RBAC & backend contracts verified) |
| **Phase 3: Multi-API Integrations** | Gemini, OpenAI, Anthropic, Groq, SearchApi.io, Google Maps, Super Admin UI | Live-verified Gemini (`gemini-2.5-flash`), OpenAI (`gpt-4o-mini-2024-07-18`), Anthropic (`claude-haiku-5-5`), Groq (`openai/gpt-oss-20b`), SearchApi.io (`google`), and Google Routes API v2; added `/admin/integrations` UI & RBAC APIs; kept private keys server-side only. | **Working** (Gemini/OpenAI/Anthropic/Groq/SearchApi/Routes) / **Requires Credentials** (Firebase Service Account, Geocoding API enablement, MSG91, WebRTC) |
| **Phase 4: Emergency SOS** | Zero-login SOS, atomic assignment, escalation, GPS tracking, AI independence | Tested zero-login `/api/emergency/sos`, idempotency, decline escalation, concurrent `ACCEPT` Firestore/serialized transaction race guard, trip GPS teardown, and 112/108 fallback independently of Gemini/LLM availability. | **Working** (Synthetic Demo Fleet; live 108 EMRI partner dispatch **Requires External Approval**) |
| **Phase 5: Hospital & Pharmacy** | OPD queues, beds/ICU transfers, discharge gating, QR stock, diagnostic bookings | Tested atomic bed occupancy, transfer cleanup, cleaning `VERIFIED` release gate, pharmacy batch expiry & negative-stock protection, lab booking authorization & versioned corrections. | **Working** |
| **Phase 6: AI & ML** | 26 agent responsibilities, FastAPI vision, predictive analytics | Tested deterministic triage, human approval cards, PHI isolation guard (`allowPhiFallbackTransfer = false`), SearchApi.io prompt-injection sanitization, unvalidated CV clinician review queue, and confidence-bounded forecasting. | **Working** (Multi-Agent Core & Forecasting) / **Requires Clinical Validation** (Automated Medical Vision) |
| **Phase 7: UI & Performance** | Bundle splitting, 3D WebGL fallbacks, responsive layouts | Added `rolldownOptions.manualChunks` in `vite.config.ts` (`vendor-3d`, `vendor-firebase`, `vendor-charts`, `vendor-motion`), reducing main app bundle from ~3.1 MB to 1.19 MB (`271 kB gzip`); zero WebGL dependency in SOS/clinical screens. | **Working** |
| **Phase 8: Security Audit** | Firestore/Storage rules, `npm audit`, secrets hygiene | Added deny-by-default `match /{document=**}` rule in `firestore.rules`; closed cross-patient lab report read wildcard in `storage.rules`; removed `uuid` (`GHSA-w5hq-g745-h8pq`) & patched `react-router` (`GHSA-2rq8-3rm6-2w8f`, `GHSA-qhgm-jj2j-75wj`) to reach **0 vulnerabilities** in both `root` and `server/`; verified 0 secrets in git & `dist/`. | **Working** |
| **Phase 9: Automated Tests** | Integration tests, Vitest unit & HTTP E2E, lint, builds | All **38** backend integration subtests and all **5** Vitest unit + HTTP E2E tests pass (`0` failed, `0` skipped); `oxlint` (`0` errors) and both production builds pass (`rc: 0`). Playwright browser automation and Firebase Emulator live run remain **Not Tested** (browser binaries / JDK 21+ absent on host). | **Working** (Backend + Vitest HTTP E2E) / **Not Tested** (Playwright & Emulator JVM) |

---

## 3. Immediate Production Checklist Before Live Vercel Login

1. In **Vercel Project (`bharat-healthconnect`) → Settings → Environment Variables**, add:
   - `FIREBASE_PROJECT_ID=gen-lang-client-0992758110`
   - `FIREBASE_DATABASE_ID=ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`
   - `FIREBASE_CLIENT_EMAIL=<from Firebase Service Account JSON>`
   - `FIREBASE_PRIVATE_KEY=<from Firebase Service Account JSON>`
   - `FIREBASE_STORAGE_BUCKET=gen-lang-client-0992758110.firebasestorage.app`
   - `DATABASE_PROVIDER=FIREBASE_FIRESTORE`
   - `JWT_SECRET=<strong random secret>`
   - Public client vars: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_FIRESTORE_DATABASE_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_OAUTH_CLIENT_ID`, `VITE_FIREBASE_VAPID_KEY`, `VITE_GOOGLE_MAPS_API_KEY`
   - Private AI/Search/Server Maps vars: `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, `SEARCH_API_KEY`, `SEARCH_PROVIDER=searchapi`, `GOOGLE_MAPS_SERVER_API_KEY`
2. Redeploy the Vercel project so the runtime picks up the new variables, then verify `GET https://bharat-healthconnect.vercel.app/api/health` returns `"configured": true` and `"mode": "CLOUD_FIRESTORE_LIVE"`.
3. Enable **Google Cloud Geocoding API** on Google Cloud Console if address-to-coordinate lookup is required on `GOOGLE_MAPS_SERVER_API_KEY` (Routes API v2 is already active).

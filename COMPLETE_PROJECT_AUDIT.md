# Bharat HealthConnect — Complete Project Audit (`COMPLETE_PROJECT_AUDIT.md`)

**Audit Date:** 2026-12-29  
**Repair Branch:** `fix/firebase-8d343-repair`  
**Target Firebase Project:** `healthconnect-8d343` (`(default)` Firestore, `healthconnect-8d343.firebasestorage.app`)  
**Preserved Legacy Project:** `gen-lang-client-0992758110` (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`)

---

## 1. Confirmed Defects Identified & Classified

| Bug ID | Severity | Affected Module / File | Line(s) | Root Cause & Impact | Status |
|---|---|---|---|---|---|
| **BHC-BUG-001** | **CRITICAL** | `server/src/routes/alertsFeedbackGrievances.routes.ts` & `server/src/routes/emergency.routes.ts` | `alertsFeedbackGrievances.routes.ts:554-573`, `emergency.routes.ts:288-310` | **Vercel `/index` 300s Runtime Timeout:** Both SSE endpoints opened infinite `text/event-stream` sockets with 20s heartbeats and never closed under serverless Vercel (`/index`), holding Lambda invocations until killed at 300s. | **FIXED & VERIFIED** |
| **BHC-BUG-002** | **CRITICAL** | `server/src/db.ts` | `487-494`, `531` | **Unsafe Production Memory Fallback:** `assertVercelFirebaseConfigured()` checked string presence via `isFirebaseAdminConfigured()`, so when credentials failed initialization (`getFirestoreDb() === null`), queries silently fell back to in-memory maps even in `production`. | **FIXED & VERIFIED** |
| **BHC-BUG-003** | **HIGH** | `server/src/services/firebaseAdmin.ts` | `47`, `53`, `66-81`, `106`, `185-200` | **12 Firebase Admin Init Defects:** Normalized DB defaulted to `'default'` instead of `'(default)'`; JSON credentials weren't validated against `FIREBASE_PROJECT_ID`; old/new bucket/domain/DB conflicts weren't rejected; `getApps()[0]` was reused without project check; sticky `initAttempted` blocked transient recovery; diagnostics didn't check live Firestore reachability; errors weren't credential-sanitized. | **FIXED & VERIFIED** |
| **BHC-BUG-004** | **HIGH** | `server/src/routes/operations.routes.ts` & `server/src/routes/payment.routes.ts` | `operations.routes.ts:538`, `payment.routes.ts:223` | **Missing External `fetch()` Deadlines:** Predictive forecast fetch & Razorpay fetch lacked `AbortSignal.timeout`, risking serverless hangs on dead upstream sockets; `mapsService.ts:149` missed early timeout cleanup. | **FIXED & VERIFIED** |
| **BHC-BUG-005** | **HIGH** | `src/services/firebase.ts` & `mobile/services/firebase/firebaseClient.ts` | `src/services/firebase.ts:36-56`, `firebaseClient.ts:18-62` | **Client DB & App Reuse Alignment:** Default DB ID resolved to `'default'` instead of `'(default)'`, and `getApps()[0]` could be reused across mismatched Firebase project configs. | **FIXED & VERIFIED** |
| **BHC-BUG-006** | **MEDIUM** | `mobile/package.json` | Dependencies | **Expo SDK 53 Compatibility Check Failed (`expo-doctor` 17/18):** `expo-router@5.0.7`, `react-native@0.79.2`, `react-native-screens@4.10.0` trailed expected SDK 53 versions. | **FIXED & VERIFIED** (`18/18` `expo-doctor`) |
| **BHC-BUG-007** | **MEDIUM** | `server/src/index.ts` & `server/src/routes/admin.routes.ts` | `index.ts:150-175`, `admin.routes.ts:745+` | **Liveness vs Readiness Coupling:** `/api/health` did not expose cached connectivity state or readiness `/api/health/ready`, and non-stream routes lacked bounded server request deadlines. | **FIXED & VERIFIED** |
| **BHC-BUG-008** | **CRITICAL (EXTERNAL)** | `healthconnect-8d343` Cutover (`.env`, `server/.env`, Vercel, Firebase Auth/Storage) | Environment | **Missing Target Project Credentials:** No `healthconnect-8d343` Service Account JSON, Web App config (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID`), or owner Google account login was provided yet to execute Phase 2/3 live cloud cutover & data reconciliation. | **EXTERNALLY_BLOCKED** |

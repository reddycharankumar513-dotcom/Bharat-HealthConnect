# Bharat HealthConnect — Complete Firebase Migration Audit (`FIREBASE_MIGRATION_AUDIT.md`)

**Audit Date:** 2026-12-28  
**Source Firebase Project:** `gen-lang-client-0992758110` (Named DB: `ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`)  
**Target Firebase Project:** `healthconnect-2773d` (Project Number `1037393879617`, Firestore DB ID: `default`, Location: `nam5`)  
**Vercel Project:** `bharat-healthconnect` (`prj_lzULIEa8GWl1HcQSsTs8ll7fbk9j`)

---

## 1. Repository Firebase Dependency Inventory & Applied Fixes

| Component / File | Audit Finding | Applied Migration Update |
| :--- | :--- | :--- |
| **Frontend Firebase Client** (`src/services/firebase.ts`) | Read `VITE_FIREBASE_*` env vars, with hardcoded fallback `'ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb'` on line 38. | Updated fallback to `'default'` (configurable via `VITE_FIREBASE_FIRESTORE_DATABASE_ID`). |
| **Backend Env Config** (`server/src/config/env.ts`) | Defaulted `FIREBASE_DATABASE_ID` to `'ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb'`. | Updated default `FIREBASE_DATABASE_ID` to `'default'`. |
| **Backend Admin SDK** (`server/src/services/firebaseAdmin.ts`) | Supported split env vars & `preferRest: true`, with `'(default)'` fallback and legacy docstring reference. | Updated fallback and docstring reference to `'default'`. |
| **Demo Architecture Copy** (`src/pages/public/ExperienceDemoPage.tsx`) | Mentioned legacy `ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb` database ID in copy. | Updated copy to reflect `healthconnect-2773d` / `default`. |
| **Admin Provider Diagnostics** (`server/src/routes/admin.routes.ts`) | Displayed `'(default)'` fallback string when `databaseId` was empty. | Updated display fallback to `'default'`. |
| **Mobile Firebase Client** (`mobile/services/firebase/firebaseClient.ts`) | Hardcoded `'gen-lang-client-0992758110'` and `'ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb'`. | Removed legacy hardcoded fallbacks; reads `EXPO_PUBLIC_FIREBASE_*` with `'default'` DB fallback. |
| **Mobile Expo Config** (`mobile/app.config.ts`, `mobile/.env.example`) | Hardcoded legacy project and DB IDs in `extra` and `.env.example`. Native `google-services.json` / `GoogleService-Info.plist` are not present in `mobile/`. | Updated `app.config.ts` and `mobile/.env.example` to env-driven `healthconnect-2773d` / `default`. |
| **Environment Templates** (`.env.example`, `server/.env.example`, `.firebaserc`) | `.firebaserc` did not exist; `.env.example` & `server/.env.example` defaulted DB to `(default)`. | Created `.firebaserc` (`default`: `healthconnect-2773d`); updated env examples to `default` without secrets. |
| **Firestore Security & Indexes** (`firestore.rules`, `storage.rules`, `firestore.indexes.json`) | Rules are project-agnostic (deny-by-default PHI, custom role claims, private storage). `firestore.indexes.json` omitted composite indexes for newer government and rural modules. | Appended composite indexes for `ruralHealthcareRequests`, `healthcareAlerts`, `serviceFeedback`, `grievances`, `maternalProfiles`, `mobileMedicalUnits`, `medicalCamps`, `specialistReferrals`, `publicHealthEvents`, and `publicHealthSignals`. |
| **Migration & Seed Tooling** (`server/src/scripts/migrateFirebase.ts`, `server/package.json`) | Had modular seeders (`seed:all`, `seed:validate`), but lacked standalone bounded collection-count/service probe & backup utility. | Added `migrateFirebase.ts` (`firebase:verify`, `firebase:backup`) using Firestore `.count()` aggregations and sanitized exports. |

---

## 2. Live Service Status on `healthconnect-2773d` (Verified 2026-12-28)

| Firebase Service | Empirical Status | Notes |
| :--- | :--- | :--- |
| **Cloud Firestore (`default`)** | **LIVE & SEEDED** | `https://firestore.googleapis.com/v1/projects/healthconnect-2773d/databases` returned `projects/healthconnect-2773d/databases/default` (`locationId: "nam5"`, `type: "FIRESTORE_NATIVE"`, `freeTier: true`). `npm --prefix server run seed:all` wrote `4,619` docs (`4,634` total across `91` collections), `15/15` integrity checks passed (`seed:validate`). |
| **Backend Auth & RBAC (`JWT` + Firestore)** | **VERIFIED (`200`)** | Verified `POST /api/auth/login` (`200`) across 9 roles against live `healthconnect-2773d` Firestore, `401` unauthenticated guard, `403` role/PHI guard. |
| **Firebase Authentication (Identity Toolkit)** | **NOT INITIALIZED IN CONSOLE** | `auth.listUsers()` returned `auth/configuration-not-found`; `identitytoolkit.googleapis.com/admin/v2/projects/healthconnect-2773d/config` returned HTTP `404 CONFIGURATION_NOT_FOUND`. Enable Firebase Auth + Email/Password & Google providers in Console. |
| **Firebase Web App SDK Config** | **NO WEB APP REGISTERED** | `https://firebase.googleapis.com/v1beta1/projects/healthconnect-2773d/webApps` returned HTTP `200 {}`. Register a Web App in Firebase Console to obtain `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, and VAPID key. |
| **Firebase Cloud Storage** | **BUCKET NOT INITIALIZED** | `storage.googleapis.com/storage/v1/b?project=healthconnect-2773d` returned empty `{ "kind": "storage#buckets" }`; `bucket().exists()` returned `false` (`BUCKET_NOT_FOUND`). `privateStorage.ts` falls back to private local FS until initialized in Console. |
| **Firebase CLI Rules/Index Deploy** | **REQUIRES TARGET ACCOUNT LOGIN** | Local `firebase` CLI is currently authenticated to the legacy Google account (`gen-lang-client-0992758110`), not the owner Google account of `healthconnect-2773d`. |

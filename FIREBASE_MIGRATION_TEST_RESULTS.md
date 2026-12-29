# Bharat HealthConnect — Firebase Migration Test Results (`FIREBASE_MIGRATION_TEST_RESULTS.md`)

**Execution Date:** 2026-12-28  
**Target Firebase Project:** `healthconnect-2773d` (`databaseId: "default"`, `CLOUD_FIRESTORE_LIVE`)

---

## 1. Automated Build, Lint & Test Suite Results

| Check / Command | Scope | Observed Result |
|---|---|---|
| `npm --prefix server run build` | Backend TypeScript compile (`dist/`) | **PASS** (0 errors) |
| `npm run build` | Frontend `tsc -b && vite build` (`3151` modules) | **PASS** (0 errors) |
| `npm run lint` | `oxlint` across `328` files (`116` rules) | **PASS** (`0` errors; `466` pre-existing warnings) |
| `npm --prefix server test` | Integration, Phase-2 R1–R4, Government & Advanced Rural (`tsx --test`) | **PASS** (`63 / 63` tests passed, `0` failed, `0` skipped) |
| `npm run test:unit` | Vitest suite (`tests/phase2.vitest.test.ts`, `tests/platform.vitest.test.ts`) | **PASS** (`2` files, `7 / 7` tests passed) |
| `npm --prefix mobile run typecheck` | Expo React Native TypeScript (`tsc --noEmit`) | **PASS** (`0` errors) |
| `npm --prefix mobile test` | Mobile Jest suite (`architecture`, `offlineSyncAndAuth`, `components`) | **PASS** (`3 / 3` suites, `12 / 12` tests passed) |

---

## 2. Live `healthconnect-2773d` Firestore Seeding & Integrity Results

| Command | Observed Result |
|---|---|
| `npm --prefix server run seed:all` | **PASS** (`CLOUD_FIRESTORE_LIVE`, `created=4619`, `updated=0`, `skipped=0`, `failed=0`, duration `209,063 ms`) |
| `npm --prefix server run seed:validate` | **PASS** (`allPassed: true`, `15 / 15` integrity checks passed, `brokenCount: 0`) |
| `npm --prefix server run firebase:verify` | **PASS** (`91` collections, `~4,634` docs; `Auth: auth/configuration-not-found`; `Storage: BUCKET_NOT_FOUND`) |

---

## 3. Live Express API Verification Against `healthconnect-2773d` (`CLOUD_FIRESTORE_LIVE`)

| Endpoint / Check | Observed HTTP Status | Details |
|---|---|---|
| `GET /api/health` | `200` | `mode: "CLOUD_FIRESTORE_LIVE"`, `projectId: "healthconnect-2773d"`, `databaseId: "default"`, `initError: null` |
| `POST /api/auth/login` (`PATIENT`, `DOCTOR`, `PHARMACIST`, `LAB_STAFF`, `HOSPITAL_ADMIN`, `ASHA_WORKER`, `CENTRAL_ADMIN`, `NATIONAL_HEALTH_ADMIN`, `STATE_HEALTH_ADMIN`) | `200` (all 9) | Real Firestore user verification + JWT + role context (`Demo@1234`) |
| `GET /api/v1/categories` | `200` | Returned `20` seeded medical categories from `healthconnect-2773d` |
| `GET /api/v1/appointments` (`PATIENT`) | `200` | Returned `3` seeded patient appointments |
| `GET /api/v1/government/national/overview` (`NATIONAL_HEALTH_ADMIN`) | `200` | Aggregated PHI-redacted national telemetry |
| `GET /api/v1/government/national/overview` (unauthenticated) | `401` | Enforced missing-token block |
| `GET /api/v1/government/national/overview` (`PATIENT`) | `403` | Enforced role/PHI restriction |

---

## 4. Live Vercel Preview Deployment Verification

**Preview URL:** `https://bharat-healthconnect-dkufctmgs.vercel.app` (`dpl_ChoobM7aBaQ2F6i8KSi8QWWuQtHW`, `readyState: READY`, Vercel `Production` at `https://bharat-healthconnect.vercel.app/` preserved untouched for rollback safety)  
**Preview Environment Variables Synced:** `29 / 29` (`healthconnect-2773d` backend credentials + public frontend config)

| Preview Check | Observed HTTP Status | Details |
|---|---|---|
| `GET /api/health` | `200` | `mode: "CLOUD_FIRESTORE_LIVE"`, `projectId: "healthconnect-2773d"`, `databaseId: "default"`, `nodeVersion: "v22.24.0"`, `initError: null` |
| `GET /api/v1/categories` | `200` | Returned `total: 20` seeded medical categories |
| `POST /api/auth/login` (`patient@bharathealth.in`) | `200` | `success: true`, `role: "PATIENT"`, `hasToken: true` |
| `GET /api/v1/appointments` (authenticated `PATIENT`) | `200` | Returned `3` seeded appointments |
| `GET /api/v1/government/national/overview` (unauthenticated) | `401` | Enforced missing-token block |
| `GET /api/v1/government/national/overview` (`PATIENT`) | `403` | Enforced role/PHI restriction |

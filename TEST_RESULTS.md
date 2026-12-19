# Bharat HealthConnect — Automated & Live Test Results

**Execution Date:** 2026-12-19  
**Environment:** Windows host (`Node.js v24.13.1`, `JDK 17.0.17`), Chrome + Playwright `v1.66.1`, Google Lighthouse `v13.9.0`, live HAPI FHIR R4 (`https://hapi.fhir.org/baseR4`), and Vercel (`https://bharat-healthconnect.vercel.app/`).

---

## 1. Automated Test Suites

| Suite | Command | Passed | Failed | Scope & Observed Evidence |
|---|---|---|---|---|
| **Server Integration & R1–R4 Suite** | `npm test` | **47 / 47** | 0 | Executed in test mode fallback: 37 clinical integration suites + 10 Phase-2/R1–R4 suites (concurrent `BHC-*` IDs, idempotency, Rx/Lab `%PDF-` streaming, lab tech PDF download, partial/full FEFO dispense, report v2 correction, QR `BHC-VRF` verify, live HAPI `$validate`, duplicate-safe FHIR import with provenance, `PENDING -> APPROVED -> REVOKED -> 403` consent lifecycle, Zod `400` validation, HTTP `429` + `Retry-After`, Admin CSV audit export, `FirestoreQuotaError` 503). |
| **Frontend Vitest Suite** | `npm run test:unit` | **7 / 7** | 0 | All 28 dashboard routes, 15 RBAC roles, zero frontend secret leaks, HTTP E2E flow, **100% key parity** across `en-IN`/`hi-IN`/`te-IN`, speech availability safety. |
| **Playwright Multi-Viewport E2E** | `npm run test:e2e` | **Pass** | 0 | Chrome E2E across 15+ routes: `360px` zero overflow (plus `360px`/`375px`/`390px`/`414px`/`768px` on `/doctor`), Rural Mode toggle, Onboarding replay, `en`/`hi`/`te` switching, Lab Tech `View Report` / `Download Report` (`/laboratory/samples` & `/laboratory/technician`), Doctor FHIR Import & Consent tab, Admin Verification & Security Audit CSV dashboard, `403` RBAC, FHIR export & duplicate-safe import. |
| **AI 30-Question Orchestrator Eval** | `npm --prefix server run eval30` | **30 / 30** | 0 | Prior execution through `orchestrateUserRequest` (10 RAG, 10 Report Guard, 10 Red-Flag). Clinical faculty grading remains `PENDING_FACULTY_REVIEW`. |
| **Backend Line Coverage** | `npm run test:coverage` | **71.70%** Lines | — | `71.70%` lines, `52.41%` branches, `64.90%` functions (`interop.routes.js` `68.12%`, `records.routes.js` `62.45%`, `lab.routes.js` `62.02%`, `v1.routes.js` `100%`, `uniqueIdService.js` `100%`). |
| **Lighthouse Accessibility** | `lighthouse@13.9.0` (Chrome) | **95 – 96 / 100** | 0 | `/` **96**, `/login` **95**, `/emergency` **96**, `/hospitals` **96**, `/verify` **95**. |
| **Lint & Builds** | `npm run lint`, `npm run build`, `npm --prefix server run build` | **Pass** | 0 | `oxlint` (`0` errors), frontend `tsc -b && vite build`, backend `tsc` (`0` errors). |

---

## 2. Live Deployment & External Service Status

| Check | Observed Result | Status |
|---|---|---|
| **HAPI FHIR R4 (`hapi.fhir.org/baseR4`) `$validate`** | Partial `Bundle` export passed live HAPI R4 `$validate` (`validationSource: HAPI_FHIR_REMOTE`, `valid: true`) | **Pass (Live Verified)** |
| **Live Vercel Deployment (`https://bharat-healthconnect.vercel.app/`)** | `/api/health` → `200` (`authReady: true`); unauthenticated `/api/v1/records/verify/probe` & `/api/v1/prescriptions/probe/pdf` → `401`; `/api/pharmacy/inventory` → `503 DATABASE_QUOTA_EXCEEDED` | **Deployed & Protected (Spark Quota Active)** |
| **Firebase Emulator Suite** | Host runs `JDK 17.0.17`; `firebase-tools` requires `JDK 21+` | **Blocked (Host JDK 17)** |
| **Audible OS Telugu / Hindi TTS** | Headless Windows Chrome has `totalVoices: 0` for `te-IN`/`hi-IN`; explicit fallback banner rendered cleanly | **Fallback Verified (Physical OS Voice Pack Needed)** |
| **Clinical Faculty Grading (`R2`)** | Pending human clinical/pharmacy review | **Pending External Review** |

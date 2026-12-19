# Bharat HealthConnect — Automated & Live Test Results (`TEST_RESULTS.md`)

**Execution Date:** 2026-12-19  
**Environment:** Windows host (`Node.js v24.13.1`, `JDK 17.0.17`), Chrome + Playwright `v1.66.1`, Google Lighthouse `v13.9.0`, live HAPI FHIR R4 (`https://hapi.fhir.org/baseR4`), Live Cloud Firestore (`CLOUD_FIRESTORE_LIVE`), and Vercel (`https://bharat-healthconnect.vercel.app/`).

---

## 1. Automated Test Suites

| Suite | Command | Passed | Failed | Scope & Observed Evidence |
|---|---|---|---|---|
| **Server Integration, Phase-2 & Workflows Suite** | `npm test` | **49 / 49** | 0 | Executed in isolated test mode: 37 clinical integration suites + 12 Phase-2 suites (R1 `BHC-*` IDs & PDFs, R2 RAG, R3 FHIR R4 + HAPI `$validate`, R4 security `400`/`401`/`403`/`429`, **20-category appointment scheduling & availability**, **Workflow C supplier procurement**, **Workflow D bed admission/double-book guard/discharge**, **multilingual notifications API**, **idempotent modular seeder + `cachedSummaryUsed: true`**). |
| **Frontend Vitest Suite** | `npm run test:unit` | **7 / 7** | 0 | All 28 dashboard routes, 15 RBAC roles, zero frontend secret leaks, HTTP E2E flow, **100% key parity** across `en-IN`/`hi-IN`/`te-IN`, speech availability safety. |
| **Playwright Multi-Viewport E2E** | `npm run test:e2e` | **Pass** | 0 | Chrome E2E across 15+ routes: `360px` zero overflow (plus `360px`–`768px` on `/doctor`), `/doctors` category dashboard & 7-step booking wizard forward/back reset, Rural Mode toggle, Onboarding replay, `en`/`hi`/`te` switching, Lab Tech PDF viewing/downloading, Doctor FHIR Import & Consent, Admin Verification & Security Audit CSV, `403` RBAC, FHIR export & duplicate-safe import. |
| **Cloud Firestore Live Seed Validation** | `npm run seed:all` & `npm run seed:validate` | **15 / 15 Checks** | 0 | Seeded `CLOUD_FIRESTORE_LIVE` (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`); repeat run skipped `4449` docs with `failed=0`; `15/15` FK & bed uniqueness checks passed. |
| **Backend Line Coverage** | `npm run test:coverage` | **72.72%** Lines | — | `72.72%` lines, `56.92%` branches, `66.86%` functions across compiled server (`>= 60%` target exceeded; all new seed modules 95%–100% covered). |
| **Local Express Performance Benchmark** | `npm run test:performance` | **8 / 8 Endpoints** | 0 | All 8 endpoints under `31 ms` P95 in-process (`1.59 ms`–`30.92 ms`); see [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md). |
| **Lighthouse Accessibility** | `lighthouse@13.9.0` (Chrome) | **95 – 96 / 100** | 0 | `/` **96**, `/login` **95**, `/emergency` **96**, `/hospitals` **96**, `/verify` **95**. |
| **Lint & Builds** | `npm run lint`, `npm run build`, `npm --prefix server run build` | **Pass** | 0 | `oxlint` (`0` errors, `433` warnings), frontend `tsc -b && vite build`, backend `tsc` (`0` errors). |

---

## 2. Live Deployment & External Blockers

| Check | Observed Result | Status |
|---|---|---|
| **HAPI FHIR R4 (`hapi.fhir.org/baseR4`) `$validate`** | Partial `Bundle` export passed live HAPI R4 `$validate` (`validationSource: HAPI_FHIR_REMOTE`, `valid: true`) | **Pass (Live Verified)** |
| **Firebase Emulator Suite** | Host runs `JDK 17.0.17`; `firebase-tools` requires `JDK 21+` | **Blocked (Host JDK 17)** |
| **Audible OS Telugu / Hindi TTS** | Headless Windows Chrome has `totalVoices: 0` for `te-IN`/`hi-IN`; explicit fallback banner rendered cleanly | **Fallback Verified (Physical OS Voice Pack Needed)** |
| **Clinical Faculty Grading (`R2`)** | 30-question eval automated checks passed; human faculty review retains `PENDING_FACULTY_REVIEW` | **Pending External Review** |

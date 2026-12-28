# Bharat HealthConnect — Automated & Live Test Results (`TEST_RESULTS.md`)

**Execution Date:** 2026-12-19  
**Environment:** Windows host (`Node.js v24.13.1`, `JDK 17.0.17`), Chrome + Playwright `v1.66.1`, Google Lighthouse `v13.9.0`, live HAPI FHIR R4 (`https://hapi.fhir.org/baseR4`), Live Cloud Firestore (`CLOUD_FIRESTORE_LIVE`), and Vercel (`https://bharat-healthconnect.vercel.app/`).

---

## 1. Automated Test Suites

| Suite | Command | Passed | Failed | Scope & Observed Evidence |
|---|---|---|---|---|
| **Server Clinical, Phase-2, Gov & Advanced Rural E2E Suite** | `$env:NODE_ENV='test'; npm --prefix server test` | **63 / 63** | 0 | Executed `2026-12-28` (`18255.6ms`, `0 skipped`): `integration.test.ts` + `phase2.test.ts` + `government.test.ts` + `advancedRural.test.ts` (all 5 new modules: Maternal/Child `BHC-MCH`/`BHC-CHD` + privacy suppression, MMU fleet/camps/routes/atomic stock/duty GPS guard, Verified Specialist consent-gated referrals, Accessibility GIS custom weights & incomplete-data refusal, EWMA/CUSUM surveillance signals & authority gate). |
| **Frontend Vitest Suite** | `npm run test:unit` | **7 / 7** | 0 | Executed `2026-12-28` (`1.66s`): `2/2` test files passed across `i18n` key parity and Phase 9 HTTP E2E flow. |
| **Playwright Advanced Rural & Gov Captures** | `node scripts/capture-advanced-screenshots.mjs` | **6 / 6 PNGs** | 0 | Executed `2026-12-28` (`24s`, `0` page errors): `/maternal-child-health`, `/mobile-medical-units`, `/specialist-consultation`, `/healthcare-accessibility`, `/public-health-surveillance`, plus `360px` ASHA mobile maternal capture. |
| **Python Offline GIS Worker** | `python server/scripts/spatial_clustering.py --check` | **Pass** | 0 | Executed `2026-12-28` on Python `3.12.10`: returned `{"status": "READY", "mode": "PYTHON_OFFLINE_GIS_WORKER"}`. |
| **Backend & Frontend Builds** | `npm --prefix server run build`, `npm run build` | **Pass** | 0 | Executed `2026-12-28`: backend CommonJS `tsc` (`0` errors); Vite production build transformed `3153` modules (`5.50s`). |
| **Cloud Firestore Live Seed Validation** | `npm run seed:all` & `npm run seed:validate` | **15 / 15 Checks** | 0 | Prior `2026-12-19` run seeded `CLOUD_FIRESTORE_LIVE` (`4449` docs skipped idempotently, `15/15` FK checks passed). |
| **Lighthouse Accessibility** | `lighthouse@13.9.0` (Chrome) | **95 – 96 / 100** | 0 | Prior `2026-12-19` audit: `/` **96**, `/login` **95**, `/emergency` **96**, `/hospitals` **96**, `/verify` **95**. |

---

## 2. Live Deployment & External Blockers

| Check | Observed Result | Status |
|---|---|---|
| **HAPI FHIR R4 (`hapi.fhir.org/baseR4`) `$validate`** | Partial `Bundle` export passed live HAPI R4 `$validate` (`validationSource: HAPI_FHIR_REMOTE`, `valid: true`) | **Pass (Live Verified)** |
| **Firebase Emulator Suite** | Host runs `JDK 17.0.17`; `firebase-tools` requires `JDK 21+` | **Blocked (Host JDK 17)** |
| **Audible OS Telugu / Hindi TTS** | Headless Windows Chrome has `totalVoices: 0` for `te-IN`/`hi-IN`; explicit fallback banner rendered cleanly | **Fallback Verified (Physical OS Voice Pack Needed)** |
| **Clinical Faculty Grading (`R2`)** | 30-question eval automated checks passed; human faculty review retains `PENDING_FACULTY_REVIEW` | **Pending External Review** |

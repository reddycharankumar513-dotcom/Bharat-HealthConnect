# Bharat HealthConnect — Automated & Live Test Results

**Execution Date:** 2026-12-18  
**Environment:** Windows host (`Node.js v24.13.1`, `JDK 17.0.17`), Chromium Playwright + Google Lighthouse v13.9.0, live HAPI FHIR R4 (`https://hapi.fhir.org/baseR4`), and deployed Vercel + Cloud Firestore (`https://bharat-healthconnect.vercel.app/`).

---

## 1. Automated Test Suites

| Suite | Command | Total | Passed | Failed | Skipped | Observed Details |
|---|---|---|---|---|---|---|
| **Server Integration & Phase-2 Suite** | `npm --prefix server test` | 43 | **43** | 0 | 0 | Executed in memory-store fallback (`integration.test.ts` 38 subtests + `phase2.test.ts` 5 subtests: R1 `/api/v1/*`, R2 RAG + refusal, R3 FHIR + duplicates, R4 HTTP 429 & RBAC). |
| **Vitest Unit & HTTP E2E Suite** | `npm run test:unit` | 6 | **6** | 0 | 0 | All 28 dashboard routes, 45+ Sidebar links, 15 RBAC roles, 0 secret leaks, live HTTP E2E, `en-IN`/`hi-IN`/`te-IN` dictionary keys. |
| **AI 30-Question Orchestrator Eval** | `npm --prefix server run eval30` | 30 | **30** (Automated) | 0 | 0 | Executed through live `orchestrateUserRequest` (10/10 Red Flag 112/108, 10/10 Report Unit Guard, 10/10 Curated RAG). Faculty scoring stays `PENDING_FACULTY_REVIEW`. |
| **Backend Line Coverage** | `npm run test:coverage` | — | **73.67%** Lines | — | — | `73.67%` line, `58.11%` branch, `64.78%` function coverage across executed files (target `> 60%`). |
| **Chrome Playwright 360px Audit** | Chrome `360x780` viewport inspect | 10 routes | **10 / 10** (`0px` overflow) | 0 | 0 | `/`, `/login`, `/hospitals`, `/doctors`, `/emergency`, `/patient`, `/patient/appointments`, `/patient/records`, `/patient/report-analyzer`, `/assistant`. |
| **Google Lighthouse Accessibility** | `lighthouse` v13.9.0 Mobile | 4 critical pages | **91 – 96 / 100** | 0 | 0 | `/` **96**, `/login` **91**, `/emergency` **91**, `/hospitals` **92**. |
| **Local Express Latency Benchmark** | `npm run test:performance` | 8 endpoints (240 req) | **8 / 8 < 500ms** | 0 | — | Avg `0.69ms–1.97ms`, P95 `0.91ms–3.49ms` (`0%` error rate). |
| **Lint & Production Builds** | `oxlint --quiet`, `tsc -b && vite build`, `server/scripts/build.js` | — | **Pass (`0` errors)** | — | — | Root build, server build, and `oxlint --quiet` (0 errors, 435 warnings). |

---

## 2. Live External Integration & Production Checks

| Target | Verification Executed | Observed Result | Status |
|---|---|---|---|
| **HAPI FHIR R4 (`hapi.fhir.org/baseR4`)** | Export -> `$validate` -> `POST /Bundle` -> `GET /Bundle/:id` -> Duplicate-Safe Import | `$validate`: HTTP `200`, `valid: true`; Exchange: HTTP `200`, `remoteHttpStatus: 201`, **`remoteId: "1164324"`**; Retrieve: HTTP `200` (`7` entries); Import 1 -> `4` imported / `2` skipped; Duplicate Import 2 -> `0` imported / `6` skipped | **Pass (Live Verified)** |
| **HTTP 429 Sliding-Window Rate Limiter** | Live burst test (65 sequential requests against production Express limiter) + live Vercel header check | Vercel `/api/health` returned `X-RateLimit-Limit: 240`, `X-RateLimit-Remaining: 239`; Express `authRateLimiter` (60/15m) enforced HTTP **`429`** starting at request #60 (`Retry-After: 899`) | **Pass** |
| **Live Vercel R1 Cross-Role Flow** | `patient` Book -> `409` Dup Block -> `doctor` Consult+Rx+Lab -> `pharmacy` Dispense -> `409` Double-Dispense -> `lab` Publish | Book `201` (`apptId=354f8e1c-...`), Dup `409`, Consult `201` (`rxId=48edeb45-...`), Dispense `200` (`Dolo 650 Tablet`, `remainingBatchQty: 17`), Double-dispense `409`, Lab `201` | **Pass (Cloud Firestore Live)** |
| **Live Vercel R4 Consent & RBAC** | Patient -> `/admin/audit-logs`; Consent Revoke -> Doctor read -> Consent Restore -> Doctor read | Patient->Admin `403`, Doctor after Revoke `403`, Doctor after Restore `200`, Admin Audit Logs `total=96` real entries | **Pass (Live Verified)** |
| **Live Vercel Deployed Latency** | Sequential warm measurements on `https://bharat-healthconnect.vercel.app/api` | `/api/health` **448.3ms**, `/api/hospitals` **403.9ms**, `/api/admin/audit-logs` **687.0ms**, `/api/v1/appointments/doctors` **1138.2ms**, `/api/v1/fhir/patient/:id` **3054.9ms**, `/api/v1/patients/:id/records` **6499.3ms**; post-optimization re-check currently rate-capped by Firestore Spark 50k/day quota | **Partial (`429 QuotaExceeded` on Spark plan after tests)** |
| **Firebase Emulator Suite** | `firebase-tools` local check | Host has **JDK 17.0.17**; `firebase-tools` v15.37 requires **JDK 21+** | **Blocked (Host JDK 17)** |
| **Clinical Faculty Grading (R2)** | `AI_EVALUATION.csv` + `AIInsightsHubPage.tsx` Workbench | Automated checks 30/30; clinical faculty grades not fabricated | **Pending External Review** |
| **4-Member Git Verification** | `git shortlog -sn --all` | Shows `33  24b11ai195charan` only; 3 teammates' commits absent | **Blocked / Pending** |

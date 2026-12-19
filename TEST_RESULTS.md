# Bharat HealthConnect — Automated & Live Test Results

**Execution Date:** 2026-12-19  
**Environment:** Windows host (`Node.js v24.13.1`, `JDK 17.0.17`), System Google Chrome + Playwright `v1.66.1`, Google Lighthouse `v13.9.0`, live HAPI FHIR R4 (`https://hapi.fhir.org/baseR4`), and deployed Vercel + Cloud Firestore (`https://bharat-healthconnect.vercel.app/`).

---

## 1. Automated Test Suites

| Suite | Command | Total | Passed | Failed | Skipped | Observed Details |
|---|---|---|---|---|---|---|
| **Server Integration & Phase-2 Suite** | `npm test` (`npm --prefix server test`) | 45 | **45** | 0 | 0 | Executed in memory-store fallback (`integration.test.ts` 38 subtests + `phase2.test.ts` 7 subtests: R1 `/api/v1/*`, R2 RAG + Hindi/Telugu red-flags + faculty API, R3 FHIR + duplicates, R4 HTTP 429 & RBAC, FirestoreQuotaError 503). |
| **Vitest Unit & HTTP E2E Suite** | `npm run test:unit` | 7 | **7** | 0 | 0 | All 28 dashboard routes, 15 RBAC roles, 0 secret leaks, HTTP E2E flow, 100% key parity translation audit (`en-IN`/`hi-IN`/`te-IN`), speech voice status check. |
| **Playwright Browser & API E2E Suite** | `npm run test:e2e` | 7 + Playwright | **Pass** | 0 | 0 | Launches real Chrome headless against isolated Express + `dist/` proxy: patient login, onboarding replay, Hindi/Telugu language persistence, **10/10 360px zero-overflow routes**, PHR tabs, Admin verification tracker (`42 Available Marks`), Faculty workbench (`Question 1 of 30`, `Export PDF`), HTTP `403` RBAC, FHIR export & duplicate-safe import (`0` duplicates on re-import). |
| **AI 30-Question Orchestrator Eval** | `npm --prefix server run eval30` | 30 | **30** (Automated) | 0 | 0 | Executed through live `orchestrateUserRequest` (10/10 Red Flag 112/108, 10/10 Report Unit Guard, 10/10 Curated RAG). Faculty scoring stays `PENDING_FACULTY_REVIEW`. |
| **Backend Line Coverage** | `npm run test:coverage` | — | **67.47%** Lines | — | — | `67.47%` line, `57.92%` branch, `56.66%` function coverage across all executed backend modules (target `>= 60%`). |
| **One-Command Setup** | `npm run setup` | — | **Pass** | 0 | — | Verifies Node.js v24.13.1, preserves existing `.env` secrets, builds backend & frontend cleanly. |
| **Google Lighthouse Accessibility** | `lighthouse` v13.9.0 Mobile | 4 critical pages | **91 – 96 / 100** | 0 | 0 | `/` **96**, `/login` **91**, `/emergency` **91**, `/hospitals` **92**. |
| **Local Express Latency Benchmark** | `npm run test:performance` | 8 endpoints (240 req) | **8 / 8 < 500ms** | 0 | — | Avg `0.72ms–2.14ms`, P95 `0.96ms–3.84ms` (`0%` error rate). |
| **Lint & Production Builds** | `npm run lint`, `npm run build`, `npm --prefix server run build` | — | **Pass (`0` errors)** | — | — | Root `tsc -b && vite build`, server `tsc`, and `oxlint` (`0` errors). |

---

## 2. Live External Integration & Production Checks

| Target | Verification Executed | Observed Result | Status |
|---|---|---|---|
| **HAPI FHIR R4 (`hapi.fhir.org/baseR4`)** | Export -> `$validate` -> `POST /Bundle` -> `GET /Bundle/:id` -> Duplicate-Safe Import | `$validate`: HTTP `200`, `valid: true`; Exchange: HTTP `200`, `remoteHttpStatus: 201`, **`remoteId: "1164324"`**; Retrieve: HTTP `200` (`7` entries); Import 1 -> `4` imported / `2` skipped; Duplicate Import 2 -> `0` imported / `6` skipped | **Pass (Live Verified)** |
| **HTTP 429 Sliding-Window Rate Limiter** | Live burst test (65 sequential requests against production Express limiter) + live Vercel header check | Vercel `/api/health` returned `X-RateLimit-Limit: 240`, `X-RateLimit-Remaining: 239`; Express `authRateLimiter` (60/15m) enforced HTTP **`429`** starting at request #60 (`Retry-After: 899`) | **Pass** |
| **Live Vercel R1 Cross-Role Flow** | `patient` Book -> `409` Dup Block -> `doctor` Consult+Rx+Lab -> `pharmacy` Dispense -> `409` Double-Dispense -> `lab` Publish | Book `201` (`apptId=354f8e1c-...`), Dup `409`, Consult `201` (`rxId=48edeb45-...`), Dispense `200` (`Dolo 650 Tablet`, `remainingBatchQty: 17`), Double-dispense `409`, Lab `201` | **Pass (Cloud Firestore Live, pre-quota limit)** |
| **Live Vercel R4 Consent & RBAC** | Patient -> `/admin/audit-logs`; Consent Revoke -> Doctor read -> Consent Restore -> Doctor read | Patient->Admin `403`, Doctor after Revoke `403`, Doctor after Restore `200`, Admin Audit Logs `total=96` real entries | **Pass (Live Verified)** |
| **Live Vercel Deployed Latency** | Sequential warm measurements on `https://bharat-healthconnect.vercel.app/api` | `/api/health` **448.3ms**, `/api/hospitals` **403.9ms**, `/admin/audit-logs` **687.0ms**, `/appointments/doctors` **1138.2ms**, `/fhir/patient/:id` **3054.9ms**, `/patients/:id/records` **6499.3ms**; re-benchmarking post-optimization blocked by Firestore Spark 50k/day quota | **Partial (Quota Blocker)** |
| **Firebase Emulator Suite** | `firebase-tools` local check | Host has **JDK 17.0.17**; `firebase-tools` v15.37 requires **JDK 21+** | **Blocked (Host JDK 17)** |
| **Clinical Faculty Grading (R2)** | `AI_EVALUATION.csv` + `AIInsightsHubPage.tsx` Workbench | Automated checks 30/30; clinical faculty grades not fabricated | **Pending External Review** |
| **4-Member Git Verification** | `git shortlog -sn --all` | Only 1 contributor identity in Git history; 3 teammates' commits absent | **Blocked / Pending** |

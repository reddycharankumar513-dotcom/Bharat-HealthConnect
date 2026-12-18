# Bharat HealthConnect — Automated & Live Test Results

**Execution Date:** 2026-12-18 (Phase-2 Complete Suite)  
**Environment:** Windows host (`Node.js v24.13.1`, Java 17), offline Firestore-semantics memory store + live API provider HTTP verification via `server/.env`.

---

## 1. Automated Test Suites

| Suite | Command | Total | Passed | Failed | Skipped | Notes |
|---|---|---|---|---|---|---|
| **Server Integration & Phase-2 Suite** | `npm --prefix server test` | 43 | **43** | 0 | 0 | Executed in memory-store fallback mode across `integration.test.ts` (38 subtests) + `phase2.test.ts` (5 subtests: R1 `/api/v1/*` 4-role workflow, R2 Curated RAG + refusal, R3 FHIR R4 Export/Import/HAPI validation + duplicate check, R4 HTTP 429 sliding-window limiter + ownership/consent guards). |
| **Vitest Unit & HTTP E2E Suite** | `npm run test:unit` / `npm run test:e2e` | 6 | **6** | 0 | 0 | Verified all 28 dashboard routes, 45+ Sidebar links, all 15 RBAC mappings, 0 secret leaks, live Express HTTP E2E flows, and `en-IN`/`hi-IN`/`te-IN` i18n dictionary coverage. |
| **AI 30-Question Evaluation Runner** | `npm --prefix server run eval30` | 30 | **30** (Automated) | 0 | 0 | Generated `AI_EVALUATION.csv` & `AI_EVALUATION_REPORT.md`; medical faculty scoring explicitly marked `PENDING_FACULTY_REVIEW`. |
| **Backend Test Coverage** | `npm run test:coverage` | — | **73.98%** Lines | — | — | Measured via `node --test --experimental-test-coverage`: 73.98% line, 56.79% branch, 65.94% function across executed backend files. |
| **HTTP Latency Benchmark** | `npm run test:performance` | 8 endpoints (240 req) | **8/8 < 500ms** | 0 | — | P95 latencies **2.89 ms – 6.11 ms** (0% error rate) documented in [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md). |
| **Server TypeScript Compile** | `npm --prefix server run build` | — | **Pass** | — | — | Exit code `0` (`tsc` CommonJS output `server/dist/`). |
| **Frontend Linter (`oxlint`)** | `npx oxlint --quiet` | 186 files | **Pass** | 0 errors | — | Exit code `0` (`0` errors). |
| **Frontend Production Build** | `npm run build` | — | **Pass** | — | — | Exit code `0` (`tsc -b && vite build`). |
| **Dependency Security Audit** | `npm audit` (root & `server/`) | — | **Pass** | — | — | `0` vulnerabilities reported in baseline security audit. |

---

## 2. Live External API & Production Checks

| Target | Test Method | Observed Output | Status |
|---|---|---|---|
| **Google Gemini** | Live Vercel `POST /api/admin/integrations/gemini/test` | HTTP `200`, `ok: true`, verified model discovery on Vercel runtime | **Working** |
| **OpenAI** | Live Vercel `POST /api/admin/integrations/openai/test` | HTTP `200`, `ok: true`, verified model discovery on Vercel runtime | **Working** |
| **Anthropic** | Live Vercel `POST /api/admin/integrations/anthropic/test` | HTTP `200`, `ok: true`, verified model discovery on Vercel runtime | **Working** |
| **Groq** | Live Vercel `POST /api/admin/integrations/groq/test` | HTTP `200`, `ok: true`, verified model discovery on Vercel runtime | **Working** |
| **SearchApi.io** | Live Vercel `POST /api/admin/integrations/search/test` | HTTP `200`, `ok: true`, `sampleCount: 2`, `latencyMs: 4001` | **Working** |
| **Google Maps Platform** | Live Vercel `POST /api/admin/integrations/google_maps/test` & `/api/hospital/discover-nearby` | HTTP `200`, `routesApiActive: true` (`latencyMs: 251`), `geocodingActive: false` (GCP Billing required for Geocoding API); nearby discovery returns `10` facilities | **Partially Working** |
| **Production Vercel Health & Firebase Admin** | HTTP GET `/api/health` & `POST /api/admin/integrations/firebase/test` | HTTP `200`, `firebase.configured: true`, `mode: "CLOUD_FIRESTORE_LIVE"`, `projectId: "gen-lang-client-0992758110"`, `databaseId: "ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb"`, `initError: null` | **Working** |
| **Production Vercel Auth & Seed** | `npm --prefix server run seed` + `POST /api/auth/login` | `seed` exited `0`; `patient@bharathealth.in` (`200`, `PATIENT` -> `/patient`) & `admin@bharathealth.in` (`200`, `CENTRAL_ADMIN` -> `/admin`) | **Working** |
| **Firebase Emulator Suite** | `npx firebase-tools emulators:exec` | Blocked: host has Java 17; `firebase-tools` v15.37 requires JDK 21+ | **Not Tested** |
| **Playwright Browser E2E** | Headless browser inspection | Playwright browser suite not installed/run on this host | **Not Tested** |

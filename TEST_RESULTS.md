# Bharat HealthConnect — Automated & Live Test Results

**Execution Date:** 2026-12-14  
**Environment:** Windows host (`Node.js v24.13.1`, Java 17), offline Firestore-semantics memory store + live API provider HTTP verification via `server/.env`.

---

## 1. Automated Test Suites

| Suite | Command | Total | Passed | Failed | Skipped | Notes |
|---|---|---|---|---|---|---|
| **Server Clinical Integration Suite** | `npm --prefix server test` | 38 | **38** | 0 | 0 | Executed in memory-store fallback mode (covers pharmacy QR/stock, bed/ICU transactions, discharge/housekeeping gate, offline billing ledger, 15-role RBAC, multi-agent orchestrator, SOS dispatch race guard, FHIR R4 bundle, Firebase migration parity, Zod/Search/Maps gateway). |
| **Vitest Unit & HTTP E2E Suite** | `npm run test:unit` | 5 | **5** | 0 | 0 | Verified all 28 dashboard routes, 45+ Sidebar links, all 15 RBAC mappings, 0 secret leaks in `src/` & `.env.example`, and live Express HTTP E2E flows (`/api/health`, `/api/hospital/discover-nearby`, privilege escalation block, patient->admin 403, admin `/integrations`, fixed `/beds/cleaning/:id/status` & `/lab/bookings/:id/sample-status`, zero-login `/api/emergency/sos`). |
| **Server TypeScript Compile** | `npm --prefix server run build` | — | **Pass** | — | — | Exit code `0` (`tsc` CommonJS output `server/dist/`). |
| **Frontend Linter (`oxlint`)** | `npm run lint` | 173 files | **Pass** | 0 errors | — | Exit code `0` (`0` errors, `456` style/react warnings). |
| **Frontend Production Build** | `npm run build` | — | **Pass** | — | — | Exit code `0` (`tsc -b && vite build`); chunked into `index` (1,189.81 kB), `vendor-3d` (929.91 kB), `vendor-firebase` (586.99 kB), `vendor-charts` (420.12 kB). |
| **Dependency Security Audit** | `npm audit` (root & `server/`) | — | **Pass** | — | — | Exit code `0` (`0 vulnerabilities` in both root and `server/`). |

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

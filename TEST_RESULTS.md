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
| **Google Gemini (`gemini-2.5-flash`)** | `fetchVerifiedProviderModels('gemini', true)` + `generateUnifiedCompletion` | HTTP `200`, `50` models discovered, `498ms` latency, completion generated cleanly (`37` tokens) | **Working** |
| **OpenAI (`gpt-4o-mini-2024-07-18`)** | `fetchVerifiedProviderModels('openai', true)` | HTTP `200`, `94` models discovered, `1086ms` latency | **Working** |
| **Anthropic (`claude-haiku-5-5`)** | `fetchVerifiedProviderModels('anthropic', true)` | HTTP `200`, `14` models discovered, `530ms` latency | **Working** |
| **Groq (`openai/gpt-oss-20b`)** | `fetchVerifiedProviderModels('groq', true)` | HTTP `200`, `11` models discovered, `474ms` latency | **Working** |
| **SearchApi.io** | `testSearchConnection()` | HTTP `200`, `2` authoritative clinical results, `3061ms` latency | **Working** |
| **Google Maps Platform** | `testMapsConnection()` | **Routes API v2** active (`routes: true`); **Geocoding API** disabled (`geo: false`) | **Partially Working** |
| **Production Vercel (`https://bharat-healthconnect.vercel.app/api/health`)** | HTTP GET | HTTP `200`, `firebase.configured: false`, `initError`: missing `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | **Requires Credentials** |
| **Firebase Emulator Suite** | `npx firebase-tools emulators:exec` | Blocked: host has Java 17; `firebase-tools` v15.37 requires JDK 21+ | **Not Tested** |
| **Playwright Browser E2E** | Headless browser inspection | Playwright browser suite not installed/run on this host | **Not Tested** |

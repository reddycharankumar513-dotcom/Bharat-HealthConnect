# Bharat HealthConnect — Measured Test & Coverage Report (`TEST_COVERAGE_REPORT.md`)

**Measured At:** 2026-12-19  
**Commands Executed:**
- `npm test` (`tsx --test src/tests/integration.test.ts src/tests/phase2.test.ts`)
- `npm run test:coverage` (`npm --prefix server run build && node --test --experimental-test-coverage dist/tests/*.test.js`)
- `npm run test:unit` (`vitest run --config vitest.config.ts`)
- `npm run test:e2e` (`vitest run --config vitest.config.ts && node tests/e2e/playwright-e2e.mjs`)
- `npm --prefix server run eval30` (`tsx src/tests/eval30.ts`)

---

## 1. Test Suite Execution Results

| Suite | Command | Result | Scope Covered |
|---|---|---|---|
| Backend Integration + Phase-2 Suite | `npm test` | **45 / 45 Passed (0 failed)** | 38 core clinical integration scenarios + 7 Phase-2 suites (R1, R2 + Hindi/Telugu red-flags + faculty API, R3 FHIR + duplicates, R4 HTTP 429 & RBAC, FirestoreQuotaError 503) |
| Frontend Unit + HTTP E2E Suite | `npm run test:unit` | **7 / 7 Passed (0 failed)** | 28 dashboard route integrity, 15-role RBAC parity, zero leaked secrets, HTTP E2E flow, 100% key parity translation audit (`en-IN`/`hi-IN`/`te-IN`), speech voice status check |
| Playwright Browser + API E2E | `npm run test:e2e` | **Pass (0 failed)** | Login flow, onboarding replay, Hindi/Telugu switching & persistence, 10/10 360px zero-overflow routes, PHR tabs, Admin verification tracker, Faculty workbench (`Question 1 of 30`, `Export PDF`), HTTP 403 & FHIR duplicate-safe import |
| AI 30-Question Benchmark | `npm --prefix server run eval30` | **30 / 30 Automated Pass** | 10 curated RAG symptom queries + 10 report unit-range checks + 10 red-flag escalations (`PENDING_FACULTY_REVIEW`) |

---

## 2. Measured Code Coverage (`node --test --experimental-test-coverage dist/tests/*.test.js`)

| Scope | Line % | Branch % | Function % |
|---|---|---|---|
| **All Executed Backend Modules (`all files`)** | **67.47%** | **57.92%** | **56.66%** |
| `v1.routes.js` (Versioned Clinical Surface) | 94.29% | 66.67% | 75.00% |
| `rbac.js` (15-Role Permissions Matrix) | 100.00% | 66.67% | 100.00% |
| `ragEngine.js` (Curated Medical RAG) | 94.96% | 83.33% | 100.00% |
| `env.js` (Zod Config & Masking) | 92.16% | 75.00% | 66.67% |
| `workflowEngine.js` (Multi-Agent Execution) | 87.91% | 41.67% | 100.00% |
| `rateLimiter.js` (Sliding Window & 429) | 77.38% | 58.82% | 66.67% |
| `orchestrator.js` (Multilingual Red-Flag & Routing) | 73.84% | 48.57% | 65.85% |
| `emergencyDispatch.js` (SOS Atomic Dispatch) | 70.45% | 61.14% | 87.10% |
| `mapsService.js` (Nearby Facility & Eta) | 70.48% | 16.67% | 60.00% |
| `db.js` (Firestore Facade & Transactions) | 62.94% | 74.71% | 66.33% |
| `interop.routes.js` (FHIR R4 Export/Import/HAPI) | 55.76% | 36.14% | 68.18% |

**Scope Disclosure:** Node experimental test coverage above was collected across all executed compiled backend server files (`dist/tests/*.test.js`), including newly exercised `admin.routes.js` and `hospital.routes.js` modules (`67.47%` aggregate line coverage, exceeding the `>= 60%` target). Frontend browser flows are verified separately via Vitest (`7/7`) and Playwright (`tests/e2e/playwright-e2e.mjs`).

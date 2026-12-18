# Bharat HealthConnect — Measured Test & Coverage Report (`TEST_COVERAGE_REPORT.md`)

**Measured At:** 2026-12-18  
**Commands Executed:**
- `npm --prefix server test` (`tsx --test src/tests/integration.test.ts src/tests/phase2.test.ts`)
- `npm run test:coverage` (`node --test --experimental-test-coverage dist/tests/*.test.js`)
- `npm run test:unit` (`vitest run --config vitest.config.ts`)
- `npm --prefix server run eval30` (`tsx src/tests/eval30.ts`)

---

## 1. Test Suite Execution Results

| Suite | Command | Result | Scope Covered |
|---|---|---|---|
| Backend Integration + Phase-2 Suite | `npm --prefix server test` | **43 / 43 Passed (0 failed)** | 37 core clinical integration scenarios + 5 Phase-2 requirement suites (R1, R2, R3, R4) |
| Frontend + HTTP E2E Suite | `npm run test:unit` / `npm run test:e2e` | **6 / 6 Passed (0 failed)** | 28 dashboard route integrity, 15-role RBAC parity, zero leaked secrets, HTTP E2E flow, `en-IN`/`hi-IN`/`te-IN` i18n coverage |
| AI 30-Question Benchmark | `npm --prefix server run eval30` | **30 / 30 Automated Pass** | 10 curated RAG symptom queries + 10 report unit-range checks + 10 red-flag escalations (`PENDING_FACULTY_REVIEW`) |

---

## 2. Measured Code Coverage (`node --test --experimental-test-coverage dist/tests/*.test.js`)

| Scope | Line % | Branch % | Function % |
|---|---|---|---|
| **All Executed Backend Modules (`all files`)** | **74.12%** | **56.66%** | **66.11%** |
| `v1.routes.js` (Versioned Clinical Surface) | 93.94% | 66.67% | 75.00% |
| `rbac.js` (15-Role Permissions Matrix) | 100.00% | 66.67% | 100.00% |
| `env.js` (Zod Config & Masking) | 92.16% | 73.33% | 66.67% |
| `workflowEngine.js` (Multi-Agent Execution) | 87.91% | 41.67% | 100.00% |
| `rateLimiter.js` (Sliding Window & 429) | 77.38% | 58.82% | 66.67% |
| `db.js` (Firestore Facade & Transactions) | 77.02% | 74.78% | 86.67% |
| `emergencyDispatch.js` (SOS Atomic Dispatch) | 70.45% | 61.14% | 87.10% |
| `mapsService.js` (Nearby Facility & Eta) | 70.48% | 16.67% | 60.00% |
| `interop.routes.js` (FHIR R4 Export/Import/HAPI) | 56.80% | 31.34% | 73.33% |

**Scope Disclosure:** Node experimental test coverage above was collected across compiled backend server tests (`dist/tests/*.test.js`). Frontend React DOM component rendering coverage was not measured separately because headless Chromium/Playwright is not installed on this build host.

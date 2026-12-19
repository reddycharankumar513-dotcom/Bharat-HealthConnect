# Bharat HealthConnect — Measured Test & Coverage Report (`TEST_COVERAGE_REPORT.md`)

**Measured At:** 2026-12-19  
**Commands Executed:**
- `npm test` (`tsx --test src/tests/integration.test.ts src/tests/phase2.test.ts`)
- `npm run test:coverage` (`npm --prefix server run build && node --test --experimental-test-coverage dist/tests/*.test.js`)
- `npm run test:unit` (`vitest run --config vitest.config.ts`)
- `npm run test:e2e` (`vitest run --config vitest.config.ts && node tests/e2e/playwright-e2e.mjs`)

---

## 1. Test Suite Execution Results

| Suite | Command | Result | Scope Covered |
|---|---|---|---|
| Backend Integration + Phase-2 Suite | `npm test` | **47 / 47 Passed (0 failed)** | 37 core clinical integration suites + 10 Phase-2 / R1–R4 suites (concurrent `BHC-*` IDs, idempotency, Rx/Lab `%PDF-` streaming, Lab Tech report view/download, partial/full dispense, versioned report correction, QR verify, HAPI `$validate`, duplicate-safe FHIR import w/ provenance, consent workflow, Zod `400`, HTTP `429` + `Retry-After`, Admin CSV audit, `FirestoreQuotaError` 503) |
| Frontend Unit + HTTP E2E Suite | `npm run test:unit` | **7 / 7 Passed (0 failed)** | 28 dashboard route integrity, 15-role RBAC parity, zero leaked secrets, HTTP E2E flow, 100% key parity translation audit (`en-IN`/`hi-IN`/`te-IN`), speech voice status check |
| Playwright Browser + API E2E | `npm run test:e2e` | **Pass (0 failed)** | Login flow, onboarding replay, Hindi/Telugu switching & persistence, Rural Mode toggle, Lab Tech View/Download Report (`/laboratory/samples` & `/laboratory/technician`), Doctor FHIR Import & Consent tab (`360px`–`768px`), Admin Verification & Security Audit CSV dashboard, `403` RBAC, FHIR export & duplicate-safe import |

---

## 2. Measured Code Coverage (`node --test --experimental-test-coverage dist/tests/*.test.js`)

| Scope | Line % | Branch % | Function % |
|---|---|---|---|
| **All Executed Backend Modules (`all files`)** | **71.70%** | **52.41%** | **64.90%** |
| `v1.routes.js` (Versioned Clinical Surface) | 100.00% | 83.33% | 100.00% |
| `uniqueIdService.js` (Atomic BHC-* Counters & Idempotency) | 100.00% | 88.14% | 100.00% |
| `notificationService.js` (Multilingual `en`/`hi`/`te` Notifications) | 100.00% | 100.00% | 100.00% |
| `documentService.js` (PDFKit Prescriptions/Reports & QR) | 84.23% | 29.11% | 74.07% |
| `rateLimiter.js` (Sliding Window & 429) | 77.38% | 58.82% | 66.67% |
| `emergencyDispatch.js` (SOS Atomic Dispatch) | 70.45% | 61.14% | 87.10% |
| `mapsService.js` (Nearby Facility & Eta) | 70.48% | 16.67% | 60.00% |
| `interop.routes.js` (FHIR R4 Export/Import/HAPI) | 68.12% | 44.10% | 79.41% |
| `records.routes.js` (PHR, Consent Workflow, QR Verify) | 62.45% | 21.74% | 77.27% |
| `lab.routes.js` (Diagnostic Requests, Samples, Reports & Corrections) | 62.02% | 19.72% | 80.00% |
| `appointment.routes.js` (Bookings, Consultations & Prescriptions) | 56.80% | 27.86% | 62.50% |

**Scope Disclosure:** Coverage above reflects `node --test --experimental-test-coverage dist/tests/*.test.js` running with the deterministic in-memory Firestore-semantics test adapter (`NODE_ENV=test`), exceeding the `>= 60%` coverage requirement. Frontend UI behavior is verified separately via Vitest (`7/7`) and Chrome Playwright (`tests/e2e/playwright-e2e.mjs`).

# Bharat HealthConnect — Measured API Performance Report (`PERFORMANCE_REPORT.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**SLA Target (NFR):** API Response Time < 500 ms

---

## 1. Local In-Process Express API Benchmark (`npm run test:performance`)
**Measured At:** 2026-12-18T18:39:42.867Z (`server/dist/index.js`, 30 requests per endpoint)

| Endpoint | Route | Samples | Avg (ms) | Median (ms) | P95 (ms) | Max (ms) | Error Rate |
|---|---|---|---|---|---|---|---|
| Health Check | `/api/health` | 30 | 1.97 | 1.36 | **2.85** | 13.57 | 0% |
| Hospital Discovery (Maps) | `/api/hospital/discover-nearby?lat=17.4241&lng=78.4125&type=ALL` | 30 | 1.39 | 1.24 | **3.49** | 4.94 | 0% |
| Doctor Catalog (`/api/v1`) | `/api/v1/appointments/doctors` | 30 | 0.94 | 0.75 | **2.11** | 2.20 | 0% |
| Pharmacy Inventory (`/api/v1`) | `/api/v1/pharmacy/inventory` | 30 | 1.12 | 1.03 | **1.91** | 2.14 | 0% |
| Lab Test Catalog (`/api/v1`) | `/api/v1/labs/tests` | 30 | 0.69 | 0.64 | **0.91** | 1.09 | 0% |
| Patient Appointments (`/api/v1`) | `/api/v1/appointments` | 30 | 1.22 | 1.02 | **2.15** | 3.32 | 0% |
| Unified Patient PHR (`/api/v1`) | `/api/v1/patients/:id/records` | 30 | 1.25 | 1.14 | **2.08** | 2.18 | 0% |
| AI Agents Registry | `/api/ai/agents` | 30 | 0.92 | 0.79 | **1.66** | 2.19 | 0% |

All 8 endpoints pass `< 500 ms` locally (`0%` error rate).

---

## 2. Deployed Vercel Serverless + Live Cloud Firestore Latency Measurements
Measured sequentially over HTTPS (`https://bharat-healthconnect.vercel.app/api`, `bom1` Mumbai region, 1 warmup + 5 warm samples per route) **after** `AsyncLocalStorage` per-request cache + 8s static catalog cache, **prior** to the final single-doc/indexed `.where()` query refactor in `server/src/db.ts`:

| Endpoint | First Call (ms) | Warm Samples (ms) | Warm Avg (ms) | Max (ms) | `< 500 ms` Target |
|---|---|---|---|---|---|
| `GET /api/health` | 480.4 | 454.1, 405.8, 562.2, 400.7, 418.8 | **448.3** | 562.2 | **Met (Avg)** |
| `GET /api/hospitals` (`/api/v1/hospitals`) | 391.0 | 410.3, 401.9, 393.4, 428.4, 385.4 | **403.9** | 428.4 | **Met** |
| `GET /api/admin/audit-logs?limit=25` | 673.9 | 722.4, 671.8, 641.6, 662.3, 736.8 | **687.0** | 736.8 | Above 500ms (WAN + multi-doc read) |
| `GET /api/v1/appointments/doctors` | 1637.3 | 1536.6, 985.0, 1016.4, 1002.6, 1150.6 | **1138.2** | 1536.6 | Above 500ms (Hydrating doctor->hospital->user) |
| `GET /api/v1/fhir/patient/:id` | 5773.1 | 5337.7, 5693.9, 2676.2, 755.6, 811.3 | **3054.9** | 5693.9 | Above 500ms (755.6ms best warm) |
| `GET /api/v1/patients/:id/records` | 8008.6 | 6286.1, 6900.1, 6236.3, 6826.2, 6248.0 | **6499.3** | 6900.1 | Above 500ms (Sequential Firestore REST hydration) |

### Root Cause Remediation & Quota Disclosure
1. Root-cause profiling identified sequential collection scans (`for ... await hydrateRelationField` loading entire collections over Firestore REST per relation).
2. `server/src/db.ts` has been refactored cleanly to:
   - Parallelize non-transaction `hydrateDoc` relations (`Promise.all`),
   - Query single documents via `.doc(id).get()` (`fetchSingleDocById`), and
   - Filter child/indexed relations via `.where(fk, '==', val).get()` (`queryCollectionByEqualities`).
3. **Active Runtime Blocker for Live Re-Benchmark:** Re-measuring the optimized `.doc(id)` / `.where()` code directly against live Cloud Firestore hit the daily free Spark Plan **50,000 document reads/day ceiling** (`GoogleError: Quota exceeded`, code 8 / HTTP 429) during intensive multi-pass testing. Re-measurement on deployed Vercel awaits midnight PT quota reset or Blaze plan upgrade.

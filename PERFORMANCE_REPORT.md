# Bharat HealthConnect — Measured API Performance Report (`PERFORMANCE_REPORT.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Measured At:** 2026-12-19T13:26:31.659Z  
**SLA Target (NFR):** P95 API Response Time < 500 ms (`localAllWithinSla = true`)

---

## 1. Local In-Process Express API Benchmark (`npm run test:performance`)
Measured against compiled Express server (`server/dist/index.js`, 30 requests per endpoint, `server/scripts/benchmark.mjs`):

| Endpoint | Route | Samples | Avg (ms) | Median (ms) | P95 (ms) | Max (ms) | Error Rate |
|---|---|---|---|---|---|---|---|
| Health Check | `/api/health` | 30 | 1.73 | 1.3 | 2.94 | 11.95 | 0% |
| Hospital Discovery (Maps) | `/api/hospital/discover-nearby?lat=17.4241&lng=78.4125&type=ALL` | 30 | 0.99 | 0.88 | 1.59 | 3.41 | 0% |
| Doctor Catalog (/api/v1) | `/api/v1/appointments/doctors` | 30 | 3.32 | 3.23 | 4.71 | 5.6 | 0% |
| Pharmacy Inventory (/api/v1) | `/api/v1/pharmacy/inventory` | 30 | 1.86 | 1.56 | 3.45 | 8.41 | 0% |
| Lab Test Catalog (/api/v1) | `/api/v1/labs/tests` | 30 | 2.18 | 1.36 | 7.86 | 13.35 | 0% |
| Patient Appointments (/api/v1) | `/api/v1/appointments` | 30 | 5.3 | 2.91 | 30.92 | 32.7 | 0% |
| Unified Patient PHR (/api/v1) | `/api/v1/patients/c1fc89cd-0e75-4e01-b168-57b0e4ba4d47/records` | 30 | 3.58 | 3.16 | 6.15 | 7.98 | 0% |
| AI Agents Registry | `/api/ai/agents` | 30 | 3.21 | 1.69 | 12.82 | 15.1 | 0% |

---

## 2. Deployed Vercel Serverless + Live Cloud Firestore Latency Disclosure
- **Pre-Refactor Measured Warm Averages (`https://bharat-healthconnect.vercel.app/api`, `bom1`):**
  - `GET /api/health`: **448.3 ms** (Met `<500ms`)
  - `GET /api/hospitals`: **403.9 ms** (Met `<500ms`)
  - `GET /api/admin/audit-logs?limit=25`: **687.0 ms**
  - `GET /api/v1/appointments/doctors`: **1138.2 ms**
  - `GET /api/v1/fhir/patient/:id`: **3054.9 ms** (755.6 ms best warm)
  - `GET /api/v1/patients/:id/records`: **6499.3 ms**
- **Implemented Optimizations (`server/src/db.ts`, `admin.routes.ts`):** Parallelized relation hydration, single-doc `.doc(id).get()`, indexed `.where()` equality & `.count()` aggregation, per-request doc deduplication (`reqStore.docs`), 30s static catalog TTL cache, and bounded audit log fetch.
- **Active External Blocker:** Live re-benchmarking against Cloud Firestore requires Spark free-tier daily quota reset (50,000 reads/day) or Blaze billing upgrade; local in-memory measurements above are **not** claimed as proof of live Firestore latency.

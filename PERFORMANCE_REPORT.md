# Bharat HealthConnect — Measured API Performance Report (`PERFORMANCE_REPORT.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Measured At:** 2026-12-19T04:54:45.523Z  
**SLA Target (NFR):** P95 API Response Time < 500 ms (`localAllWithinSla = true`)

---

## 1. Local In-Process Express API Benchmark (`npm run test:performance`)
Measured against compiled Express server (`server/dist/index.js`, 30 requests per endpoint, `server/scripts/benchmark.mjs`):

| Endpoint | Route | Samples | Avg (ms) | Median (ms) | P95 (ms) | Max (ms) | Error Rate |
|---|---|---|---|---|---|---|---|
| Health Check | `/api/health` | 30 | 1.51 | 1.09 | 2.23 | 12.15 | 0% |
| Hospital Discovery (Maps) | `/api/hospital/discover-nearby?lat=17.4241&lng=78.4125&type=ALL` | 30 | 0.87 | 0.77 | 1.65 | 2.81 | 0% |
| Doctor Catalog (/api/v1) | `/api/v1/appointments/doctors` | 30 | 0.76 | 0.71 | 0.96 | 1.94 | 0% |
| Pharmacy Inventory (/api/v1) | `/api/v1/pharmacy/inventory` | 30 | 1.05 | 0.89 | 1.99 | 2.36 | 0% |
| Lab Test Catalog (/api/v1) | `/api/v1/labs/tests` | 30 | 0.72 | 0.61 | 1.44 | 2.17 | 0% |
| Patient Appointments (/api/v1) | `/api/v1/appointments` | 30 | 1.5 | 1.35 | 2.83 | 3.19 | 0% |
| Unified Patient PHR (/api/v1) | `/api/v1/patients/d4a4beac-81bf-4492-bd29-0880c1a03b35/records` | 30 | 2.14 | 1.84 | 3.84 | 5.76 | 0% |
| AI Agents Registry | `/api/ai/agents` | 30 | 0.98 | 0.98 | 1.41 | 1.66 | 0% |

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

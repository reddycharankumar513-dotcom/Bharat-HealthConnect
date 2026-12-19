# Bharat HealthConnect — Measured API Performance Report (`PERFORMANCE_REPORT.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Measured At:** 2026-12-19T05:31:38.983Z  
**SLA Target (NFR):** P95 API Response Time < 500 ms (`localAllWithinSla = true`)

---

## 1. Local In-Process Express API Benchmark (`npm run test:performance`)
Measured against compiled Express server (`server/dist/index.js`, 30 requests per endpoint, `server/scripts/benchmark.mjs`):

| Endpoint | Route | Samples | Avg (ms) | Median (ms) | P95 (ms) | Max (ms) | Error Rate |
|---|---|---|---|---|---|---|---|
| Health Check | `/api/health` | 30 | 1.46 | 1.1 | 2.35 | 8.7 | 0% |
| Hospital Discovery (Maps) | `/api/hospital/discover-nearby?lat=17.4241&lng=78.4125&type=ALL` | 30 | 0.91 | 0.82 | 1.21 | 2.85 | 0% |
| Doctor Catalog (/api/v1) | `/api/v1/appointments/doctors` | 30 | 0.94 | 0.81 | 1.96 | 2.35 | 0% |
| Pharmacy Inventory (/api/v1) | `/api/v1/pharmacy/inventory` | 30 | 1.03 | 0.83 | 2.05 | 3.7 | 0% |
| Lab Test Catalog (/api/v1) | `/api/v1/labs/tests` | 30 | 0.71 | 0.61 | 1 | 2.1 | 0% |
| Patient Appointments (/api/v1) | `/api/v1/appointments` | 30 | 1.1 | 0.92 | 2.27 | 2.33 | 0% |
| Unified Patient PHR (/api/v1) | `/api/v1/patients/9b82cb17-2239-43fb-8f06-c6b2c4676927/records` | 30 | 1.22 | 1.04 | 2.1 | 3.15 | 0% |
| AI Agents Registry | `/api/ai/agents` | 30 | 0.86 | 0.77 | 1.34 | 1.57 | 0% |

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

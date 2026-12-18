# Bharat HealthConnect — Measured API Performance Report (`PERFORMANCE_REPORT.md`)

**Measured At:** 2026-12-18T15:56:47.800Z  
**Methodology:** Direct in-process HTTP benchmark against compiled Express server (`server/dist/index.js`, 30 requests per endpoint, `server/scripts/benchmark.mjs`)  
**SLA Target (NFR):** P95 API Response Time < 500 ms (`allWithinSla = true`)

---

| Endpoint | Route | Samples | Avg (ms) | Median (ms) | P95 (ms) | Max (ms) | Error Rate |
|---|---|---|---|---|---|---|---|
| Health Check | `/api/health` | 30 | 3.24 | 2.45 | 4.62 | 22.83 | 0% |
| Hospital Discovery (Maps) | `/api/hospital/discover-nearby?lat=17.4241&lng=78.4125&type=ALL` | 30 | 2.35 | 2.14 | 2.89 | 8.32 | 0% |
| Doctor Catalog (/api/v1) | `/api/v1/appointments/doctors` | 30 | 3.09 | 2.53 | 5.85 | 11.03 | 0% |
| Pharmacy Inventory (/api/v1) | `/api/v1/pharmacy/inventory` | 30 | 3 | 2.75 | 4.21 | 5.32 | 0% |
| Lab Test Catalog (/api/v1) | `/api/v1/labs/tests` | 30 | 1.91 | 1.79 | 3.67 | 4.55 | 0% |
| Patient Appointments (/api/v1) | `/api/v1/appointments` | 30 | 3.98 | 3.57 | 6.11 | 10.8 | 0% |
| Unified Patient PHR (/api/v1) | `/api/v1/patients/11d870c2-a631-4a27-8d59-c6d0c55ae5de/records` | 30 | 3.51 | 3.31 | 4.85 | 5.64 | 0% |
| AI Agents Registry | `/api/ai/agents` | 30 | 2.43 | 2.36 | 3.53 | 4.22 | 0% |

---

## Frontend Bundle & Rendering Notes
- Route splitting applied with `React.lazy` on heavy 3D canvases (`ExperienceDemoPage`, `HospitalBedDashboard`, `FinancialManagementDashboard`, `MultiAgentAssistantPage`).
- Low-bandwidth & Reduced-Motion modes toggle 3D animations off cleanly on constrained devices.
- **Disclosure:** Live Chromium Lighthouse execution was not run in this environment because Chromium/Playwright is not installed on the build host; table values above are empirical Node HTTP API measurements from `npm run test:performance`.

# Bharat HealthConnect — Measured API Performance Report (`PERFORMANCE_REPORT.md`)

**Measured At:** 2026-12-18T13:22:05.593Z  
**Methodology:** Direct in-process HTTP benchmark against compiled Express server (`server/dist/index.js`, 30 requests per endpoint, `server/scripts/benchmark.mjs`)  
**SLA Target (NFR):** P95 API Response Time < 500 ms (`allWithinSla = true`)

---

| Endpoint | Route | Samples | Avg (ms) | Median (ms) | P95 (ms) | Max (ms) | Error Rate |
|---|---|---|---|---|---|---|---|
| Health Check | `/api/health` | 30 | 1.6 | 0.97 | 2.88 | 11.7 | 0% |
| Hospital Discovery (Maps) | `/api/hospital/discover-nearby?lat=17.4241&lng=78.4125&type=ALL` | 30 | 0.9 | 0.81 | 1.43 | 2.28 | 0% |
| Doctor Catalog (/api/v1) | `/api/v1/appointments/doctors` | 30 | 1.11 | 0.98 | 1.89 | 2.5 | 0% |
| Pharmacy Inventory (/api/v1) | `/api/v1/pharmacy/inventory` | 30 | 1.08 | 0.94 | 1.9 | 2.19 | 0% |
| Lab Test Catalog (/api/v1) | `/api/v1/labs/tests` | 30 | 0.76 | 0.64 | 1.75 | 2.09 | 0% |
| Patient Appointments (/api/v1) | `/api/v1/appointments` | 30 | 1.27 | 1.11 | 2.32 | 2.47 | 0% |
| Unified Patient PHR (/api/v1) | `/api/v1/patients/91a37d1d-d789-459a-b603-abd88369e035/records` | 30 | 1.25 | 1.13 | 1.86 | 2.72 | 0% |
| AI Agents Registry | `/api/ai/agents` | 30 | 0.84 | 0.77 | 1.34 | 1.35 | 0% |

---

## Frontend Bundle & Rendering Notes
- Route splitting applied with `React.lazy` on heavy 3D canvases (`ExperienceDemoPage`, `HospitalBedDashboard`, `FinancialManagementDashboard`, `MultiAgentAssistantPage`).
- Low-bandwidth & Reduced-Motion modes toggle 3D animations off cleanly on constrained devices.
- **Disclosure:** Live Chromium Lighthouse execution was not run in this environment because Chromium/Playwright is not installed on the build host; table values above are empirical Node HTTP API measurements from `npm run test:performance`.

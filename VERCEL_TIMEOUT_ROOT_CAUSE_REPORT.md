# Bharat HealthConnect — Vercel Runtime Timeout Root-Cause Report (`VERCEL_TIMEOUT_ROOT_CAUSE_REPORT.md`)

**Date:** 2026-12-29  
**Incident:** `Error: Vercel Runtime Timeout Error — Task timed out after 300 seconds`  
**Affected Route:** `/index` (20 grouped occurrences)

---

## 1. Root Cause Analysis

1. **Unified Function Routing (`vercel.json` -> `server/api/index.js` -> `server/dist/index.js`):** All `/api/(.*)` HTTP traffic runs inside the `/index` Express serverless entry point.
2. **Unbounded SSE Connections Holding Serverless Invocations Open:**
   - `GET /api/v1/monitoring/stream` ([`server/src/routes/alertsFeedbackGrievances.routes.ts#L554`](file:///d:/Projects/health%20care/server/src/routes/alertsFeedbackGrievances.routes.ts#L554)) is opened automatically on dashboard render via `EventSource` in [`src/components/common/ModuleOperationalStrip.tsx#L102`](file:///d:/Projects/health%20care/src/components/common/ModuleOperationalStrip.tsx#L102).
   - `GET /api/emergency/stream` ([`server/src/routes/emergency.routes.ts#L288`](file:///d:/Projects/health%20care/server/src/routes/emergency.routes.ts#L288)) is opened on Emergency Control Room, Ambulance Operator, and Live Emergency Tracker pages.
   - Both handlers set `Content-Type: text/event-stream` and ran `setInterval(..., 20000)` indefinitely without terminating under `process.env.VERCEL === '1'`, keeping the Lambda response open until Vercel killed the `/index` invocation at **300 seconds**.
3. **Missing Downstream Fetch Deadlines & Request Guard:**
   - `POST /api/operations` predictive analytics (`server/src/routes/operations.routes.ts:538`) and payment fetches (`server/src/routes/payment.routes.ts:223`) lacked `AbortSignal.timeout`.
   - Non-stream Express requests lacked a global bounded request deadline before Vercel's 300s hard limit.

---

## 2. Implemented Fixes

1. **Serverless-Bounded SSE Windows:** Both `/api/v1/monitoring/stream` and `/api/emergency/stream` now emit `retry: 15000`, support `?snapshot=1` immediate close, `.unref()` heartbeat timers, and cleanly close sockets after `20,000 ms` when `process.env.VERCEL === '1'` (sending `event: STREAM_CYCLE` before `res.end()`).
2. **Downstream Timeout Protection:** Added `AbortSignal.timeout(4000)` in `operations.routes.ts`, `AbortSignal.timeout(5000)` in `payment.routes.ts`, and immediate `clearTimeout(timer)` in `mapsService.ts`.
3. **Global Request Deadline Middleware (`server/src/index.ts`):** Added a `25,000 ms` (`45,000 ms` for `/ai/`, `/fhir`, `/pdf`) bounded deadline returning HTTP `504 REQUEST_DEADLINE_EXCEEDED` cleanly instead of hanging until 300s.

---

## 3. Verification

- Verified via regression test #10 in [`server/src/tests/firebaseAdmin.test.ts`](file:///d:/Projects/health%20care/server/src/tests/firebaseAdmin.test.ts): `/api/v1/monitoring/stream?snapshot=1` and `/api/emergency/stream?snapshot=1` both return HTTP `200`, `event: CONNECTED`, and terminate cleanly without hanging.

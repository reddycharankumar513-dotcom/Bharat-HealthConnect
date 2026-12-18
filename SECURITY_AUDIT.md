# Bharat HealthConnect — Security Audit Report (`SECURITY_AUDIT.md`)

**Audit Date:** 2026-12-18 (`HWA26-37YJ` Phase-2 R4 Hardening)  

---

## 1. Authentication, RBAC & Isolation Controls
- **Role Isolation:** Enforced server-side across 15 backend roles in [rbac.ts](server/src/config/rbac.ts) and [auth.ts](server/src/middleware/auth.ts).
- **Reusable Phase-2 Guards ([auth.ts](server/src/middleware/auth.ts)):**
  - `authenticateToken` — Verifies Firebase ID tokens (`verifyIdToken(..., true)`) with revocable session JWT fallback.
  - `requireRole` / `requirePermission` — Server-side role & capability matrix checks.
  - `requireOrganizationAccess` (alias for `requireOrgAccess`) — Prevents cross-hospital, cross-pharmacy, and cross-lab tenant reads/writes.
  - `requirePatientOwnership` — Enforces patient self-isolation (`403 Forbidden` if a Patient queries another patient ID).
  - `requirePatientConsent` — Enforces active ABHA `ConsentRecord` before clinician reads/FHIR exports.
- **Privilege Escalation Prevention:** Verified via integration tests — `CENTRAL_ADMIN`, `SUPER_ADMIN`, and `HOSPITAL_ADMIN` cannot be self-assigned through `/api/auth/register`.

---

## 2. Rate Limiting, CORS & Error Sanitization
- **Sliding-Window Rate Limiter ([rateLimiter.ts](server/src/middleware/rateLimiter.ts)):**
  - `authRateLimiter` (60 requests / 15 min per IP) and `apiRateLimiter` (240 requests / 1 min per IP) built with `createSlidingWindowLimiter`.
  - Emits standard `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After` headers plus structured HTTP `429 RATE_LIMIT_EXCEEDED` JSON responses (tested automatically).
- **Error Sanitization ([index.ts](server/src/index.ts)):** Production 5xx errors return a sanitized message without stack traces or host paths.
- **Audit Log Transparency ([admin.routes.ts](server/src/routes/admin.routes.ts), [AdminAuditLogsPage.tsx](src/pages/admin/AdminAuditLogsPage.tsx)):** Live Firestore audit viewer with server-side `action`, `role`, `search`, and pagination controls.

---

## 3. Firestore & Cloud Storage Security Rules
- **Cloud Firestore ([firestore.rules](firestore.rules)):** Catch-all `match /{document=**} { allow read, write: if false; }` prevents unauthorized direct reads on audit/clinical collections.
- **Firebase Cloud Storage ([storage.rules](storage.rules)):** Private buckets only (`match /{allPaths=**} { allow read, write: if false; }`), ownership/consent-gated `/medical-images` and `/lab-reports`.

---

## 4. Secret Protection & Key Rotation Note
- **Zod Environment Validation ([env.ts](server/src/config/env.ts)):** Validates server configuration and masks keys across `/api/admin/integrations`.
- **No Frontend Secret Leakage:** Zero private keys (`FIREBASE_PRIVATE_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, `SEARCH_API_KEY`) appear in Vite `dist/` bundles or tracked source files.
- **Operational Advisory:** Rotate any provider credentials previously pasted in chat before broad external deployment.

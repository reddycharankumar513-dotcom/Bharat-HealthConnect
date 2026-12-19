# Bharat HealthConnect — Security Audit Report (`SECURITY_AUDIT.md`)

**Audit Date:** 2026-12-19 (`HWA26-37YJ` R4 Security & RBAC Verification)

---

## 1. Authentication, RBAC & Isolation Controls
- **Role Isolation:** Enforced server-side across 15 backend roles in [rbac.ts](server/src/config/rbac.ts) and [auth.ts](server/src/middleware/auth.ts), covering all mandatory roles (`PATIENT`, `DOCTOR`, `PHARMACIST`, `LAB_ADMIN`/`LAB_STAFF`, `CENTRAL_ADMIN`) plus `HOSPITAL_ADMIN`, `HOSPITAL_STAFF`, `SUPPLIER`, and extended clinical roles.
- **Token & Password Handling:** Firebase ID token verification (`verifyIdToken(..., true)`) + revocable session JWT fallback; passwords hashed with `bcryptjs` (`SALT_ROUNDS = 10`); privilege escalation blocked (`CENTRAL_ADMIN` excluded from self-registration).
- **Reusable Authorization Guards ([auth.ts](server/src/middleware/auth.ts)):**
  - `requireRole` / `requirePermission` — Server-side RBAC enforcement; records `UNAUTHORIZED_ACCESS_ATTEMPT` audit events (`outcome: 'DENIED'`) on HTTP `403`.
  - `requireOrganizationAccess` — Multi-tenant isolation for hospital, pharmacy, diagnostic lab, and supplier staff.
  - `requirePatientOwnership` & `findActiveConsentBetween` — Prevents cross-patient record reads and denies/auto-expires non-approved, revoked, or expired consent (`HTTP 403`).

---

## 2. Input Validation, Rate Limiting, CORS & Error Sanitization
- **Zod Schema Validation ([validate.ts](server/src/middleware/validate.ts)):** Strict allowlisted request schemas (`consentRequestSchema`, `consentGrantSchema`, `consentRespondSchema`, `fhirImportSchema`, `fhirRetrieveParamsSchema`, `safeIdParamSchema`) reject malformed/oversized inputs with structured HTTP `400` responses and strip unknown properties to prevent mass assignment.
- **Per-Domain Sliding-Window Rate Limiting ([rateLimiter.ts](server/src/middleware/rateLimiter.ts)):**
  - Dedicated configurable limiters for `/api/auth`, `/api/ai`, `/api/interoperability` (`/api/v1/fhir`), `/api/records`, `/api/admin`, and global `/api`.
  - Returns HTTP `429 RATE_LIMIT_EXCEEDED` with `Retry-After` and records `RATE_LIMIT_EXCEEDED` audit entries cleanly separated from upstream Cloud Firestore quota `503 DATABASE_QUOTA_EXCEEDED`.
- **Security Headers & CORS ([index.ts](server/src/index.ts)):** Sets `X-Request-Id`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`; restricts browser origins to localhost, configured `ALLOWED_ORIGINS`, and `bharat-healthconnect*.vercel.app`.
- **Private Storage & Verification:** Medical PDFs/images are never served via public static URLs; authenticated streaming and opaque `BHC-VRF-...` QR tokens enforce RBAC and patient consent without exposing PHI.

---

## 3. Centralized Audit Logging & Security Dashboard
- **Audit Redaction (`recordAuditEvent` in [auth.ts](server/src/middleware/auth.ts)):** Strips `password`, `passwordHash`, `token`, `accessToken`, `idToken`, `secret`, `clinicalNotes`, and `details` blobs; logs `userId`, `userRole`, `action`, `resource`, `resourceId`, `outcome`, `correlationId`, and `timestamp`.
- **Security & Audit Dashboard ([AdminAuditLogsPage.tsx](src/pages/admin/AdminAuditLogsPage.tsx) & [admin.routes.ts](server/src/routes/admin.routes.ts)):** Displays live event summaries (`Total Events`, `Successful Logins`, `Failed Logins`, `403 Unauthorized`, `429 Rate Limits`, `Consent Events`, `Rx / Dispense`, `Lab Reports`, `FHIR Exchange`), date-range/action/role filters, pagination, and redacted CSV export (`?format=csv`).

---

## 4. Firestore & Cloud Storage Security Rules
- **Cloud Firestore ([firestore.rules](firestore.rules)):** Deny-by-default rules (`match /{document=**} { allow read, write: if false; }`) protect all backend-managed clinical and audit collections.
- **Firebase Cloud Storage ([storage.rules](storage.rules)):** Private deny-by-default bucket rules (`allow read, write: if false;`).

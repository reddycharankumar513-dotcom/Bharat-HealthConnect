# Bharat HealthConnect — Security Audit Report

**Audit Date:** 2026-12-14  

---

## 1. Authentication, RBAC & Privilege Escalation Controls
- **Role Isolation:** Enforced server-side across 15 backend roles in [rbac.ts](server/src/config/rbac.ts) and [auth.ts](server/src/middleware/auth.ts).
- **Privilege Escalation Prevention:** Verified via Integration Test #18, Test #36, and Vitest HTTP E2E test — `CENTRAL_ADMIN`, `SUPER_ADMIN`, and `HOSPITAL_ADMIN` cannot be self-assigned through `/api/auth/register`.
- **Firebase ID Token Verification:** [auth.ts](server/src/middleware/auth.ts) verifies Firebase ID tokens with revocation check (`verifyIdToken(token, true)`) when Firebase Admin is configured, falling back safely to revocable `UserSession` JWTs.

## 2. Firestore & Cloud Storage Security Rules
- **Cloud Firestore ([firestore.rules](firestore.rules)):**
  - Enforces role-based and owner-based checks (`request.auth.uid`, `request.auth.token.role`, `request.auth.token.hospitalId`).
  - Added explicit catch-all `match /{document=**} { allow read, write: if false; }` (BUG-005 fix) so unlisted sensitive collections (`auditLogs`, `labResults`, `aiConversations`, `bloodDonors`, `insurancePolicies`, `paymentAuditLogs`, etc.) cannot be queried directly from client SDKs.
- **Firebase Cloud Storage ([storage.rules](storage.rules)):**
  - Private-only buckets with strict catch-all deny (`match /{allPaths=**} { allow read, write: if false; }`).
  - Tightened `/medical-images/{patientUid}/{fileName}` and `/lab-reports/{orgId}/{fileName}` rules to require ownership (`patientUid == request.auth.uid`) or consent metadata (`consentGranted == 'true'`) rather than open role reads.

## 3. Private Credentials, Zod Validation & Prompt-Injection Controls
- **Zod Environment Validation ([env.ts](server/src/config/env.ts)):** Validates all server config variables (`EnvSchema`) and masks keys (`maskSecret()`) across telemetry responses and Super Admin `/api/admin/integrations`.
- **Bundle & Git Secret Scan:** Verified **0 private API keys** (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, `SEARCH_API_KEY`, `FIREBASE_PRIVATE_KEY`) appear in Vite `dist/` bundles or git-tracked files. `.gitignore` blocks `.env*`, `*service-account*.json`, `*firebase-adminsdk*.json`, and `firebase-credentials*.json`.
- **PHI Boundary Enforcement ([llmGateway.ts](server/src/ai/llmGateway.ts)):** `allowPhiFallbackTransfer` defaults to `false`, blocking automatic transfer of PHI-tagged requests to secondary AI fallback providers.
- **Search Sanitization ([medicalSearch.ts](server/src/ai/medicalSearch.ts)):** Strips HTML tags, scripts, and instruction-override phrases (`sanitizeUntrustedSnippet()`) before external search snippets reach the AI orchestrator.

## 4. Dependency Vulnerability Audit (`npm audit`)
- Before remediation: `2 high` in root (`react-router` / `react-router-dom`) and `1 moderate` in `server/` (`uuid <11.1.1`).
- After remediation (`npm audit fix` in root + replacing `uuid` with Node.js built-in `crypto.randomUUID()` and uninstalling `uuid` from `server/`):
  - **Root `npm audit`:** `0 vulnerabilities`
  - **Server `npm audit`:** `0 vulnerabilities`

## 5. Advisory Note on Shared Keys
- API keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, `SEARCH_API_KEY`, `GOOGLE_MAPS_API_KEY`) and the Firebase Admin Service Account key (`gen-lang-client-0992758110`) shared directly in the conversation prompt should be rotated/re-issued (with domain/IP restrictions in each provider console) and updated in Vercel Environment Variables before broad production launch.

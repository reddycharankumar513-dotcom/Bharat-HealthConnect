# Bharat HealthConnect Mobile — Security & Privacy Audit (`MOBILE_SECURITY_AUDIT.md`)

**Date:** 2026-12-19 | **Verification Scope:** Automated Source Scan + Unit Security Suite

---

## Security Controls Verified

| Control | Implementation | Verification Evidence |
|---|---|---|
| **Zero Embedded Secrets** | No `FIREBASE_PRIVATE_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, or payment keys in `mobile/`. Only `EXPO_PUBLIC_*` identifiers allowed in `.env.example`. | Automated regex scan in [`tests/architecture.test.ts`](tests/architecture.test.ts) passed (`0` leaks). |
| **Encrypted Device Token Storage** | Session JWT, user object & biometric unlock preference stored via `expo-secure-store` Keychain/Keystore APIs (`services/api/client.ts`). | Verified in `tests/jest.setup.ts` + `useAuthStore.ts`. |
| **Consent & RBAC Enforcement** | Doctor chart reads call `/api/v1/patients/:id/records`; Patient consent revocations block doctor access cleanly (`403`). Self-registration blocks privileged roles (`CENTRAL_ADMIN`, etc.). | Backend integration + UI error surfacing wired cleanly. |
| **Logout Cache Wipe & Record Expiry** | Sensitive PHR records are **not cached offline by default**. Explicit opt-in sets 48h TTL (`expiresAt`), supports biometric gate (`expo-local-authentication`), and `logout()` invokes `purgeSensitiveOfflineRecords()`. | Verified in `tests/offlineSyncAndAuth.test.ts` (cache cleared post-logout). |
| **Lock-Screen Privacy Notifications** | `schedulePrivacySafeReminder()` emits generic non-PHI copy (*"Diagnostic Update Available"*) without clinical diagnoses or medication names. | Reviewed [`services/notifications/notificationService.ts`](services/notifications/notificationService.ts). |
| **Log Redaction & HTTP 429/403 Handling** | `redactSensitiveError()` strips `Bearer <jwt>` and query secrets; HTTP `429` parses `Retry-After`. Zero Razorpay or card gateway SDKs included. | Verified by unit test in `tests/offlineSyncAndAuth.test.ts`. |

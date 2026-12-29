# Bharat HealthConnect — Target `healthconnect-8d343` Firebase Configuration Report (`FIREBASE_CONFIGURATION_REPORT.md`)

**Target Firebase Project:** `healthconnect-8d343`  
**Expected Firestore Database ID:** `(default)`  
**Expected Storage Bucket:** `healthconnect-8d343.firebasestorage.app`  
**Preserved Legacy Project:** `gen-lang-client-0992758110` (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`)

---

## 1. Configuration Readiness Status

- **Codebase & Templates Updated:**
  - Normalized database ID resolution to `(default)` across [`server/src/services/firebaseAdmin.ts`](file:///d:/Projects/health%20care/server/src/services/firebaseAdmin.ts), [`server/src/config/env.ts`](file:///d:/Projects/health%20care/server/src/config/env.ts), [`src/services/firebase.ts`](file:///d:/Projects/health%20care/src/services/firebase.ts), [`mobile/services/firebase/firebaseClient.ts`](file:///d:/Projects/health%20care/mobile/services/firebase/firebaseClient.ts), [`mobile/app.config.ts`](file:///d:/Projects/health%20care/mobile/app.config.ts), [`.env.example`](file:///d:/Projects/health%20care/.env.example), [`server/.env.example`](file:///d:/Projects/health%20care/server/.env.example), and [`mobile/.env.example`](file:///d:/Projects/health%20care/mobile/.env.example).
  - Enforced strict cross-credential project matching (rejecting `FIREBASE_SERVICE_ACCOUNT_JSON`, `client_email`, `storageBucket`, `authDomain`, or legacy `ai-studio-*` database conflicts).
- **Credentials & Console Setup Status (`EXTERNALLY_BLOCKED` awaiting owner supply):**
  - No Service Account credentials or Firebase Web App config (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VAPID_PUBLIC_KEY`) for `healthconnect-8d343` exist locally yet, and the local Firebase CLI session is authenticated to the legacy Google account.
  - Once supplied, configure `server/.env`, `.env`, `mobile/.env`, Vercel Preview -> Production, and run `firebase deploy --only firestore:rules,firestore:indexes,storage` on `healthconnect-8d343`.

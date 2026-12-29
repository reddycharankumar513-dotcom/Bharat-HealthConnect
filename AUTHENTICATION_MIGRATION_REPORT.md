# Bharat HealthConnect — Authentication Migration Report (`AUTHENTICATION_MIGRATION_REPORT.md`)

**Target Project:** `healthconnect-2773d`  
**Date:** 2026-12-28

---

## 1. Architecture & Dual-Path Session Handling

Bharat HealthConnect supports two complementary authentication mechanisms (`server/src/routes/auth.routes.ts`, `server/src/middleware/auth.ts`, `src/pages/auth/LoginPage.tsx`):
1. **Firebase Authentication ID Token Exchange (`POST /api/auth/firebase-session`):** When `VITE_FIREBASE_API_KEY` & `VITE_FIREBASE_PROJECT_ID` are configured, the frontend authenticates via Firebase Auth (`signInWithEmailAndPassword` / `signInWithPopup`) and exchanges the verified Firebase ID token for a role-authorized Bharat HealthConnect session.
2. **Database-Backed Credential Login (`POST /api/auth/login`):** Validates email/phone against Firestore `users` with `bcryptjs` password hashes (`passwordHash` is never returned or exported) and issues signed `HS256` JWTs paired with server-enforced RBAC permissions (`ROLE_MATRIX`).

---

## 2. Live Verification Results on `healthconnect-2773d`

### A. Database-Backed Auth & RBAC (Verified Working Live)
Executed live Express requests against `healthconnect-2773d` (`default` Firestore):
- `POST /api/auth/login` returned **HTTP `200`** across all 9 tested roles:
  `PATIENT`, `DOCTOR`, `PHARMACIST`, `LAB_STAFF`, `HOSPITAL_ADMIN`, `ASHA_WORKER`, `CENTRAL_ADMIN`, `NATIONAL_HEALTH_ADMIN`, `STATE_HEALTH_ADMIN`.
- Unauthenticated `GET /api/v1/government/national/overview` returned **HTTP `401`**.
- Unauthorized `PATIENT` call to `GET /api/v1/government/national/overview` returned **HTTP `403`**.

### B. Firebase Identity Platform / Firebase Auth (Pending Console Initialization)
Empirical probes on `healthconnect-2773d`:
- `admin.auth().listUsers(5)` -> `NOT_READY (auth/configuration-not-found)`
- `GET https://identitytoolkit.googleapis.com/admin/v2/projects/healthconnect-2773d/config` -> `HTTP 404 CONFIGURATION_NOT_FOUND`
- `GET https://firebase.googleapis.com/v1beta1/projects/healthconnect-2773d/webApps` -> `HTTP 200 {}` (no Web App created yet)

To avoid a mismatched Web SDK error (where old-project `VITE_FIREBASE_API_KEY` fails against `healthconnect-2773d`), stale legacy Web SDK client keys were cleared from `.env`, `server/.env` (`PUSH_VAPID_PUBLIC_KEY`), and Vercel `Preview` so login cleanly falls back to `POST /api/auth/login` until Firebase Auth + Web App are enabled in the `healthconnect-2773d` Console.

---

## 3. Steps to Activate Firebase Auth on `healthconnect-2773d`

1. In Firebase Console (`healthconnect-2773d`) -> **Build -> Authentication -> Get Started**.
2. Enable **Email/Password** and **Google** providers.
3. Under **Authentication -> Settings -> Authorized domains**, add `bharat-healthconnect.vercel.app`, `localhost`, and Vercel preview domains.
4. Register a **Web App** in Project Settings and populate `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID`, and `VITE_FIREBASE_MESSAGING_SENDER_ID`.
5. Run `npm --prefix server run seed:all` to run `syncDemoFirebaseAuthAccounts` and provision Firebase Auth accounts + custom `{ role }` claims cleanly.

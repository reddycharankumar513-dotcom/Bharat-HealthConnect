# Bharat HealthConnect — Firebase Security & RBAC Report (`FIREBASE_SECURITY_REPORT.md`)

**Target Project:** `healthconnect-2773d`  
**Date:** 2026-12-28

---

## 1. Security Controls Verified

- **Credential Hygiene:** Service Account JSON private key (`healthconnect-2773d`) and `.env` / `server/.env` files are excluded from Git by `.gitignore` (`*firebase-adminsdk*.json`, `.env*`, `server/backups/`). Legacy client Web SDK keys from `gen-lang-client-0992758110` were cleared from local `.env`, `server/.env`, and Vercel `Preview` so no stale key contamination remains.
- **Firestore Security Rules (`firestore.rules`):** Deny-by-default rules enforce `request.auth != null` and custom role claims (`request.auth.token.role`, `laboratoryId`, ownership checks) for clinical, prescription, lab, and consent collections.
- **Storage Security Rules (`storage.rules`):** Private object rules block all unauthenticated/public access to `medical-images`, `lab-reports`, `prescriptions`, and `insurance-docs`.
- **Server-Side RBAC & Consent Verification:**
  - Verified live HTTP `401` on unauthenticated `/api/v1/government/national/overview`.
  - Verified live HTTP `403` when an authenticated `PATIENT` requests restricted government endpoints.
  - Confirmed `npm --prefix server test` passes all RBAC, consent gating (`findActiveConsentBetween`), PHI redaction for government roles, and audit logging assertions.

---

## 2. Rules Deployment Status

- `.firebaserc` created (`"default": "healthconnect-2773d"`).
- Updated `firestore.indexes.json` and existing `firestore.rules` + `storage.rules` are ready for deployment once Firebase CLI is logged in under the `healthconnect-2773d` owner Google account:
  ```bash
  firebase login --reauth
  firebase use healthconnect-2773d
  firebase deploy --only firestore:rules,firestore:indexes,storage
  ```

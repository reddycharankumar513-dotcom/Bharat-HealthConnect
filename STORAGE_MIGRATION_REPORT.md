# Bharat HealthConnect — Storage Migration Report (`STORAGE_MIGRATION_REPORT.md`)

**Target Storage Bucket:** `healthconnect-2773d.firebasestorage.app`  
**Date:** 2026-12-28

---

## 1. Empirical Status on `healthconnect-2773d`

Probed Google Cloud Storage and Firebase Storage Admin SDK on `healthconnect-2773d`:
- `GET https://storage.googleapis.com/storage/v1/b?project=healthconnect-2773d` returned `200 { "kind": "storage#buckets" }` (no Storage buckets provisioned yet).
- `storage.bucket('healthconnect-2773d.firebasestorage.app').exists()` returned `false` (`BUCKET_NOT_FOUND`).
- Cloud Billing API probe (`https://cloudbilling.googleapis.com/v1/projects/healthconnect-2773d/billingInfo`) returned `403` (`cloudbilling.googleapis.com` disabled). Note: Cloud Storage initialization in newer Firebase projects often requires activating Storage inside Firebase Console and checking plan requirements — billing was **not** enabled automatically.

---

## 2. Privacy & Runtime Behavior

- **`storage.rules`:** Configures strict deny-by-default private access for `medical-images/**`, `lab-reports/**`, `prescriptions/**`, and `insurance-docs/**` (all unauthenticated/public reads denied).
- **`server/src/services/privateStorage.ts`:** Attempts private upload to `FIREBASE_STORAGE_BUCKET` (`public: false`, `cacheControl: 'private, no-store, max-age=0'`) and logs a warning and falls back gracefully to `LOCAL_PRIVATE_FS` when the bucket is unavailable. Prescriptions and lab reports remain downloadable via authenticated backend PDF streaming endpoints (`/api/v1/prescriptions/:id/pdf`, `/api/v1/labs/reports/:id/pdf`).

---

## 3. Activation Checklist

1. In Firebase Console (`healthconnect-2773d`), open **Build -> Storage -> Get Started** (confirm free-tier / billing terms in Console).
2. Confirm bucket name `healthconnect-2773d.firebasestorage.app` matches `FIREBASE_STORAGE_BUCKET` and `VITE_FIREBASE_STORAGE_BUCKET`.
3. Deploy rules using the target Google account: `firebase deploy --only storage`.

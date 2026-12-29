# Bharat HealthConnect — Firebase Migration Rollback Guide (`FIREBASE_ROLLBACK_GUIDE.md`)

**Source Project (Intact Rollback Target):** `gen-lang-client-0992758110` (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`)  
**Target Project:** `healthconnect-2773d` (`default`)  
**Vercel Production Safety:** Vercel `Production` env vars and `https://bharat-healthconnect.vercel.app/` were preserved untouched during Preview verification.

---

## 1. Non-Destructive Safeguards

- No documents, Auth users, or Storage files were deleted from `gen-lang-client-0992758110`.
- Previous local environment backups were saved outside the repository before modification.

---

## 2. Immediate Vercel Production Rollback (If Cutover Occurs)

1. In Vercel Dashboard (**bharat-healthconnect -> Deployments**), locate the last verified Production deployment on `gen-lang-client-0992758110` and select **Promote to Production / Instant Rollback**.
2. Restore `FIREBASE_PROJECT_ID`, `FIREBASE_DATABASE_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_STORAGE_BUCKET`, and `VITE_FIREBASE_*` in Vercel **Production** if they were updated prior to rollback.

---

## 3. Local Environment & CLI Rollback

1. Restore the prior `.env` and `server/.env` values (`FIREBASE_PROJECT_ID=gen-lang-client-0992758110`, `FIREBASE_DATABASE_ID=ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`, and prior Service Account / Web SDK keys).
2. Switch Firebase CLI project alias if needed:
   ```bash
   firebase use gen-lang-client-0992758110
   ```
3. Run `npm --prefix server run firebase:verify` to confirm `projectId` and `databaseId` connectivity cleanly.

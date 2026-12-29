# Bharat HealthConnect — Firebase Configuration Guide (`FIREBASE_CONFIGURATION_GUIDE.md`)

**Target Firebase Project:** `healthconnect-2773d`  
**Firestore Database ID:** `default` (native mode, `nam5`)  
**Storage Bucket:** `healthconnect-2773d.firebasestorage.app`  
**Auth Domain:** `healthconnect-2773d.firebaseapp.com`

---

## 1. Local & Vercel Environment Variables (Reference Only — No Secrets Committed)

### Backend (`server/.env` & Vercel `Secret` variables)

| Variable | Value / Source | Notes |
|---|---|---|
| `DATABASE_PROVIDER` | `FIREBASE_FIRESTORE` | Primary operational persistence |
| `FIREBASE_PROJECT_ID` | `healthconnect-2773d` | Target project ID |
| `FIREBASE_DATABASE_ID` | `default` | Exact DB resource ID verified via Firestore API |
| `FIREBASE_AUTH_DOMAIN` | `healthconnect-2773d.firebaseapp.com` | Firebase Auth domain |
| `FIREBASE_STORAGE_BUCKET` | `healthconnect-2773d.firebasestorage.app` | Private medical file bucket |
| `FIREBASE_CLIENT_EMAIL` | Service account `client_email` | Supplied securely via env only |
| `FIREBASE_PRIVATE_KEY` | Service account `private_key` | Normalized `\n` newlines supported |
| `PUSH_VAPID_PUBLIC_KEY` | New project Web Push public key | Set once FCM Web Push cert is generated |

### Frontend (`.env` & Vercel `Config` variables)

| Variable | Target Value | Status |
|---|---|---|
| `VITE_API_URL` | `/api` | Active |
| `VITE_FIREBASE_PROJECT_ID` | `healthconnect-2773d` | Set |
| `VITE_FIREBASE_FIRESTORE_DATABASE_ID` | `default` | Set |
| `VITE_FIREBASE_AUTH_DOMAIN` | `healthconnect-2773d.firebaseapp.com` | Set |
| `VITE_FIREBASE_STORAGE_BUCKET` | `healthconnect-2773d.firebasestorage.app` | Set |
| `VITE_FIREBASE_API_KEY` | `<from Console Web App>` | Pending Console Web App registration |
| `VITE_FIREBASE_APP_ID` | `<from Console Web App>` | Pending Console Web App registration |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `1037393879617` (verify in Web App) | Pending Console Web App registration |
| `VITE_FIREBASE_VAPID_KEY` | `<from Cloud Messaging tab>` | Pending Console setup |
| `VITE_FIREBASE_OAUTH_CLIENT_ID` | `<from Google Sign-In config>` | Optional for Google OAuth |
| `VITE_FIREBASE_USE_EMULATOR` | `false` | Set `true` only for local Emulator runs |

### Mobile (`mobile/.env`)

Mirror `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=healthconnect-2773d.firebaseapp.com`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID=healthconnect-2773d`, `EXPO_PUBLIC_FIREBASE_DATABASE_ID=default`, `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=healthconnect-2773d.firebasestorage.app`, `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, and `EXPO_PUBLIC_FIREBASE_APP_ID`.

---

## 2. Database Naming Note Discovered During Migration

Google Cloud Firestore projects created via the newer Console flow may provision the primary database resource as `projects/<project>/databases/default` (without parentheses) rather than `(default)`.  
Both `server/src/services/firebaseAdmin.ts` and `src/services/firebase.ts` pass `'default'` cleanly to `initializeFirestore(app, settings, 'default')` and `getFirestore(app, 'default')`. Keep `FIREBASE_DATABASE_ID=default` and `VITE_FIREBASE_FIRESTORE_DATABASE_ID=default`.

---

## 3. Useful CLI Commands

```bash
# Verify live connectivity, 91 collection counts, Auth, and Storage readiness
npm --prefix server run firebase:verify

# Export sanitized JSON backup of Firestore collections into server/backups/ (gitignored)
npm --prefix server run firebase:backup

# Seed and validate synthetic dataset
npm run seed:all
npm run seed:validate
```

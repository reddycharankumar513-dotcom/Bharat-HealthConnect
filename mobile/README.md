# Bharat HealthConnect Mobile (Android-First v1)

> **One Nation. One Connected Healthcare Ecosystem.**

Native Android/iOS mobile application built with **React Native, Expo SDK 53 (`0.79.6`), TypeScript, Expo Router, Zustand, TanStack Query, Expo SQLite (`@noble/ciphers` AES-256-GCM encryption at rest), Expo SecureStore, Expo Speech & Speech Recognition, Camera, Location, and Notifications**, connected to the shared Express + Firebase backend (`https://bharat-healthconnect.vercel.app` or local/staging `EXPO_PUBLIC_API_BASE_URL`).

---

## Mobile v1 Scope

- **Primary Modules:**
  - **Patient (`/(patient)/*`):** Home overview, category -> hospital -> doctor -> live DB availability booking & rescheduling, Pharmacy Cash/POS medicine ordering & order tracking, nearby hospitals, diagnostic test booking, Digital Health Records (Prescriptions + Lab Reports with PDF download/share), ABHA Consent Requests (Approve / Reject / Revoke), encrypted offline PHR cache (48h TTL + logout key purge), DPDP Privacy & Account Deletion controls.
  - **Doctor (`/(doctor)/*`):** OPD queue & live availability toggle, multi-medicine e-Prescription & lab referral writer, PDF prescription export, consent-gated patient chart reader (`HTTP 403` enforced -> inline ABHA Consent Request flow).
  - **Public Emergency SOS (`/(emergency)/sos`):** Accessible without login or payments; `112` & `108` direct phone dialers, GPS capture / manual landmark fallback, backend-aligned dispatch + `X-SOS-Token` cancellation/tracking, nearby ER hospitals, and offline WHO/ICMR first-aid protocol.
  - **Multilingual AI & Voice (`/assistant`):** Native Android speech recognition (`expo-speech-recognition`) + `expo-speech` TTS across **English (`en-IN`)**, **Hindi (`hi-IN`)**, and **Telugu (`te-IN`)**, lab report file/text explanation, pinned non-diagnosis disclaimer, and deterministic `108` / `112` red-flag bypass.
- **Lightweight Workflow Demo Screens:**
  - **Pharmacist (`/(pharmacy)/dashboard`, `/(pharmacy)/scanner`):** Search by `BHC-RX-...` ID, camera QR batch & prescription verification (`BHC-VRF-...`), FEFO atomic dispensing (`409` double-dispense guard).
  - **Lab Technician / Admin (`/(laboratory)/dashboard`, `/(laboratory)/bench`):** Specimen collection status updates, structured analyte entry with reference ranges/flags, original PDF attachment, and generated PDF download/share.
- **Web-Only Modules:** Hospital Administration (`IPD`, `OT`, `HR`, `Finance`, `Maintenance`, `Blood Bank`, `Insurance`) and Government Command Centres remain Web Only on the desktop portal (`https://bharat-healthconnect.vercel.app`).

---

## Environment Setup

Copy `mobile/.env.example` to `mobile/.env` and configure:

```bash
EXPO_PUBLIC_APP_NAME=Bharat HealthConnect
EXPO_PUBLIC_API_BASE_URL=https://bharat-healthconnect.vercel.app
EXPO_PUBLIC_FIREBASE_PROJECT_ID=healthconnect-8d343
EXPO_PUBLIC_FIREBASE_DATABASE_ID=(default)
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=healthconnect-8d343.firebaseapp.com
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=healthconnect-8d343.firebasestorage.app
EXPO_PUBLIC_FIREBASE_API_KEY=<your-firebase-web-api-key>
EXPO_PUBLIC_FIREBASE_APP_ID=<your-firebase-android-or-web-app-id>
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=<your-firebase-web-oauth-client-id>
```

### Enabling Android Google Sign-In
1. In Firebase Console (`healthconnect-8d343`), register an Android app with package `com.bharathealthconnect.app`.
2. Add your keystore **SHA-1** fingerprint (debug or release upload key) in Firebase Project Settings.
3. Copy the **Web Client ID** (Auto-created under Authentication -> Sign-in method -> Google -> Web SDK configuration) into `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
4. Optionally place `google-services.json` inside `mobile/` if building with the Firebase Google Services Gradle plugin.

---

## Verification & Testing Commands

```bash
cd mobile
npm run typecheck           # TypeScript check (tsc --noEmit)
npm run lint                # Expo ESLint check
npm test                    # Jest & React Native Testing Library
npx expo-doctor             # Expo SDK 53 dependency & config check
npx expo export --platform android --output-dir _check
```

---

## Building the Android APK

### Option A: Local Android Gradle Release APK (Zero Cloud Queue Required)
Requires **Java 17+** and **Android SDK** (`ANDROID_HOME`):

```bash
cd mobile
npx expo prebuild --platform android   # Only needed if native dependencies change
cd android
./gradlew assembleRelease
```

The signed APK is output to:
`mobile/android/app/build/outputs/apk/release/app-release.apk`

### Option B: EAS Cloud Build (Preview APK)
Requires an authenticated Expo EAS project ID (`EXPO_PUBLIC_EAS_PROJECT_ID`):

```bash
cd mobile
eas build --platform android --profile preview
```

# Bharat HealthConnect Mobile — Android & iOS Deployment Guide (`DEPLOYMENT_GUIDE.md`)

**Package / Bundle Identifier:** `com.bharathealthconnect.app` · **URL Scheme:** `bharathealthconnect://`

---

## 1. Local & Cloud Build Commands

### Run Locally in Expo Go / Development Server
```bash
cd mobile
cp .env.example .env
# Fill in public EXPO_PUBLIC_FIREBASE_API_KEY & EXPO_PUBLIC_FIREBASE_APP_ID
npm install --legacy-peer-deps
npx expo start
```

### Build Installable Android APK & Play Store AAB (Expo EAS Cloud or Local Android SDK)
> **Host Prerequisite Note:** Generating native Android `.apk`/`.aab` locally (`npx expo run:android`) requires **Android Studio / Android SDK (`ANDROID_HOME`) + Gradle + JDK 17**. When unavailable locally, use Expo EAS Cloud Build:
```bash
cd mobile
npx eas login
npx eas build:configure
# Internal testing APK:
npx eas build --platform android --profile preview
# Google Play Store App Bundle (.aab):
npx eas build --platform android --profile production
```

### Build iOS Simulator / App Store IPA (Requires macOS Xcode or EAS Cloud)
```bash
cd mobile
npx eas build --platform ios --profile development
npx eas build --platform ios --profile production
```

---

## 2. Google Play Data Safety & Privacy Policy Checklist
- **Authentication & Identity:** Email/phone & Firebase session JWT encrypted on device (`expo-secure-store`).
- **Health Info & Medical Records:** Sensitive PHR records stay server-side by default; optional offline caching requires explicit patient opt-in, auto-expires in 48 hours, and purges on logout.
- **Location Data:** Used strictly during Emergency SOS (`ACCESS_FINE_LOCATION` foreground only) and facility discovery; stopped outside SOS flows.
- **Microphone & Camera:** Requested strictly on user tap for multilingual voice assistant or QR/clinical document upload.
- **Payments:** **Zero** card/UPI/Razorpay SDKs bundled (`OFFLINE_BILLING_ONLY`).
- **Store Publishing Rule:** Do not run `eas submit` without explicit written sign-off.

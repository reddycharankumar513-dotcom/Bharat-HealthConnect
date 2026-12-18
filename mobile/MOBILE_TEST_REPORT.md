# Bharat HealthConnect Mobile — Automated Test & Bundle Verification Report (`MOBILE_TEST_REPORT.md`)

**Execution Date:** 2026-12-19 | **Host Environment:** Windows (`Node v24.13.1`, `JDK 17.0.17`, `EAS CLI 28.5.0`)

---

## 1. Executed Checks & Empirical Outcomes

| Check | Command | Result | Observed Details |
|---|---|---|---|
| **TypeScript Static Check** | `npx tsc --noEmit` | **PASS (`rc=0`)** | 0 type errors across `app/`, `components/`, `services/`, `stores/`, `database/`, `locales/`, `tests/`. |
| **Jest & React Native Testing Library** | `npx jest --coverage` | **PASS (`rc=0`)** | **3 / 3 test suites passed**, **12 / 12 tests passed** (`0` failed, `0` skipped) in `36.57s`. Covers all 15 RBAC roles, all 28 workspace routes, 6-language safety keys, zero secret scan, SQLite logout purge, offline queue conflict (`409`), Expo Go vs Dev Build model gating, non-silent Telugu voice fallback, and RTL screen rendering (`Login`, `Onboarding`, `Emergency SOS`). |
| **Android Hermes Bundle Export** | `npx expo export --platform android` | **PASS (`rc=0`)** | Bundled **3,276 modules** (`21.4s`) into Android Hermes `.hbc` (`7,809.8 KB`), total export size **7.64 MB** (`query-string@9.1.1` verified Hermes-compatible). |
| **iOS Hermes Bundle Export** | `npx expo export --platform ios` | **PASS (`rc=0`)** | Bundled **3,273 modules** into iOS Hermes `.hbc` (`7,802.0 KB`), total export size **7.63 MB**. |
| **Brand Icons & Splash Assets** | Pillow PNG Generator (`1024px`, `512px`, `96px`, `48px`) | **PASS (`rc=0`)** | `icon.png`, `adaptive-icon.png`, `splash-icon.png`, `notification-icon.png`, `favicon.png` bundled cleanly. |

---

## 2. Host Toolchain & External Execution Disclosures (Unfabricated)

| Item | Host Reality | Honest Status |
|---|---|---|
| **Local Android APK / Gradle Build (`expo run:android`)** | Host reports `ANDROID_HOME=None`, `where adb` missing, `where gradle` missing. | **Blocked Locally (Install Android Studio SDK or run EAS Cloud `eas build --platform android --profile preview`)** |
| **Local iOS IPA / Simulator (`expo run:ios`)** | Host OS is Windows (`macOS` + `Xcode` unavailable). | **Blocked Locally (Use macOS Xcode or EAS Cloud iOS build)** |
| **Live Physical Device / Emulator UI & Performance Run** | No Android emulator / iOS simulator or connected device on host. | **Not Tested on Device** (Startup RAM, battery & real-device TTS playback remain to be measured on target hardware). |
| **MedVision Clinical CNN Weights** | `datasets/` contains zero chest X-ray, brain MRI, or skin image datasets. | **Quality-Gate Only** (`RESEARCH_QUALITY_GATE_ONLY`, routes uploads cleanly to clinician review). |

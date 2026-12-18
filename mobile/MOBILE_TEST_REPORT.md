# Bharat HealthConnect Mobile — Automated Test & APK Verification Report (`MOBILE_TEST_REPORT.md`)

**Execution Date:** 2026-12-19 | **Host Environment:** Windows (`Node v24.13.1`, `JDK 17.0.17`, Android SDK 35 + Build Tools 35.0.0 + NDK 27.1.12297006, `EAS CLI 28.5.0`)

---

## 1. Executed Checks & Empirical Outcomes

| Check | Command | Result | Observed Details |
|---|---|---|---|
| **TypeScript Static Check** | `npx tsc --noEmit` | **PASS (`rc=0`)** | 0 type errors across `app/`, `components/`, `services/`, `stores/`, `database/`, `locales/`, `tests/`. |
| **Jest & React Native Testing Library** | `npx jest --coverage` | **PASS (`rc=0`)** | **3 / 3 test suites passed**, **12 / 12 tests passed** (`0` failed, `0` skipped). Covers all 15 RBAC roles, 28 workspaces, 6-language safety keys, zero secret scan, SQLite logout purge, offline queue conflict (`409`), Expo Go vs Dev Build model gating, non-silent Telugu voice fallback, and RTL screen rendering. |
| **Android Hermes Bundle Export** | `npx expo export --platform android` | **PASS (`rc=0`)** | Bundled **3,276 modules** (`21.4s`) into Android Hermes `.hbc` (`7,809.8 KB`), total export **7.64 MB** (`query-string@9.1.1`). |
| **Android Release APK Compilation** | `gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a` | **PASS (`rc=0`)** | **`BUILD SUCCESSFUL`** (`562` tasks). Compiled [`mobile/android/app/build/outputs/apk/release/app-release.apk`](android/app/build/outputs/apk/release/app-release.apk) & [`mobile/Bharat-HealthConnect-v1.0.0-arm64.apk`](Bharat-HealthConnect-v1.0.0-arm64.apk) (**43,759,594 bytes / 41.73 MB**). |
| **APK Signature & Manifest Audit** | `apksigner verify --verbose` & `aapt2 dump badging` | **PASS (`rc=0`)** | APK Signature Scheme v2 verified (`1` signer); `package='com.bharathealthconnect.app'`, `versionCode='1'`, `versionName='1.0.0'`, `minSdkVersion='24'`, `targetSdkVersion='35'`. SHA-256: `c6feddc14a099b1fe2f70e515d96f3da52c0c0747a510aab49b39c631f73863f`. |
| **iOS Hermes Bundle Export** | `npx expo export --platform ios` | **PASS (`rc=0`)** | Bundled **3,273 modules** into iOS Hermes `.hbc` (`7,802.0 KB`), total export **7.63 MB**. |

---

## 2. Remaining External / Hardware Limits (Unfabricated)

| Item | Host Reality | Honest Status |
|---|---|---|
| **Local iOS IPA / Simulator (`expo run:ios`)** | Host OS is Windows (`macOS` + `Xcode` unavailable). | **Blocked Locally (Use macOS Xcode or EAS Cloud iOS build)** |
| **Live Physical Device / Emulator UI & Runtime Telemetry** | No Android emulator / iOS simulator or USB device attached on host. | **Not Tested on Device** (Startup RAM, battery & live-device TTS playback should be verified on Android hardware after installing the APK). |
| **Production Play Store Release Keystore** | Release APK currently signs with Android standard debug keystore (`signingConfigs.debug`) per `expo prebuild` defaults for direct sideload installation. | **Replace with private upload keystore before Play Store AAB submission.** |
| **MedVision Clinical CNN Weights** | `datasets/` contains zero chest X-ray, brain MRI, or skin image datasets. | **Quality-Gate Only** (`RESEARCH_QUALITY_GATE_ONLY`, routes uploads cleanly to clinician review). |

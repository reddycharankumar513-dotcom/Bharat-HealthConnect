# Bharat HealthConnect Mobile — Automated Test & APK Verification Report (`MOBILE_TEST_REPORT.md`)

**Execution Date:** 2026-12-29 | **Host Environment:** Windows (`Node v24.13.1`, `JDK 17.0.17`, Android SDK 35 + Build Tools 35.0.0 + NDK 27.1.12297006)

---

## 1. Executed Checks & Empirical Outcomes

| Check | Command | Result | Observed Details |
|---|---|---|---|
| **TypeScript Static Check** | `npx tsc --noEmit` | **PASS (`rc=0`)** | 0 type errors across `app/`, `components/`, `services/`, `stores/`, `database/`, `locales/`, `tests/`. |
| **Jest & React Native Testing Library** | `npx jest --coverage` | **PASS (`rc=0`)** | **4 / 4 test suites passed**, **16 / 16 tests passed** (`0` failed, `0` skipped; `46.6%` stmts / `47.8%` lines). Covers all **29 RBAC roles**, **37 workspaces** (incl. Government, GIS, Surveillance, ASHA/PHC, Maternal/Child, MMU, Specialist), deep-link RBAC isolation, 12-language status registry, zero secret scan, SQLite logout purge, offline queue conflict (`409`), `503 DATABASE_QUOTA_EXCEEDED`, GET deduplication, Expo Go vs Dev Build model gating, non-silent Telugu voice fallback, and RTL screen rendering. |
| **Android Hermes Bundle Export** | `npx expo export --platform android` | **PASS (`rc=0`)** | Bundled **3,292 modules** (`90.9s`) into Android Hermes `.hbc` (`8.12 MB`). |
| **Android Release APK Compilation** | `gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon` | **PASS (`rc=0`)** | **`BUILD SUCCESSFUL` in `2m 21s`** (`562` actionable tasks). Compiled [`mobile/android/app/build/outputs/apk/release/app-release.apk`](android/app/build/outputs/apk/release/app-release.apk) & [`mobile/Bharat-HealthConnect-v1.0.0-arm64.apk`](Bharat-HealthConnect-v1.0.0-arm64.apk) (**43,837,670 bytes / 41.81 MB** `arm64-v8a` release APK; `package='com.bharathealthconnect.app'`, `minSdkVersion=24`, `targetSdkVersion=35`). `apksigner verify` passed (APK Signature Scheme v2, `1` signer). SHA-256: `155388BE2A27B0F606404C0B704B2AF1BE3085C29487546D57535612845E6F93`. |

---

## 2. Remaining External / Hardware Limits (Unfabricated)

| Item | Host Reality | Honest Status |
|---|---|---|
| **Local iOS IPA / Simulator (`expo run:ios`)** | Host OS is Windows (`macOS` + `Xcode` unavailable). | **Blocked Locally (Use macOS Xcode or EAS Cloud iOS build)** |
| **Live Physical Device / Emulator UI & Runtime Telemetry** | No Android emulator / iOS simulator or USB device attached on host. | **Not Tested on Device** (Startup RAM, battery & live-device TTS playback should be verified on Android hardware after installing the APK). |
| **Production Play Store Release Keystore** | Release APK currently signs with Android standard debug keystore (`signingConfigs.debug`) per `expo prebuild` defaults for direct sideload installation. | **Replace with private upload keystore before Play Store AAB submission.** |
| **MedVision Clinical CNN Weights** | `datasets/` contains zero chest X-ray, brain MRI, or skin image datasets. | **Quality-Gate Only** (`RESEARCH_QUALITY_GATE_ONLY`, routes uploads cleanly to clinician review). |

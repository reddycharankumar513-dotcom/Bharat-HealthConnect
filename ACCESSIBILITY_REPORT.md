# Bharat HealthConnect — Accessibility, Multilingual & Mobile Report (`ACCESSIBILITY_REPORT.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Audited Date:** 2026-12-19 (`lighthouse@13.9.0` + Chrome Playwright Verified)

---

## 1. Multilingual Localization (`en-IN`, `hi-IN`, `te-IN`)
- Centralized `i18next` and `react-i18next` resources in [i18n.ts](src/utils/i18n.ts) wired to [AppContext.tsx](src/context/AppContext.tsx) (`bhc_language` persistent preference) and [LanguageSelector.tsx](src/components/common/LanguageSelector.tsx).
- **Automated Translation Audit (`tests/phase2.vitest.test.ts`):** Verified **100% key parity** (zero missing keys) across `en-IN`, `hi-IN` (Devanagari), and `te-IN` (Telugu), including Rural Mode, Consent, FHIR Sharing, Lab/Rx portals, Onboarding, validation/loading/empty states.
- **Clinical Safety Preservation:** Prescription medicine names remain in standard clinical English (`drugNameNotice`) to prevent dispensing ambiguity.

---

## 2. Multilingual Voice Output & Input
- **Speech Synthesis (`ClinicalVoiceBar.tsx` + `i18n.ts`):** Web Speech API with `voiceschanged` listener, Speak / Pause / Resume / Stop, adjustable rate (`0.8x`, `1.0x`, `1.2x`), language selector (`en-IN`, `hi-IN`, `te-IN`), overlap cancellation, and voice-pack indicator wired across:
  - Patient Dashboard summary & Simplified Rural Mode ([PatientDashboard.tsx](src/pages/patient/PatientDashboard.tsx))
  - Prescriptions, Timeline & Consent instructions ([PatientMedicalRecordsPage.tsx](src/pages/patient/PatientMedicalRecordsPage.tsx))
  - Diagnostic Report findings modal ([PatientReportsPage.tsx](src/pages/patient/PatientReportsPage.tsx))
  - AI Assistant / Copilot, Report Analyzer, Appointments, Emergency & 5-step Onboarding Wizard
- **Non-Silent Fallback:** When browser OS voices for `te-IN`/`hi-IN` are absent in headless Windows Chrome (`totalVoices: 0`), `speakClinicalText` refuses silent English substitution and triggers an explicit localized banner (`voiceFallbackNotice`).
- **Audible Device Limitation:** Physical OS `te-IN`/`hi-IN` speech playback cannot emit audio inside this headless server sandbox without installed OS language voice packs.

---

## 3. Rural Simplified Mode & 5-Step Onboarding
- **Simplified Rural Mode ([PatientDashboard.tsx](src/pages/patient/PatientDashboard.tsx)):** Persistent toggle providing oversized high-contrast icon tiles (`min-h-[84px]`) for *Book Doctor*, *My Health Records*, *My Prescriptions*, *My Lab Reports*, *AI Assistant*, and *Emergency Help (112)* with voice guidance.
- **First-Run Onboarding ([OnboardingWizard.tsx](src/components/common/OnboardingWizard.tsx)):** 5-step localized wizard (Language -> Dashboard -> Find Doctor -> Prescriptions & Lab Reports -> AI & Emergency SOS) with Back/Next/Skip/Finish, Read Aloud button, persistent completion flag, and replay trigger.

---

## 4. Multi-Viewport Responsive & Lighthouse Accessibility Scores
Verified against the production Vite `dist/` bundle via Chrome Playwright (`tests/e2e/playwright-e2e.mjs`) and Google Lighthouse (`lighthouse@13.9.0`):

- **Playwright Multi-Viewport Responsive Checks (`0px` Horizontal Overflow):**
  - `360x780` zero-overflow verified across `/`, `/login`, `/hospitals`, `/doctors`, `/emergency`, `/verify`, `/patient`, `/patient` (Rural Mode), `/patient/appointments`, `/patient/records`, `/patient/report-analyzer`, `/assistant`, `/laboratory/samples`, `/laboratory/technician`, `/doctor`.
  - `/doctor` (including *FHIR Import & Consent* tab) verified at `360px`, `375px`, `390px`, `414px`, and `768px` with zero horizontal overflow.

- **Measured Google Lighthouse Accessibility Scores (Target `>= 90`):**

| Route | Score | Status |
|---|---|---|
| `/` (Landing Page) | **96 / 100** | Pass |
| `/login` (Sign In & Sandbox Switcher) | **95 / 100** | Pass |
| `/emergency` (Public SOS & 112/108) | **96 / 100** | Pass |
| `/hospitals` (Hospital Discovery) | **96 / 100** | Pass |
| `/verify` (QR Record Verification) | **95 / 100** | Pass |

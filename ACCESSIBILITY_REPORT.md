# Bharat HealthConnect — Accessibility, Multilingual & Mobile Report (`ACCESSIBILITY_REPORT.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Audited Scope:** Phase-2 R5 Implementation (Chrome Playwright + Google Lighthouse v13.9.0 Verified)

---

## 1. Multilingual Architecture (`en-IN`, `hi-IN`, `te-IN`)
- Centralized dictionary and helpers in [i18n.ts](src/utils/i18n.ts) wired to `AppContext` (`bhc_language`) and [LanguageSelector.tsx](src/components/common/LanguageSelector.tsx).
- Localized core user flows across `Navbar.tsx`, `LoginPage.tsx`, `PatientDashboard.tsx`, `PatientAppointmentsPage.tsx`, `PatientReportsPage.tsx`, `PatientMedicalRecordsPage.tsx`, `DoctorSearchPage.tsx`, `HospitalDiscoveryPage.tsx`, `EmergencyPage.tsx`, `AIReportAnalyzerPage.tsx`, `AIAssistantModal.tsx`, and `OnboardingWizard.tsx`.
- **Clinical Safety Preservation:** Medication and active salt names remain in clinical English with an explicit notice (`drugNameNotice`) to avoid translation-induced dispensing ambiguity.
- Regional fonts (`Noto Sans Devanagari`, `Noto Sans Telugu`, `Plus Jakarta Sans`, `Inter`, `JetBrains Mono`) are configured in `index.html`.

---

## 2. Voice Output & Non-Silent Speech Synthesis Fallback
- **Web Speech Readout (`speakClinicalText` / `getSpeechVoiceStatus` / `stopClinicalSpeech`):** Uses browser `window.speechSynthesis` mapped to `en-IN`, `hi-IN`, `te-IN` across `AIAssistantModal.tsx`, `PatientDashboard.tsx`, `AIReportAnalyzerPage.tsx`, `EmergencyPage.tsx`, and `OnboardingWizard.tsx`.
- **Verified OS Voice Check (`speechSynthesis.getVoices()` in Chrome):** Returned `supported: true, totalVoices: 0` in the headless Windows Chrome test runtime (OS language packs `te-IN` / `hi-IN` not installed).
- **Non-Silent Fallback Behavior:** When `supported: false` or matching regional OS voice count is `0`, `speakClinicalText` fires an explicit informational banner/toast (`voiceFallbackNotice`) explaining OS voice-pack absence while continuing visual transcript/response rendering rather than failing silently.

---

## 3. Verified 360px Mobile Responsive Audit (Chrome Playwright)
Tested against compiled production Vite build at `360x780` viewport using Chromium (`playwright` + system Chrome):

| Route | `scrollWidth` | `innerWidth` | Horizontal Overflow | Result |
|---|---|---|---|---|
| `/` | 360 px | 360 px | **0 px** | Pass |
| `/login` | 360 px | 360 px | **0 px** | Pass |
| `/hospitals` | 360 px | 360 px | **0 px** | Pass |
| `/doctors` | 360 px | 360 px | **0 px** | Pass |
| `/emergency` | 360 px | 360 px | **0 px** | Pass |
| `/patient` | 360 px | 360 px | **0 px** | Pass |
| `/patient/appointments` | 360 px | 360 px | **0 px** | Pass |
| `/patient/records` | 360 px | 360 px | **0 px** | Pass |
| `/patient/report-analyzer` | 360 px | 360 px | **0 px** | Pass |
| `/assistant` | 360 px | 360 px | **0 px** | Pass |

Key layout/a11y fixes applied and verified: removed `whitespace-nowrap` mobile card stretch in `DoctorSearchPage.tsx`, wrapped card header flex containers with `min-w-0` + `truncate` in `HospitalDiscoveryPage.tsx`, fixed footer heading hierarchy (`h4 -> h2`) in `PublicShell.tsx`, added explicit `<h1>` & accessible contrast tokens in `LoginPage.tsx` and `EmergencyPage.tsx`, added `aria-label` on AI nav button in `Navbar.tsx` and `role="img"` on 3D canvas in `HolographicHeart3DCanvas.tsx`.

---

## 4. Google Lighthouse Mobile Accessibility Scores
Measured via `lighthouse` v13.9.0 CLI/API against built frontend bundle (Chrome Mobile `360x780`):

| Audited Screen | Lighthouse Accessibility Score | SLA Target (`>= 90`) |
|---|---|---|
| `/` (Landing Page) | **96 / 100** | Pass |
| `/login` (Authentication & Sandbox Switcher) | **91 / 100** | Pass |
| `/emergency` (Public SOS & 112/108 Triage) | **91 / 100** | Pass |
| `/hospitals` (Hospital Discovery Grid) | **92 / 100** | Pass |

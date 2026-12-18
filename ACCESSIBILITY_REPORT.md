# Bharat HealthConnect — Accessibility, Multilingual & Mobile Report (`ACCESSIBILITY_REPORT.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Audited Scope:** Phase-2 R5 Implementation

---

## 1. Multilingual Architecture (`en-IN`, `hi-IN`, `te-IN`, `ta`, `kn`)
- Implemented centralized dictionary and helpers in [i18n.ts](src/utils/i18n.ts) wired to `AppContext` persisted language state (`bhc_language`) and [LanguageSelector.tsx](src/components/common/LanguageSelector.tsx).
- Covers top navigation links, Patient Portal actions & onboarding guide cards, Login form headings/labels, and AI Assistant prompts & responses.
- **Clinical Safety Preservation:** Medication and active salt names remain in standard clinical English with explicit user-visible guidance (`drugNameNotice`) to avoid translation-induced dispensing ambiguity.
- Regional typography fonts (`Noto Sans Devanagari`, `Noto Sans Telugu`, `Noto Sans Tamil`, `Noto Sans Kannada`, `Plus Jakarta Sans`, `Inter`, `JetBrains Mono`) are loaded in [index.html](index.html).

---

## 2. Voice Output & Accessibility Controls
- **Voice Readout (`speakClinicalText` / `stopClinicalSpeech`):** Uses browser Web Speech API (`speechSynthesis`) mapped cleanly to `en-IN`, `hi-IN`, `te-IN` across [AIAssistantModal.tsx](src/components/chat/AIAssistantModal.tsx), [PatientDashboard.tsx](src/pages/patient/PatientDashboard.tsx), and [OnboardingWizard.tsx](src/components/common/OnboardingWizard.tsx) with speed selection (`0.85x`, `1.0x`, `1.15x`) and automatic fallback toast if speech synthesis is unsupported.
- **Accessibility Controls in Header & Shell:** Dark mode toggle, Reduced Motion toggle (disabling 3D motion animations into static clinical fallbacks), ARIA attributes (`role="dialog"`, `aria-modal="true"`, `aria-label` on icon buttons, `<nav aria-label="Breadcrumb">`), and keyboard Command Palette (`Ctrl+K` / `Cmd+K`).
- **Replayable Onboarding (`OnboardingWizard.tsx`):** 5-step guided tour localized in English, Hindi, and Telugu, dismissible with persistence and replayable from the header **"Guide Tour"** button.

---

## 3. Mobile 360px & Lighthouse Disclosure
- AppShell & Navbar use responsive breakpoints (`overflow-x-hidden` on main content container, sticky mobile drawer bar with touch-friendly buttons, responsive scrollable table containers `overflow-x-auto`).
- **Verification Note:** Full automated Chromium Lighthouse Accessibility execution was not run in this environment because `playwright`/headless Chrome CLI is unavailable in the host shell. Structural WCAG compliance (contrast tokens, semantic labels, dialog roles, reduced-motion toggles) is verified in source code and unit checks.

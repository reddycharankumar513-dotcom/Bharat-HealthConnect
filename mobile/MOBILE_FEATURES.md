# Bharat HealthConnect Mobile — Complete Deliverables & Module Documentation (`mobile/MOBILE_FEATURES.md`)

**Target Project:** `healthconnect-2773d` (`default` DB) · **Packages:** Android/iOS `com.bharathealthconnect.app`

---

## 1. Feature & Module Implementation Tracker

| Feature / Module | Route / File | Status | Verification Evidence |
|---|---|---|---|
| **Splash, 5-Step Onboarding & Language Selector** | `app/index.tsx`, `app/onboarding.tsx` | **VERIFIED** | `components.test.tsx`, `tsc --noEmit` |
| **Auth, Session Restore, Biometric Lock & 29-Role RBAC** | `app/(auth)/*`, `app/_layout.tsx`, `types/index.ts` | **VERIFIED** | `architecture.test.ts` (29/29), `workflowsAndSecurity.test.tsx` |
| **Patient Home, Category Booking & Records / FHIR R4** | `app/(patient)/*` | **VERIFIED** | `appointments.tsx` (`/v1/categories`), `records.tsx`, live Preview backend verified `200` |
| **Doctor Console, e-Rx & AI Summarization** | `app/(doctor)/*` | **IMPLEMENTED & BUNDLED** | `dashboard.tsx`, `consultations.tsx`, `patients.tsx`, `ai-tools.tsx` |
| **Hospital Admin, Reception, Nursing, IPD/ICU, OT, HR, Finance, Blood Bank, Insurance, Maintenance** | `app/(hospital)/*` | **IMPLEMENTED & BUNDLED** | `architecture.test.ts`, Metro Hermes export |
| **Pharmacy QR Scanner, Atomic Dispensing & Supplier** | `app/(pharmacy)/*` | **IMPLEMENTED & BUNDLED** | `scanner.tsx`, `dashboard.tsx`, `supplier.tsx` |
| **Diagnostic Lab & Technician Bench** | `app/(laboratory)/*` | **IMPLEMENTED & BUNDLED** | `dashboard.tsx`, `bench.tsx` |
| **Emergency SOS (`112`/`108` No-Login) & Ambulance Control** | `app/(emergency)/*` | **VERIFIED** | `components.test.tsx` (`EmergencySosScreen`), offline first-aid protocol |
| **Government Hierarchy Command Centres (National, State AP, District, Mandal)** | `app/(government)/overview.tsx` | **VERIFIED** | `workflowsAndSecurity.test.tsx`, live backend `/v1/government/national/overview` `200`/`403` |
| **Healthcare Accessibility Intelligence GIS** | `app/(government)/map.tsx` | **IMPLEMENTED & BUNDLED** | India->State->District->Mandal drilldown + human review gate |
| **Public Health Surveillance (EWMA/CUSUM & Small-Cell `<3` Suppression)** | `app/(government)/alerts.tsx` | **IMPLEMENTED & BUNDLED** | Human authority gate (`INVESTIGATING`/`DISMISSED`), zero auto outbreak declarations |
| **ASHA & ANM Offline-First Village Console** | `app/(community-health)/asha.tsx` | **VERIFIED** | `workflowsAndSecurity.test.tsx`, SQLite offline visit queue + `speakClinicalResponse` |
| **PHC / CHC Medical Officer Desk & Citizen Rural Requests** | `app/(community-health)/phc.tsx`, `rural-requests.tsx` | **VERIFIED** | `off-rur-*` idempotency queue, acknowledge/assign/escalate/complete |
| **Maternal & Child Healthcare (RMNCH+A)** | `app/(community-health)/maternal-child.tsx` | **VERIFIED** | Clinician-confirmed risk classification, ANC & child immunization logs |
| **Mobile Medical Units (MMU) & Village Camps** | `app/(mobile-medical-unit)/dashboard.tsx` | **VERIFIED** | Duty-scoped GPS guard, offline camp visit queue |
| **Remote Specialist Consultation (15 Departments)** | `app/(specialist)/index.tsx` | **VERIFIED** | `workflowsAndSecurity.test.tsx`, consent-gated referrals & low-bandwidth consults |
| **Multi-Agent AI & Offline Model Manager** | `app/assistant/index.tsx`, `app/settings/offline-models.tsx` | **VERIFIED** | `offlineSyncAndAuth.test.ts` (Expo Go vs Dev Build pack gating) |
| **MedVision AI Image Upload & Clinician Quality Gate** | `app/medvision/index.tsx` | **IMPLEMENTED (Quality Gate Only)** | Captures camera/gallery image -> `/ai/vision/upload` (zero fabricated Grad-CAM) |
| **Module Feedback Modal, 5-Tier Grievances & Notification Centre** | `components/common/ModuleFeedbackModal.tsx`, `app/(government)/grievances.tsx`, `app/notifications/index.tsx` | **VERIFIED** | `workflowsAndSecurity.test.tsx` (`NotificationsScreen`) |
| **On-Device LLM/Whisper C++ Weights, WebRTC TURN, iOS `.ipa`, Owner Console Firebase Auth/Storage** | External Native / Account Gates | **EXTERNALLY_BLOCKED** | Disclosed honestly; requires EAS Dev Build native bindings, TURN server, macOS Xcode, and owner Console clicks |

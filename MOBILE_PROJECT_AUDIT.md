# Bharat HealthConnect — Native Mobile Project Audit (`MOBILE_PROJECT_AUDIT.md`)

**Audit Date:** 2026-12-29  
**Repository:** `d:\Projects\health care` (`mobile/` + shared `server/` & Firebase `healthconnect-2773d` / `default`)  
**App Package IDs:** Android `com.bharathealthconnect.app` · iOS `com.bharathealthconnect.app`  
**Target Region:** Andhra Pradesh pilot -> India-wide healthcare ecosystem

---

## 1. Inspected Backend & Cloud Capabilities

- **Backend (`server/`):** Node.js + Express + TypeScript exposing RBAC-enforced `/api/*` and `/api/v1/*` routes (`29` roles in `server/src/config/rbac.ts`), connected to live Cloud Firestore (`healthconnect-2773d`, database `default`, `93` collections, `4,619` seeded synthetic records).
- **Verified Backend Modules Available for Mobile Consumption:**
  - Auth & Session (`POST /api/auth/login`, `/firebase-session`, `/register`, `/me`, `/logout`, `/forgot-password`).
  - R1–R4 Core Healthcare: Category-based Appointments (`/api/v1/categories`, `/doctors/:id/availability`, `/appointments`), Consultations & PDF Prescriptions (`/v1/consultations`, `/v1/prescriptions`), Pharmacy QR & Atomic Dispensing (`/v1/pharmacy/*`, `/pharmacy/qr/lookup`), Lab Bookings & PDF Reports (`/v1/labs/*`), Consent & HL7 FHIR R4 (`/v1/records/*`, `/v1/fhir/*`), Emergency SOS (`/emergency/sos`, `/track/:ref`, `/nearby`).
  - Hospital & Ecosystem Modules: Beds/Wards/ICU/OT/Queues (`/beds`, `/hospital/*`, `/queues`), Blood Bank, Insurance, Telemedicine, Home Care, Rentals, Vaccinations, Family Caregivers (`/family/*`), Notifications (`/notifications/*`).
  - Government & Advanced Rural Modules: Government Command Centres (`/v1/government/*`), Rural PHC & ASHA (`/v1/rural/*`), Alerts/Feedback/Grievances (`/v1/alerts`, `/v1/feedback`, `/v1/grievances`), Maternal & Child (`/v1/maternal/*`, `/v1/children/*`), Mobile Medical Units (`/v1/mobile-units`, `/v1/medical-camps`), Remote Specialist Consults (`/v1/specialists`, `/v1/specialist-referrals`, `/v1/remote-consultations`), Accessibility GIS (`/v1/accessibility/*`), Public Health Surveillance (`/v1/surveillance/*`).
  - AI & Vision: Multi-Agent Orchestrator (`/api/ai/orchestrator/chat`), Lab Report Analyzer (`/api/ai/report-analyzer`), Trained ML Models (`/api/ai/trained-models`), MedVision Image Upload & Clinician Review (`/api/ai/vision/*`).

---

## 2. Mobile Codebase Gap Classification (`mobile/`)

| Module / Capability | Audit Status | Empirical Findings |
|---|---|---|
| **Expo Foundation (`app.config.ts`, `eas.json`, `package.json`)** | `IMPLEMENTED` | Expo SDK 53 (`~53.0.0`), RN `0.79.2`, Expo Router `~5.0.0`, Zustand, TanStack Query, Zod, i18next, SecureStore, SQLite, Camera, Location, Notifications, Speech, Audio, LocalAuthentication. Package ID `com.bharathealthconnect.app` verified on Android & iOS. |
| **Firebase Project Binding (`firebaseClient.ts`, `app.config.ts`)** | `IMPLEMENTED` | Updated to `healthconnect-2773d` (`default` DB). Backend API auth (`JWT` + Firestore) verified `200`; Firebase Auth Web App keys (`auth/configuration-not-found`) & Cloud Storage (`BUCKET_NOT_FOUND`) remain `EXTERNALLY_BLOCKED` awaiting owner Firebase Console setup. |
| **Design System & Splash/Onboarding (`ThemePrimitives.tsx`, `onboarding.tsx`)** | `IMPLEMENTED` (Partial UI Polish) | Deep Navy `#071A2B`, Healthcare Blue `#2563EB`, Medical Teal `#0D9488`, Cyan `#22D3EE`, Emerald `#10B981`, Background `#F4F8FC`, Emergency Red `#DC2626`, 5-step onboarding, biometric lock, light/dark/reduced-motion supported. Missing reusable `SkeletonCard`, `EmptyState`, and `ModuleFeedbackModal` primitives. |
| **RBAC Role Matrix (`types/index.ts`)** | `PARTIALLY_IMPLEMENTED` | Only `15` legacy roles mapped; **14 Government & Community roles** (`NATIONAL_HEALTH_ADMIN`, `STATE_HEALTH_ADMIN`, `DISTRICT_MHO`, `DISTRICT_HEALTH_ADMIN`, `MANDAL_HEALTH_OFFICER`, `PHC_MEDICAL_OFFICER`, `CHC_MEDICAL_OFFICER`, `PUBLIC_HEALTH_OFFICER`, `ASHA_WORKER`, `ANM_WORKER`, `GOVT_PHARMACY_ADMIN`, `GOVT_GRIEVANCE_OFFICER`, `GOVT_HEALTHCARE_AUDITOR`, `EMERGENCY_COORDINATION_OFFICER`) are missing from `ROLE_TO_ROUTE_GROUP`. |
| **Core 15-Role Screens (`(patient)`, `(doctor)`, `(hospital)`, `(pharmacy)`, `(laboratory)`, `(emergency)`, `(admin)`)** | `IMPLEMENTED` | Existing screens cover core workflows, SOS (`112`/`108` without login), QR POS, lab bench, hospital ops, Multi-Agent AI, MedVision quality gate, and offline model manager. |
| **Category-Based Appointment Booking (`(patient)/appointments.tsx`)** | `PARTIALLY_IMPLEMENTED` | Direct doctor filter works, but 7-step Category -> Hospital -> Doctor -> Availability Slots workflow (`/api/v1/categories/*`) is not wired yet. |
| **Government Command Centres (`(government)/`)** | `NOT_IMPLEMENTED` | Route group does not exist in `mobile/app/`. Backend `/api/v1/government/*` endpoints are ready and verified. |
| **Rural PHC & ASHA/ANM (`(community-health)/`)** | `NOT_IMPLEMENTED` | Route group does not exist in `mobile/app/`. Backend `/api/v1/rural/*` & offline visit sync endpoints are ready. |
| **Maternal & Child Healthcare** | `NOT_IMPLEMENTED` | No mobile screens exist for `/api/v1/maternal/*` or `/api/v1/children/*`. |
| **Mobile Medical Units (`(mobile-medical-unit)/`)** | `NOT_IMPLEMENTED` | No mobile screens exist for `/api/v1/mobile-units` or `/api/v1/medical-camps`. |
| **Remote Specialist Consultation (`(specialist)/`)** | `NOT_IMPLEMENTED` | No mobile screens exist for `/api/v1/specialists`, `/v1/specialist-referrals`, or `/v1/remote-consultations`. |
| **Healthcare Accessibility GIS & Public Health Surveillance** | `NOT_IMPLEMENTED` | No mobile screens exist for `/api/v1/accessibility/*` or `/api/v1/surveillance/*`. |
| **Multilingual Feedback, Grievances & Notification Centre** | `PARTIALLY_IMPLEMENTED` | Basic support tickets exist in `(admin)/support.tsx`, but in-app module feedback modal (`/v1/feedback`), grievance lifecycle (`/v1/grievances`), and `/notifications` inbox screen are missing. |
| **API Client (`client.ts`)** | `PARTIALLY_IMPLEMENTED` | Handles 401/403/429 & redaction cleanly, but needs GET request deduplication, bounded transient retry for safe GETs, and explicit HTTP `503 DATABASE_QUOTA_EXCEEDED` messaging. |
| **Multilingual Support (`locales/i18n.ts`)** | `PARTIALLY_IMPLEMENTED` | Full translations exist for 6 languages (`en-IN`, `te-IN`, `hi-IN`, `ta-IN`, `kn-IN`, `ml-IN`); missing verified status metadata for remaining 6 (`mr-IN`, `bn-IN`, `gu-IN`, `pa-IN`, `or-IN`, `ur-IN`). |
| **Native Voice/AI & Media External Gates** | `EXTERNALLY_BLOCKED` | On-device `whisper.cpp` / `llama.cpp` / `ONNX Runtime` native bindings, live WebRTC TURN A/V servers, APNs/iOS builds (Windows host), and official ABDM/eSanjeevani/108 production credentials remain externally gated and are represented honestly without simulation. |

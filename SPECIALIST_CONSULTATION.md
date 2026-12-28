# Bharat HealthConnect — Remote Specialist Consultation (`SPECIALIST_CONSULTATION.md`)

Implemented in [`server/src/services/specialistConsultService.ts`](file:///d:/Projects/health%20care/server/src/services/specialistConsultService.ts), [`server/src/routes/specialists.routes.ts`](file:///d:/Projects/health%20care/server/src/routes/specialists.routes.ts), and [`src/pages/advanced/SpecialistConsultationPage.tsx`](file:///d:/Projects/health%20care/src/pages/advanced/SpecialistConsultationPage.tsx) (`/specialist-consultation`).

## 1. Clinical Referral & Telemedicine Workflow
- **Verified Directory & 15 Departments:** Filters `specialistProfile` (`verificationStatus: 'VERIFIED_SYNTHETIC_DEMO'`) across 15 configurable clinical departments (`General Medicine` through `Oncology`) so unverified individuals are never presented as registered specialists.
- **12-Stage PHC Referral Lifecycle (`BHC-SPL-YYYYMMDD-NNNNNN`):** Tracks `CREATED -> CONSENT_PENDING -> SUBMITTED -> SPECIALIST_ASSIGNED -> ACCEPTED -> SCHEDULED -> IN_PROGRESS -> COMPLETED -> FOLLOW_UP_REQUIRED -> REFERRED_IN_PERSON -> CANCELLED -> UNRESOLVED` with timestamped audit history.
- **Consent Enforcement:** Specialists receive `HTTP 403` when attempting to accept referrals before `consentGranted === true` (`POST /api/v1/specialist-referrals/:id/consent`).
- **Telemedicine Transport Honesty:** Checks `AGORA_APP_ID`, `TWILIO_ACCOUNT_SID`, or `TURN_SERVER_URL`. When unconfigured, falls back transparently to `LOW_BANDWIDTH_AUDIO` + clinical chat & record sharing rather than falsely claiming live WebRTC video.
- **AI Administrative Assistance & eSanjeevani:** `POST /api/v1/specialist-referrals/ai-summary` marks drafts `requiresClinicianApproval: true`. External eSanjeevani adapter reports `AUTHORIZATION_PENDING`.

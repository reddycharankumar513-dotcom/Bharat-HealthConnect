# 📱 Bharat HealthConnect Mobile (Android & iOS)

> **One Nation. One Connected Healthcare Ecosystem.**

Native cross-platform mobile application built with **React Native, Expo SDK 53, TypeScript, Expo Router, Zustand, TanStack Query, Expo SQLite, Expo SecureStore, Camera, Location, Speech & Audio**, connected directly to the shared Bharat HealthConnect backend (`https://bharat-healthconnect.vercel.app`) and Firebase infrastructure (`healthconnect-2773d` / `default`).

---

## Key Features
- **Public 24×7 Emergency SOS (`/(emergency)/sos`):** Accessible without login or payments; GPS capture + manual address fallback, `112` & `108` native phone dialers, and offline WHO/ICMR first-aid protocol.
- **All 29 RBAC Roles & 37 Workspaces:** Full native portals across Patient, Doctor, Pharmacist (Camera QR Scanner & Atomic FEFO Dispensing), Lab & Technician Bench, Hospital Admin, Reception, Nursing, IPD/Beds/ICU, OT, HR, Supplier, Ambulance Operator, Control Room, Blood Bank, Insurance, Telemedicine, Offline Billing, Support & Super Admin, **plus** National/State/District/Mandal Government Command Centres, Healthcare Accessibility GIS, Public Health Surveillance, ASHA/ANM Village Console, PHC Medical Officer Desk, Maternal & Child Healthcare (RMNCH+A), Mobile Medical Units (MMU), Remote Specialist Consultation, Category-Based Appointment Scheduling, Family/Caregiver Locker, Module Feedback & 5-Tier Grievances, and Notification Centre.
- **Complete Phase-2 Clinical & FHIR R4 Parity:** R1 booking -> e-Rx -> dispense -> lab results -> PHR locker; R3 HL7 FHIR R4 Bundle Export/Import & HAPI `$validate`; R4 ABHA consent enforcement & audit trail.
- **Grounded Multilingual AI (`en-IN`, `te-IN`, `hi-IN`, `ta-IN`, `kn-IN`, `ml-IN`):** Multi-agent chat, deterministic `112/108` emergency bypass, document upload, speech playback speed control, and non-silent voice availability notices.
- **Offline Architecture & Model Download Manager:** Encrypted opt-in SQLite PHR cache (48h TTL + logout wipe), idempotent offline draft queue, and downloadable offline model pack manager.
- **MedVision AI Quality Gate:** Camera/gallery upload with resolution quality checks routing strictly to clinician review (zero unvalidated automated diagnosis or fabricated Grad-CAM).

---

## Quick Verification Commands
```bash
cd mobile
npm run typecheck         # tsc --noEmit
npm test                  # Jest + React Native Testing Library (4 suites, 16/16 passing)
npx expo export --platform android --output-dir _check
```

## Documentation Index
- [`../MOBILE_PROJECT_AUDIT.md`](../MOBILE_PROJECT_AUDIT.md)
- [`MOBILE_ARCHITECTURE.md`](MOBILE_ARCHITECTURE.md)
- [`MOBILE_FEATURES.md`](MOBILE_FEATURES.md)
- [`MOBILE_ROLE_MATRIX.md`](MOBILE_ROLE_MATRIX.md)
- [`RURAL_AND_PUBLIC_HEALTH_MODULES.md`](RURAL_AND_PUBLIC_HEALTH_MODULES.md)
- [`MOBILE_API_INTEGRATION.md`](MOBILE_API_INTEGRATION.md)
- [`MOBILE_OFFLINE_GUIDE.md`](MOBILE_OFFLINE_GUIDE.md)
- [`MOBILE_SECURITY_AUDIT.md`](MOBILE_SECURITY_AUDIT.md)
- [`MOBILE_TEST_REPORT.md`](MOBILE_TEST_REPORT.md)
- [`MOBILE_IMPLEMENTATION_STATUS.md`](MOBILE_IMPLEMENTATION_STATUS.md)
- [`MOBILE_REQUIREMENT_TRACEABILITY.md`](MOBILE_REQUIREMENT_TRACEABILITY.md)
- [`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md)

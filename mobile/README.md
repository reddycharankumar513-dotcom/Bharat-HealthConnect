# 📱 Bharat HealthConnect Mobile (Android & iOS)

> **One Nation. One Connected Healthcare Ecosystem.**

Native cross-platform mobile application built with **React Native, Expo SDK 53, TypeScript, Expo Router, Zustand, TanStack Query, Expo SQLite, Expo SecureStore, Camera, Location, Speech & Audio**, connected directly to the shared Bharat HealthConnect backend (`https://bharat-healthconnect.vercel.app`) and Firebase infrastructure (`gen-lang-client-0992758110` / `ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`).

---

## Key Features
- **Public 24×7 Emergency SOS (`/(emergency)/sos`):** Accessible without login or payments; GPS capture + manual address fallback, `112` & `108` native phone dialers, and offline WHO/ICMR first-aid protocol.
- **All 15 Roles & 28 Workspaces:** Full native portals across Patient, Doctor, Pharmacist (Camera QR Scanner & Atomic FEFO Dispensing), Lab & Technician Bench, Hospital Admin, Reception, Nursing, IPD/Beds/ICU, OT, HR, Supplier, Ambulance Operator, Control Room, Blood Bank, Insurance, Telemedicine, Offline Billing, Support & Super Admin.
- **Complete Phase-2 Clinical & FHIR R4 Parity:** R1 booking -> e-Rx -> dispense -> lab results -> PHR locker; R3 HL7 FHIR R4 Bundle Export/Import & HAPI `$validate`; R4 ABHA consent enforcement & audit trail.
- **Grounded Multilingual AI (`en-IN`, `te-IN`, `hi-IN`, `ta-IN`, `kn-IN`, `ml-IN`):** Multi-agent chat, deterministic `112/108` emergency bypass, document upload, speech playback speed control, and non-silent voice availability notices.
- **Offline Architecture & Model Download Manager:** Encrypted opt-in SQLite PHR cache (48h TTL + logout wipe), idempotent offline draft queue, and downloadable offline model pack manager.
- **MedVision AI Quality Gate:** Camera/gallery upload with resolution quality checks routing strictly to clinician review (zero unvalidated automated diagnosis or fabricated Grad-CAM).

---

## Quick Verification Commands
```bash
cd mobile
npm run typecheck         # tsc --noEmit
npm test                  # Jest + React Native Testing Library (12/12 passing)
npx expo export --platform android --output-dir _check
```

## Documentation Index
- [`MOBILE_ARCHITECTURE.md`](MOBILE_ARCHITECTURE.md)
- [`MOBILE_API_INTEGRATION.md`](MOBILE_API_INTEGRATION.md)
- [`MOBILE_OFFLINE_GUIDE.md`](MOBILE_OFFLINE_GUIDE.md)
- [`MOBILE_SECURITY_AUDIT.md`](MOBILE_SECURITY_AUDIT.md)
- [`MOBILE_TEST_REPORT.md`](MOBILE_TEST_REPORT.md)
- [`MOBILE_IMPLEMENTATION_STATUS.md`](MOBILE_IMPLEMENTATION_STATUS.md)
- [`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md)

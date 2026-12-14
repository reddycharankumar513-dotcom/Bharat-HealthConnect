# Bharat HealthConnect — 28-Dashboard Audit Status

Every role-based dashboard was verified for: `App.tsx` route declaration, `Sidebar.tsx` navigation link, `ProtectedRoute` RBAC rules, backend endpoint path/HTTP method parity, error handling, and production build integrity.

> **Live Status:** On `https://bharat-healthconnect.vercel.app/`, Cloud Firestore (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`) and Firebase Authentication are now live (`mode: "CLOUD_FIRESTORE_LIVE"`, `initError: null`), seeded cleanly (`15` Demo Role accounts + platform records), and verified for `PATIENT` and `CENTRAL_ADMIN` logins + `/api/admin/integrations`.

| # | Dashboard | Route | Authorized Roles | Verification & Fixes Applied | Status Classification |
|---|---|---|---|---|---|
| 1 | Super Admin & Platform Control | `/admin` (+ `/admin/integrations`) | `CENTRAL_ADMIN` | Route, RBAC, audit trail, feature flags, and new API & Integration Management UI verified via Vitest HTTP E2E | **Working** |
| 2 | Patient Portal | `/patient` | `PATIENT` | Auth login, PHR, appointments, queues, marketplace, reports & offline billing routes verified | **Working** |
| 3 | Doctor Clinical Console | `/doctor` | `DOCTOR` | OPD queue, e-Rx, lab referral, inpatient rounds & consent checks verified | **Working** |
| 4 | Hospital Administration | `/hospital` | `HOSPITAL_ADMIN` | Branches, departments, beds, OT, staff rosters & overview API verified | **Working** |
| 5 | Reception & OPD Desk | `/receptionist` | `HOSPITAL_RECEPTIONIST`, `HOSPITAL_ADMIN`, `HOSPITAL_STAFF` | Walk-in intake, queue tokens, check-in/out & offline cashier verified | **Working** |
| 6 | Nursing Station Hub | `/nurse` | `NURSE`, `HOSPITAL_ADMIN`, `DOCTOR` | Vitals, ward rounds & nursing tasks verified | **Working** |
| 7 | IPD, Bed & 3D ICU Management | `/hospital/beds` | `HOSPITAL_ADMIN`, `NURSE`, `HOSPITAL_STAFF`, `RECEPTIONIST`, `CENTRAL_ADMIN` | Atomic bed allocation, transfer, discharge & 2D fallback without WebGL verified | **Working** |
| 8 | Operation Theatre Console | `/hospital/ot` | `HOSPITAL_ADMIN`, `NURSE`, `DOCTOR` | Surgery schedule & OT lifecycle verified in Integration Test #20 | **Working** |
| 9 | HR & Staff Management | `/hr` | `HOSPITAL_ADMIN`, `CENTRAL_ADMIN`, `HOSPITAL_STAFF` | Staff onboarding, attendance toggle & payroll prep verified in Test #35 | **Working** |
| 10 | Pharmacy Administration | `/pharmacy/admin` | `PHARMACY_ADMIN`, `PHARMACIST` | Batch expiry alerts, POs & fixed `/pharmacy` + `/pharmacy/transactions` inventory links | **Working** |
| 11 | Pharmacist & POS Counter | `/pharmacy` | `PHARMACIST`, `PHARMACY_ADMIN` | QR lookup, expiry guard & concurrent atomic stock deduction verified in Tests #1–#5 | **Working** |
| 12 | Medical Supplier Portal | `/supplier` | `SUPPLIER` | Wholesale catalog, purchase order approval & goods receipt verified in Test #7 | **Working** |
| 13 | Diagnostic Laboratory | `/laboratory` | `LAB_ADMIN`, `LAB_STAFF` | Catalog, bookings, private Storage report upload & versioning verified in Test #26 | **Working** |
| 14 | Laboratory Technician Bench | `/laboratory/technician` | `LAB_STAFF`, `LAB_ADMIN`, `CENTRAL_ADMIN` | **Fixed BUG-003:** repaired `PUT /lab/bookings/:id/sample-status` & added `SAMPLE_REJECTED` support | **Working** |
| 15 | Emergency Control Room | `/emergency/control-room` | `CENTRAL_ADMIN`, `HOSPITAL_ADMIN`, `AMBULANCE_OPERATOR`, `RECEPTIONIST`, `STAFF` | Live SOS tracking, escalation & manual dispatch verified in Test #34 & Vitest E2E | **Working** |
| 16 | Ambulance Operator Dispatch | `/ambulance` | `AMBULANCE_OPERATOR` | Atomic accept/decline race guard & GPS trip lifecycle verified (synthetic fleets until 108 EMS partner onboarding) | **Requires External Approval** (Live Fleet) / **Working** (Synthetic) |
| 17 | Blood Bank Management | `/blood-bank` | `BLOOD_BANK_ADMIN` | Component inventory, compatibility & atomic requisitions verified in Test #28 | **Working** |
| 18 | Health Insurance & TPA Desk | `/insurance` | `INSURANCE_ADMIN`, `CENTRAL_ADMIN` | Internal policy & claim adjudication verified; live insurer checks require NHCX onboarding | **Requires External Approval** (NHCX) / **Working** (Internal) |
| 19 | Telemedicine Consultations | `/telemedicine` | `PATIENT`, `DOCTOR`, `HOSPITAL_ADMIN` | Consultation booking & chat history verified; live WebRTC video tokens require provider keys | **Partially Working** (WebRTC **Requires Credentials**) |
| 20 | Home Healthcare Coordination | `/home-care` | `PATIENT`, `NURSE`, `HOSPITAL_ADMIN`, `STAFF` | Home nursing/physio booking lifecycle verified in Test #29 | **Working** |
| 21 | Medical Equipment Rental | `/rentals` | `PATIENT`, `SUPPLIER`, `HOSPITAL_ADMIN` | Availability reservation & offline billing verified in Test #29 | **Working** |
| 22 | Vaccination & Cold-Chain | `/vaccinations` | `PATIENT`, `NURSE`, `HOSPITAL_ADMIN`, `ADMIN` | Batch tracking & immunization certificates verified in Test #29 | **Working** |
| 23 | Offline Billing & Finance | `/admin/finance` | `ADMIN`, `HOSPITAL_ADMIN`, `STAFF`, `RECEPTIONIST`, `PATIENT` | Authorized offline settlement & double-entry ledger verified in Test #35 (no Razorpay) | **Working** |
| 24 | Healthcare Multi-Agent AI Hub | `/assistant` | All 15 Roles | All 26 logical agent responsibilities, Gemini/OpenAI/Anthropic/Groq gateway & SearchApi.io verified | **Working** |
| 25 | Medical Computer Vision | `/vision` | `DOCTOR`, `PATIENT`, `HOSPITAL_ADMIN`, `ADMIN` | Safe upload quality gate & clinician review queue active; auto-diagnosis disabled intentionally | **Requires Clinical Validation** |
| 26 | Predictive Healthcare Analytics | `/analytics` | `HOSPITAL_ADMIN`, `ADMIN`, `PHARMACY_ADMIN`, `LAB_ADMIN` | 95% confidence bounds, MAE/RMSE & synthetic notices verified | **Working** |
| 27 | Maintenance & Housekeeping | `/maintenance` | `HOSPITAL_ADMIN`, `STAFF`, `NURSE`, `ADMIN` | **Fixed BUG-002:** repaired `PATCH /beds/cleaning/:id/status` endpoint parity & verified Test #12 | **Working** |
| 28 | Support & Grievance Redressal | `/support` | All 15 Roles | Ticket lifecycle, SLA tracking & complaint resolution verified in Test #35 | **Working** |

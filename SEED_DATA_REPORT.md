# Bharat HealthConnect — Modular Database Seeding Report (`SEED_DATA_REPORT.md`)

**Database Engine:** Google Cloud Firestore (`CLOUD_FIRESTORE_LIVE`, Database ID `ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`)  
**Seed CLI Entry Point:** [server/src/seeds/index.ts](server/src/seeds/index.ts)  
**Latest Execution:** 2026-12-19T13:12:32Z (`profile=standard`)  
**Repeat-Run Idempotency:** Verified (`created=1, updated=0, skipped=4449, failed=0` across `61` module passes in `32,130 ms`)

---

## 1. Supported Seeding Profiles & Commands

| Command | Profile | Scope & Safeguards |
|---|---|---|
| `npm run seed:all` | `standard` | Populates all interconnected demonstration modules in dependency order using bounded 400-doc Firestore `WriteBatch` chunks and skips existing records without overwriting valid data. |
| `npm run seed:demo` | `minimal` | Fast baseline dataset (`5` patients, `5` hospitals, `20` doctors, `20` appointments) suitable for quick local checks or tight quota budgets. |
| `npm run seed:validate` | Validation Only | Executes 15 cross-collection referential integrity & bed-uniqueness checks and refreshes `dashboardSummaries/summary-central-admin`. |
| `npm run seed:status` | Status Read | Reads cached `dashboardSummaries/summary-central-admin` with minimal Firestore read cost. |

---

## 2. Seeded Live Cloud Firestore Module Inventory (`npm run seed:validate`)

Every demonstration document carries deterministic identifiers (`seed-*`) and `isSyntheticDemo: true`.

| Module / Entity | Firestore Collection | Standard Target | Total Live Validated Count | Notes |
|---|---|---|---|---|
| **Users & Roles** | `users`, `roleDefinitions` | Core + Role Users | **127** users (`15` roles) | Non-privileged + authorized demo accounts; `CENTRAL_ADMIN` excluded from public signup |
| **User Preferences & Onboarding** | `userPreferences` | Core Accounts | **12** | Stores `preferredLanguage`, `onboardingCompleted`, `ruralMode`, `voiceEnabled` |
| **Patients & Dependents** | `patients`, `familyMembers` | 50 Patients | **50** patients (`15` dependents) | Synthetic `BHC-PAT-000001`..`000050`, ABHA demo IDs, `en`/`te`/`hi` prefs |
| **Medical Categories** | `medicalCategories` | 20 Categories | **20** | Multilingual English, Telugu, Hindi specialty catalog |
| **Hospitals & Departments** | `hospitals`, `departments` | 10 Hospitals | **10** hospitals, **142** departments | AP & pan-India demo facilities (Gov, Private, Specialty, CHC, PHC) |
| **Doctors & 30-Day Schedules** | `doctors`, `doctorSchedules` | 40 Doctors, 1,200 Schedules | **55** doctors, **1,200** daily schedules | Linked across categories, departments, hospitals & next 30 calendar days |
| **Appointments** | `appointments` | 150 | **162** | `BHC-APT-YYYYMMDD-XXXXXX` + OPD queue tokens (`OPD-*`) across lifecycle statuses |
| **Consultations** | `consultations` | 100 | **102** | `BHC-CON-YYYYMMDD-XXXXXX`, vitals, synthetic clinical notes |
| **Electronic Prescriptions** | `prescriptions`, `prescriptionItems` | 100 Rx, 200 Items | **102** Rx, **200** items | Non-clinical fixture markers, `ISSUED`/`PARTIALLY_DISPENSED`/`FULLY_DISPENSED` |
| **Pharmacy Network** | `pharmacies`, `medicines`, `pharmacyInventory`, `medicineBatches`, `pharmacyOrders`, `dispensingRecords` | 15 / 100 / 100 / 250 / 80 / 60 | **17** pharmacies, **105** medicines, **115** inventory docs, **255** batches, **80** orders, **60** dispensings | Includes active, low-stock, out-of-stock, near-expiry, expired & recalled batches |
| **Diagnostic Laboratories** | `laboratories`, `diagnosticTests`, `labBookings`, `labSamples`, `labReports`, `labResults`, `reportVersions` | 10 / 40 / 100 / 80 / 70 | **11** labs, **40** tests, **103** requests (`BHC-REQ-*`), **80** samples (`BHC-SMP-*`), **72** reports (`BHC-LAB-*`) | Structured analytes (`labResults`) and version audit history (`reportVersions`) |
| **Medical Suppliers** | `suppliers`, `supplierProducts`, `purchaseOrders`, `shipments` | 10 / 100 / 40 / 25 | **10** suppliers, **100** catalog SKUs, **40** POs, **25** shipments | End-to-end PO approval, dispatch, tracking, and duplicate-safe pharmacy receipt |
| **Hospital Operations** | `hrStaffRecords`, `shifts`, `wards`, `rooms`, `beds`, `admissions`, `discharges` | 50 Staff, 80+ Beds, 30 Admissions | **50** staff, **50** shifts, **105** beds, **35** admissions | Mixed `AVAILABLE`, `OCCUPIED`, `RESERVED`, `MAINTENANCE` beds with zero collisions |
| **Emergency Fleet (Simulated)** | `ambulances`, `emergencyRequests` | 15 / 20 | **19** ambulances, **20** requests | Marked `isSimulatedTracking: true` / `isSimulatedDispatch: true` |
| **Billing & Invoices** | `invoices`, `invoiceItems` | 150 | **168** invoices | Demonstration statuses only (`PENDING`, `PAID_SIMULATED`, `CANCELLED`, `REFUNDED_SIMULATED`); zero real payment gateways |
| **Health Records & Notifications** | `medicalRecords`, `notifications` | Consolidated + 200 | **140** records, **212** notifications | Localized `en`/`hi`/`te` payloads across 18 notification categories |
| **FHIR & Patient Consent** | `consentRecords`, `fhirExchangeRecords` | Multi-status | **30** consents, **12** FHIR exchanges | Covers `APPROVED`, `PENDING`, `REJECTED`, `EXPIRED`, `REVOKED` |
| **AI & Governance** | `aiAgents`, `aiModelConfigurations`, `aiKnowledgeSources`, `aiModelEvaluations`, `featureFlags` | Agents + Guidelines + Evals | **24** agents, **7** models, **4** sources | Faculty review status retained as `PENDING_FACULTY_REVIEW` |

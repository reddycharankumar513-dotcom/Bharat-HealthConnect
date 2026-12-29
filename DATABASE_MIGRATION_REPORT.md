# Bharat HealthConnect — Database Migration Report (`DATABASE_MIGRATION_REPORT.md`)

**Migration Date:** 2026-12-28  
**Migration Strategy:** Fresh database initialization with deterministic synthetic healthcare dataset (per user decision; zero legacy patient/operational transfer from `gen-lang-client-0992758110`).  
**Target Database:** `projects/healthconnect-2773d/databases/default` (`FIRESTORE_NATIVE`, region `nam5`, `freeTier: true`)  
**Connection Mode:** `CLOUD_FIRESTORE_LIVE` (`preferRest: true`)

---

## 1. Schema & Seeding Execution Summary

Command executed directly against live `healthconnect-2773d` (`default` DB):
```bash
npm --prefix server run seed:all
```

Observed results:
- **Duration:** `209,063 ms`
- **Created:** `4,619` records across modular seeders
- **Updated:** `0` | **Skipped:** `0` | **Failed:** `0`
- **Relationship Integrity Checks (`seed:validate`):** **15 / 15 passed (`brokenCount: 0`)**

---

## 2. Live Firestore Verification Counts (`npm --prefix server run firebase:verify`)

`91` collections verified live on `healthconnect-2773d` (`~4,634` total documents including `sequenceCounters` and aggregated `dashboardSummaries`):

| Collection | Count | Collection | Count |
|---|---:|---|---:|
| `doctorSchedules` | 1,200 | `doctors` | 40 |
| `medicineBatches` | 250 | `diagnosticTests` | 40 |
| `notifications` | 200 | `purchaseOrders` | 40 |
| `prescriptionItems` | 200 | `admissions` | 30 |
| `appointments` | 150 | `roleDefinitions` | 29 |
| `invoices` | 150 | `consentRecords` | 25 |
| `invoiceItems` | 150 | `shipments` | 25 |
| `medicalRecords` | 140 | `emergencyRequests` | 20 |
| `users` | 122 | `medicalCategories` | 20 |
| `departments` | 120 | `wards` / `rooms` | 20 / 20 |
| `consultations` | 100 | `ambulances` / `pharmacies` | 15 / 15 |
| `prescriptions` | 100 | `familyMembers` | 15 |
| `medicines` | 100 | `publicHealthEvents` | 14 |
| `pharmacyInventory` | 100 | `fhirExchangeRecords` | 12 |
| `labBookings` | 100 | `healthcareFacilities` | 12 |
| `supplierProducts` | 100 | `userPreferences` | 12 |
| `beds` | 80 | `hospitals` / `labs` / `suppliers` | 10 / 10 / 10 |
| `pharmacyOrders` | 80 | `gov` registries (`states`, `districts`, `mandals`, `villages`) | 5 / 8 / 6 / 6 |
| `labSamples` | 80 | `maternalProfiles` / `pregnancyRecords` / `antenatalVisits` | 4 / 2 / 1 |
| `labReports` / `labResults` / `reportVersions` | 70 / 70 / 70 | `mobileMedicalUnits` / `medicalCamps` / `specialistProfiles` | 2 / 1 / 3 |
| `dispensingRecords` / `inventoryTransactions` | 60 / 60 | `aiAgents` / `aiModelConfigurations` / `aiKnowledgeSources` | 53 / 7 / 4 |
| `hrStaffRecords` / `shifts` | 50 / 50 | `patients` | 50 |

---

## 3. Integrity Validation (`npm --prefix server run seed:validate`)

All 15 foreign-key and clinical safety checks returned `passed: true` (`brokenCount: 0`):
- `doctors -> user & hospital` (40 checked)
- `appointments -> patient, doctor, hospital` (150 checked)
- `consultations -> appointment, patient, doctor` (100 checked)
- `prescriptions -> consultation, patient, doctor` (100 checked)
- `pharmacyInventory -> pharmacy & medicine` (100 checked)
- `medicineBatches -> pharmacy & medicine` (250 checked)
- `testBookings -> patient & laboratory` (100 checked)
- `diagnosticReports -> patient & laboratory` (70 checked)
- `purchaseOrders -> supplier, pharmacy, medicine` (40 checked)
- `shipments -> purchaseOrder & supplier` (25 checked)
- `admissions -> patient & bed` (30 checked)
- `invoices -> patient & hospital` (150 checked)
- `notifications -> user` (200 checked)
- `consents -> patient user & doctor user` (25 checked)
- `admissions unique active bed allocation` (30 checked)

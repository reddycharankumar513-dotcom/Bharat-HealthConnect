# Bharat HealthConnect — Database Schema (`DATABASE_SCHEMA.md`)

**Database Engine:** Google Cloud Firestore — Named Database `ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb` (Project `gen-lang-client-0992758110`), accessed transactionally via `server/src/db.ts` and indexed by `firestore.indexes.json` / `firestoreSchemaMeta.ts`.

---

## Primary Collection Domains

| Domain | Collections | Ownership, Constraints & Relations |
|---|---|---|
| **Identity & Security** | `users`, `userSessions`, `organizations`, `auditLogs` | UID / UUID docs; server-enforced roles (`15` roles); `userSessions.isRevoked` revocation support |
| **OPD & Clinical** | `hospitals`, `doctorProfiles`, `appointments`, `consultations`, `prescriptions`, `prescriptionItems`, `medicalRecords`, `vitalSigns` | Unique `(doctorId, date, timeSlot)` conflict check; `Prescription` uniquely linked to `Consultation` with `status` (`ACTIVE` -> `DISPENSED`) |
| **Pharmacy & Supply** | `pharmacies`, `medicines`, `inventories`, `medicineBatches`, `sales`, `inventoryTransactions`, `medicineOrders`, `medicineOrderItems`, `purchaseOrders`, `suppliers` | Unique `(pharmacyId, medicineId)` inventory; FEFO non-recalled/non-expired batch deduction; atomic `InventoryTransaction` audit trail |
| **Diagnostics Lab** | `diagnosticLaboratories`, `diagnosticTests`, `testBookings`, `samples`, `diagnosticReports`, `reportResultEntries`, `reportVersions` | Private UUID Storage keys (`lab-reports/`); structured analyte entries with unit + ref range + flag; versioned revisions (`ReportVersion`) |
| **ABDM & Consent** | `consentRecords`, `recordAccessAudits`, `notifications` | `ConsentRecord(patientId, doctorId, scope, status='ACTIVE'|'REVOKED')`; every clinician read logs `RecordAccessAudit` |
| **IPD & Emergency** | `wards`, `rooms`, `beds`, `admissions`, `emergencyRequests`, `ambulances`, `dispatchAttempts`, `ambulanceAssignments`, `bloodBanks`, `bloodInventory` | Atomic bed & ambulance assignment transactions (`db.$transaction`); public SOS works without payment/login |
| **AI & Multi-Agent** | `aiConversations`, `aiConversationMessages`, `aiWorkflowRuns`, `aiWorkflowSteps`, `aiAgentToolCalls`, `aiApprovals`, `aiKnowledgeSources`, `aiUsageRecords`, `reportAnalyses` | Zero-PHI fallback enforcement; human-in-the-loop `aiApprovals`; usage/cost telemetry |

Refer to [firestoreSchemaMeta.ts](server/src/firestoreSchemaMeta.ts) and [firestore.rules](firestore.rules) for full field-level relation metadata and deny-by-default rules.

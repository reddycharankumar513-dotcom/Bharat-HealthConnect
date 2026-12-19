# Bharat HealthConnect — Database Schema (`DATABASE_SCHEMA.md`)

**Database Engine:** Google Cloud Firestore — Named Database `ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`  
**Schema Registry:** [server/src/firestoreSchemaMeta.ts](server/src/firestoreSchemaMeta.ts)  
**Composite Indexes:** [firestore.indexes.json](firestore.indexes.json)  
**Security Rules:** [firestore.rules](firestore.rules)

---

## Primary Firestore Collection Domains

| Domain | Collections | Ownership, Constraints & Relations |
|---|---|---|
| **Identity & Access** | `users`, `userSessions`, `organizations`, `roleDefinitions`, `permission`, `rolePermission`, `auditLogs`, `userPreferences` | Unique `email` & `phone`; server-controlled 15-role RBAC; `userPreferences` tracks language, rural mode & onboarding step |
| **Patient & PHR** | `patients`, `familyMembers`, `medicalRecords`, `consentRecords`, `recordAccessAudits`, `fhirExchangeRecords`, `notifications` | `BHC-PAT-000001` unique code; owner/consent enforcement; multilingual notification `translationsJson` |
| **Hospitals & Categories** | `hospitals`, `departments`, `hospitalServicePricings`, `medicalCategories`, `dashboardSummaries` | `medicalCategories` unique `slug` with `en`/`hi`/`te` localization; `dashboardSummaries` caches aggregate admin metrics |
| **Doctors & Scheduling** | `doctors`, `doctorSchedules`, `appointments`, `consultations`, `prescriptions`, `prescriptionItems` | Unique `(doctorId, date, timeSlot)` appointment conflict guard; 30-day `doctorSchedules` (`doctorId, date`); `BHC-APT`, `BHC-CON`, `BHC-RX` IDs |
| **Pharmacy & Procurement** | `pharmacies`, `pharmacistProfiles`, `medicines`, `pharmacyInventory`, `medicineBatches`, `dispensingRecords`, `inventoryTransactions`, `pharmacyOrders`, `suppliers`, `supplierProducts`, `purchaseOrders`, `shipments` | FEFO non-recalled/non-expired batch deduction; `BHC-DSP-*` receipts; duplicate PO receipt blocked (`409`); `shipments` linked to `purchaseOrderId` |
| **Diagnostic Laboratory** | `laboratories`, `laboratoryStaff`, `diagnosticTests`, `labBookings`, `labSamples`, `labReports`, `labResults`, `reportVersions` | `BHC-REQ`, `BHC-SMP`, `BHC-LAB` IDs; private Storage keys (`lab-reports/`); structured analytes & correction version snapshots |
| **Hospital Operations & IPD** | `hrStaffRecords`, `staff`, `shifts`, `wards`, `rooms`, `beds`, `admissions`, `bedAllocations`, `discharges`, `queueTokens`, `operationTheatres`, `surgerySchedules`, `cleaningTasks` | Atomic bed allocation (`bed.status` lock prevents double booking); OPD/Lab/Pharmacy queue tokens |
| **Emergency & Billing** | `ambulanceProviders`, `ambulanceDrivers`, `ambulances`, `emergencyRequests`, `invoices`, `invoiceItems` | Simulated fleet/emergency flags (`isSimulatedTracking`); demonstration billing ledger (`PAID_SIMULATED`, `PENDING`, `CANCELLED`, `REFUNDED_SIMULATED`) |
| **AI & Multi-Agent** | `aiAgents`, `aiModelConfigurations`, `aiKnowledgeSources`, `aiModelEvaluations`, `aiHealthSessions`, `aiMessages`, `featureFlags` | Grounded RAG sources; deterministic emergency triage bypass; evaluation metadata with honest faculty status |

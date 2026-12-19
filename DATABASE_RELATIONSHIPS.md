# Bharat HealthConnect — Database Relationships & Referential Integrity (`DATABASE_RELATIONSHIPS.md`)

**Integrity Validator:** [server/src/seeds/validateSeed.ts](server/src/seeds/validateSeed.ts) (`npm run seed:validate`)  
**Last Cloud Firestore Verification:** 2026-12-19T13:12:32Z — **15 / 15 checks passed (`0` broken references)**

---

## 1. Core Entity Relationship Map

```mermaid
erDiagram
  User ||--o| PatientProfile : "1:1 userId"
  User ||--o| DoctorProfile : "1:1 userId"
  Hospital ||--o{ HospitalDepartment : "hasMany"
  Hospital ||--o{ DoctorProfile : "hasMany"
  MedicalCategory ||--o{ HospitalDepartment : "categorizes"
  MedicalCategory ||--o{ DoctorProfile : "specializes"
  DoctorProfile ||--o{ DoctorSchedule : "30-day slots"
  PatientProfile ||--o{ Appointment : "books"
  DoctorProfile ||--o{ Appointment : "conducts"
  Appointment ||--o| Consultation : "1:1"
  Consultation ||--o| Prescription : "issues"
  Prescription ||--o{ PrescriptionItem : "contains"
  Prescription ||--o{ DispensingRecord : "dispensed via"
  Pharmacy ||--o{ Inventory : "stocks"
  Pharmacy ||--o{ MedicineBatch : "holds batches"
  Supplier ||--o{ SupplierProduct : "offers"
  Supplier ||--o{ PurchaseOrder : "fulfills"
  PurchaseOrder ||--o{ ShipmentRecord : "tracks"
  Laboratory ||--o{ TestBooking : "receives"
  TestBooking ||--o| Sample : "collects"
  TestBooking ||--o| DiagnosticReport : "publishes"
  DiagnosticReport ||--o{ ReportResultEntry : "measures"
  DiagnosticReport ||--o{ ReportVersion : "versions"
  Hospital ||--o{ Bed : "manages"
  Bed ||--o{ Admission : "allocates"
  PatientProfile ||--o{ Invoice : "billed via"
```

---

## 2. Verified Foreign-Key & Uniqueness Checks (`npm run seed:validate`)

| # | Integrity Rule Verified | Records Checked | Broken | Status |
|---|---|---|---|---|
| 1 | `doctors -> user & hospital` | 55 | 0 | **PASS** |
| 2 | `appointments -> patient, doctor, hospital` | 162 | 0 | **PASS** |
| 3 | `consultations -> appointment, patient, doctor` | 102 | 0 | **PASS** |
| 4 | `prescriptions -> consultation, patient, doctor` | 102 | 0 | **PASS** |
| 5 | `pharmacyInventory -> pharmacy & medicine` | 115 | 0 | **PASS** |
| 6 | `medicineBatches -> pharmacy & medicine` | 255 | 0 | **PASS** |
| 7 | `testBookings -> patient & laboratory` | 103 | 0 | **PASS** |
| 8 | `diagnosticReports -> patient & laboratory` | 72 | 0 | **PASS** |
| 9 | `purchaseOrders -> supplier, pharmacy, medicine` | 40 | 0 | **PASS** |
| 10 | `shipments -> purchaseOrder & supplier` | 25 | 0 | **PASS** |
| 11 | `admissions -> patient & bed` | 35 | 0 | **PASS** |
| 12 | `invoices -> patient & hospital` (`null` allowed for standalone services) | 168 | 0 | **PASS** |
| 13 | `notifications -> user` | 212 | 0 | **PASS** |
| 14 | `consents -> patient user & doctor user` | 30 | 0 | **PASS** |
| 15 | `admissions` unique active bed allocation (`ADMITTED` status collision check) | 30 | 0 | **PASS** |

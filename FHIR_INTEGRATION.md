# Bharat HealthConnect — HL7 FHIR R4 Interoperability (`FHIR_INTEGRATION.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Implementation:** `server/src/routes/interop.routes.ts`, `server/src/routes/v1.routes.ts`, `src/pages/patient/PatientMedicalRecordsPage.tsx`

---

## 1. Supported HL7 FHIR R4 Resource Mappings

Every bundle exported from `GET /api/interoperability/fhir/patient/:id` or `GET /api/v1/fhir/patient/:id` uses HL7 FHIR R4 (`Bundle`, `type: "collection"`, NDHM/ABDM profile tag):

| FHIR R4 Resource | Internal Bharat HealthConnect Source | Key Mapped Fields |
|---|---|---|
| `Patient` | `PatientProfile` + `User` | `id`, ABHA identifier (`https://healthid.abdm.gov.in`), `name`, `gender`, `address` (`city`, `state`, `IN`) |
| `Encounter` | `Consultation` | `status: "finished"`, `class: AMB`, `reasonCode`, `participant` (Doctor), `period.start` |
| `Condition` | `PatientProfile.chronicConditions` | Active clinical status, condition label text, subject reference |
| `MedicationRequest` | `Prescription` + `PrescriptionItem` | `status` (`active`/`completed`), `intent: "order"`, `requester`, `authoredOn`, `dosageInstruction` |
| `Observation` | `DiagnosticReport.results` + `VitalSign` | `category` (`laboratory` / `vital-signs`), `code`, `valueQuantity` (`value`, `unit`), `referenceRange`, `interpretation` |
| `DiagnosticReport` | `DiagnosticReport` | `status` (`final` / `amended`), `code`, `effectiveDateTime`, `conclusion`, `result` refs to `Observation/*` |
| `Immunization` | `VaccinationRecord` | `status`, `vaccineCode`, `occurrenceDateTime`, `lotNumber` |
| `DocumentReference` | `MedicalRecord` | Clinical summaries and imported records |

---

## 2. Import, Validation & HAPI FHIR R4 Test Server Integration

| Endpoint | Purpose | Safety Controls |
|---|---|---|
| `GET /api/v1/fhir/patient/:id` | Export complete HL7 FHIR R4 patient bundle | Patient ownership OR active `ConsentRecord` + `RecordAccessAudit` & `AuditLog` |
| `POST /api/v1/fhir/import` | Import external HL7 FHIR R4 Bundle JSON | Structural R4 validation, patient ownership/consent check, deterministic duplicate detection (`skippedDuplicates`), transactional import |
| `GET /api/v1/fhir/hapi/status` | Check connectivity to `process.env.FHIR_BASE_URL` (default `https://hapi.fhir.org/baseR4`) | 5s timeout + graceful `LOCAL_R4_VALIDATOR_FALLBACK` when isolated |
| `POST /api/v1/fhir/hapi/validate` | Validate bundle against `${FHIR_BASE_URL}/Bundle/$validate` with local fallback | Returns remote `OperationOutcome` or honest `LOCAL_R4_SCHEMA_VALIDATOR` result |

---

## 3. Consent Enforcement Model

1. A patient can export or import their own FHIR R4 bundle in **ABHA Locker → FHIR R4 Exchange**.
2. Any doctor requesting export or import for a patient must hold an **ACTIVE** `ConsentRecord` granted by that patient (`403 Forbidden` otherwise).
3. Every cross-role access logs both `RecordAccessAudit` (visible in the patient's *"Who Accessed My Records"* tab) and centralized `AuditLog`.

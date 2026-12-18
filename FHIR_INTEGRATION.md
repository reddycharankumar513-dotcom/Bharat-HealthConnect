# Bharat HealthConnect — HL7 FHIR R4 Interoperability (`FHIR_INTEGRATION.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Implementation:** `server/src/routes/interop.routes.ts`, `server/src/routes/v1.routes.ts`, `src/pages/patient/PatientMedicalRecordsPage.tsx`

---

## 1. Supported HL7 FHIR R4 Resource Mappings

Every bundle exported from `GET /api/v1/fhir/patient/:id` produces an HL7 FHIR R4 `Bundle` (`type: "collection"`, NDHM/ABDM profile tag, valid `fullUrl` entries, and empty-array omission per FHIR R4 specification):

| FHIR R4 Resource | Internal Bharat HealthConnect Source | Key Mapped Fields |
|---|---|---|
| `Patient` | `PatientProfile` + `User` | `id`, ABHA identifier (`https://healthid.abdm.gov.in`), `name`, `gender`, `address` |
| `Encounter` | `Consultation` | `fullUrl`, `status: "finished"`, `class: AMB`, `reasonCode`, `participant`, `period.start` |
| `Condition` | `PatientProfile.chronicConditions` | `fullUrl`, active clinical status, condition label text, subject reference |
| `MedicationRequest` | `Prescription` + `PrescriptionItem` | `fullUrl`, `status` (`active`/`completed`), `intent: "order"`, `requester`, `dosageInstruction` |
| `Observation` | `DiagnosticReport.results` + `VitalSign` | `fullUrl`, `category` (`laboratory` / `vital-signs`), `code`, `valueQuantity` (`value`, `unit`), `referenceRange`, `interpretation` |
| `DiagnosticReport` | `DiagnosticReport` | `fullUrl`, `status` (`final` / `amended`), `code`, `effectiveDateTime`, `conclusion`, optional `result` refs |
| `Immunization` | `VaccinationRecord` | `fullUrl`, `status`, `vaccineCode`, `occurrenceDateTime`, `lotNumber` |
| `DocumentReference` | `MedicalRecord` | `fullUrl`, ISO-8601 `date`, clinical summary attachments |

---

## 2. Live Verified HAPI FHIR R4 (`https://hapi.fhir.org/baseR4`) Round-Trip Results

Executed directly against the external public HAPI FHIR R4 server (`HAPI FHIR Server`, FHIR `4.0.1`) using exported bundles from Bharat HealthConnect:

| Operation | Endpoint | Live Verified Response |
|---|---|---|
| **HAPI Server Capability Status** | `GET /api/v1/fhir/hapi/status` | HTTP `200`, `reachable: true`, `fhirVersion: "4.0.1"`, `mode: "HAPI_FHIR_REMOTE_CONNECTED"` |
| **Bundle Export (`7` entries)** | `GET /api/v1/fhir/patient/:id` | HTTP `200`, `Patient` (1), `Condition` (1), `Encounter` (1), `MedicationRequest` (1), `DiagnosticReport` (1), `DocumentReference` (2) |
| **Remote `$validate`** | `POST /api/v1/fhir/hapi/validate` | HTTP `200`, `validationSource: "HAPI_FHIR_REMOTE"`, **`valid: true`** (0 errors/fatal issues; only best-practice `dom-6` narrative warnings) |
| **External Exchange (`POST /Bundle`)** | `POST /api/v1/fhir/hapi/exchange` | HTTP `200`, `exchangeMode: "HAPI_FHIR_REMOTE_ACCEPTED"`, **`remoteHttpStatus: 201`**, **`remoteId: "1164324"`** (`https://hapi.fhir.org/baseR4/Bundle/1164324`) |
| **Remote Bundle Retrieve** | `GET /api/v1/fhir/hapi/retrieve/Bundle/1164324` | HTTP `200`, `resourceType: "Bundle"`, `id: "1164324"`, `entries: 7` |
| **Duplicate-Safe Import** | `POST /api/v1/fhir/import` | 1st import: HTTP `201` (`importedCount: 4`, `skippedDuplicatesCount: 2`); 2nd identical import: HTTP `201` (`importedCount: 0`, `skippedDuplicatesCount: 6`) |

---

## 3. Consent Enforcement Model

1. Patients can export, remotely `$validate`, exchange to HAPI R4, or import bundles in **ABHA Locker -> FHIR R4 Exchange**.
2. Clinicians requesting FHIR export/import for a patient must hold an **ACTIVE** `ConsentRecord` granted by that patient (`HTTP 403 Forbidden` otherwise).
3. Every external exchange and cross-role record access appends immutable `RecordAccessAudit` and `AuditLog` entries (`FHIR_BUNDLE_EXPORT`, `HAPI_FHIR_EXCHANGE`, `FHIR_BUNDLE_IMPORT`).

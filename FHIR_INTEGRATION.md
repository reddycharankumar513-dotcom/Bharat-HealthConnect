# Bharat HealthConnect — HL7 FHIR R4 Interoperability (`FHIR_INTEGRATION.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Implementation:** [interop.routes.ts](server/src/routes/interop.routes.ts), [records.routes.ts](server/src/routes/records.routes.ts), [validate.ts](server/src/middleware/validate.ts), [PatientMedicalRecordsPage.tsx](src/pages/patient/PatientMedicalRecordsPage.tsx), [DoctorDashboard.tsx](src/pages/doctor/DoctorDashboard.tsx)

---

## 1. Supported HL7 FHIR R4 Resource Mappings

Every bundle exported from `GET /api/v1/fhir/patient/:id` produces an HL7 FHIR R4 `Bundle` (`type: "collection"`, NDHM/ABDM-aligned profile tag — without claiming official ABDM production certification — with valid `fullUrl` entries, normalized internal references, and optional `?from=&to=` + `?types=` filters):

| FHIR R4 Resource | Internal Bharat HealthConnect Source | Key Mapped Fields |
|---|---|---|
| `Patient` | `PatientProfile` + `User` | `id`, ABHA identifier (`https://healthid.abdm.gov.in`), `BHC-PAT-...` identifier, `name`, `gender`, `address` |
| `Encounter` | `Consultation` | `fullUrl`, `BHC-CON-...` identifier, `status: "finished"`, `class: AMB`, `serviceProvider`, `participant`, `period.start` |
| `Condition` | `PatientProfile.chronicConditions` | `fullUrl`, active clinical status, condition label text, `Patient` reference |
| `MedicationRequest` | `Prescription` + `PrescriptionItem` | `fullUrl`, `BHC-RX-...` identifier, `status` (`active`/`completed`/`cancelled`), `requester`, `dosageInstruction` |
| `Observation` | `DiagnosticReport.results` + `VitalSign` | `fullUrl`, `category` (`laboratory` / `vital-signs`), `valueQuantity`/`valueString`, `referenceRange`, `interpretation` |
| `DiagnosticReport` | `DiagnosticReport` | `fullUrl`, `BHC-LAB-...` identifier, `status` (`final`/`amended`), `performer` (`Organization`), `effectiveDateTime`, `conclusion`, `result` refs |
| `Practitioner` | Issuing Clinicians (`DoctorProfile`) | `fullUrl`, `active: true`, clinician display name |
| `Organization` | Hospitals & Diagnostic Laboratories | `fullUrl`, `active: true`, organization `name`, `address` |
| `Consent` | `ConsentRecord` | `fullUrl`, `status` (`active`/`proposed`/`rejected`/`inactive`), `scope`, `category` (`purpose`), `dateTime` |
| `Provenance` | Bundle Custodial Metadata | `fullUrl`, `target` references normalized to entries actually included in the exported bundle, `recorded`, `agent` |
| `Immunization` | `VaccinationRecord` | `fullUrl`, `status`, `vaccineCode`, `occurrenceDateTime`, `lotNumber` |
| `DocumentReference` | `MedicalRecord` | `fullUrl`, ISO-8601 `date`, base64 attachment summary |

---

## 2. Live Verified HAPI FHIR R4 (`https://hapi.fhir.org/baseR4`) Results

| Operation | Endpoint | Verified Response |
|---|---|---|
| **HAPI Server Capability Status** | `GET /api/v1/fhir/hapi/status` | HTTP `200`, `fhirVersion: "4.0.1"`, `mode: "HAPI_FHIR_REMOTE_CONNECTED"` when reachable (graceful `LOCAL_R4_VALIDATOR_FALLBACK` on network timeout) |
| **Partial Bundle `$validate`** | `POST /api/v1/fhir/hapi/validate` | HTTP `200`, `validationSource: "HAPI_FHIR_REMOTE"`, **`valid: true`** (0 errors/fatal issues after normalizing `Provenance.target` references on filtered exports) |
| **External Exchange (`POST /Bundle`)** | `POST /api/v1/fhir/hapi/exchange` | Audited (`HAPI_FHIR_EXCHANGE`) and previously verified live against `https://hapi.fhir.org/baseR4/Bundle/1164324` (`remoteHttpStatus: 201`) |
| **Schema & Parameter Guarding** | `POST /api/v1/fhir/import`, `GET /api/v1/fhir/hapi/retrieve/:resourceType/:externalId` | Zod rejects malformed bundles & invalid resourceTypes/IDs with HTTP `400` |
| **Duplicate-Safe Provenance Import** | `POST /api/v1/fhir/import` | 1st import: HTTP `201` (`importedCount: 1`), retains `uniqueRecordId`, `sourceOrganization`, `issuingDoctor`, `recordDate`, `importedAt`; 2nd identical import: `importedCount: 0`, `skippedDuplicatesCount: 1` |

---

## 3. Consent Workflow & Doctor Import UI

1. **Doctor Consent Request (`DoctorDashboard.tsx` → *FHIR Import & Consent* tab):** Authorized doctors preview uploaded `.json` or pasted FHIR bundles, validate them, and submit `POST /api/records/consent/request` (`PENDING` status + patient notification).
2. **Patient Consent Manager (`PatientMedicalRecordsPage.tsx`):** Patients review doctor name, hospital, clinical purpose, requested categories, and select duration (`7`/`30`/`90`/`365` days) before clicking **Approve Consent** or **Reject** (`PATCH /api/records/consent/:id/respond`), or clicking **Revoke** (`PATCH /api/records/consent/:id/revoke`).
3. **Backend Enforcement & Provenance:** Missing, rejected, revoked, or expired consents return `HTTP 403` and log `UNAUTHORIZED_ACCESS_ATTEMPT` into `auditLog`.

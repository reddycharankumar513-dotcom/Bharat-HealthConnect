# Bharat HealthConnect — REST API Documentation (`API_DOCUMENTATION.md`)

**Base URL (Dev):** `http://localhost:5000/api` (Versioned clinical surface mounted at `/api/v1/*`)  
**Production URL:** `https://bharat-healthconnect.vercel.app/api`  
**Authentication:** Bearer JWT or Firebase ID Token (`Authorization: Bearer <token>`)

---

## Key Endpoint Groups

### 1. Authentication & Security (`/api/auth`, `/api/admin`)
| Method & Path | Role Access | Description |
|---|---|---|
| `POST /api/auth/login` | Public | Authenticates user, checks status, issues revocable session JWT |
| `POST /api/auth/firebase-session` | Public | Verifies Firebase ID token (`verifyIdToken`) & returns app session + role redirect |
| `POST /api/auth/register` | Public | Registers Patient or pending Provider (blocks self-assigned Admin roles) |
| `GET /api/admin/audit-logs` | `CENTRAL_ADMIN` | Paginated & filterable (`action`, `role`, `search`) audit events |

### 2. R1 Clinical 4-Role Workflow (`/api/v1/*`)
| Method & Path | Role Access | Description |
|---|---|---|
| `GET /api/v1/appointments/doctors` | Public | Discover verified hospitals & doctors |
| `POST /api/v1/appointments` | `PATIENT`, Staff | Atomic appointment slot booking (`409` on conflict) + OPD Invoice + Doctor notification |
| `POST /api/v1/consultations` | `DOCTOR` (only) | Signs clinical summary, issues `Prescription` + `PrescriptionItem`s, optional lab referrals, syncs `MedicalRecord` |
| `GET /api/v1/prescriptions` | Patient, Doctor, Pharmacy | Role-scoped list of doctor-issued e-prescriptions |
| `POST /api/v1/pharmacy/prescriptions/:id/dispense` | `PHARMACIST`, `PHARMACY_ADMIN` | Atomic `$transaction`: blocks double-dispense (`409`), expired batches, negative stock; logs `InventoryTransaction` |
| `POST /api/v1/labs/bookings/:id/results` | `LAB_STAFF`, `LAB_ADMIN` | Enters structured quantitative analytes (value, unit, ref range) & notifies patient |
| `GET /api/v1/patients/:id/records` | Owner / Consented Clinician | Unified PHR (`medicalRecords`, `prescriptions`, `reports`, `consultations`) w/ `RecordAccessAudit` |

### 3. R2 Curated Medical AI, RAG & Report Analyzer (`/api/ai`)
| Method & Path | Role Access | Description |
|---|---|---|
| `POST /api/ai/orchestrator/chat` | Authenticated | Routes query across deterministic Red-Flag engine + Curated WHO/ICMR RAG + Specialist Agents |
| `POST /api/ai/report-analyzer` | Authenticated | Evaluates diagnostic analytes against explicit units & printed reference ranges; cites curated RAG guidelines |
| `POST /api/ai/report-analyzer/extract-file` | Authenticated | Extracts readable text from sample `.txt`/`.pdf` uploads with confidence score & editable table support |

### 4. R3 HL7 FHIR R4 Exchange (`/api/v1/fhir/*` & `/api/interoperability/*`)
| Method & Path | Role Access | Description |
|---|---|---|
| `GET /api/v1/fhir/patient/:id` | Owner / Consented Doctor | Exports HL7 FHIR R4 Bundle (`Patient`, `Encounter`, `Condition`, `MedicationRequest`, `DiagnosticReport`, `Observation`, `Immunization`) |
| `POST /api/v1/fhir/import` | Owner / Consented Doctor | Imports HL7 FHIR R4 Bundle with schema validation (`400`), duplicate prevention, and `AuditLog` |
| `GET /api/v1/fhir/hapi/status` | Authenticated | Checks connectivity to `FHIR_BASE_URL` (`https://hapi.fhir.org/baseR4` default) |
| `POST /api/v1/fhir/hapi/validate` | Authenticated | Validates FHIR R4 Bundle via `${FHIR_BASE_URL}/Bundle/$validate` with local schema fallback |

### 5. Emergency SOS (`/api/emergency`)
| Method & Path | Role Access | Description |
|---|---|---|
| `POST /api/emergency/sos` | **Public (No login/payment)** | Captures GPS/manual location, discovers nearest verified ambulances, sends operator alerts |

# Bharat HealthConnect — 3-Minute Evaluator Video Script (`DEMO_SCRIPT_3MIN.md`)

**Team:** HealthSync (`HWA26-37YJ`) | **Time Budget:** 180 seconds

---

## `[0:00 – 0:25]` Opening & Hero Problem/Solution
- Show live landing page (`https://bharat-healthconnect.vercel.app/` or local Vite app).
- **Narration:** *"Welcome to Bharat HealthConnect by Team HealthSync — One Nation, One Connected Healthcare Ecosystem built on Firebase Authentication, Cloud Firestore, HL7 FHIR R4, and evidence-grounded Multi-Agent AI."*
- Click top **Language Selector** (`English` → `తెలుగు` → `हिन्दी`) and click **Guide Tour** to show the 5-step localized onboarding wizard + **Read Aloud** voice playback.

## `[0:25 – 1:15]` R1: Real End-to-End 4-Role Clinical Workflow
- **Patient (`patient@bharathealth.in`):** Open `/doctors` → book an OPD slot with Dr. Swaminathan. Try booking the same slot again to show transaction conflict protection (`409`).
- **Doctor (`doctor@bharathealth.in`):** Open `/doctor` → open Consultation Modal → add clinical notes, issue `Dolo 650` e-prescription, select a live Lab Test referral, and click **Sign & Complete Consultation** (`POST /api/v1/consultations`).
- **Pharmacist (`pharmacy@bharathealth.in`):** Open `/pharmacy/orders` → **Doctor E-Prescriptions** tab → click **Verify Rx & Dispense Atomically**. Show inventory deduction in Transaction Ledger and blocked duplicate dispense (`409`).
- **Patient:** Open `/patient/records` → confirm synced Consultation Note & E-Prescription appear immediately after page refresh.

## `[1:15 – 1:55]` R3 & R4: HL7 FHIR R4, HAPI FHIR, Consent & Security
- In `/patient/records` → **HL7 FHIR R4 Exchange** → select resources (`Encounter`, `Condition`, `MedicationRequest`, `Observation`, `DiagnosticReport`, `Immunization`) → click **Export FHIR R4 Bundle**, **Validate HAPI R4**, and **Import Bundle (Duplicate-Safe)**.
- Show **Consent Manager** (`Doctor + Organization + Purpose + 90-Day Duration` + Revoke control) and **Who Accessed My Records**.
- Switch to `admin@bharathealth.in` → `/admin/audit` → filter live Firestore audit events by Action, Role, and Search term.

## `[1:55 – 2:35]` R2: Curated Clinical RAG, Red-Flag Triage & Report Analyzer
- Open **AI Assistant**:
  1. Type `"WHO hypertension blood pressure 152/96"` → show cited WHO guideline URL, section & version.
  2. Type `"chest pain radiating to left arm"` → show instant zero-LLM-wait **112/108 + Red SOS** escalation.
- Open `/patient/report-analyzer` → upload sample lab file / edit analyte values with explicit units & printed ranges (`Hemoglobin: 11.2 g/dL (Ref: 13.0 - 17.0)`).

## `[2:35 – 3:00]` Emergency SOS, Mobile 360px & Engineering Quality Close
- Show **Online/Offline Mode** indicator + Red **SOS 112/108** trigger working without login or payment.
- Summarize automated proof (`43/43` backend integration & Phase-2 tests, `74.12%` backend line coverage, `6/6` Vitest E2E, `30/30` automated AI safety/RAG checks).

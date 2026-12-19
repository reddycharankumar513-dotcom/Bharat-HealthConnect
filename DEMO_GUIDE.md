# Bharat HealthConnect — Live Evaluator Walkthrough (`DEMO_GUIDE.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Production URL:** https://bharat-healthconnect.vercel.app/  
**Demo Password (All Roles):** `Demo@1234`

---

## Live Demonstration Walkthrough (R1–R5)

1. **Multilingual, Simplified Rural Mode & 5-Step Onboarding (R5):**
   - Switch between **English (`en-IN`)**, **हिन्दी (`hi-IN`)**, and **తెలుగు (`te-IN`)** from the top bar or onboarding modal.
   - Click **Guide Tour** to step through the 5-step onboarding modal with voice readout.
   - Sign in as `patient@bharathealth.in` (`/patient`) and toggle **Simplified Rural Mode** for high-contrast, icon-driven large buttons and voice instructions.

2. **R1 Clinical Journey & Standardized `BHC-*` PDF Records + QR Verify:**
   - **Patient (`patient@bharathealth.in`):** Book an OPD slot (`BHC-APT-...`). Retrying the exact same slot returns `409` while idempotent retries return safely.
   - **Doctor (`doctor@bharathealth.in`):** Complete consultation (`BHC-CON-...`) and issue an e-Prescription (`BHC-RX-...`) + Lab referral (`BHC-REQ-...`); view/download `BHC-RX-*.pdf` immediately.
   - **Pharmacist (`pharmacy@bharathealth.in`):** Search by `BHC-RX-...` or scan the QR verification token (`BHC-VRF-...`), perform partial or atomic full dispensing (`BHC-DSP-...`), decrementing batch stock atomically.
   - **Lab Admin / Lab Technician (`laboratory@bharathealth.in` / `tech@bharathealth.in`):** Collect sample (`BHC-SMP-...`), enter analytes or upload original PDF (`BHC-LAB-...`), verify/publish, correct (`v2` preserving original ID), and **View Report** / **Download Report** PDF directly.
   - **QR Verification (`/verify/:token`):** Authorized roles verify `BHC-RX-...` / `BHC-LAB-...` / `BHC-VRF-...` status, issuing organization, and version without exposing PHI publicly.

3. **HL7 FHIR R4 Interoperability & Consent Workflow (R3):**
   - **Patient (`/patient/records` → *HL7 FHIR R4 Exchange*):** Filter by date range and resource types (`Patient`, `Encounter`, `Observation`, `MedicationRequest`, `DiagnosticReport`, `Practitioner`, `Organization`, `Consent`, `Provenance`), validate against `https://hapi.fhir.org/baseR4`, and download `bhc-fhir-r4-*.json`.
   - **Doctor (`/doctor` → *FHIR Import & Consent*):** Send a patient consent request (`PENDING` status with purpose & duration), have the patient click **Approve Consent** in Consent Manager, import the `.json` bundle with duplicate prevention & original provenance preserved, then revoke consent to observe immediate HTTP `403` enforcement.

4. **Security & Audit Dashboard (R4):**
   - Sign in as `admin@bharathealth.in` → open `/admin/audit` → inspect **Total Events**, **403 Unauthorized**, **429 Rate Limits**, **Consent Events**, **FHIR Exchange**, filter by date/role/action, and click **Export CSV**.

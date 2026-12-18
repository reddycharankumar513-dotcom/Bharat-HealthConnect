# Bharat HealthConnect — Live Evaluator Walkthrough (`DEMO_GUIDE.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Production URL:** https://bharat-healthconnect.vercel.app/  
**Demo Password (All Roles):** `Demo@1234`

---

## 5-Minute Phase-2 Evaluation Script

1. **Multilingual & Onboarding Tour (R5):**
   - Open the top navbar language switcher (`English` → `తెలుగు` → `हिन्दी`). Observe immediate UI updates (`భారత్ హెల్త్‌కనెక్ట్`, Patient quick actions).
   - Click **Guide Tour** in the header to step through the 5-step onboarding modal and click **Read Aloud** to hear Web Speech playback (`en-IN` / `te-IN` / `hi-IN`).
2. **Real 4-Role Clinical Workflow (R1):**
   - **Patient (`patient@bharathealth.in`):** Open `/doctors`, book an appointment slot with Dr. Swaminathan (`Demo@1234`). Verify booking the exact same slot again is rejected (`409`).
   - **Doctor (`doctor@bharathealth.in`):** Open `/doctor`, complete consultation for the patient, write clinical notes & issue an electronic prescription (e.g., `Dolo 650`).
   - **Pharmacist (`pharmacy@bharathealth.in`):** Open `/pharmacy/orders` → **Doctor E-Prescriptions** tab → click **Verify Rx & Dispense Atomically**. Confirm stock decrements cleanly in `/pharmacy/transactions` and clicking dispense twice is blocked (`409`).
   - **Patient (`patient@bharathealth.in`):** Open `/patient/records` to view the synced Clinical Note, Prescription, and Diagnostic Reports.
3. **HL7 FHIR R4 Export, Import & Consent (R3):**
   - In `/patient/records`, open **HL7 FHIR R4 Exchange** → click **Export FHIR R4 Bundle** to inspect `Patient`, `Encounter`, `Condition`, `MedicationRequest`, `DiagnosticReport`, `Observation` & `Immunization` resources.
   - Click **Validate HAPI R4**, then click **Import Bundle (Duplicate-Safe)** twice to observe clean import on pass 1 and duplicate skipping on pass 2.
   - Toggle **Consent Manager** to revoke/grant doctor access and verify **Who Accessed My Records** audit trail updates.
4. **Curated Evidence-Based AI Copilot & Red-Flag Safety (R2):**
   - Open **AI Assistant** / `/assistant`, enter `"chest pain radiating to arm"` → observe immediate deterministic **112 / 108 + SOS** short-circuit without waiting for LLM latency.
   - Enter `"WHO hypertension blood pressure 152/96"` → observe curated WHO citation links with version/section/URL.
   - Open `/patient/report-analyzer` → upload sample lab file or edit rows (`Hemoglobin: 11.2 g/dL (Ref: 13.0 - 17.0)`) and observe unit-verified flagging.
5. **Security & Audit Governance (R4):**
   - Sign in as `admin@bharathealth.in` → open `/admin/audit` → filter live Firestore audit events by Action, Role, and Search term.

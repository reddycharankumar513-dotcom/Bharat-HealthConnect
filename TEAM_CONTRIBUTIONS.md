# Team Contributions — Team HealthSync (`HWA26-37YJ`, Team #95)

| Team Role / Track | Key Phase-2 Contributions Verified in Repository |
|---|---|
| **Backend Architecture & R1 Workflows** | Atomic Firestore transactional workflows (`/api/v1/appointments`, `/api/v1/consultations`, `/api/v1/prescriptions`, `/api/v1/pharmacy/prescriptions/:id/dispense`, `/api/v1/labs`, `/api/v1/patients/:id/records`), Firebase Admin SDK named DB adapter (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`) |
| **Clinical AI, Curated RAG & Safety (R2)** | Curated WHO/ICMR/MoHFW guideline corpus (`GUIDELINE_SOURCES.json`, `guidelineKnowledge.json`), TF-IDF + clinical synonym retriever (`ragEngine.ts`), zero-hallucination insufficient-evidence refusal, deterministic 112/108 red-flag short-circuit, editable Report Analyzer + 30-Q benchmark (`eval30.ts`) |
| **Interoperability & Security (R3 & R4)** | HL7 FHIR R4 Bundle Exporter (`Patient`, `Encounter`, `Condition`, `MedicationRequest`, `DiagnosticReport`, `Observation`, `Immunization`), Duplicate-safe Import, `FHIR_BASE_URL` HAPI R4 client, reusable `requirePatientOwnership`/`requirePatientConsent`/`requireOrganizationAccess` guards, sliding-window HTTP 429 rate limiter & live filtered Admin Audit UI |
| **Frontend 3D UX, Multilingual & NFR (R5 & NFR)** | `en-IN`, `hi-IN`, `te-IN` localization (`i18n.ts`), Web Speech TTS readout + speed control, 5-step replayable Onboarding Wizard (`OnboardingWizard.tsx`), `docker-compose.yml`, `npm run setup`, HTTP latency benchmark (`benchmark.mjs`), Vitest & Node test suites |

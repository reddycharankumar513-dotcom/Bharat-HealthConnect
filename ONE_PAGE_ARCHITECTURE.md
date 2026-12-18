# Bharat HealthConnect — One-Page System Architecture Diagram (`ONE_PAGE_ARCHITECTURE.md`)

**Project:** Bharat HealthConnect (*One Nation. One Connected Healthcare Ecosystem.*)  
**Team:** HealthSync (`HWA26-37YJ`, Team #95) | **Production URL:** https://bharat-healthconnect.vercel.app/

---

## System Architecture

```mermaid
flowchart TB
  subgraph Client["1. Responsive PWA & 3D Web Client (React 19 + TypeScript + Tailwind + R3F)"]
    UI["28 Role Portals + 3D Heart + Offline SW + Onboarding"]
    I18N["i18next (en-IN / hi-IN / te-IN) + Speech Synthesis Fallback"]
    SOS["Public Red SOS (No Login / No Payment Gate)"]
  end

  subgraph Security["2. Express Edge Security & RBAC Layer (Node.js / Vercel Serverless)"]
    CACHE["AsyncLocalStorage Request Cache + TTL Catalog Cache"]
    AUTH["Firebase ID Token + JWT Auth + 15-Role RBAC + Consent Guard"]
    LIMIT["Sliding-Window Rate Limiter (HTTP 429) + Zod Validation"]
  end

  subgraph Core["3. Clinical Workflows & Multi-Agent AI Orchestrator"]
    R1["R1 Workflow: Patient Book -> Doctor Consult/Rx/Lab -> Atomic Pharmacy Dispense -> Lab Publish -> PHR"]
    ORCH["Central Multi-Agent Orchestrator (Emergency 112/108 Bypass)"]
    RAG["Curated Clinical RAG (WHO / ICMR / MoHFW TF-IDF + Citations)"]
    LLM["Gemini Primary / OpenAI / Anthropic / Groq Fallback + Budget Guard"]
  end

  subgraph Data["4. Persistence & External Interoperability"]
    FS[("Named Cloud Firestore\nai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb")]
    GCS["Private Firebase Storage (Medical Images & Lab PDFs)"]
    FHIR["HL7 FHIR R4 Engine <-> Public HAPI FHIR R4 (hapi.fhir.org/baseR4)"]
    MAPS["Google Maps / Routes API + SearchApi.io Evidence"]
  end

  UI & I18N & SOS --> CACHE --> AUTH --> LIMIT
  LIMIT --> R1 & ORCH
  ORCH --> RAG & LLM
  R1 & ORCH --> FS & GCS
  R1 --> FHIR
  UI & ORCH --> MAPS
```

---

## Core Architectural Guarantees

| Pillar | Implementation Mechanism |
|---|---|
| **Atomic Concurrency (R1)** | Firestore `$transaction` prevents duplicate doctor booking slots (`409`), double prescription dispensing (`409`), and negative medicine batch stock. |
| **Clinical AI Safety (R2)** | Red-flag prompts short-circuit Gemini latency to deterministic `112 / 108` SOS triage; missing lab units refuse extrapolation; unknown syndromes refuse hallucination. |
| **Standards Interop (R3)** | Validated HL7 FHIR R4 `Bundle` (`bdl-1` / `fullUrl` `urn:uuid:` / `Observation` + `Encounter` + `Condition` + `MedicationStatement`) tested directly against `hapi.fhir.org/baseR4`. |
| **Security & Consent (R4)** | Explicit `UserConsent` checks (`REPORT_ANALYSIS` / `AI_TRIAGE`), ownership isolation (`403`), rate limiting (`429`), immutable `AuditLog`, zero secrets in `VITE_*` bundles. |

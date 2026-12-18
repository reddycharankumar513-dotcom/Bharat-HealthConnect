# Bharat HealthConnect — System Architecture (`ARCHITECTURE.md`)

**Team:** HealthSync (`HWA26-37YJ`, Team #95)  
**Tagline:** *One Nation. One Connected Healthcare Ecosystem.*  

---

## 1. End-to-End Architecture

```text
+-------------------------------------------------------------------------+
| React 19 + TypeScript + Tailwind + React Three Fiber (28 Portals)       |
|  - English (en-IN) / Hindi (hi-IN) / Telugu (te-IN) + Web Speech TTS     |
|  - Lazy 3D Canvases + Reduced Motion / Low-Bandwidth Toggle             |
|  - Public Zero-Login Red SOS Widget (112/108)                           |
+------------------------------------+------------------------------------+
                                     | HTTPS / REST (/api/* and /api/v1/*)
                                     v
+-------------------------------------------------------------------------+
| Express.js API Gateway (server/src/index.ts & v1.routes.ts)             |
|  - Sliding-Window Rate Limiter (X-RateLimit-*, HTTP 429)                |
|  - Firebase ID Token & Session JWT Auth + 15-Role RBAC Matrix           |
|  - Org/Tenant, Patient Ownership & Active ABHA Consent Guards           |
|  - Modules: Auth, Appointments/Consultations/Rx, Pharmacy, Lab, Beds,   |
|             Records, FHIR R4 Interop, Multi-Agent AI + RAG, SOS         |
+------------------------------------+------------------------------------+
          |                                           |
          v                                           v
+------------------------------------+   +--------------------------------+
| Cloud Firestore (Named DB)         |   | AI & Interoperability Services |
|  ai-studio-e558d172-4a1d-4adc-...  |   |  - Local Curated WHO/ICMR RAG  |
|  + Private Firebase Cloud Storage  |   |  - Gemini / Fallback Gateways  |
+------------------------------------+   |  - HAPI FHIR R4 (FHIR_BASE_URL)|
                                         +--------------------------------+
```

---

## 2. Core Design Guarantees
1. **Atomic Clinical & Supply Transactions (`db.$transaction`):** Prevents duplicate OPD slot bookings, doctor double-prescriptions, negative or expired pharmacy stock deductions, and double ambulance assignments.
2. **Consent-Gated Health Locker (DPDP / ABDM Aligned):** Doctors cannot read external patient PHR/lab files or export/import FHIR R4 bundles unless an `ACTIVE` `ConsentRecord` exists; every access logs `RecordAccessAudit` and `AuditLog`.
3. **Deterministic Safety Boundaries:** Emergency triage (`112/108`) bypasses LLMs cleanly; AI assistants are blocked from writing prescriptions; lab interpretation refuses unitless values; medical CV requires clinician review when no validated model URL is active.

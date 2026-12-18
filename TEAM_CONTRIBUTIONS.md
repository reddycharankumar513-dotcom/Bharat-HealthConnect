# Team Contributions — Team HealthSync (`HWA26-37YJ`, Team #95)

| Team Role / Track | Key Phase-2 Architectural Contributions Implemented in Repository |
|---|---|
| **Backend Architecture & R1 Workflows** | Atomic Firestore transactional workflows (`/api/v1/appointments`, `/api/v1/consultations`, `/api/v1/prescriptions`, `/api/v1/pharmacy/prescriptions/:id/dispense`, `/api/v1/labs`, `/api/v1/patients/:id/records`), Firebase Admin SDK named DB adapter (`ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`), `AsyncLocalStorage` + indexed `.doc`/`.where` optimization |
| **Clinical AI, Curated RAG & Safety (R2)** | Curated WHO/ICMR/MoHFW guideline corpus (`GUIDELINE_SOURCES.json`, `guidelineKnowledge.json`), TF-IDF + clinical synonym retriever (`ragEngine.ts`), zero-hallucination refusal, deterministic `112/108` red-flag short-circuit, editable Report Analyzer, Faculty 30-Q Grading Workbench UI & live orchestrator `eval30.ts` |
| **Interoperability & Security (R3 & R4)** | Validated HL7 FHIR R4 Bundle Exporter (`fullUrl` & schema compliant for `hapi.fhir.org/baseR4`), Duplicate-safe Import, HAPI R4 `$validate`/exchange/retrieve endpoints, `requirePatientOwnership`/`requirePatientConsent`/`requireOrganizationAccess` guards, sliding-window HTTP `429` rate limiter, Admin Audit UI & sandbox isolation notice |
| **Frontend 3D UX, Multilingual & NFR (R5 & NFR)** | Full `en-IN`, `hi-IN`, `te-IN` localization across core portals, non-silent Web Speech fallback (`getSpeechVoiceStatus`), 5-step replayable Onboarding Wizard, Chrome Playwright 360px zero-overflow layout fixes & Lighthouse 91–96 accessibility compliance |

---

## Git Repository Author & Commit Audit (Unedited Fact Disclosure)

Running `git shortlog -sn --all` on the repository as of **2026-12-18** shows:

```text
    33  24b11ai195charan
```

- **Verified Blocker:** While all 4 team roles (`Team HealthSync`, 4 members) are mapped architecturally, only **1 GitHub author identity** (`24b11ai195charan <24b11ai195@adityauniversity.in>`) has pushed commits into Git history.
- An earlier attempt to push as contributor `poojithakolla-sketch` (`poojitakolla@gmail.com`) was blocked by missing Windows Git credentials (`git credential fill` exit code `128`).
- Accordingly, **git commit authorship cannot yet be verified for all 4 team members** until the remaining 3 members push authenticated commits under their own GitHub accounts.

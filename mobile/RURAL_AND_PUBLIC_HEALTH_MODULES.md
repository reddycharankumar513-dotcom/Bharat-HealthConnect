# Bharat HealthConnect Mobile — Rural, Maternal, MMU, Specialist, GIS & Surveillance Modules (`mobile/RURAL_AND_PUBLIC_HEALTH_MODULES.md`)

**Shared Backend:** `/api/v1/*` on Express + Cloud Firestore (`healthconnect-2773d` / `default`)

---

## 1. Rural PHC & ASHA/ANM Workflow
- **Citizen Route:** `/(community-health)/rural-requests` -> Calls `/api/v1/rural/facilities/nearby` (ranks participating PHCs/CHCs by capability score, hours, and distance) and submits `/api/v1/rural/requests` (or queues offline in SQLite with `off-rur-<uuid>` idempotency key).
- **PHC Medical Officer Route:** `/(community-health)/phc` -> Acknowledges, assigns ASHA/ANM teams, escalates to CHC/District (`POST /api/v1/rural/requests/:id/escalate`), or completes requests.
- **ASHA/ANM Route:** `/(community-health)/asha` -> Large touch-target household visit forms (`MATERNAL_ANC`, `CHILD_VACCINE`, `FEVER_FOLLOWUP`), offline SQLite outbox + sync, and regional voice guidance via `speakClinicalResponse`. Collects minimal visit checklist fields only (no continuous background GPS surveillance).

## 2. Maternal & Child Healthcare (RMNCH+A)
- **Route:** `/(community-health)/maternal-child` -> Consumes `/api/v1/maternal`, `/api/v1/maternal/:id/visits`, and `/api/v1/children/*`.
- **Clinical Guardrail:** Expected delivery dates and risk classifications (`ROUTINE` vs `HIGH`) are clinician-confirmed; AI never autonomously diagnoses pregnancy complications or malnutrition.

## 3. Mobile Medical Units (MMU) & Village Camps
- **Route:** `/(mobile-medical-unit)/dashboard` -> Consumes `/api/v1/mobile-units`, `/api/v1/medical-camps`, `/api/v1/mobile-units/:id/location`, and `/api/v1/medical-camps/:id/visits` (offline SQLite fallback via `enqueueMobileClinicVisit`).
- **Privacy Guardrail:** Vehicle GPS telemetry updates only when the operator toggles **Authorized Camp Duty GPS** ON.

## 4. Remote Specialist Consultation
- **Route:** `/(specialist)` -> Consumes `/api/v1/specialists`, `/api/v1/specialist-referrals`, and `/api/v1/remote-consultations`.
- **Safety Guardrail:** Patient consent gate precedes referral acceptance; supports low-bandwidth audio/async referral summary mode when WebRTC TURN credentials are absent; consultations are never recorded by default; no unverified eSanjeevani claims.

## 5. Healthcare Accessibility GIS & Public Health Surveillance
- **GIS Route:** `/(government)/map` -> Drill-down India -> State (AP) -> District (Guntur) -> Mandal -> Village via `/api/v1/accessibility/*`; discloses data freshness/limitations, suppresses individual patient home locations, and requires human approval on resource allocation recommendations.
- **Surveillance Route:** `/(government)/alerts` -> Consumes `/api/v1/surveillance/signals` and `/api/v1/alerts`; enforces `<3` small-cell suppression and mandatory Public Health Officer human review (`INVESTIGATING`/`DISMISSED`) before outbreak actions.

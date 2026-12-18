# Bharat HealthConnect Mobile — API Integration (`MOBILE_API_INTEGRATION.md`)

All mobile requests flow through [`services/api/client.ts`](services/api/client.ts) and [`services/api/healthcareApi.ts`](services/api/healthcareApi.ts) directly against the shared Express API (`https://bharat-healthconnect.vercel.app/api`). Zero separate mobile backend is created.

---

## 1. Shared Endpoint Parity Table

| Workflow / Domain | Backend Endpoints Consumed | Security & Error Behavior |
|---|---|---|
| **Auth & Session** | `POST /api/auth/login`, `POST /api/auth/firebase-session`, `POST /api/auth/register`, `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/forgot-password` | JWT stored in `expo-secure-store`; `401` triggers `logout()` & SQLite sensitive cache wipe; self-assigned admin blocked server-side |
| **R1 Workflow** | `GET /api/v1/appointments/doctors`, `POST /api/v1/appointments`, `POST /api/v1/consultations`, `POST /api/v1/pharmacy/prescriptions/:id/dispense`, `POST /api/v1/labs/bookings/:id/results`, `GET /api/v1/patients/:id/records` | Slot conflict `409`; Doctor-only Rx enforcement (`403`); Atomic FEFO pharmacy deduction (`409` double-dispense block); Unified PHR shared identically with website |
| **R3 FHIR & Consent** | `GET /api/v1/fhir/patient/:id`, `POST /api/v1/fhir/import`, `POST /api/v1/fhir/hapi/validate`, `POST /api/v1/fhir/hapi/exchange`, `GET/POST /api/v1/records/consent`, `PATCH /api/v1/records/consent/:id/revoke` | Doctor access without active patient consent returns HTTP `403`; consent toggles propagate immediately to web & mobile |
| **Emergency SOS** | `POST /api/emergency/sos`, `POST /api/emergency/sos/:ref/cancel`, `GET /api/emergency/track/:ref`, `GET /api/emergency/ambulances`, `POST /api/emergency/dispatch/:id/respond` | **Zero login & zero payment required**; `112`/`108` native dialer active even offline |
| **AI & Trained ML** | `POST /api/ai/orchestrator/chat`, `POST /api/ai/report-analyzer`, `POST /api/ai/vision/upload`, `GET /api/ai/trained-models` | Red-flag short-circuit (`112/108`); `429` rate-limiter surfaces `Retry-After` cooldown |
| **Hospital, Beds, Lab, Ops, Admin** | `/api/hospital/*`, `/api/beds*`, `/api/queues`, `/api/hospital/ot`, `/api/blood-bank/*`, `/api/insurance/*`, `/api/telemedicine/*`, `/api/finance/*`, `/api/operations/*`, `/api/admin/*` | Every portal reuses existing server RBAC middleware & billing offline mode (`zero Razorpay`) |

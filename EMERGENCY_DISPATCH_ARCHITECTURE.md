# Bharat HealthConnect — Intelligent Emergency SOS & Ambulance Dispatch System

> **One Nation. One Connected Healthcare Ecosystem.**

## 1. Architecture & Safety Invariants

- **Zero Login & Zero Payment Gate:** `POST /api/emergency/sos`, `GET /api/emergency/nearby`, `GET /api/emergency/track/:sosRef`, `GET /api/emergency/share/:token`, and the global red SOS button operate with zero authentication or Razorpay/payment requirement.
- **Confirmed Dispatch vs Provider Alert Distinction:** Activating SOS immediately notifies eligible nearby online ambulance operators (`state = PROVIDERS_ALERTED`, `DispatchAttempt.status = ALERTED`) and never claims an ambulance is dispatched until an operator confirms acceptance via an atomic transaction (`AMBULANCE_ASSIGNED`).
- **Concurrency & Atomic Locking:** Operator acceptance (`POST /api/emergency/dispatch/:attemptId/respond`) executes inside a Prisma `$transaction` using optimistic conditional guards on both `Ambulance (status = AVAILABLE, isOnline = true)` and `EmergencyRequest (ambulanceId = null)`, paired with Firebase Firestore `runTransaction` when configured.
- **Auto-Escalation:** Declined or unaccepted alerts automatically escalate to the next nearest eligible online unit, or transition to `NO_AMBULANCE_AVAILABLE` with prominent direct dial instructions for **112** and **108**.
- **Privacy & Location Stop Guard:** Live GPS coordinates stop sharing automatically once a trip reaches `COMPLETED` or `CANCELLED` (`locationSharingActive = false`, Firestore live fields cleared). Emergency contact share links (`/emergency/share/:token`) expose minimal status & location only and expire automatically.
- **Gemini-Independent Critical Path:** Deterministic SOS dispatch, location capture, hospital clinical capability matching, and notifications execute immediately without waiting for `GEMINI_API_KEY`.
- **Lightweight UI:** All emergency modals, live trackers, operator consoles, and control room screens avoid 3D rendering for instant response on low-bandwidth mobile devices.

## 2. State Machine & Endpoints

`SOS_ACTIVATED` -> `LOCATION_CAPTURED` -> `SEARCHING_AMBULANCES` -> `PROVIDERS_ALERTED` -> `AMBULANCE_ASSIGNED` -> `EN_ROUTE` -> `ARRIVED_AT_PICKUP` -> `PATIENT_TRANSPORT` -> `HOSPITAL_ARRIVAL` -> `COMPLETED`

Exception states: `CANCELLED`, `LOCATION_UNAVAILABLE`, `DISPATCH_FAILURE`, `NO_AMBULANCE_AVAILABLE`.

| Endpoint | Access | Description |
|---|---|---|
| `GET /api/emergency/nearby` | Public | Clinically weighted receiving ER units & online fleet |
| `POST /api/emergency/sos` | Public | Idempotent zero-gate SOS initiation + provider alerts |
| `POST /api/emergency/sos/:sosRef/cancel` | Public | Accidental cancellation & resource release |
| `GET /api/emergency/track/:sosRef` | Public | Real-time state timeline, driver/vehicle & active GPS |
| `GET /api/emergency/share/:token` | Token | Expiring minimal-PHI tracking link for emergency contacts |
| `GET /api/emergency/stream` | Public | Server-Sent Events (SSE) stream (`?sosRef=...`) |
| `GET/POST/DELETE /api/emergency/contacts` | Auth | Manage personal emergency contacts for SOS alerts |
| `GET /api/emergency/ambulances` | Operator / Admin | Online fleet status & incoming `DispatchAttempt` alerts |
| `PATCH /api/emergency/ambulances/:id/status` | Operator / Admin | Toggle online duty status & coordinates |
| `POST /api/emergency/dispatch/:attemptId/respond` | Operator / Admin | Atomic `ACCEPT` or `DECLINE` + automatic escalation |
| `POST /api/emergency/requests/:id/escalate` | Dispatcher | Escalate unanswered SOS alert to next provider |
| `POST /api/emergency/control-room/manual-dispatch` | Control Room | Authorized manual unit assignment |
| `POST /api/emergency/location` | Operator / Admin | Real-time GPS ping (or labeled `SYNTHETIC_SIMULATOR`) |
| `PATCH /api/emergency/requests/:id/status` | Operator / Admin | Trip stage progression (`COMPLETED` stops tracking) |
| `PATCH /api/emergency/hospital-ack/:requestId` | Hospital Staff | Receiving Hospital ED readiness acknowledgement |
| `GET /api/emergency/control-room` | Control Room | Live SOS queue, fleet status, failures & audit logs |

## 3. Firebase Firestore Schema & Security Rules (`firestore.rules`)

All 12 collections are defined with least-privilege RBAC/ownership constraints in [firestore.rules](firestore.rules) and mirrored via [server/src/services/firebaseEmergency.ts](server/src/services/firebaseEmergency.ts) + [src/services/firebase.ts](src/services/firebase.ts):
`emergencyRequests`, `ambulanceProviders`, `ambulances`, `ambulanceDrivers`, `ambulanceLocations`, `dispatchAttempts`, `ambulanceAssignments`, `ambulanceTrips`, `emergencyContacts`, `hospitalEmergencyUnits`, `emergencyNotifications`, `emergencyAuditLogs`.

## 4. Environment Configuration & Honest Integration Boundaries

- **Active Out-of-the-Box:** Relational DB (`SQLite` dev / `PostgreSQL` prod via Prisma), SSE real-time stream, atomic transactions, Haversine EMS ETA estimation (`HAVERSINE_ESTIMATE`), deterministic 6 Emergency Multi-Agents, and clearly labeled **Synthetic Demo Providers** (`isSyntheticDemo: true`).
- **Activated When Configured:**
  - `FIREBASE_SERVICE_ACCOUNT_JSON` / `FIREBASE_PROJECT_ID` + `VITE_FIREBASE_*` -> Activates Firestore real-time mirror & `onSnapshot` listeners.
  - `GOOGLE_MAPS_SERVER_API_KEY` + `VITE_GOOGLE_MAPS_API_KEY` -> Activates live Google Maps Routes traffic-aware ETA (`GOOGLE_ROUTES_API`) & Google Maps embed.
  - `TWILIO_ACCOUNT_SID` / `MSG91_AUTH_KEY` -> Activates external SMS gateway delivery (otherwise status stays explicitly marked `QUEUED_UNCONFIGURED_PROVIDER`).

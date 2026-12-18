# Bharat HealthConnect Mobile — Architecture (`MOBILE_ARCHITECTURE.md`)

**Platform Targets:** Android (`com.bharathealthconnect.app`) & iOS (`com.bharathealthconnect.app`)  
**Framework:** React Native `0.79.2` + Expo SDK `53` + TypeScript `5.8` + Expo Router `5.0`  
**Backend Origin:** `https://bharat-healthconnect.vercel.app/api` · Firebase Project `gen-lang-client-0992758110` · Firestore DB `ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb`

---

## 1. Layer Diagram

```mermaid
flowchart TB
  subgraph UI["Expo Router Workspaces (15 Roles / 28 Portals)"]
    AUTH["Splash -> 5-Step Onboarding -> Auth + Biometric Lock"]
    CLINIC["(patient), (doctor), (pharmacy) QR POS, (laboratory)"]
    OPS["(hospital), (emergency) Public SOS, (admin) Governance"]
    AI["/assistant (6-Lang Voice/Text) & /medvision (Quality Gate)"]
  end

  subgraph State["Client State, Caching & Security"]
    ZS["Zustand Stores (Auth, Settings, Sync, OfflineModels)"]
    TQ["TanStack React Query Cache"]
    SS["Expo SecureStore (JWT + User + Biometric Flag)"]
    SQ["Expo SQLite (Sync Outbox + Consented Encrypted Records + Pack Meta)"]
  end

  subgraph External["Existing Bharat HealthConnect Services"]
    API["Express Serverless API (/api/* & /api/v1/*)"]
    FB["Firebase Auth + Named Firestore + Private Storage"]
    ML["Python FastAPI ML Service (6 Dataset Models)"]
  end

  UI --> ZS & TQ
  ZS --> SS & SQ
  TQ & ZS --> API & FB
  API --> ML
```

---

## 2. Navigation & Role Mapping
- **Public Routes (No Login Required):** `/` (Splash), `/onboarding` (5-step tour), `/(auth)/login`, `/(auth)/register`, `/(auth)/forgot-password`, `/(emergency)/sos` (`112/108` dialer, GPS SOS, offline first-aid).
- **15 Backend System Roles** mapped via `ROLE_TO_ROUTE_GROUP` in [`types/index.ts`](types/index.ts):
  - `PATIENT` → `/(patient)/home` (5 Tabs: Home, Appointments, AI Assistant, Health Records, Profile)
  - `DOCTOR` → `/(doctor)/dashboard` (5 Tabs: Dashboard, Patients, Consultations, AI Tools, Profile)
  - `PHARMACIST`, `PHARMACY_ADMIN` → `/(pharmacy)/dashboard` (+ Camera QR Scanner & Batch Inventory)
  - `SUPPLIER` → `/(pharmacy)/supplier`
  - `LAB_ADMIN`, `LAB_STAFF` → `/(laboratory)/dashboard` & `/(laboratory)/bench`
  - `HOSPITAL_ADMIN`, `HOSPITAL_RECEPTIONIST`, `NURSE`, `HOSPITAL_STAFF`, `BLOOD_BANK_ADMIN`, `INSURANCE_ADMIN` → `/(hospital)/*`
  - `AMBULANCE_OPERATOR` → `/(emergency)/ambulance`
  - `CENTRAL_ADMIN` → `/(admin)/dashboard` (All 28 Workspace Navigator + Audit Logs + Trained ML Hub)

# Bharat HealthConnect — Mobile Implementation Plan (`MOBILE_IMPLEMENTATION_PLAN.md`)

**Generated:** 2026-12-19 | **Phase-0 Repository & Toolchain Audit**  
**Repository:** `https://github.com/reddycharankumar513-dotcom/Bharat-HealthConnect`  
**Production Backend:** `https://bharat-healthconnect.vercel.app`  
**Firebase Infrastructure:** Project `gen-lang-client-0992758110` · Named Firestore `ai-studio-e558d172-4a1d-4adc-b601-616d44a2dcdb` · Bucket `gen-lang-client-0992758110.firebasestorage.app`

---

## 1. Existing Project Capability Classification (Empirical Audit)

| Domain / Subsystem | Existing Files & Endpoints Inspected | Classification | Mobile Reuse Strategy |
|---|---|---|---|
| **Authentication & 15-Role RBAC** | `auth.routes.ts`, `config/rbac.ts`, `firebase.ts` | **Working** | Reuse `/api/auth/{login,firebase-session,register,me,logout,forgot-password}` + Firebase Email/Google ID tokens + `SecureStore` |
| **R1 Clinical 4-Role Workflow** | `/api/v1/{appointments,consultations,prescriptions,pharmacy,labs,patients/:id/records}` | **Working** | Direct React Query hooks + atomic server `$transaction` for slots, Rx & dispense |
| **HL7 FHIR R4 & HAPI Integration** | `interop.routes.ts` (`/api/v1/fhir/*`), verified vs `hapi.fhir.org/baseR4` | **Working** | Native Patient Locker Export, Import w/ duplicate detection & remote `$validate` |
| **Multi-Agent AI & Curated RAG** | `ai.routes.ts`, `orchestrator.ts`, `ragEngine.ts`, WHO/ICMR corpus | **Working** | Streaming/text/voice/image/report chat + confirmation prompts + `112/108` bypass |
| **Trained Dataset ML Microservice** | `ml-service/main.py` (`ddxplus_triage_mlp.pt`, `medquad_tfidf.joblib`, `indian_lang_audio_id.joblib`, etc.) | **Working (Local/Configured URL)** | Mobile integrates live `/api/ai/trained-models` + optional FastAPI inference + honest offline mode |
| **Medical Vision Imaging (CXR/MRI/Skin)** | `ml-service/main.py` quality gate; zero trained imaging weights in `datasets/` | **Externally Blocked / Quality Gate Only** | Camera/Gallery + quality validation + clinician review queue; **zero fabricated heatmaps/diagnoses** |
| **Emergency SOS & Ambulance Dispatch** | `emergency.routes.ts`, Firestore collections (`no login/no payment`) | **Working (Synthetic EMS Fleet)** | Public unauthenticated SOS screen, GPS capture, `112/108` dialer & offline instructions |
| **Hospital, Beds, OT, Blood Bank, Billing (Offline), Support, Admin** | `bed.routes.ts`, `hospital.routes.ts`, `queue.routes.ts`, `bloodbank.routes.ts`, `insurance.routes.ts`, `operations.routes.ts`, `billing/finance`, `admin.routes.ts` | **Working** | Dedicated native screens mapped cleanly across all 28 dashboard requirements |
| **Local Android APK / iOS Build Toolchain** | Windows host: `Node v24.13.1`, `JDK 17.0.17`, `eas-cli 28.5.0`; **`ANDROID_HOME` / `adb` / `gradle` / Xcode absent** | **Externally Blocked Locally** | Generate full Expo `app.config.ts` + `eas.json` profiles + verify JS/TS bundles + Jest; APK compilation documented as requiring Android SDK or EAS Cloud login |

---

## 2. Mobile Directory & Technology Stack (`mobile/`)
- **Framework:** React Native + Expo SDK + TypeScript + Expo Router (`app/`)
- **State & Networking:** Zustand (`stores/`) + TanStack Query + Axios/Fetch client (`services/api/`)
- **Native Capabilities:** `expo-secure-store`, `expo-sqlite`, `expo-camera`, `expo-location`, `expo-notifications`, `expo-file-system`, `expo-document-picker`, `expo-audio` / `expo-speech`, `expo-local-authentication` (biometric unlock), `expo-haptics`, `@react-native-community/netinfo`, `react-native-reanimated`, `react-native-gesture-handler`, `react-native-svg`, `i18next` (`en-IN`, `te-IN`, `hi-IN`, `ta-IN`, `kn-IN`, `ml-IN`), `zod`.
- **Offline Architecture:** Encrypted/consent-gated SQLite record cache with expiry & logout wipe, transactional offline sync outbox (`idempotencyKey`), bundled lightweight WHO/ICMR emergency & first-aid pack, and downloadable model pack manager (`whisper.cpp` / `ONNX Runtime` / `llama.cpp` native runtime compatibility matrix requiring Expo Dev Build).

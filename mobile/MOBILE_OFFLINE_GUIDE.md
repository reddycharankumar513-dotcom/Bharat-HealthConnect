# Bharat HealthConnect Mobile — Offline & Voice Guide (`MOBILE_OFFLINE_GUIDE.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Files:** [`database/sqlite.ts`](database/sqlite.ts), [`services/sync/syncEngine.ts`](services/sync/syncEngine.ts), [`stores/useOfflineModelsStore.ts`](stores/useOfflineModelsStore.ts), [`services/speech/voiceService.ts`](services/speech/voiceService.ts)

---

## 1. Online vs Offline Behavior

| Capability | Online Mode | Offline Mode |
|---|---|---|
| **Emergency SOS & Helplines** | Full GPS SOS dispatch to participating EMS + `112`/`108` | GPS coordinate display (where device hardware permits) + bundled WHO/ICMR first-aid steps + native `112`/`108` dialer; clearly warns ambulance dispatch requires network |
| **Appointments** | Immediate booking & server conflict check (`409`) | Saved into SQLite `offline_queue` as **`PENDING` Draft (NOT Confirmed)** with UUID `idempotencyKey`; syncs automatically via `NetInfo` reconnection |
| **Medical Records (PHR)** | Live authenticated API + FHIR R4 exchange | Off by default (`offlineRecordCacheConsent = false`). When opted in, cached in SQLite with **48h expiry**, optional Biometric App Lock, and automatic full wipe on Sign Out |
| **Pharmacy Inventory** | Live atomic stock deduction (`db.$transaction`) | Offline mutations **never** overwrite authoritative server pharmacy stock cleanly avoiding inventory corruption |
| **AI & Speech Guidance** | Cloud Multi-Agent Orchestrator (Gemini/OpenAI/Anthropic/Groq) + RAG + live MedQuAD | Uses bundled WHO/ICMR emergency & first-aid SQLite pack cleanly; large speech/LLM packs managed in **Offline AI & Model Download Manager** |

---

## 2. Offline AI Model Download Manager (`app/settings/offline-models.tsx`)
Initial APK/AAB excludes heavy weights (`7.64 MB` Android JS bundle). Users can download, pause, resume, inspect SHA-256 hashes, check minimum RAM, and delete:
1. **`who-icmr-medquad-lite`** (SQLite FTS, `12 MB`, all 6 languages) — Works in both Expo Go & Dev Builds.
2. **`whisper-tiny-multilingual-q5`** (`whisper.cpp`, `78 MB`, 3 GB RAM, 6 Indian languages) — **Requires EAS Development Build** (marked `UNSUPPORTED_IN_EXPO_GO` when run inside Expo Go).
3. **`piper-en-hi-te-tts`** (`Piper TTS`, `96 MB`, `en-IN`/`hi-IN`/`te-IN`) — **Requires EAS Development Build**.
4. **`ddxplus-symptom-onnx`** (`ONNX Runtime Mobile`, `6 MB`, `en-IN`) — **Requires EAS Development Build**.
5. **`gemma-clinical-1b-q4`** (`llama.cpp Q4_K_M`, `690 MB`, 6 GB RAM) — **Requires EAS Development Build**.

---

## 3. 6-Language Voice Capability Matrix (`en-IN`, `te-IN`, `hi-IN`, `ta-IN`, `kn-IN`, `ml-IN`)
- Before speaking any AI response, `inspectDeviceVoiceCapabilities(language)` checks installed OS TTS voices (`Speech.getAvailableVoicesAsync()`).
- If the device lacks a regional TTS voice pack (e.g. `te-IN`, `ta-IN`, `kn-IN`, `ml-IN`), the app **never silently drops or switches to English voice**—it renders an explicit informational notice banner and displays full text cleanly in the selected regional script.

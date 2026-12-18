# Bharat HealthConnect — Hybrid Online & Offline Architecture (`OFFLINE_ARCHITECTURE.md`)

**Team:** HealthSync (`HWA26-37YJ`)

---

## 1. Hybrid Operating Modes

| Capability | Online Mode | Offline / Constrained Connectivity Mode |
|---|---|---|
| **Application Shell** | Vite SPA hosted on Vercel | PWA Manifest ([manifest.webmanifest](public/manifest.webmanifest)) + Static App-Shell Service Worker ([sw.js](public/sw.js)) |
| **Connectivity Detection** | Automatic (`navigator.onLine` + `online`/`offline` events) | Live **Online / Offline** toggle & status banner in [AppShell.tsx](src/layouts/AppShell.tsx) |
| **Sensitive Patient Data (PHI)** | Fetched strictly over authenticated HTTPS APIs (`Authorization: Bearer`) | **Intentionally NOT cached by `sw.js`** (`/api/*` requests bypass Service Worker cache to protect patient privacy on shared devices) |
| **Emergency SOS & Guidance** | Live GPS capture + verified ambulance provider alerting + live tracking | Direct `112` / `108` calling links and first-aid instructions remain accessible without network or login; never falsely marks dispatch as confirmed |
| **Clinical Guidance & Language** | Gemini / Fallback LLMs + SearchApi.io + Local WHO/ICMR RAG | Local TF-IDF WHO/ICMR curated RAG (`ragEngine.ts`), Web Speech API (`speechSynthesis`) in `en-IN` / `hi-IN` / `te-IN`, and `bhc_low_bandwidth` 3D fallback toggle |

---

## 2. Safety & Synchronization Rules

1. **Zero Unconfirmed Offline State:** Offline booking, prescription dispensing, or emergency confirmation never masquerade as server-confirmed mutations.
2. **Hardware / Model Disclosures:** Offline client-side Whisper WASM / local ONNX vision bundles are not bundled in the Vite browser dist payload (`< 2 MB` core bundle constraint); voice input uses browser Web Speech (`en-IN` / `hi-IN` / `te-IN`) with manual text fallback.

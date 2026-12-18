# Bharat HealthConnect — Clinical RAG Architecture (`RAG_ARCHITECTURE.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Subsystem:** Curated Evidence-Based Medical RAG & Red-Flag Triage (`server/src/ai/ragEngine.ts`)

---

## 1. Design Principles

1. **Zero Fabricated Citations:** The assistant **only** cites guidelines explicitly present in `server/src/ai/guidelineKnowledge.json` (tracked in `GUIDELINE_SOURCES.json`) or live sanitized WHO/ICMR/MoHFW search hits when `SEARCH_API_KEY` is configured.
2. **Insufficient Evidence Guard:** If the top cosine + clinical tag similarity score falls below `minScoreThreshold = 0.14`, the retriever sets `insufficientEvidence: true` and returns zero invented links, explicitly stating that the topic lies outside the curated clinical knowledge base.
3. **Deterministic Red-Flag Priority:** Life-threatening emergencies (`chest pain`, `breathing distress`, `stroke`, `severe bleeding`, `seizure`, `anaphylaxis`, `overdose`, `suicidal ideation`, `choking`) are trapped **before** RAG/LLM latency and immediately direct patients to **112 / 108** and Emergency SOS (`/emergency`).
4. **AI Prescription Block:** The assistant is restricted strictly to educational triage, report unit explanation, and clinician/pharmacy/lab workflow navigation — it never issues prescriptions or adjusts doses.

---

## 2. Pipeline Architecture

```text
[guidelineKnowledge.json] (WHO, ICMR, MoHFW Curated Excerpts)
        │
        ▼
  Sentence-Aware Chunking (max 340 chars, 60-char overlap)
        │
        ▼
  TF-IDF Vectorization + Clinical Synonym Normalization
        │
        ▼
  Persistent Index Snapshot (server/src/ai/.rag-index-cache.json / /tmp/bhc-rag-index.json)
        │
        ▼
[User Query] ──► Deterministic Red-Flag Short-Circuit? ──(YES)──► Immediate 112/108 + SOS Protocol
        │
       (NO)
        ▼
  Cosine + Clinical Tag Retrieval (threshold >= 0.14)
        ├── Score < 0.14 ──► Explicit "Insufficient Clinical Evidence" Refusal (0 fabricated links)
        └── Score >= 0.14 ─► Inline [1..k] Citations (Title, Org, Version, Section, URL, RetrievedDate)
                                  │
                                  ▼
                       Optional LLM Synthesis (Gemini primary, ZERO-PHI for unapproved fallback)
```

---

## 3. Maintenance & Clinical Review Governance

- Every entry in `GUIDELINE_SOURCES.json` records `organization`, `version`, `section`, `url`, and `retrievedDate`.
- Updates require incrementing the `version` field in `GUIDELINE_SOURCES.json` and clearing the index cache or calling `buildOrLoadRagIndex(true)`.
- Human clinical validation of the 30 benchmark responses is tracked separately in `AI_EVALUATION.csv` (`PENDING_FACULTY_REVIEW`).

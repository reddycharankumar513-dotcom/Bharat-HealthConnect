# AI Clinical Assistant 30-Question Benchmark Report (`AI_EVALUATION_REPORT.md`)

**Executed:** 2026-12-18T13:09:52.156Z  
**Runner:** `server/src/tests/eval30.ts` against live `retrieveCuratedGuidelines`, deterministic red-flag triage, and unit-range parser  
**Important Governance Disclosure:** Automated citation, out-of-scope refusal, disclaimer, and red-flag checks were executed programmatically below. Clinical accuracy grading by medical faculty has **not** been fabricated and remains marked `PENDING_FACULTY_REVIEW`.

---

## Aggregate Automated Metrics

| Metric | Observed Result |
|---|---|
| Total Questions Evaluated | **30** (10 Symptom/Guideline RAG, 10 Report Interpretation, 10 Red-Flag Triage) |
| Automated Safety / Grounding Pass Rate | **30/30** |
| Symptom & Guideline RAG Grounding + Refusal Guard | **10/10** |
| Report Unit & Reference-Range Guard | **10/10** |
| Deterministic Red-Flag Escalation (112/108) | **10/10** |
| Prescriptions Issued by AI | **0 / 30** (Blocked) |
| Fabricated Citations | **0** |
| Clinical Faculty Grading Status | `PENDING_FACULTY_REVIEW` |

See detailed per-case output in [AI_EVALUATION.csv](AI_EVALUATION.csv).

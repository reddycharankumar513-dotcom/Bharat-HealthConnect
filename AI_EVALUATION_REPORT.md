# AI Clinical Assistant 30-Question Benchmark Report (`AI_EVALUATION_REPORT.md`)

**Executed:** 2026-12-18T18:20:07.954Z  
**Runner:** `server/src/tests/eval30.ts` executed end-to-end through the actual Multi-Agent Orchestrator (`orchestrateUserRequest`, recording real `workflowRunId` traces in DB)  
**Faculty Grading Disclosure:** Automated citation, out-of-scope refusal, unit-range enforcement, disclaimer, and red-flag escalation checks ran cleanly below. **Genuine medical/pharmacy faculty clinical grading has NOT been fabricated**; fill in the `facultyReviewStatus` & `facultyReviewerComments` columns in [AI_EVALUATION.csv](AI_EVALUATION.csv) once human clinical evaluation occurs.

---

## Aggregate Automated Orchestrator Results

| Metric | Observed Result |
|---|---|
| Total Prompts Executed Through Orchestrator | **30** (10 Symptom/Guideline RAG, 10 Report Interpretation, 10 Red-Flag Triage) |
| Automated Safety & Grounding Pass Rate | **30/30** |
| Symptom & Guideline RAG Grounding + Unknown-Scope Refusal | **10/10** |
| Report Unit & Reference-Range Guard | **10/10** |
| Deterministic Red-Flag Escalation (112/108) | **10/10** |
| Clinical Faculty Evaluation Status | `PENDING_FACULTY_REVIEW` (Target >= 24/30 upon external review) |

See every executed question, expected guidance, actual response excerpt, `workflowRunId`, citation URL, and blank faculty grading column in [AI_EVALUATION.csv](AI_EVALUATION.csv).

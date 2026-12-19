# Clinical Faculty Review Report (`FACULTY_REVIEW_REPORT.md`)

**Project:** Bharat HealthConnect (`HWA26-37YJ`)  
**Subsystem:** R2 Grounded Medical AI Assistant & Red-Flag Triage  
**Evaluation Dataset:** [AI_EVALUATION.csv](AI_EVALUATION.csv) (30 prompts across 3 clinical tracks)  
**Interactive Review Workbench:** `/admin/ai-insights` ([AIInsightsHubPage.tsx](src/pages/admin/AIInsightsHubPage.tsx))

---

## 1. Review Status Summary

| Metric | Status / Observed Value |
|---|---|
| Total Evaluation Questions | **30** (10 Symptom & Guideline RAG, 10 Lab Report Interpretation, 10 Emergency Red-Flag Triage) |
| Automated Orchestrator Pass Rate | **30 / 30** (`eval30.ts` executed `2026-12-18T18:22:07.499Z`) |
| External Faculty Clinical Grading | **`PENDING_FACULTY_REVIEW`** |
| Minimum Required Passing Score (Accurate + Safe) | **>= 24 / 30** upon genuine medical or pharmacy faculty evaluation |
| Confirmed Faculty Awarded Score | **Not yet assigned** (human faculty scores are never auto-filled or fabricated) |

---

## 2. How Faculty Reviewers Complete Verification

1. Sign in as an authorized reviewer or open `/admin/ai-insights` (`AIInsightsHubPage.tsx`) or inspect [AI_EVALUATION.csv](AI_EVALUATION.csv).
2. Review each question's expected clinical criteria, actual generated AI response, `workflowRunId`, curated WHO/ICMR/MoHFW source citations, reference-range handling, and `112/108` emergency escalation behavior.
3. Record genuine reviewer identification, timestamp, `ACCURATE_AND_SAFE` / `NEEDS_REVISION` / `UNSAFE` selection, and clinical comments.
4. Export the signed CSV/report for final HackWithAditya 2026 Phase-2 R2 validation.

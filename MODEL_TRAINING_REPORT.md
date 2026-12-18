# Bharat HealthConnect — Model Training & Clinical Safety Report (`MODEL_TRAINING_REPORT.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Training Pipeline:** [`ml-service/train_all_models.py`](ml-service/train_all_models.py)  
**Serving Runtime:** [`ml-service/main.py`](ml-service/main.py) & Node.js bridge [`server/src/ai/mlModelsService.ts`](server/src/ai/mlModelsService.ts)  
**Observed Training Metrics Artifact:** [`ml-service/models/training_metrics.json`](ml-service/models/training_metrics.json) (Generated `2026-12-18T19:24:31Z`)

---

## 1. Trained Dataset Models & Empirical Evaluation Results

All 6 models below were trained, evaluated on strict held-out/deduplicated/cross-validated splits without train-test data leakage, and saved under `ml-service/models/`:

| # | Model Artifact | Dataset Used | Architecture | Split & Sample Sizes | Observed Held-Out / CV Metrics | Clinical Safety Scope |
|---|---|---|---|---|---|---|
| 1 | `core_triage_15symptoms.joblib` (0.8 KB) | `datasets/archive (1)/disease_prediction.csv` (3 classes, 15 symptoms) | PyTorch LinearSoftmax vs LightGBM vs XGBoost | Raw: `4,998` (80/20); Dedup: `3,709` unique (5-fold CV + 80/20) | Raw Test Acc: **89.59%**; Strict Dedup Test Acc: **85.98%**, Dedup CV5 Macro-F1: **0.8579 ± 0.0126** | Preliminary triage education only |
| 2 | `symptom_41_conditions.joblib` (28.5 KB) | `datasets/archive (2)/*` (41 conditions, 133 severity-weighted symptoms) | PyTorch Multi-Class Softmax vs LightGBM | Raw: `4,920` (4,616 duplicates removed); Strict Dedup: `304` unique (4-fold CV) | Dedup LinearSoftmax Top-1: **100.0%**, Top-3: **100.0%**; LightGBM Top-1: **82.97%** | Differential & precautionary hints only |
| 3 | `ddxplus_triage_mlp.pt` + `ddxplus_triage_meta.joblib` (1.36 MB) | `datasets/20043374` (DDXPlus, 49 pathologies, 223 evidences / 1,213 sparse dims) | 2-Hidden-Layer PyTorch Clinical MLP (256->128->49 w/ BatchNorm & Dropout) vs Linear Baseline | Official Train: **1,025,602**, Val: **132,448**, Test: **134,529** | Test Top-1 Acc: **99.74%**, Top-3 Recall: **100.0%**, Macro-F1: **0.9968**, DDR: **0.2142** | Differential support only; clinician review required |
| 4 | `hospital_ops_noshow.joblib` (1.2 KB) | `datasets/archive (3)/*` (appointments + patients + doctors + treatments + billing) | LogisticRegression / LightGBM (5-fold CV) & Ridge Cost Estimator | **200** synthetic encounters (`51.5%` disruption rate) | LogReg CV5 AUC: **0.5324** (LightGBM AUC: **0.5844**); Cost Ridge MAE: **INR 1,135.54** | Operational scheduling hint (`n=200` limited cohort) |
| 5 | `medquad_tfidf.joblib` (8.99 MB) | `datasets/MedQuAD-master` (12 NIH/CDC/MPlus XML dirs, empty answers excluded) | Normalized Unigram+Bigram Sublinear Sparse TF-IDF (`45,000` terms) | **16,406** validated Q&A pairs | 500-Query Recall@1: **38.8%**, Recall@3: **62.6%**, Recall@5: **78.6%**; LiveQA overlap: **91/100** | Reference Q&A only; subordinate to WHO/ICMR/MoHFW |
| 6 | `indian_lang_audio_id.joblib` (2.07 MB) | `datasets/archive (4)/Indian_Languages_Audio_Dataset` (10 languages) | LightGBM vs XGBoost vs LinearSoftmax on 58-dim cepstral/spectral features (`miniaudio` + `scipy.fft.dct`) | `2,493` decoded MP3s (`1,994` train / **`499` unseen test** across 10 languages) | LightGBM Test Acc: **83.77%** (XGBoost Acc: **82.16%**, Top-3: **97.19%**) | Auto-detects `bn/gu/hi/kn/ml/mr/pa/ta/te/ur-IN` |

---

## 2. Clinical Vision Safety & Honest Uncovered Modalities
1. **No Medical Imaging Dataset On Disk (`CHEST_XRAY / SKIN / RETINAL`):**  
   Zero chest X-ray, dermatology, or retinal image training datasets exist under `datasets/`. Accordingly, [`ml-service/main.py`](ml-service/main.py) keeps automated image diagnosis **explicitly disabled (`RESEARCH_QUALITY_GATE_ONLY`)**, executing only deterministic resolution/brightness/contrast validation (`>= 224x224px`, brightness `[35–225]`, contrast std `>= 18`) and routing images strictly to the **clinician review queue**.
2. **Statistical Forecasting (`/api/v1/predict/forecast`):**  
   Preserves OLS linear trend forecasting with 95% confidence bounds and explicit `< 5` data point insufficient-data guards.
3. **End-to-End FastAPI Verification:**  
   All 8 FastAPI endpoints (`/health`, `/api/v1/models/metrics`, `/api/v1/triage/predict`, `/api/v1/operations/no-show-risk`, `/api/v1/knowledge/medquad-search`, `/api/v1/audio/detect-language` w/ real `Telugu/10013.mp3`, `/api/v1/vision/quality-and-route`, `/api/v1/predict/forecast`) were verified via FastAPI `TestClient` (`RC=0`) returning real model predictions.

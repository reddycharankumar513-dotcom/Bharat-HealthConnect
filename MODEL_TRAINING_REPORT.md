# Bharat HealthConnect — Model Inventory & Clinical Safety Report (`MODEL_TRAINING_REPORT.md`)

**Team:** HealthSync (`HWA26-37YJ`)  
**Subsystem:** MedVision AI & Predictive Healthcare Service ([ml-service/main.py](ml-service/main.py))

---

## 1. Inspected Repository Datasets (`datasets/`)

An empirical inspection of `D:\Projects\health care\datasets` verified the following datasets present in the repository:

| Dataset Path | Verified Files | Usage Status & Policy |
|---|---|---|
| `datasets/MedQuAD-master` | Question-answering XML/text archive | Reference Q&A corpus only; **not** treated as authoritative clinical prescribing guidelines. Authoritative guidance relies exclusively on curated WHO/ICMR/MoHFW documents (`GUIDELINE_SOURCES.json`). |
| `datasets/20043374` | `release_conditions.json`, `release_evidences.json`, synthetic train/test/validate JSON splits | Structured symptom/condition taxonomy reference; **not** used for autonomous diagnosis. |
| `datasets/archive` .. `archive (3)` | Tabular synthetic CSVs (`DOCTOR1(1).csv`, `DRUGS.csv`, `PRESCRIPTIONS.csv`, `disease_prediction.csv`, `Symptom-severity.csv`, `hospital` CSVs) | Synthetic benchmark/reference files. |
| `datasets/archive (4)` | `Indian_Languages_Audio_Dataset` | Audio dataset reference folder. |
| Medical Imaging (`CXR / MRI / Skin`) | **None present on disk** | Zero pre-trained CNN/ONNX imaging weights (`DenseNet121`, `ResNet50`, `EfficientNet`) exist in the repository. |

---

## 2. Clinical Vision Safety & Honest Model Disclosure

1. **Automated Imaging Diagnosis Disabled (`RESEARCH_QUALITY_GATE_ONLY`):**  
   Because validated medical imaging training weights (`APPROVED_CLINICAL_VISION_MODEL_ID`) are not trained or configured, [ml-service/main.py](ml-service/main.py) intentionally performs **deterministic image quality verification** only (pixel dimensions >= 224x224px, grayscale mean brightness [35–225], contrast std >= 18) and routes uploads strictly to the **clinician review queue** (`/vision` and `/patient/imaging`).
2. **No Fabricated Performance Claims:**  
   Zero fake AUC, accuracy percentages, confusion matrices, or synthetic Grad-CAM heatmaps are generated or claimed anywhere in the backend or frontend.
3. **Statistical Forecasting (`/ml-service/main.py`):**  
   Provides statistical trend forecasting with 95% confidence bounds and explicit `insufficient-data` warnings when fewer than minimum observations exist.

"""
Bharat HealthConnect — Python FastAPI ML & Medical Computer Vision Microservice
Serves:
  1. Image upload quality validation + clinician review gating (auto-diagnosis disabled when no validated CXR/skin weights exist).
  2. Statistical healthcare time-series forecasting with 95% confidence bands & insufficient-data guards.
  3. Real dataset-trained ML models persisted under ml-service/models/:
       - Core 15-Symptom Triage Classifier (archive (1))
       - 41-Condition Weighted Symptom Differential Ranker (archive (2))
       - DDXPlus 49-Pathology Differential Triage MLP (1,025,602 train rows)
       - Hospital OPD No-Show Risk & Cost Estimator (archive (3))
       - MedQuAD 16,406-Q&A TF-IDF Reference Retriever (MedQuAD-master)
       - 10-Language Spoken Indian Audio Classifier (archive (4))
"""

from __future__ import annotations

import base64
import io
import json
import math
import os
import pathlib
import re
from collections import Counter
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import joblib
import lightgbm as lgb
import miniaudio
import numpy as np
import torch
import torch.nn as nn
import xgboost as xgb
from fastapi import FastAPI, Header, HTTPException
from PIL import Image, ImageStat
from pydantic import BaseModel, Field
from scipy import sparse
from scipy.fft import dct

BASE_DIR = pathlib.Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"
METRICS_PATH = MODELS_DIR / "training_metrics.json"

app = FastAPI(
    title="Bharat HealthConnect ML & Clinical Decision Support Service",
    version="2.0.0",
    description="Trained clinical differential support, NIH/CDC Q&A retrieval, acoustic language ID, image quality gate, and forecasting.",
)

EXPECTED_API_KEY = os.getenv("MEDICAL_VISION_API_KEY", "").strip()
VALIDATED_MODEL_ENDPOINT = os.getenv("APPROVED_CLINICAL_VISION_MODEL_ID", "").strip()

STOP_WORDS = {
    "the", "a", "an", "and", "or", "is", "are", "was", "were", "in", "on", "at", "of", "for", "to",
    "with", "what", "who", "how", "why", "when", "where", "which", "this", "that", "it", "be", "by",
    "as", "from", "you", "your", "can", "do", "does", "have", "has", "had", "not", "if", "will",
}


class ClinicalDifferentialMLP(nn.Module):
    def __init__(self, d_in: int, d_out: int):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(d_in, 256),
            nn.BatchNorm1d(256),
            nn.ReLU(),
            nn.Dropout(0.12),
            nn.Linear(256, 128),
            nn.BatchNorm1d(128),
            nn.ReLU(),
            nn.Dropout(0.08),
            nn.Linear(128, d_out),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


# Lazy-loaded model registry populated on startup
LOADED_ARTIFACTS: Dict[str, Any] = {}


def _load_models() -> None:
    if METRICS_PATH.exists():
        try:
            LOADED_ARTIFACTS["metrics"] = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        except Exception:
            LOADED_ARTIFACTS["metrics"] = {}

    for key, fname in [
        ("core_triage", "core_triage_15symptoms.joblib"),
        ("symptom_41", "symptom_41_conditions.joblib"),
        ("hospital_ops", "hospital_ops_noshow.joblib"),
        ("medquad", "medquad_tfidf.joblib"),
        ("audio_lang", "indian_lang_audio_id.joblib"),
        ("ddx_meta", "ddxplus_triage_meta.joblib"),
    ]:
        fpath = MODELS_DIR / fname
        if fpath.exists():
            try:
                LOADED_ARTIFACTS[key] = joblib.load(fpath)
            except Exception as exc:
                print(f"[ml-service] Failed loading {fname}: {exc}")

    pt_path = MODELS_DIR / "ddxplus_triage_mlp.pt"
    if pt_path.exists() and "ddx_meta" in LOADED_ARTIFACTS:
        try:
            ckpt = torch.load(pt_path, map_location="cpu", weights_only=True)
            mlp = ClinicalDifferentialMLP(int(ckpt["in_dim"]), int(ckpt["n_classes"]))
            mlp.load_state_dict(ckpt["state_dict"])
            mlp.eval()
            LOADED_ARTIFACTS["ddx_model"] = mlp
        except Exception as exc:
            print(f"[ml-service] Failed loading ddxplus_triage_mlp.pt: {exc}")


_load_models()


def _predict_softmax_params(params: Dict[str, Any], X: np.ndarray) -> np.ndarray:
    logits = X.astype(np.float32) @ params["weights"].T + params["bias"][None, :]
    logits -= logits.max(axis=1, keepdims=True)
    exps = np.exp(logits)
    return exps / exps.sum(axis=1, keepdims=True)


def _predict_artifact_probs(art: Dict[str, Any], X: np.ndarray) -> np.ndarray:
    kind = art.get("kind")
    if kind == "linear_softmax":
        Xm = X
        if "scalerMean" in art and "scalerStd" in art:
            Xm = (X - art["scalerMean"]) / art["scalerStd"]
        return _predict_softmax_params(art["params"], Xm)
    if kind == "lightgbm":
        booster = art.get("_booster")
        if booster is None:
            booster = lgb.Booster(model_str=art["modelStr"])
            art["_booster"] = booster
        return booster.predict(X)
    if kind == "xgboost":
        booster = art.get("_xgb")
        if booster is None:
            booster = xgb.Booster()
            booster.load_model(bytearray(art["rawBytes"]))
            art["_xgb"] = booster
        return booster.predict(xgb.DMatrix(X))
    raise ValueError(f"Unsupported model artifact kind: {kind}")


def _tokenize_medical(text: str) -> List[str]:
    unigrams = [t for t in re.findall(r"[a-z0-9]{2,}", text.lower()) if t not in STOP_WORDS]
    bigrams = [f"{unigrams[i]}_{unigrams[i+1]}" for i in range(len(unigrams) - 1)]
    return unigrams + bigrams


class VisionAnalyzeRequest(BaseModel):
    modality: str = Field(..., description="SKIN, WOUND, CHEST_XRAY, RETINAL, OTHER")
    imageBase64: Optional[str] = Field(None, description="Optional base64-encoded image bytes")
    filename: Optional[str] = Field(None)


class ForecastSeriesRequest(BaseModel):
    metricName: str
    values: List[float] = Field(default_factory=list)
    horizonDays: int = Field(default=7, ge=1, le=30)
    isSyntheticSeed: bool = False


class TriagePredictRequest(BaseModel):
    symptoms: List[str] = Field(default_factory=list)
    age: int = Field(default=35, ge=0, le=120)
    sex: str = Field(default="M")
    ddxEvidences: List[str] = Field(default_factory=list)
    initialEvidence: Optional[str] = None
    topK: int = Field(default=3, ge=1, le=10)


class NoShowPredictRequest(BaseModel):
    ageYears: float = Field(default=38.0, ge=0, le=120)
    appointmentHour: int = Field(default=10, ge=0, le=23)
    dayOfWeek: int = Field(default=1, ge=0, le=6)
    yearsExperience: float = Field(default=10.0, ge=0, le=60)
    reasonForVisit: str = Field(default="Consultation")
    gender: str = Field(default="M")
    insuranceProvider: str = Field(default="WellnessCorp")
    specialization: str = Field(default="Dermatology")
    hospitalBranch: str = Field(default="Central Hospital")
    treatmentType: str = Field(default="Consultation")


class MedquadSearchRequest(BaseModel):
    query: str = Field(..., min_length=2)
    topK: int = Field(default=3, ge=1, le=10)


class AudioLangRequest(BaseModel):
    audioBase64: str = Field(..., min_length=16)


def verify_key(x_api_key: Optional[str]) -> None:
    if EXPECTED_API_KEY and x_api_key != EXPECTED_API_KEY:
        raise HTTPException(status_code=401, detail="Invalid MEDICAL_VISION_API_KEY")


@app.get("/health")
def health():
    loaded = [k for k in LOADED_ARTIFACTS.keys() if k != "metrics"]
    return {
        "status": "ONLINE",
        "service": "bharat-healthconnect-ml-service",
        "clinicallyValidatedModelConfigured": bool(VALIDATED_MODEL_ENDPOINT),
        "loadedTrainedModels": loaded,
        "metricsGeneratedAt": LOADED_ARTIFACTS.get("metrics", {}).get("generatedAt"),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/v1/models/metrics")
def get_trained_model_metrics(x_api_key: Optional[str] = Header(default=None)):
    verify_key(x_api_key)
    return {
        "success": True,
        "modelsDir": str(MODELS_DIR),
        "loadedArtifacts": [k for k in LOADED_ARTIFACTS.keys() if k != "metrics"],
        **(LOADED_ARTIFACTS.get("metrics") or {"models": {}}),
    }


@app.post("/api/v1/triage/predict")
def predict_differential_triage(req: TriagePredictRequest, x_api_key: Optional[str] = Header(default=None)):
    verify_key(x_api_key)
    clean_input = {re.sub(r"\s+", "_", s.strip().lower()) for s in req.symptoms if s and s.strip()}
    response: Dict[str, Any] = {
        "success": True,
        "disclaimer": "Preliminary ML differential support trained on repository synthetic/benchmark datasets. NOT a confirmed clinical diagnosis.",
        "matchedSymptomsCount": len(clean_input),
    }

    # 1. 41-Condition Weighted Symptom Differential
    art41 = LOADED_ARTIFACTS.get("symptom_41")
    if art41 and clean_input:
        vocab = art41["vocab"]
        sev = art41["severityMap"]
        sym_to_idx = {v: i for i, v in enumerate(vocab)}
        vec = np.zeros((1, len(vocab)), dtype=np.float32)
        matched41 = []
        for s in clean_input:
            if s in sym_to_idx:
                vec[0, sym_to_idx[s]] = sev.get(s, 3.0)
                matched41.append(s)
            else:
                for cand, idx in sym_to_idx.items():
                    if s in cand or cand in s:
                        vec[0, idx] = sev.get(cand, 3.0)
                        matched41.append(cand)
        if matched41:
            probs = _predict_artifact_probs(art41, vec)[0]
            top_idx = np.argsort(-probs)[: req.topK]
            response["differential41"] = [
                {
                    "condition": art41["classes"][i],
                    "probability": round(float(probs[i]), 4),
                    "description": art41["descriptions"].get(art41["classes"][i], ""),
                    "precautions": art41["precautions"].get(art41["classes"][i], []),
                }
                for i in top_idx
            ]
            response["matched41Symptoms"] = sorted(set(matched41))

    # 2. Core 15-Symptom Triage (Malaria / Pneumonia / Typhoid screening)
    art15 = LOADED_ARTIFACTS.get("core_triage")
    if art15 and clean_input:
        feats = art15["features"]
        vec15 = np.zeros((1, len(feats)), dtype=np.float32)
        hits15 = 0
        for j, f in enumerate(feats):
            if f in clean_input or any(f in s or s in f for s in clean_input):
                vec15[0, j] = 1.0
                hits15 += 1
        if hits15 > 0:
            p15 = _predict_artifact_probs(art15, vec15)[0]
            top15 = np.argsort(-p15)[: req.topK]
            response["coreTriage15"] = [
                {"condition": art15["classes"][i], "probability": round(float(p15[i]), 4)}
                for i in top15
            ]

    # 3. DDXPlus 49-Pathology MLP (when DDXPlus evidence codes provided)
    ddx_mlp = LOADED_ARTIFACTS.get("ddx_model")
    ddx_meta = LOADED_ARTIFACTS.get("ddx_meta")
    if ddx_mlp is not None and ddx_meta and req.ddxEvidences:
        tok_to_col = ddx_meta["tokToCol"]
        x_ddx = np.zeros((1, len(tok_to_col)), dtype=np.float32)
        x_ddx[0, tok_to_col["__AGE_NORM__"]] = min(120.0, max(0.0, float(req.age))) / 100.0
        x_ddx[0, tok_to_col["__SEX_F__" if req.sex.strip().upper() == "F" else "__SEX_M__"]] = 1.0
        if req.initialEvidence:
            ic = tok_to_col.get(f"INIT::{req.initialEvidence.strip()}")
            if ic is not None:
                x_ddx[0, ic] = 1.0
        for ev in req.ddxEvidences:
            c = tok_to_col.get(ev.strip())
            if c is None and "_@_" in ev:
                c = tok_to_col.get(ev.strip().split("_@_")[0])
            if c is not None:
                x_ddx[0, c] = 1.0
        with torch.no_grad():
            probs_d = torch.softmax(ddx_mlp(torch.from_numpy(x_ddx)), dim=1).numpy()[0]
        top_d = np.argsort(-probs_d)[: req.topK]
        cond_meta = ddx_meta.get("conditionMeta", {})
        response["ddxplus49"] = [
            {
                "pathology": ddx_meta["classes"][i],
                "probability": round(float(probs_d[i]), 4),
                **(cond_meta.get(ddx_meta["classes"][i], {})),
            }
            for i in top_d
        ]

    return response


@app.post("/api/v1/operations/no-show-risk")
def predict_opd_operations(req: NoShowPredictRequest, x_api_key: Optional[str] = Header(default=None)):
    verify_key(x_api_key)
    art = LOADED_ARTIFACTS.get("hospital_ops")
    if not art:
        raise HTTPException(status_code=503, detail="hospital_ops_noshow.joblib not loaded.")

    feats = art["disruptionFeatures"]
    row = np.zeros((1, len(feats)), dtype=np.float32)
    f_idx = {k: i for i, k in enumerate(feats)}
    row[0, f_idx["age_years"]] = float(req.ageYears)
    row[0, f_idx["appt_hour"]] = float(req.appointmentHour)
    row[0, f_idx["day_of_week"]] = float(req.dayOfWeek)
    row[0, f_idx["is_weekend"]] = 1.0 if req.dayOfWeek >= 5 else 0.0
    row[0, f_idx["years_experience"]] = float(req.yearsExperience)
    for col in [
        f"reason_for_visit_{req.reasonForVisit}",
        f"gender_{req.gender}",
        f"insurance_provider_{req.insuranceProvider}",
        f"specialization_{req.specialization}",
        f"hospital_branch_{req.hospitalBranch}",
    ]:
        if col in f_idx:
            row[0, f_idx[col]] = 1.0

    X_norm = (row - art["scalerMean"]) / art["scalerStd"]
    prob_disruption = float(_predict_softmax_params(art["disruptionParams"], X_norm)[0, 1])

    cost_feats = art["costFeatures"]
    c_row = np.zeros(len(cost_feats), dtype=np.float32)
    c_idx = {k: i for i, k in enumerate(cost_feats)}
    c_row[0] = 1.0
    for col in [f"treatment_type_{req.treatmentType}", f"specialization_{req.specialization}", f"hospital_branch_{req.hospitalBranch}"]:
        if col in c_idx:
            c_row[c_idx[col]] = 1.0
    est_cost = float(max(0.0, c_row @ art["costWeights"]))

    return {
        "success": True,
        "disruptionProbability": round(prob_disruption, 4),
        "riskTier": "HIGH" if prob_disruption >= 0.6 else ("MEDIUM" if prob_disruption >= 0.45 else "LOW"),
        "estimatedTreatmentCostINR": round(est_cost, 2),
        "disclaimer": art["smallSampleDisclaimer"],
    }


@app.post("/api/v1/knowledge/medquad-search")
def search_medquad(req: MedquadSearchRequest, x_api_key: Optional[str] = Header(default=None)):
    verify_key(x_api_key)
    art = LOADED_ARTIFACTS.get("medquad")
    if not art:
        raise HTTPException(status_code=503, detail="medquad_tfidf.joblib not loaded.")

    vocab = art["vocab"]
    idf = art["idf"]
    mat: sparse.csr_matrix = art["matrix"]
    docs = art["docs"]

    cnt = Counter(_tokenize_medical(req.query))
    cols, vals = [], []
    norm_sq = 0.0
    for tok, tf in cnt.items():
        c = vocab.get(tok)
        if c is not None:
            w = (1.0 + math.log(tf)) * float(idf[c])
            cols.append(c)
            vals.append(w)
            norm_sq += w * w
    if not cols:
        return {"success": True, "hits": [], "notice": art["clinicalSafetyNotice"]}

    norm = math.sqrt(norm_sq) or 1.0
    q_vec = sparse.csr_matrix((np.array([v / norm for v in vals], dtype=np.float32), (np.zeros(len(cols), dtype=np.int32), np.array(cols, dtype=np.int32))), shape=(1, len(vocab)), dtype=np.float32)
    sims = (q_vec @ mat.T).toarray().ravel()
    top_idx = np.argsort(-sims)[: req.topK]

    hits = []
    for idx in top_idx:
        if sims[idx] <= 0.05:
            continue
        d = docs[int(idx)]
        hits.append({
            "id": d["id"],
            "score": round(float(sims[idx]), 4),
            "source": d["source"],
            "collection": d["collection"],
            "focus": d["focus"],
            "question": d["question"],
            "answer": d["answer"],
            "url": d["url"],
        })

    return {"success": True, "hits": hits, "notice": art["clinicalSafetyNotice"]}


@app.post("/api/v1/audio/detect-language")
def detect_indian_language(req: AudioLangRequest, x_api_key: Optional[str] = Header(default=None)):
    verify_key(x_api_key)
    art = LOADED_ARTIFACTS.get("audio_lang")
    if not art:
        raise HTTPException(status_code=503, detail="indian_lang_audio_id.joblib not loaded.")

    try:
        raw_b64 = req.audioBase64.split(",")[-1]
        audio_bytes = base64.b64decode(raw_b64)
        dec = miniaudio.decode(audio_bytes)
        arr = np.frombuffer(dec.samples, dtype=np.int16).astype(np.float32)
        if dec.nchannels > 1:
            arr = arr.reshape(-1, dec.nchannels).mean(axis=1)
        arr = arr[::3][:66000]
        peak = float(np.max(np.abs(arr))) if len(arr) else 0.0
        if len(arr) < 1024 or peak < 1e-4:
            raise ValueError("Audio clip too short or silent")
        arr = arr / peak
        n_frames = (len(arr) - 512) // 256 + 1
        idx = np.arange(512)[None, :] + 256 * np.arange(n_frames)[:, None]
        frames = arr[idx] * np.hanning(512)[None, :]
        mag = np.abs(np.fft.rfft(frames, axis=1))
        pow_spec = mag ** 2 + 1e-8
        freqs = np.fft.rfftfreq(512, d=1.0 / max(8000.0, dec.sample_rate / 3.0))
        edges = np.geomspace(80.0, min(7000.0, freqs[-1]), num=22)
        fb = np.stack([pow_spec[:, (freqs >= edges[b]) & (freqs <= edges[b + 1])].mean(axis=1) if np.any((freqs >= edges[b]) & (freqs <= edges[b + 1])) else np.full(n_frames, 1e-8) for b in range(20)], axis=1)
        mfcc = dct(np.log(fb + 1e-8), type=2, axis=1, norm="ortho")[:, :13]
        delta = np.diff(mfcc, axis=0, prepend=mfcc[:1])
        rms = np.sqrt(np.mean(frames ** 2, axis=1) + 1e-9)
        zcr = np.mean(np.abs(np.diff(np.signbit(frames).astype(np.float32), axis=1)), axis=1)
        centroid = (mag * freqs[None, :]).sum(axis=1) / (mag.sum(axis=1) + 1e-8)
        feat = np.nan_to_num(np.concatenate([mfcc.mean(0), mfcc.std(0), delta.mean(0), delta.std(0), [rms.mean(), rms.std(), zcr.mean(), zcr.std(), centroid.mean(), centroid.std()]])).reshape(1, -1).astype(np.float32)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Audio decode failed: {exc}")

    probs = _predict_artifact_probs(art, feat)[0]
    top_idx = np.argsort(-probs)[:3]
    top_lang = art["classes"][int(top_idx[0])]
    return {
        "success": True,
        "detectedLanguage": top_lang,
        "bcp47": art["bcp47Map"].get(top_lang, "en-IN"),
        "confidence": round(float(probs[int(top_idx[0])]), 4),
        "topCandidates": [
            {
                "language": art["classes"][int(i)],
                "bcp47": art["bcp47Map"].get(art["classes"][int(i)], "en-IN"),
                "probability": round(float(probs[int(i)]), 4),
            }
            for i in top_idx
        ],
    }


@app.post("/api/v1/vision/quality-and-route")
def analyze_vision_quality(
    payload: VisionAnalyzeRequest,
    x_api_key: Optional[str] = Header(default=None),
):
    verify_key(x_api_key)
    modality = payload.modality.upper().strip()
    supported = {"SKIN", "WOUND", "CHEST_XRAY", "RETINAL"}
    modality_supported = modality in supported

    quality_score = 0.0
    width = 0
    height = 0
    mean_brightness = 0.0
    contrast_std = 0.0
    warnings: List[str] = []

    if payload.imageBase64:
        try:
            raw_b64 = payload.imageBase64.split(",")[-1]
            img_bytes = base64.b64decode(raw_b64)
            img = Image.open(io.BytesIO(img_bytes)).convert("L")
            width, height = img.size
            stat = ImageStat.Stat(img)
            mean_brightness = round(float(stat.mean[0]), 2)
            contrast_std = round(float(stat.stddev[0]), 2)

            if width < 224 or height < 224:
                warnings.append(f"Low spatial resolution ({width}x{height}px; recommend >=224x224px)")
            if mean_brightness < 35 or mean_brightness > 225:
                warnings.append(f"Suboptimal exposure/brightness ({mean_brightness}/255)")
            if contrast_std < 18:
                warnings.append(f"Low image contrast (std={contrast_std}); may reduce clinician readability")

            res_factor = min(1.0, (width * height) / float(512 * 512))
            contrast_factor = min(1.0, contrast_std / 48.0)
            quality_score = round(0.55 * res_factor + 0.45 * contrast_factor, 2)
        except Exception as exc:
            warnings.append(f"Could not decode image buffer cleanly: {exc}")
            quality_score = 0.25
    else:
        quality_score = 0.50
        warnings.append("Metadata-only check (no binary image attached); clinician visual verification required.")

    quality_passed = quality_score >= 0.45 and len([w for w in warnings if "resolution" in w.lower()]) == 0

    return {
        "modality": modality,
        "modalitySupported": modality_supported,
        "clinicallyValidatedModelAvailable": bool(VALIDATED_MODEL_ENDPOINT) and modality_supported,
        "modelVersion": VALIDATED_MODEL_ENDPOINT or "QUALITY_GATE_ONLY_UNVALIDATED",
        "clinicalInferenceDisabled": not bool(VALIDATED_MODEL_ENDPOINT),
        "routeDestination": "CLINICIAN_REVIEW_QUEUE",
        "qualityCheck": {
            "passed": quality_passed,
            "score": quality_score,
            "width": width,
            "height": height,
            "meanBrightness": mean_brightness,
            "contrastStd": contrast_std,
            "warnings": warnings,
        },
        "safetyNotice": (
            "Unvalidated diagnostic AI inference is disabled per safety policy. "
            "General-purpose vision models are not substituted for clinical diagnosis. Scan queued for qualified clinician review."
        ),
    }


@app.post("/api/v1/predict/forecast")
def forecast_series(
    req: ForecastSeriesRequest,
    x_api_key: Optional[str] = Header(default=None),
):
    verify_key(x_api_key)
    vals = [float(v) for v in req.values if np.isfinite(v)]

    if len(vals) < 5:
        return {
            "metricName": req.metricName,
            "insufficientData": True,
            "dataPoints": len(vals),
            "isSyntheticSeed": req.isSyntheticSeed,
            "forecast": [],
            "evaluationMetrics": None,
            "notice": "Insufficient historical data (<5 authorized data points) to produce reliable statistical forecast.",
        }

    arr = np.array(vals, dtype=float)
    x = np.arange(len(arr), dtype=float)
    slope, intercept = np.polyfit(x, arr, 1)
    fitted = slope * x + intercept
    residuals = arr - fitted
    mae = float(np.mean(np.abs(residuals)))
    rmse = float(np.sqrt(np.mean(residuals ** 2)))
    std_err = float(np.std(residuals))

    forecast = []
    for step in range(1, req.horizonDays + 1):
        pred = float(max(0.0, slope * (len(arr) - 1 + step) + intercept))
        margin = max(1.0, 1.96 * std_err)
        forecast.append(
            {
                "dayOffset": step,
                "predicted": round(pred, 2),
                "lower95": round(max(0.0, pred - margin), 2),
                "upper95": round(pred + margin, 2),
            }
        )

    return {
        "metricName": req.metricName,
        "insufficientData": False,
        "dataPoints": len(vals),
        "isSyntheticSeed": req.isSyntheticSeed,
        "trendSlopePerDay": round(float(slope), 3),
        "forecast": forecast,
        "evaluationMetrics": {
            "mae": round(mae, 2),
            "rmse": round(rmse, 2),
            "modelType": "OLS_TREND_WITH_95CI",
        },
        "notice": (
            "Based on labeled synthetic baseline data for demonstration."
            if req.isSyntheticSeed
            else "Computed from authorized historical platform database records."
        ),
    }

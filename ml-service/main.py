"""
Bharat HealthConnect — Python FastAPI ML & Medical Computer Vision Microservice
Provides:
  1. Image upload quality validation (resolution, contrast/brightness heuristic) + modality routing.
     Explicitly disables unvalidated clinical auto-diagnosis and routes scans to clinician review
     when no clinically approved model endpoint is configured.
  2. Statistical healthcare time-series forecasting with uncertainty bands & insufficient-data guards.
"""

from __future__ import annotations

import base64
import io
import os
from datetime import datetime, timezone
from typing import List, Optional

import numpy as np
from fastapi import FastAPI, Header, HTTPException
from PIL import Image, ImageStat
from pydantic import BaseModel, Field

app = FastAPI(
    title="Bharat HealthConnect ML & Clinical Vision Service",
    version="1.0.0",
    description="Deterministic image quality validation, clinical model gating, and operational forecasting.",
)

EXPECTED_API_KEY = os.getenv("MEDICAL_VISION_API_KEY", "").strip()
VALIDATED_MODEL_ENDPOINT = os.getenv("APPROVED_CLINICAL_VISION_MODEL_ID", "").strip()


class VisionAnalyzeRequest(BaseModel):
    modality: str = Field(..., description="SKIN, WOUND, CHEST_XRAY, RETINAL, OTHER")
    imageBase64: Optional[str] = Field(None, description="Optional base64-encoded image bytes")
    filename: Optional[str] = Field(None)


class ForecastSeriesRequest(BaseModel):
    metricName: str
    values: List[float] = Field(default_factory=list)
    horizonDays: int = Field(default=7, ge=1, le=30)
    isSyntheticSeed: bool = False


def verify_key(x_api_key: Optional[str]) -> None:
    if EXPECTED_API_KEY and x_api_key != EXPECTED_API_KEY:
        raise HTTPException(status_code=401, detail="Invalid MEDICAL_VISION_API_KEY")


@app.get("/health")
def health():
    return {
        "status": "ONLINE",
        "service": "bharat-healthconnect-ml-service",
        "clinicallyValidatedModelConfigured": bool(VALIDATED_MODEL_ENDPOINT),
        "timestamp": datetime.now(timezone.utc).isoformat(),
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

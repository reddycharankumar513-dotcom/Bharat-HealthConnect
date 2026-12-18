"""
Bharat HealthConnect — Multi-Model Dataset Training Pipeline
Trains, evaluates (on held-out / CV splits), and persists 6 genuine ML/IR models
directly from datasets under D:/Projects/health care/datasets/ using native
PyTorch, LightGBM, XGBoost, SciPy Sparse/FFT, NumPy, Pandas, and Miniaudio:

  1. core_triage_15symptoms.joblib   <- datasets/archive (1)/disease_prediction.csv (4,998 rows, 3 classes)
  2. symptom_41_conditions.joblib    <- datasets/archive (2)/* (4,920 raw / 304 unique profiles, 41 conditions)
  3. ddxplus_triage_mlp.pt           <- datasets/20043374/* (1,025,602 train / 132,448 val / 134,529 test, 49 pathologies)
  4. hospital_ops_noshow.joblib      <- datasets/archive (3)/* (200 appointments + treatments + billing)
  5. medquad_tfidf.joblib            <- datasets/MedQuAD-master/* (16,406 validated NIH/CDC Q&A pairs)
  6. indian_lang_audio_id.joblib     <- datasets/archive (4)/Indian_Languages_Audio_Dataset (10 Indian languages)

All differential symptom models are strictly preliminary decision support, NOT diagnosis or prescribing.
"""

from __future__ import annotations

import argparse
import ast
import csv
import json
import math
import pathlib
import re
import time
import warnings
import xml.etree.ElementTree as ET
from collections import Counter
from datetime import datetime, timezone
from typing import Any, Dict, List, Tuple

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
import xgboost as xgb
from scipy import sparse
from scipy.fft import dct

warnings.filterwarnings("ignore")

ROOT_DIR = pathlib.Path(__file__).resolve().parent.parent
DATASETS_DIR = ROOT_DIR / "datasets"
MODELS_DIR = pathlib.Path(__file__).resolve().parent / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)
METRICS_PATH = MODELS_DIR / "training_metrics.json"


# ==============================================================================
# PURE NUMPY / SCIPY METRICS, SPLITTING & TEXT VECTORIZATION HELPERS
# ==============================================================================
def encode_labels(labels: List[str]) -> Tuple[np.ndarray, List[str]]:
    classes = sorted(set(labels))
    c2i = {c: i for i, c in enumerate(classes)}
    return np.array([c2i[l] for l in labels], dtype=np.int64), classes


def stratified_split_indices(y: np.ndarray, test_size: float = 0.2, seed: int = 42) -> Tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    tr_idx, te_idx = [], []
    for c in np.unique(y):
        c_idx = np.where(y == c)[0]
        rng.shuffle(c_idx)
        n_test = max(1, int(round(len(c_idx) * test_size)))
        te_idx.append(c_idx[:n_test])
        tr_idx.append(c_idx[n_test:])
    tr = np.concatenate(tr_idx)
    te = np.concatenate(te_idx)
    rng.shuffle(tr)
    rng.shuffle(te)
    return tr, te


def stratified_kfold_indices(y: np.ndarray, n_splits: int = 5, seed: int = 42) -> List[Tuple[np.ndarray, np.ndarray]]:
    rng = np.random.default_rng(seed)
    folds = [[] for _ in range(n_splits)]
    for c in np.unique(y):
        c_idx = np.where(y == c)[0]
        rng.shuffle(c_idx)
        for i, idx in enumerate(c_idx):
            folds[i % n_splits].append(int(idx))
    all_set = np.arange(len(y))
    out = []
    for k in range(n_splits):
        te = np.array(folds[k], dtype=np.int64)
        mask = np.ones(len(y), dtype=bool)
        mask[te] = False
        tr = all_set[mask]
        out.append((tr, te))
    return out


def calc_accuracy(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    return float(np.mean(y_true == y_pred))


def calc_f1_scores(y_true: np.ndarray, y_pred: np.ndarray, n_classes: int) -> Tuple[float, float]:
    f1s = []
    weights = []
    for c in range(n_classes):
        tp = float(np.sum((y_true == c) & (y_pred == c)))
        fp = float(np.sum((y_true != c) & (y_pred == c)))
        fn = float(np.sum((y_true == c) & (y_pred != c)))
        denom = 2.0 * tp + fp + fn
        f1 = (2.0 * tp / denom) if denom > 0 else 0.0
        f1s.append(f1)
        weights.append(float(np.sum(y_true == c)))
    macro = float(np.mean(f1s))
    tot = sum(weights) or 1.0
    weighted = float(sum(f * w for f, w in zip(f1s, weights)) / tot)
    return macro, weighted


def calc_topk_accuracy(y_true: np.ndarray, probs: np.ndarray, k: int = 3) -> float:
    topk = np.argsort(-probs, axis=1)[:, :k]
    hits = [y_true[i] in topk[i] for i in range(len(y_true))]
    return float(np.mean(hits))


def calc_binary_roc_auc(y_true: np.ndarray, y_score: np.ndarray) -> float:
    pos = y_score[y_true == 1]
    neg = y_score[y_true == 0]
    if len(pos) == 0 or len(neg) == 0:
        return 0.5
    wins = 0.0
    for p in pos:
        wins += float(np.sum(p > neg)) + 0.5 * float(np.sum(p == neg))
    return wins / float(len(pos) * len(neg))


def load_existing_metrics() -> Dict[str, Any]:
    if METRICS_PATH.exists():
        try:
            return json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"generatedAt": None, "models": {}}


def save_metrics(metrics: Dict[str, Any]) -> None:
    metrics["generatedAt"] = datetime.now(timezone.utc).isoformat()
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")


# ==============================================================================
# MODEL 1: CORE TRIAGE (archive (1)/disease_prediction.csv)
# ==============================================================================
def _train_torch_softmax(X_tr: np.ndarray, y_tr: np.ndarray, n_classes: int, epochs: int = 180, lr: float = 0.05, l2: float = 1e-4) -> Dict[str, Any]:
    torch.manual_seed(42)
    layer = nn.Linear(X_tr.shape[1], n_classes)
    opt = torch.optim.AdamW(layer.parameters(), lr=lr, weight_decay=l2)
    loss_fn = nn.CrossEntropyLoss()
    xb = torch.from_numpy(X_tr.astype(np.float32))
    yb = torch.from_numpy(y_tr.astype(np.int64))
    for _ in range(epochs):
        opt.zero_grad()
        loss = loss_fn(layer(xb), yb)
        loss.backward()
        opt.step()
    return {
        "weights": layer.weight.detach().numpy().astype(np.float32),
        "bias": layer.bias.detach().numpy().astype(np.float32),
    }


def _predict_torch_softmax(params: Dict[str, Any], X: np.ndarray) -> np.ndarray:
    logits = X.astype(np.float32) @ params["weights"].T + params["bias"][None, :]
    logits -= logits.max(axis=1, keepdims=True)
    exps = np.exp(logits)
    return exps / exps.sum(axis=1, keepdims=True)


def train_core_triage() -> Dict[str, Any]:
    t0 = time.perf_counter()
    csv_path = DATASETS_DIR / "archive (1)" / "disease_prediction.csv"
    df = pd.read_csv(csv_path)
    feature_cols = [c for c in df.columns if c != "label"]
    y_raw, classes = encode_labels(df["label"].astype(str).tolist())
    c2i = {c: i for i, c in enumerate(classes)}
    n_classes = len(classes)

    X_raw = df[feature_cols].values.astype(np.float32)
    tr_raw, te_raw = stratified_split_indices(y_raw, 0.20, 42)

    df_dedup = df.drop_duplicates().reset_index(drop=True)
    X_dd = df_dedup[feature_cols].values.astype(np.float32)
    y_dd = np.array([c2i[v] for v in df_dedup["label"].astype(str)], dtype=np.int64)
    tr_dd, te_dd = stratified_split_indices(y_dd, 0.20, 42)

    benchmarks: Dict[str, Dict[str, float]] = {}
    folds = stratified_kfold_indices(y_dd, n_splits=5, seed=42)

    # 1. LightGBM
    m_lgb_raw = lgb.train({"objective": "multiclass", "num_class": n_classes, "max_depth": 5, "learning_rate": 0.1, "verbose": -1}, lgb.Dataset(X_raw[tr_raw], label=y_raw[tr_raw]), num_boost_round=140)
    raw_pred_lgb = m_lgb_raw.predict(X_raw[te_raw]).argmax(axis=1)
    cv_f1s = []
    for ftr, fte in folds:
        fm = lgb.train({"objective": "multiclass", "num_class": n_classes, "max_depth": 5, "learning_rate": 0.1, "verbose": -1}, lgb.Dataset(X_dd[ftr], label=y_dd[ftr]), num_boost_round=140)
        cv_f1s.append(calc_f1_scores(y_dd[fte], fm.predict(X_dd[fte]).argmax(axis=1), n_classes)[0])
    m_lgb_dd = lgb.train({"objective": "multiclass", "num_class": n_classes, "max_depth": 5, "learning_rate": 0.1, "verbose": -1}, lgb.Dataset(X_dd[tr_dd], label=y_dd[tr_dd]), num_boost_round=140)
    dd_pred_lgb = m_lgb_dd.predict(X_dd[te_dd]).argmax(axis=1)
    benchmarks["LightGBM"] = {
        "rawTestAccuracy": round(calc_accuracy(y_raw[te_raw], raw_pred_lgb), 4),
        "rawTestMacroF1": round(calc_f1_scores(y_raw[te_raw], raw_pred_lgb, n_classes)[0], 4),
        "dedupTestAccuracy": round(calc_accuracy(y_dd[te_dd], dd_pred_lgb), 4),
        "dedupTestMacroF1": round(calc_f1_scores(y_dd[te_dd], dd_pred_lgb, n_classes)[0], 4),
        "dedupCv5MacroF1Mean": round(float(np.mean(cv_f1s)), 4),
        "dedupCv5MacroF1Std": round(float(np.std(cv_f1s)), 4),
    }

    # 2. XGBoost
    m_xgb_raw = xgb.train({"objective": "multi:softprob", "num_class": n_classes, "max_depth": 5, "eta": 0.1, "seed": 42}, xgb.DMatrix(X_raw[tr_raw], label=y_raw[tr_raw]), num_boost_round=140)
    raw_pred_xgb = m_xgb_raw.predict(xgb.DMatrix(X_raw[te_raw])).argmax(axis=1)
    cv_f1s_x = []
    for ftr, fte in folds:
        fx = xgb.train({"objective": "multi:softprob", "num_class": n_classes, "max_depth": 5, "eta": 0.1, "seed": 42}, xgb.DMatrix(X_dd[ftr], label=y_dd[ftr]), num_boost_round=140)
        cv_f1s_x.append(calc_f1_scores(y_dd[fte], fx.predict(xgb.DMatrix(X_dd[fte])).argmax(axis=1), n_classes)[0])
    m_xgb_dd = xgb.train({"objective": "multi:softprob", "num_class": n_classes, "max_depth": 5, "eta": 0.1, "seed": 42}, xgb.DMatrix(X_dd[tr_dd], label=y_dd[tr_dd]), num_boost_round=140)
    dd_pred_xgb = m_xgb_dd.predict(xgb.DMatrix(X_dd[te_dd])).argmax(axis=1)
    benchmarks["XGBoost"] = {
        "rawTestAccuracy": round(calc_accuracy(y_raw[te_raw], raw_pred_xgb), 4),
        "rawTestMacroF1": round(calc_f1_scores(y_raw[te_raw], raw_pred_xgb, n_classes)[0], 4),
        "dedupTestAccuracy": round(calc_accuracy(y_dd[te_dd], dd_pred_xgb), 4),
        "dedupTestMacroF1": round(calc_f1_scores(y_dd[te_dd], dd_pred_xgb, n_classes)[0], 4),
        "dedupCv5MacroF1Mean": round(float(np.mean(cv_f1s_x)), 4),
        "dedupCv5MacroF1Std": round(float(np.std(cv_f1s_x)), 4),
    }

    # 3. Linear Softmax Baseline (PyTorch)
    lr_raw = _train_torch_softmax(X_raw[tr_raw], y_raw[tr_raw], n_classes)
    raw_pred_lr = _predict_torch_softmax(lr_raw, X_raw[te_raw]).argmax(axis=1)
    cv_f1s_l = []
    for ftr, fte in folds:
        fl = _train_torch_softmax(X_dd[ftr], y_dd[ftr], n_classes)
        cv_f1s_l.append(calc_f1_scores(y_dd[fte], _predict_torch_softmax(fl, X_dd[fte]).argmax(axis=1), n_classes)[0])
    lr_dd = _train_torch_softmax(X_dd[tr_dd], y_dd[tr_dd], n_classes)
    dd_pred_lr = _predict_torch_softmax(lr_dd, X_dd[te_dd]).argmax(axis=1)
    benchmarks["LinearSoftmax"] = {
        "rawTestAccuracy": round(calc_accuracy(y_raw[te_raw], raw_pred_lr), 4),
        "rawTestMacroF1": round(calc_f1_scores(y_raw[te_raw], raw_pred_lr, n_classes)[0], 4),
        "dedupTestAccuracy": round(calc_accuracy(y_dd[te_dd], dd_pred_lr), 4),
        "dedupTestMacroF1": round(calc_f1_scores(y_dd[te_dd], dd_pred_lr, n_classes)[0], 4),
        "dedupCv5MacroF1Mean": round(float(np.mean(cv_f1s_l)), 4),
        "dedupCv5MacroF1Std": round(float(np.std(cv_f1s_l)), 4),
    }

    # Pick winner by deduplicated 5-fold Macro F1
    best_name = max(benchmarks.keys(), key=lambda k: benchmarks[k]["dedupCv5MacroF1Mean"])
    if best_name == "LightGBM":
        final_booster = lgb.train({"objective": "multiclass", "num_class": n_classes, "max_depth": 5, "learning_rate": 0.1, "verbose": -1}, lgb.Dataset(X_dd, label=y_dd), num_boost_round=140)
        model_payload = {"kind": "lightgbm", "modelStr": final_booster.model_to_string()}
    elif best_name == "XGBoost":
        final_xgb = xgb.train({"objective": "multi:softprob", "num_class": n_classes, "max_depth": 5, "eta": 0.1, "seed": 42}, xgb.DMatrix(X_dd, label=y_dd), num_boost_round=140)
        model_payload = {"kind": "xgboost", "rawBytes": bytes(final_xgb.save_raw("json"))}
    else:
        final_lr = _train_torch_softmax(X_dd, y_dd, n_classes)
        model_payload = {"kind": "linear_softmax", "params": final_lr}

    artifact = {
        **model_payload,
        "modelAlgorithm": best_name,
        "features": feature_cols,
        "classes": classes,
        "clinicalSafetyNotice": "Preliminary symptom differential triage only (Malaria/Pneumonia/Typhoid synthetic corpus); NOT a medical diagnosis.",
    }
    out_path = MODELS_DIR / "core_triage_15symptoms.joblib"
    joblib.dump(artifact, out_path, compress=3)

    return {
        "modelName": "Core 15-Symptom Triage Classifier",
        "artifact": str(out_path.relative_to(ROOT_DIR)).replace("\\", "/"),
        "dataset": "datasets/archive (1)/disease_prediction.csv",
        "totalRows": int(len(df)),
        "uniqueRowsAfterDedup": int(len(df_dedup)),
        "numFeatures": len(feature_cols),
        "classes": classes,
        "selectedAlgorithm": best_name,
        "benchmarks": benchmarks,
        "primaryMetric": benchmarks[best_name],
        "artifactSizeKb": round(out_path.stat().st_size / 1024.0, 1),
        "trainSeconds": round(time.perf_counter() - t0, 2),
    }


# ==============================================================================
# MODEL 2: 41-CONDITION MULTI-SYMPTOM DIFFERENTIAL (archive (2)/*)
# ==============================================================================
def train_41_conditions() -> Dict[str, Any]:
    t0 = time.perf_counter()
    base = DATASETS_DIR / "archive (2)"
    df = pd.read_csv(base / "dataset.csv")
    sev_df = pd.read_csv(base / "Symptom-severity.csv")
    desc_df = pd.read_csv(base / "symptom_Description.csv")
    prec_df = pd.read_csv(base / "symptom_precaution.csv")

    def clean_sym(s: Any) -> str:
        if pd.isna(s):
            return ""
        return str(s).strip().lower().replace(" ", "_").replace("__", "_")

    severity_map: Dict[str, float] = {}
    for _, row in sev_df.iterrows():
        k = clean_sym(row["Symptom"])
        if k:
            severity_map[k] = float(row["weight"])

    symptom_cols = [c for c in df.columns if c.startswith("Symptom_")]
    all_syms = set(severity_map.keys())
    records: List[Tuple[str, Tuple[str, ...]]] = []
    for _, row in df.iterrows():
        dis = str(row["Disease"]).strip()
        row_syms = sorted({clean_sym(row[c]) for c in symptom_cols if clean_sym(row[c])})
        all_syms.update(row_syms)
        records.append((dis, tuple(row_syms)))

    vocab = sorted(all_syms)
    sym_to_idx = {s: i for i, s in enumerate(vocab)}
    classes = sorted({r[0] for r in records})
    c2i = {c: i for i, c in enumerate(classes)}
    n_classes = len(classes)

    def vectorize(recs: List[Tuple[str, Tuple[str, ...]]]) -> Tuple[np.ndarray, np.ndarray]:
        X = np.zeros((len(recs), len(vocab)), dtype=np.float32)
        ys = np.zeros(len(recs), dtype=np.int64)
        for i, (dis, syms) in enumerate(recs):
            ys[i] = c2i[dis]
            for s in syms:
                j = sym_to_idx.get(s)
                if j is not None:
                    X[i, j] = severity_map.get(s, 3.0)
        return X, ys

    X_raw, y_raw = vectorize(records)
    tr_raw, te_raw = stratified_split_indices(y_raw, 0.20, 42)
    raw_params = _train_torch_softmax(X_raw[tr_raw], y_raw[tr_raw], n_classes, epochs=250, lr=0.05)
    raw_acc = calc_accuracy(y_raw[te_raw], _predict_torch_softmax(raw_params, X_raw[te_raw]).argmax(axis=1))

    dedup_recs = sorted(set(records))
    X_dd, y_dd = vectorize(dedup_recs)
    min_cls = int(pd.Series(y_dd).value_counts().min())
    n_splits = max(2, min(4, min_cls))
    folds = stratified_kfold_indices(y_dd, n_splits=n_splits, seed=42)

    dd_top1, dd_top3, dd_f1 = [], [], []
    for ftr, fte in folds:
        p = _train_torch_softmax(X_dd[ftr], y_dd[ftr], n_classes, epochs=300, lr=0.05, l2=5e-4)
        probs = _predict_torch_softmax(p, X_dd[fte])
        preds = probs.argmax(axis=1)
        dd_top1.append(calc_accuracy(y_dd[fte], preds))
        dd_top3.append(calc_topk_accuracy(y_dd[fte], probs, k=3))
        dd_f1.append(calc_f1_scores(y_dd[fte], preds, n_classes)[0])

    # Also compare LightGBM on deduplicated CV
    lgb_top1 = []
    for ftr, fte in folds:
        m = lgb.train({"objective": "multiclass", "num_class": n_classes, "max_depth": 4, "learning_rate": 0.08, "min_data_in_leaf": 2, "verbose": -1}, lgb.Dataset(X_dd[ftr], label=y_dd[ftr]), num_boost_round=100)
        lgb_top1.append(calc_accuracy(y_dd[fte], m.predict(X_dd[fte]).argmax(axis=1)))

    final_params = _train_torch_softmax(X_dd, y_dd, n_classes, epochs=320, lr=0.05, l2=5e-4)
    descriptions = {str(r["Disease"]).strip(): str(r["Description"]).strip() for _, r in desc_df.iterrows()}
    precautions: Dict[str, List[str]] = {}
    for _, r in prec_df.iterrows():
        d = str(r["Disease"]).strip()
        precautions[d] = [str(r[c]).strip() for c in ["Precaution_1", "Precaution_2", "Precaution_3", "Precaution_4"] if pd.notna(r[c]) and str(r[c]).strip()]

    artifact = {
        "kind": "linear_softmax",
        "params": final_params,
        "vocab": vocab,
        "severityMap": severity_map,
        "classes": classes,
        "descriptions": descriptions,
        "precautions": precautions,
        "clinicalSafetyNotice": "Trained on synthetic Disease-Symptom CSV (41 conditions, 304 unique profiles). Differential educational guidance only.",
    }
    out_path = MODELS_DIR / "symptom_41_conditions.joblib"
    joblib.dump(artifact, out_path, compress=3)

    return {
        "modelName": "41-Condition Weighted Symptom Differential Ranker",
        "artifact": str(out_path.relative_to(ROOT_DIR)).replace("\\", "/"),
        "dataset": "datasets/archive (2)/dataset.csv + Symptom-severity.csv",
        "totalRawRows": int(len(df)),
        "uniqueProfilesAfterDedup": int(len(dedup_recs)),
        "numConditions": n_classes,
        "numSymptoms": len(vocab),
        "rawHoldoutAccuracy_inflatedByDuplicates": round(raw_acc, 4),
        "dedupCvFolds": n_splits,
        "dedupLinearSoftmaxTop1Accuracy": round(float(np.mean(dd_top1)), 4),
        "dedupLinearSoftmaxTop3Recall": round(float(np.mean(dd_top3)), 4),
        "dedupLinearSoftmaxMacroF1": round(float(np.mean(dd_f1)), 4),
        "dedupLightgbmTop1Accuracy": round(float(np.mean(lgb_top1)), 4),
        "artifactSizeKb": round(out_path.stat().st_size / 1024.0, 1),
        "trainSeconds": round(time.perf_counter() - t0, 2),
    }


# ==============================================================================
# MODEL 3: DDXPLUS LARGE-SCALE DIFFERENTIAL RANKER (1.02M Train / 132k Val / 134k Test)
# ==============================================================================
def _build_ddxplus_vocab() -> Tuple[Dict[str, int], Dict[str, Any], Dict[str, Any]]:
    ddx_dir = DATASETS_DIR / "20043374"
    conds = json.loads((ddx_dir / "release_conditions.json").read_text(encoding="utf-8"))
    ev_defs = json.loads((ddx_dir / "release_evidences.json").read_text(encoding="utf-8"))

    tokens: List[str] = ["__AGE_NORM__", "__SEX_F__", "__SEX_M__"]
    for ev_id, meta in sorted(ev_defs.items()):
        tokens.append(ev_id)
        tokens.append(f"INIT::{ev_id}")
        for pv in meta.get("possible-values", []) or []:
            tokens.append(f"{ev_id}_@_{pv}")

    return {tok: idx for idx, tok in enumerate(tokens)}, conds, ev_defs


def _encode_ddxplus_csv(
    csv_path: pathlib.Path,
    tok_to_col: Dict[str, int],
    class_to_idx: Dict[str, int] | None = None,
) -> Tuple[sparse.csr_matrix, np.ndarray, List[str], List[List[str]]]:
    rows_idx: List[int] = []
    cols_idx: List[int] = []
    vals: List[float] = []
    labels: List[str] = []
    diff_sets: List[List[str]] = []

    n_cols = len(tok_to_col)
    age_col = tok_to_col["__AGE_NORM__"]
    sex_f = tok_to_col["__SEX_F__"]
    sex_m = tok_to_col["__SEX_M__"]

    with open(csv_path, "r", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        for i, row in enumerate(reader):
            age = min(120.0, max(0.0, float(row["AGE"]))) / 100.0
            rows_idx.append(i)
            cols_idx.append(age_col)
            vals.append(age)

            s = row["SEX"].strip().upper()
            rows_idx.append(i)
            cols_idx.append(sex_f if s == "F" else sex_m)
            vals.append(1.0)

            init_c = tok_to_col.get(f"INIT::{row['INITIAL_EVIDENCE'].strip()}")
            if init_c is not None:
                rows_idx.append(i)
                cols_idx.append(init_c)
                vals.append(1.0)

            evs = ast.literal_eval(row["EVIDENCES"])
            seen_cols = set()
            for ev_tok in evs:
                c = tok_to_col.get(ev_tok)
                if c is None and "_@_" in ev_tok:
                    c = tok_to_col.get(ev_tok.split("_@_")[0])
                if c is not None and c not in seen_cols:
                    seen_cols.add(c)
                    rows_idx.append(i)
                    cols_idx.append(c)
                    vals.append(1.0)

            labels.append(row["PATHOLOGY"].strip())
            if row.get("DIFFERENTIAL_DIAGNOSIS"):
                diff_sets.append([pair[0] for pair in ast.literal_eval(row["DIFFERENTIAL_DIAGNOSIS"])])
            else:
                diff_sets.append([])

    n_rows = len(labels)
    X = sparse.csr_matrix(
        (np.array(vals, dtype=np.float32), (np.array(rows_idx, dtype=np.int32), np.array(cols_idx, dtype=np.int32))),
        shape=(n_rows, n_cols),
        dtype=np.float32,
    )
    if class_to_idx is None:
        classes = sorted(set(labels))
        c2i = {c: idx for idx, c in enumerate(classes)}
    else:
        classes = [c for c, _ in sorted(class_to_idx.items(), key=lambda x: x[1])]
        c2i = class_to_idx
    y = np.array([c2i[lbl] for lbl in labels], dtype=np.int64)
    return X, y, classes, diff_sets


def train_ddxplus() -> Dict[str, Any]:
    t0 = time.perf_counter()
    ddx_dir = DATASETS_DIR / "20043374"
    train_csv = ddx_dir / "release_train_patients" / "release_train_patients"
    val_csv = ddx_dir / "release_validate_patients" / "release_validate_patients"
    test_csv = ddx_dir / "release_test_patients" / "release_test_patients"

    tok_to_col, conds, ev_defs = _build_ddxplus_vocab()
    print(f"[DDXPlus] Encoding FULL 1,025,602 train rows (vocab={len(tok_to_col)} dims)...")
    X_tr, y_tr, classes, _ = _encode_ddxplus_csv(train_csv, tok_to_col)
    c2i = {c: idx for idx, c in enumerate(classes)}
    print(f"[DDXPlus] Encoding 132,448 val & 134,529 test rows across {len(classes)} pathologies...")
    X_val, y_val, _, _ = _encode_ddxplus_csv(val_csv, tok_to_col, class_to_idx=c2i)
    X_te, y_te, _, te_diffs = _encode_ddxplus_csv(test_csv, tok_to_col, class_to_idx=c2i)

    torch.manual_seed(42)
    in_dim = X_tr.shape[1]
    n_classes = len(classes)

    # 1. Baseline Linear Softmax on full 1.02M rows (2 epochs)
    lin_base = nn.Linear(in_dim, n_classes)
    opt_b = torch.optim.AdamW(lin_base.parameters(), lr=8e-3, weight_decay=1e-4)
    loss_fn = nn.CrossEntropyLoss()
    rng = np.random.default_rng(42)
    for ep in range(2):
        perm = rng.permutation(X_tr.shape[0])
        for start in range(0, X_tr.shape[0], 8192):
            idx = perm[start : start + 8192]
            xb = torch.from_numpy(X_tr[idx].toarray())
            yb = torch.from_numpy(y_tr[idx])
            opt_b.zero_grad()
            loss_fn(lin_base(xb), yb).backward()
            opt_b.step()
    lin_base.eval()
    bp = []
    with torch.no_grad():
        for start in range(0, X_val.shape[0], 8192):
            bp.append(lin_base(torch.from_numpy(X_val[start : start + 8192].toarray())).argmax(dim=1).numpy())
    baseline_val_top1 = calc_accuracy(y_val, np.concatenate(bp))
    print(f"[DDXPlus] Linear Baseline val_top1={baseline_val_top1:.4f}")

    # 2. Clinical Differential 2-Hidden-Layer MLP on full 1,025,602 rows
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

    model = ClinicalDifferentialMLP(in_dim, n_classes)
    opt = torch.optim.AdamW(model.parameters(), lr=3e-3, weight_decay=1e-4)
    batch_size = 4096
    best_val_acc = -1.0
    best_state = None
    epochs = 4

    for ep in range(1, epochs + 1):
        model.train()
        perm = rng.permutation(X_tr.shape[0])
        ep_loss = 0.0
        steps = 0
        for start in range(0, X_tr.shape[0], batch_size):
            idx = perm[start : start + batch_size]
            if len(idx) < 32:
                continue
            xb = torch.from_numpy(X_tr[idx].toarray())
            yb = torch.from_numpy(y_tr[idx])
            opt.zero_grad()
            loss = loss_fn(model(xb), yb)
            loss.backward()
            opt.step()
            ep_loss += float(loss.item())
            steps += 1

        model.eval()
        vp = []
        with torch.no_grad():
            for start in range(0, X_val.shape[0], 8192):
                vp.append(model(torch.from_numpy(X_val[start : start + 8192].toarray())).argmax(dim=1).numpy())
        vacc = calc_accuracy(y_val, np.concatenate(vp))
        print(f"[DDXPlus] Epoch {ep}/{epochs} loss={ep_loss/max(1,steps):.4f} val_top1_acc={vacc:.4f}")
        if vacc > best_val_acc:
            best_val_acc = vacc
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    if best_state is not None:
        model.load_state_dict(best_state)

    # Evaluate STRICTLY ONCE on 134,529 test rows
    model.eval()
    test_probs_list = []
    with torch.no_grad():
        for start in range(0, X_te.shape[0], 8192):
            xb = torch.from_numpy(X_te[start : start + 8192].toarray())
            test_probs_list.append(torch.softmax(model(xb), dim=1).numpy())
    test_probs = np.vstack(test_probs_list)
    test_preds = test_probs.argmax(axis=1)

    top1_acc = calc_accuracy(y_te, test_preds)
    top3_acc = calc_topk_accuracy(y_te, test_probs, k=3)
    top5_acc = calc_topk_accuracy(y_te, test_probs, k=5)
    macro_f1, weighted_f1 = calc_f1_scores(y_te, test_preds, n_classes)

    top5_idx = np.argsort(-test_probs, axis=1)[:, :5]
    recalls = []
    for i, gt_diff in enumerate(te_diffs):
        if not gt_diff:
            continue
        gt_set = set(gt_diff)
        pred_top = {classes[j] for j in top5_idx[i] if test_probs[i, j] >= 0.03}
        if not pred_top:
            pred_top = {classes[test_preds[i]]}
        recalls.append(len(gt_set & pred_top) / len(gt_set))
    ddr = float(np.mean(recalls)) if recalls else 0.0

    pt_path = MODELS_DIR / "ddxplus_triage_mlp.pt"
    meta_path = MODELS_DIR / "ddxplus_triage_meta.joblib"
    torch.save({"state_dict": model.state_dict(), "in_dim": in_dim, "n_classes": n_classes}, pt_path)

    ev_english_map = {k: {"question": v.get("question_en"), "dataType": v.get("data_type")} for k, v in ev_defs.items()}
    cond_meta_map = {
        v["cond-name-eng"]: {"severity": v.get("severity"), "icd10": v.get("icd10-id")}
        for v in conds.values() if v.get("cond-name-eng")
    }
    joblib.dump(
        {
            "tokToCol": tok_to_col,
            "classes": classes,
            "evidenceMeta": ev_english_map,
            "conditionMeta": cond_meta_map,
            "clinicalSafetyNotice": "Trained on DDXPlus (1,025,602 synthetic encounters). Preliminary differential support only; verify with physician.",
        },
        meta_path,
        compress=3,
    )

    return {
        "modelName": "DDXPlus 49-Pathology Differential Triage MLP",
        "artifact": str(pt_path.relative_to(ROOT_DIR)).replace("\\", "/"),
        "metadataArtifact": str(meta_path.relative_to(ROOT_DIR)).replace("\\", "/"),
        "dataset": "datasets/20043374 (DDXPlus official Train/Validate/Test splits)",
        "trainRows": int(X_tr.shape[0]),
        "validationRows": int(X_val.shape[0]),
        "testRows": int(X_te.shape[0]),
        "featureDimensions": int(in_dim),
        "numPathologies": int(n_classes),
        "linearBaselineValTop1": round(baseline_val_top1, 4),
        "mlpBestValTop1": round(best_val_acc, 4),
        "testTop1Accuracy": round(top1_acc, 4),
        "testTop3Recall": round(top3_acc, 4),
        "testTop5Recall": round(top5_acc, 4),
        "testMacroF1": round(macro_f1, 4),
        "testWeightedF1": round(weighted_f1, 4),
        "testDifferentialDiagnosisRecall": round(ddr, 4),
        "artifactSizeKb": round((pt_path.stat().st_size + meta_path.stat().st_size) / 1024.0, 1),
        "trainSeconds": round(time.perf_counter() - t0, 2),
    }


# ==============================================================================
# MODEL 4: HOSPITAL OPD NO-SHOW RISK & TREATMENT COST MODEL (archive (3)/*)
# ==============================================================================
def train_hospital_ops() -> Dict[str, Any]:
    t0 = time.perf_counter()
    base = DATASETS_DIR / "archive (3)"
    apps = pd.read_csv(base / "appointments.csv")
    pats = pd.read_csv(base / "patients.csv")
    docs = pd.read_csv(base / "doctors.csv")
    trts = pd.read_csv(base / "treatments.csv")
    bills = pd.read_csv(base / "billing.csv")

    merged = (
        apps.merge(pats, on="patient_id", how="left")
        .merge(docs, on="doctor_id", how="left")
        .merge(trts, on="appointment_id", how="left")
        .merge(bills[["treatment_id", "amount", "payment_method", "payment_status"]], on="treatment_id", how="left")
    )

    dt = pd.to_datetime(merged["appointment_date"])
    dob = pd.to_datetime(merged["date_of_birth"])
    merged["age_years"] = ((dt - dob).dt.days / 365.25).fillna(40.0)
    merged["appt_hour"] = pd.to_datetime(merged["appointment_time"], format="%H:%M:%S").dt.hour
    merged["day_of_week"] = dt.dt.dayofweek
    merged["is_weekend"] = (merged["day_of_week"] >= 5).astype(int)
    merged["is_disruption"] = merged["status"].isin(["No-show", "Cancelled"]).astype(int)

    cat_cols = ["reason_for_visit", "gender", "insurance_provider", "specialization", "hospital_branch"]
    num_cols = ["age_years", "appt_hour", "day_of_week", "is_weekend", "years_experience"]
    X_cat = pd.get_dummies(merged[cat_cols], drop_first=False, dtype=np.float32)
    X_df = pd.concat([merged[num_cols].astype(np.float32), X_cat], axis=1)
    X_raw = X_df.values
    y = merged["is_disruption"].values.astype(np.int64)

    mean_v = X_raw.mean(axis=0)
    std_v = np.where(X_raw.std(axis=0) < 1e-6, 1.0, X_raw.std(axis=0))
    X_norm = (X_raw - mean_v) / std_v

    folds = stratified_kfold_indices(y, n_splits=5, seed=42)
    lr_accs, lr_aucs = [], []
    lgb_accs, lgb_aucs = [], []

    for ftr, fte in folds:
        p = _train_torch_softmax(X_norm[ftr], y[ftr], 2, epochs=220, lr=0.03, l2=1e-2)
        probs = _predict_torch_softmax(p, X_norm[fte])[:, 1]
        lr_accs.append(calc_accuracy(y[fte], (probs >= 0.5).astype(int)))
        lr_aucs.append(calc_binary_roc_auc(y[fte], probs))

        m = lgb.train({"objective": "binary", "max_depth": 4, "learning_rate": 0.05, "min_data_in_leaf": 6, "verbose": -1}, lgb.Dataset(X_raw[ftr], label=y[ftr]), num_boost_round=80)
        gp = m.predict(X_raw[fte])
        lgb_accs.append(calc_accuracy(y[fte], (gp >= 0.5).astype(int)))
        lgb_aucs.append(calc_binary_roc_auc(y[fte], gp))

    final_lr = _train_torch_softmax(X_norm, y, 2, epochs=220, lr=0.03, l2=1e-2)

    # Ridge Cost Regressor (Closed form)
    X_cost = pd.get_dummies(merged[["treatment_type", "specialization", "hospital_branch"]], drop_first=False, dtype=np.float32)
    Xc = np.hstack([np.ones((len(X_cost), 1), dtype=np.float32), X_cost.values])
    y_cost = merged["cost"].fillna(merged["amount"]).astype(np.float32).values

    def fit_ridge(Xm: np.ndarray, ym: np.ndarray, alpha: float = 2.0) -> np.ndarray:
        reg = np.eye(Xm.shape[1], dtype=np.float32) * alpha
        reg[0, 0] = 0.0
        return np.linalg.solve(Xm.T @ Xm + reg, Xm.T @ ym)

    maes, rmses = [], []
    for ftr, fte in folds:
        w = fit_ridge(Xc[ftr], y_cost[ftr])
        preds = Xc[fte] @ w
        maes.append(float(np.mean(np.abs(y_cost[fte] - preds))))
        rmses.append(float(np.sqrt(np.mean((y_cost[fte] - preds) ** 2))))
    cost_weights = fit_ridge(Xc, y_cost)

    artifact = {
        "disruptionKind": "linear_softmax",
        "disruptionParams": final_lr,
        "scalerMean": mean_v.astype(np.float32),
        "scalerStd": std_v.astype(np.float32),
        "disruptionFeatures": list(X_df.columns),
        "costWeights": cost_weights.astype(np.float32),
        "costFeatures": ["__BIAS__"] + list(X_cost.columns),
        "smallSampleDisclaimer": "Trained on 200 synthetic hospital encounter records; operational decision hint only.",
    }
    out_path = MODELS_DIR / "hospital_ops_noshow.joblib"
    joblib.dump(artifact, out_path, compress=3)

    return {
        "modelName": "Hospital OPD No-Show/Cancellation Risk & Cost Estimator",
        "artifact": str(out_path.relative_to(ROOT_DIR)).replace("\\", "/"),
        "dataset": "datasets/archive (3)/{appointments,patients,doctors,treatments,billing}.csv",
        "totalEncounters": int(len(merged)),
        "disruptionRate": round(float(y.mean()), 4),
        "cv5LogRegAccuracy": round(float(np.mean(lr_accs)), 4),
        "cv5LogRegRocAuc": round(float(np.mean(lr_aucs)), 4),
        "cv5LightgbmAccuracy": round(float(np.mean(lgb_accs)), 4),
        "cv5LightgbmRocAuc": round(float(np.mean(lgb_aucs)), 4),
        "costRegressionCv5Mae": round(float(np.mean(maes)), 2),
        "costRegressionCv5Rmse": round(float(np.mean(rmses)), 2),
        "note": "Small sample n=200 synthetic records limits predictive AUC compared to full hospital EHR cohorts.",
        "artifactSizeKb": round(out_path.stat().st_size / 1024.0, 1),
        "trainSeconds": round(time.perf_counter() - t0, 2),
    }


# ==============================================================================
# MODEL 5: MEDQUAD SEMANTIC MEDICAL Q&A RETRIEVER (16,406 Q&A pairs)
# ==============================================================================
STOP_WORDS = {
    "the", "a", "an", "and", "or", "is", "are", "was", "were", "in", "on", "at", "of", "for", "to",
    "with", "what", "who", "how", "why", "when", "where", "which", "this", "that", "it", "be", "by",
    "as", "from", "you", "your", "can", "do", "does", "have", "has", "had", "not", "if", "will",
}


def tokenize_medical(text: str) -> List[str]:
    unigrams = [t for t in re.findall(r"[a-z0-9]{2,}", text.lower()) if t not in STOP_WORDS]
    bigrams = [f"{unigrams[i]}_{unigrams[i+1]}" for i in range(len(unigrams) - 1)]
    return unigrams + bigrams


def fit_sparse_tfidf(texts: List[str], max_features: int = 45000) -> Tuple[Dict[str, int], np.ndarray, sparse.csr_matrix]:
    doc_tokens: List[Counter] = []
    df_counts: Counter = Counter()
    for t in texts:
        cnt = Counter(tokenize_medical(t))
        doc_tokens.append(cnt)
        df_counts.update(cnt.keys())

    # Top vocabulary by DF
    most_common = [tok for tok, _ in df_counts.most_common(max_features)]
    vocab = {tok: idx for idx, tok in enumerate(most_common)}
    N = len(texts)
    idf = np.zeros(len(vocab), dtype=np.float32)
    for tok, idx in vocab.items():
        idf[idx] = float(math.log((1.0 + N) / (1.0 + df_counts[tok])) + 1.0)

    rows, cols, data = [], [], []
    for i, cnt in enumerate(doc_tokens):
        row_cols, row_vals = [], []
        norm_sq = 0.0
        for tok, tf in cnt.items():
            c = vocab.get(tok)
            if c is None:
                continue
            w = (1.0 + math.log(tf)) * float(idf[c])
            row_cols.append(c)
            row_vals.append(w)
            norm_sq += w * w
        norm = math.sqrt(norm_sq) or 1.0
        for c, w in zip(row_cols, row_vals):
            rows.append(i)
            cols.append(c)
            data.append(w / norm)

    mat = sparse.csr_matrix((np.array(data, dtype=np.float32), (np.array(rows, dtype=np.int32), np.array(cols, dtype=np.int32))), shape=(N, len(vocab)), dtype=np.float32)
    return vocab, idf, mat


def transform_sparse_tfidf(texts: List[str], vocab: Dict[str, int], idf: np.ndarray) -> sparse.csr_matrix:
    rows, cols, data = [], [], []
    for i, t in enumerate(texts):
        cnt = Counter(tokenize_medical(t))
        row_cols, row_vals = [], []
        norm_sq = 0.0
        for tok, tf in cnt.items():
            c = vocab.get(tok)
            if c is None:
                continue
            w = (1.0 + math.log(tf)) * float(idf[c])
            row_cols.append(c)
            row_vals.append(w)
            norm_sq += w * w
        norm = math.sqrt(norm_sq) or 1.0
        for c, w in zip(row_cols, row_vals):
            rows.append(i)
            cols.append(c)
            data.append(w / norm)
    return sparse.csr_matrix((np.array(data, dtype=np.float32), (np.array(rows, dtype=np.int32), np.array(cols, dtype=np.int32))), shape=(len(texts), len(vocab)), dtype=np.float32)


def train_medquad_retriever() -> Dict[str, Any]:
    t0 = time.perf_counter()
    root_dir = DATASETS_DIR / "MedQuAD-master" / "MedQuAD-master"
    docs: List[Dict[str, str]] = []

    for sub in sorted([d for d in root_dir.iterdir() if d.is_dir() and not d.name.startswith("QA-")]):
        for xf in sub.glob("*.xml"):
            try:
                tree = ET.parse(xf)
                r = tree.getroot()
                src = r.attrib.get("source") or sub.name
                url = r.attrib.get("url") or ""
                focus = (r.findtext("Focus") or "").strip()
                for qa in r.findall(".//QAPair"):
                    q = (qa.findtext("Question") or "").strip()
                    a = " ".join((qa.findtext("Answer") or "").split())
                    if q and len(a) >= 20:
                        docs.append(
                            {
                                "id": f"{sub.name}/{xf.stem}#{len(docs)}",
                                "source": src,
                                "collection": sub.name,
                                "focus": focus,
                                "url": url,
                                "question": q,
                                "answer": a[:1600],
                            }
                        )
            except Exception:
                continue

    corpus_texts = [f"{d['focus']} | {d['question']} | {d['answer'][:400]}" for d in docs]
    vocab, idf, matrix = fit_sparse_tfidf(corpus_texts, max_features=45000)

    rng = np.random.default_rng(42)
    sample_idx = rng.choice(len(docs), size=min(500, len(docs)), replace=False)
    q_vecs = transform_sparse_tfidf([docs[i]["question"] for i in sample_idx], vocab, idf)
    sims = (q_vecs @ matrix.T).toarray()
    top5_hits = np.argsort(-sims, axis=1)[:, :5]

    r1 = float(np.mean([sample_idx[k] == top5_hits[k, 0] for k in range(len(sample_idx))]))
    r3 = float(np.mean([sample_idx[k] in top5_hits[k, :3] for k in range(len(sample_idx))]))
    r5 = float(np.mean([sample_idx[k] in top5_hits[k, :5] for k in range(len(sample_idx))]))

    liveqa_path = root_dir / "QA-TestSet-LiveQA-Med-Qrels-2479-Answers" / "QA-TestSet-LiveQA-Med-Qrels-2479-Answers" / "All-2479-Answers-retrieved-from-MedQuAD.csv"
    liveqa_matches = 0
    if liveqa_path.exists():
        lq_df = pd.read_csv(liveqa_path, nrows=100)
        lq_vecs = transform_sparse_tfidf([str(x)[:300] for x in lq_df["Answer"]], vocab, idf)
        lq_sims = (lq_vecs @ matrix.T).max(axis=1).toarray().ravel()
        liveqa_matches = int((lq_sims >= 0.30).sum())

    artifact = {
        "vocab": vocab,
        "idf": idf,
        "matrix": matrix,
        "docs": docs,
        "clinicalSafetyNotice": "Reference NIH/CDC MedQuAD Q&A corpus only; subordinate to WHO/ICMR/MoHFW clinical safety guidelines.",
    }
    out_path = MODELS_DIR / "medquad_tfidf.joblib"
    joblib.dump(artifact, out_path, compress=3)

    return {
        "modelName": "MedQuAD Clinical Reference TF-IDF Retriever",
        "artifact": str(out_path.relative_to(ROOT_DIR)).replace("\\", "/"),
        "dataset": "datasets/MedQuAD-master (12 XML directories filtered to non-empty answers)",
        "indexedQAPairs": len(docs),
        "tfidfVocabularySize": len(vocab),
        "evalSampleQueries": len(sample_idx),
        "questionRetrievalRecallAt1": round(r1, 4),
        "questionRetrievalRecallAt3": round(r3, 4),
        "questionRetrievalRecallAt5": round(r5, 4),
        "liveQaCorpusOverlapOutOf100": liveqa_matches,
        "artifactSizeMb": round(out_path.stat().st_size / (1024.0 * 1024.0), 2),
        "trainSeconds": round(time.perf_counter() - t0, 2),
    }


# ==============================================================================
# MODEL 6: 10-LANGUAGE INDIAN SPOKEN AUDIO CLASSIFIER (archive (4))
# ==============================================================================
def extract_audio_features_from_bytes_or_path(source: pathlib.Path | bytes) -> np.ndarray | None:
    import miniaudio

    try:
        dec = miniaudio.decode(source) if isinstance(source, (bytes, bytearray)) else miniaudio.decode_file(str(source))
        arr = np.frombuffer(dec.samples, dtype=np.int16).astype(np.float32)
        if dec.nchannels > 1:
            arr = arr.reshape(-1, dec.nchannels).mean(axis=1)
        if len(arr) < 4096:
            return None
        arr = arr[::3][:66000]
        peak = float(np.max(np.abs(arr)))
        if peak < 1e-4:
            return None
        arr = arr / peak

        n_frames = (len(arr) - 512) // 256 + 1
        if n_frames < 5:
            return None
        idx = np.arange(512)[None, :] + 256 * np.arange(n_frames)[:, None]
        frames = arr[idx] * np.hanning(512)[None, :]

        mag = np.abs(np.fft.rfft(frames, axis=1))
        pow_spec = mag ** 2 + 1e-8
        freqs = np.fft.rfftfreq(512, d=1.0 / max(8000.0, dec.sample_rate / 3.0))

        edges = np.geomspace(80.0, min(7000.0, freqs[-1]), num=22)
        fb_energies = []
        for b in range(20):
            mask = (freqs >= edges[b]) & (freqs <= edges[b + 1])
            fb_energies.append(pow_spec[:, mask].mean(axis=1) if np.any(mask) else np.full(n_frames, 1e-8, dtype=np.float32))
        log_fb = np.log(np.stack(fb_energies, axis=1) + 1e-8)
        mfcc = dct(log_fb, type=2, axis=1, norm="ortho")[:, :13]

        delta = np.diff(mfcc, axis=0, prepend=mfcc[:1])
        rms = np.sqrt(np.mean(frames ** 2, axis=1) + 1e-9)
        zcr = np.mean(np.abs(np.diff(np.signbit(frames).astype(np.float32), axis=1)), axis=1)
        centroid = (mag * freqs[None, :]).sum(axis=1) / (mag.sum(axis=1) + 1e-8)

        feats = np.concatenate(
            [
                mfcc.mean(axis=0),
                mfcc.std(axis=0),
                delta.mean(axis=0),
                delta.std(axis=0),
                [float(rms.mean()), float(rms.std()), float(zcr.mean()), float(zcr.std()), float(centroid.mean()), float(centroid.std())],
            ]
        ).astype(np.float32)
        return np.nan_to_num(feats, nan=0.0, posinf=0.0, neginf=0.0)
    except Exception:
        return None


def train_indian_language_audio(samples_per_lang: int = 250) -> Dict[str, Any]:
    t0 = time.perf_counter()
    audio_root = DATASETS_DIR / "archive (4)" / "Indian_Languages_Audio_Dataset"
    lang_dirs = sorted([d for d in audio_root.iterdir() if d.is_dir()])

    X_list: List[np.ndarray] = []
    y_list: List[str] = []

    for ld in lang_dirs:
        files = sorted(ld.glob("*.mp3"))[:samples_per_lang]
        ok = 0
        for fp in files:
            feat = extract_audio_features_from_bytes_or_path(fp)
            if feat is not None:
                X_list.append(feat)
                y_list.append(ld.name)
                ok += 1
        print(f"[AudioID] Decoded {ld.name}: {ok}/{len(files)} clips")

    X = np.vstack(X_list)
    y, classes = encode_labels(y_list)
    n_classes = len(classes)
    tr_i, te_i = stratified_split_indices(y, 0.20, 42)
    X_tr, X_te, y_tr, y_te = X[tr_i], X[te_i], y[tr_i], y[te_i]

    mean_v = X_tr.mean(axis=0)
    std_v = np.where(X_tr.std(axis=0) < 1e-6, 1.0, X_tr.std(axis=0))
    lr_p = _train_torch_softmax((X_tr - mean_v) / std_v, y_tr, n_classes, epochs=250, lr=0.04, l2=1e-3)
    lr_probs = _predict_torch_softmax(lr_p, (X_te - mean_v) / std_v)
    lr_acc = calc_accuracy(y_te, lr_probs.argmax(axis=1))

    m_xgb = xgb.train({"objective": "multi:softprob", "num_class": n_classes, "max_depth": 6, "eta": 0.08, "seed": 42}, xgb.DMatrix(X_tr, label=y_tr), num_boost_round=220)
    xgb_probs = m_xgb.predict(xgb.DMatrix(X_te))
    xgb_pred = xgb_probs.argmax(axis=1)
    xgb_acc = calc_accuracy(y_te, xgb_pred)
    xgb_f1, _ = calc_f1_scores(y_te, xgb_pred, n_classes)
    xgb_top3 = calc_topk_accuracy(y_te, xgb_probs, k=3)

    m_lgb = lgb.train({"objective": "multiclass", "num_class": n_classes, "max_depth": 6, "learning_rate": 0.08, "verbose": -1}, lgb.Dataset(X_tr, label=y_tr), num_boost_round=220)
    lgb_probs = m_lgb.predict(X_te)
    lgb_acc = calc_accuracy(y_te, lgb_probs.argmax(axis=1))

    best_name = "XGBoost" if xgb_acc >= max(lr_acc, lgb_acc) else ("LightGBM" if lgb_acc >= lr_acc else "LinearSoftmax")
    if best_name == "XGBoost":
        model_payload = {"kind": "xgboost", "rawBytes": bytes(m_xgb.save_raw("json"))}
    elif best_name == "LightGBM":
        model_payload = {"kind": "lightgbm", "modelStr": m_lgb.model_to_string()}
    else:
        model_payload = {"kind": "linear_softmax", "params": lr_p, "scalerMean": mean_v, "scalerStd": std_v}

    lang_to_bcp47 = {
        "Bengali": "bn-IN",
        "Gujarati": "gu-IN",
        "Hindi": "hi-IN",
        "Kannada": "kn-IN",
        "Malayalam": "ml-IN",
        "Marathi": "mr-IN",
        "Punjabi": "pa-IN",
        "Tamil": "ta-IN",
        "Telugu": "te-IN",
        "Urdu": "ur-IN",
    }

    artifact = {
        **model_payload,
        "modelAlgorithm": best_name,
        "classes": classes,
        "bcp47Map": lang_to_bcp47,
        "featureSpec": "58-dim Acoustic Cepstral + Spectral Centroid + RMS + ZCR summary",
    }
    out_path = MODELS_DIR / "indian_lang_audio_id.joblib"
    joblib.dump(artifact, out_path, compress=3)

    return {
        "modelName": "10-Language Spoken Indian Audio Classifier",
        "artifact": str(out_path.relative_to(ROOT_DIR)).replace("\\", "/"),
        "dataset": "datasets/archive (4)/Indian_Languages_Audio_Dataset",
        "totalAvailableClips": 10000,
        "sampledClipsEvaluated": int(len(X)),
        "trainClips": int(len(X_tr)),
        "testClips": int(len(X_te)),
        "numLanguages": n_classes,
        "languages": classes,
        "selectedAlgorithm": best_name,
        "linearSoftmaxTestAccuracy": round(lr_acc, 4),
        "lightgbmTestAccuracy": round(lgb_acc, 4),
        "xgboostTestAccuracy": round(xgb_acc, 4),
        "xgboostTestTop3Accuracy": round(xgb_top3, 4),
        "xgboostTestMacroF1": round(xgb_f1, 4),
        "artifactSizeMb": round(out_path.stat().st_size / (1024.0 * 1024.0), 2),
        "trainSeconds": round(time.perf_counter() - t0, 2),
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--stage", choices=["fast", "ddxplus", "audio", "all"], default="all")
    args = parser.parse_args()

    metrics = load_existing_metrics()

    if args.stage in ("fast", "all"):
        print("Training Model 1 (Core 15-Symptom Triage)...")
        metrics["models"]["core_triage_15symptoms"] = train_core_triage()
        save_metrics(metrics)
        print("  Done:", metrics["models"]["core_triage_15symptoms"]["primaryMetric"])

        print("Training Model 2 (41-Condition Weighted Symptom Differential)...")
        metrics["models"]["symptom_41_conditions"] = train_41_conditions()
        save_metrics(metrics)
        print("  Done dedup Top1/Top3:", metrics["models"]["symptom_41_conditions"]["dedupLinearSoftmaxTop1Accuracy"], metrics["models"]["symptom_41_conditions"]["dedupLinearSoftmaxTop3Recall"])

        print("Training Model 4 (Hospital OPD No-Show & Billing Cost)...")
        metrics["models"]["hospital_ops_noshow"] = train_hospital_ops()
        save_metrics(metrics)
        print("  Done CV5 AUC:", metrics["models"]["hospital_ops_noshow"]["cv5LogRegRocAuc"])

        print("Training Model 5 (MedQuAD 16,406 Q&A TF-IDF Retriever)...")
        metrics["models"]["medquad_tfidf"] = train_medquad_retriever()
        save_metrics(metrics)
        print("  Done Recall@1/@5:", metrics["models"]["medquad_tfidf"]["questionRetrievalRecallAt1"], metrics["models"]["medquad_tfidf"]["questionRetrievalRecallAt5"])

    if args.stage in ("ddxplus", "all"):
        print("Training Model 3 (DDXPlus 1.02M+132k+134k Neural Differential Ranker)...")
        metrics["models"]["ddxplus_triage_49"] = train_ddxplus()
        save_metrics(metrics)
        print("  Done Test Top1/Top3/DDR:", metrics["models"]["ddxplus_triage_49"]["testTop1Accuracy"], metrics["models"]["ddxplus_triage_49"]["testTop3Recall"], metrics["models"]["ddxplus_triage_49"]["testDifferentialDiagnosisRecall"])

    if args.stage in ("audio", "all"):
        print("Training Model 6 (10-Language Spoken Audio ID Classifier)...")
        metrics["models"]["indian_lang_audio_id"] = train_indian_language_audio(samples_per_lang=250)
        save_metrics(metrics)
        print("  Done Test Acc:", metrics["models"]["indian_lang_audio_id"]["xgboostTestAccuracy"])

    print(f"\nAll requested stages complete. Metrics written to {METRICS_PATH}")


if __name__ == "__main__":
    main()

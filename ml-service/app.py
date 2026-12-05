# app.py - the ML web service (FastAPI)
# Run:  uvicorn app:app --port 8000
#
# Endpoints
#   GET  /health      -> is the service up and which model is loaded
#   GET  /model-info  -> training results from train.py (metrics.json) for the dashboard
#   POST /predict     -> {"label": "normal"|"suspicious", "confidence": 0.0-1.0}
import json
import time
from pathlib import Path

import joblib
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field

HERE = Path(__file__).parent
bundle = joblib.load(HERE / "model.joblib")
model = bundle["model"]
FEATURES = bundle["features"]
THRESHOLD = 0.5  # probability of "suspicious" needed to raise a flag

METRICS_FILE = HERE / "metrics.json"
METRICS = json.loads(METRICS_FILE.read_text()) if METRICS_FILE.exists() else {}
LOADED_AT = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

app = FastAPI(title="Substance screening ML service")


class Reading(BaseModel):
    # Bounds reject obviously broken sensor values before they reach the model.
    mq2_value: float = Field(ge=0, le=100000)
    mq135_value: float = Field(ge=0, le=100000)
    mq138_value: float = Field(ge=0, le=100000)
    temperature_c: float = Field(ge=-50, le=120)
    humidity_pct: float = Field(ge=0, le=100)


@app.get("/health")
def health():
    return {"status": "ok", "model": METRICS.get("best", type(model).__name__), "loaded_at": LOADED_AT}


@app.get("/model-info")
def model_info():
    return {
        "best": METRICS.get("best"),
        "training_samples": METRICS.get("training_samples"),
        "results": METRICS.get("results", []),
        "features": FEATURES,
        "threshold": THRESHOLD,
        "data": "simulated (generate_data.py) - real use needs calibration with lab-confirmed samples",
        "loaded_at": LOADED_AT,
    }


@app.post("/predict")
def predict(r: Reading):
    row = pd.DataFrame([[getattr(r, f) for f in FEATURES]], columns=FEATURES)
    p_suspicious = float(model.predict_proba(row)[0][1])
    label = "suspicious" if p_suspicious >= THRESHOLD else "normal"
    confidence = p_suspicious if label == "suspicious" else 1 - p_suspicious
    return {"label": label, "confidence": round(confidence, 4), "p_suspicious": round(p_suspicious, 4)}

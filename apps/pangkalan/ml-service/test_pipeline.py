from __future__ import annotations

import json
from pathlib import Path

from app.pipeline import build_insights

payload = build_insights()
Path("insights.json").write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")

print("MODE", payload["data_mode"])
print("QUALITY", payload["data_quality"])
print("DATASET", payload["dataset"])
print("FORECAST", payload["forecast"]["method"], payload["forecast"]["total"], len(payload["forecast"]["series"]))
print("STOCK", payload["stock"]["summary"])
print("SEGMENTS", payload["segments"]["method"], payload["segments"]["k"], [(s["label"], s["count"]) for s in payload["segments"]["summary"]])
print("CHURN", payload["churn"]["method"], payload["churn"]["metrics"], payload["churn"]["distribution"])
print("ANOMALIES", payload["anomalies"]["method"], payload["anomalies"]["count"])
print("MODELS", list(payload["models"]["models"].keys()))

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any

import joblib

from .config import settings

METADATA_FILE = settings.artifact_dir / "metadata.json"


def _read_metadata() -> dict[str, Any]:
    if not METADATA_FILE.exists():
        return {"models": {}, "trained_at": None, "version": settings.version}
    try:
        return json.loads(METADATA_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"models": {}, "trained_at": None, "version": settings.version}


def metadata() -> dict[str, Any]:
    return _read_metadata()


def save_model(name: str, model: Any, details: dict[str, Any]) -> None:
    settings.artifact_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, settings.artifact_dir / f"{name}.joblib")

    data = _read_metadata()
    data.setdefault("models", {})
    data["models"][name] = {
        "artifact": f"{name}.joblib",
        "saved_at": datetime.now().isoformat(timespec="seconds"),
        **details,
    }
    data["trained_at"] = datetime.now().isoformat(timespec="seconds")
    data["version"] = settings.version
    METADATA_FILE.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")


def update_metadata(extra: dict[str, Any]) -> None:
    data = _read_metadata()
    data.update(extra)
    data["version"] = settings.version
    METADATA_FILE.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")


def model_info() -> dict[str, Any]:
    data = _read_metadata()
    return {
        "trained_at": data.get("trained_at"),
        "version": data.get("version", settings.version),
        "models": data.get("models", {}),
    }


def artifact_path(name: str) -> Path:
    return settings.artifact_dir / f"{name}.joblib"

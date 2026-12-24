"""HMAC bridge between Laravel (MySQL) and the ELPIJI-X FastAPI backend."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import time
import urllib.parse
import urllib.request
from typing import Any

from ..config import settings
from ..models import ROLES

logger = logging.getLogger("elpijix.bridge")


def _b64url_decode(value: str) -> bytes:
    padded = value + "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(padded.encode("ascii"))


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def verify_bridge_token(
    token: str,
    secret: str | None = None,
    leeway: int | None = None,
) -> dict[str, Any]:
    key = (secret if secret is not None else settings.bridge_secret).strip()
    if not key:
        raise ValueError("Jembatan SSO V12 belum dikonfigurasi di server.")
    parts = token.strip().split(".")
    if len(parts) != 2:
        raise ValueError("Token jembatan tidak valid.")
    encoded, signature = parts
    expected = _b64url_encode(
        hmac.new(key.encode("utf-8"), encoded.encode("ascii"), hashlib.sha256).digest()
    )
    if not hmac.compare_digest(expected, signature):
        raise ValueError("Tanda tangan token jembatan tidak valid.")
    try:
        payload = json.loads(_b64url_decode(encoded).decode("utf-8"))
    except Exception as exc:
        raise ValueError("Payload token jembatan tidak valid.") from exc
    if not isinstance(payload, dict):
        raise ValueError("Payload token jembatan tidak valid.")
    email = str(payload.get("sub") or "").strip().lower()
    role = str(payload.get("role") or "").strip()
    exp = payload.get("exp")
    if not email or "@" not in email or role not in ROLES:
        raise ValueError("Klaim token jembatan tidak lengkap.")
    grace = settings.bridge_token_leeway_seconds if leeway is None else leeway
    if not isinstance(exp, (int, float)) or float(exp) < time.time() - grace:
        raise ValueError("Token jembatan sudah kedaluwarsa. Muat ulang halaman portal.")
    return {
        "email": email,
        "name": str(payload.get("name") or "").strip(),
        "role": role,
        "exp": int(exp),
    }


def sign_internal_request(
    email: str,
    role: str,
    timestamp: int,
    secret: str | None = None,
) -> str:
    key = (secret if secret is not None else settings.bridge_secret).strip()
    if not key:
        return ""
    message = f"{timestamp}.{email.strip().lower()}.{role.strip()}".encode("utf-8")
    return hmac.new(key.encode("utf-8"), message, hashlib.sha256).hexdigest()


def fetch_laravel_snapshot(email: str, role: str) -> dict[str, Any] | None:
    base_url = settings.laravel_bridge_url.strip().rstrip("/")
    secret = settings.bridge_secret.strip()
    if not base_url or not secret:
        return None
    timestamp = int(time.time())
    signature = sign_internal_request(email, role, timestamp, secret)
    query = urllib.parse.urlencode({"email": email, "role": role})
    request = urllib.request.Request(
        f"{base_url}/api/internal/v12/dashboard?{query}",
        headers={
            "Accept": "application/json",
            "X-Elpijix-Email": email.strip().lower(),
            "X-Elpijix-Role": role.strip(),
            "X-Elpijix-Timestamp": str(timestamp),
            "X-Elpijix-Signature": signature,
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=settings.bridge_timeout_seconds) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except Exception as exc:
        logger.warning("Snapshot MySQL Laravel tidak tersedia: %s", exc.__class__.__name__)
        return None
    if not isinstance(payload, dict) or not payload.get("success"):
        return None
    data = payload.get("data")
    return data if isinstance(data, dict) else None

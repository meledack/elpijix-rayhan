from __future__ import annotations

import base64
import hashlib
import hmac
from datetime import datetime
from typing import Any

import httpx

from ..config import settings
from ..models import Payment


class PaymentGatewayError(RuntimeError):
    """Raised when a live gateway rejects or cannot process a request."""


def _basic_auth(key: str) -> str:
    token = base64.b64encode(f"{key}:".encode("utf-8")).decode("ascii")
    return f"Basic {token}"


def midtrans_configured() -> bool:
    return bool(settings.midtrans_server_key.strip())


def xendit_configured() -> bool:
    return bool(settings.xendit_secret_key.strip())


def midtrans_mode() -> str:
    return "production" if settings.midtrans_is_production else "sandbox"


async def create_midtrans_transaction(payment: Payment, customer_name: str, email: str) -> dict[str, Any]:
    """Create a Midtrans Snap transaction and return the raw response."""
    key = settings.midtrans_server_key.strip()
    if not key:
        raise PaymentGatewayError("MIDTRANS_SERVER_KEY belum diatur.")
    base = (
        "https://app.midtrans.com/snap/v1/transactions"
        if settings.midtrans_is_production
        else "https://app.sandbox.midtrans.com/snap/v1/transactions"
    )
    payload = {
        "transaction_details": {
            "order_id": payment.reference,
            "gross_amount": int(payment.amount + payment.fee),
        },
        "item_details": [
            {
                "id": "topup",
                "price": int(payment.amount),
                "quantity": 1,
                "name": payment.description[:50],
            }
        ],
        "customer_details": {
            "first_name": customer_name[:50],
            "email": email,
        },
        "callbacks": {"finish": settings.payment_finish_url},
        "expiry": {"unit": "hours", "duration": 24},
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.post(
            base,
            json=payload,
            headers={
                "Authorization": _basic_auth(key),
                "Accept": "application/json",
                "Content-Type": "application/json",
            },
        )
    if response.status_code >= 400:
        raise PaymentGatewayError(
            f"Midtrans menolak transaksi ({response.status_code}): {response.text[:300]}"
        )
    return response.json()


async def create_xendit_invoice(payment: Payment, email: str) -> dict[str, Any]:
    """Create a Xendit invoice and return the raw response."""
    key = settings.xendit_secret_key.strip()
    if not key:
        raise PaymentGatewayError("XENDIT_SECRET_KEY belum diatur.")
    payload = {
        "external_id": payment.reference,
        "amount": int(payment.amount + payment.fee),
        "payer_email": email,
        "description": payment.description[:240],
        "invoice_duration": 86400,
        "currency": "IDR",
        "success_redirect_url": settings.payment_finish_url,
        "failure_redirect_url": settings.payment_finish_url,
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.post(
            "https://api.xendit.co/v2/invoices",
            json=payload,
            headers={
                "Authorization": _basic_auth(key),
                "Accept": "application/json",
                "Content-Type": "application/json",
            },
        )
    if response.status_code >= 400:
        raise PaymentGatewayError(
            f"Xendit menolak invoice ({response.status_code}): {response.text[:300]}"
        )
    return response.json()


def verify_midtrans_signature(payload: dict[str, Any]) -> bool:
    key = settings.midtrans_server_key.strip()
    if not key:
        return False
    order_id = str(payload.get("order_id", ""))
    status_code = str(payload.get("status_code", ""))
    gross_amount = str(payload.get("gross_amount", ""))
    signature = str(payload.get("signature_key", ""))
    expected = hashlib.sha512(
        f"{order_id}{status_code}{gross_amount}{key}".encode("utf-8")
    ).hexdigest()
    return hmac.compare_digest(expected, signature)


def verify_xendit_token(token: str | None) -> bool:
    expected = settings.xendit_callback_token.strip()
    if not expected:
        return False
    return hmac.compare_digest(expected, (token or "").strip())


def map_midtrans_status(transaction_status: str, fraud_status: str | None) -> str:
    status = (transaction_status or "").lower()
    if status in {"capture", "settlement"}:
        if fraud_status and fraud_status.lower() == "challenge":
            return "pending"
        return "paid"
    if status == "pending":
        return "pending"
    if status == "expire":
        return "expired"
    if status in {"deny", "cancel", "failure"}:
        return "failed"
    return "pending"


def map_xendit_status(status: str) -> str:
    normalized = (status or "").upper()
    if normalized in {"PAID", "SETTLED", "SUCCEEDED"}:
        return "paid"
    if normalized == "EXPIRED":
        return "expired"
    if normalized in {"FAILED", "VOIDED"}:
        return "failed"
    return "pending"


def now_utc() -> datetime:
    return datetime.utcnow()

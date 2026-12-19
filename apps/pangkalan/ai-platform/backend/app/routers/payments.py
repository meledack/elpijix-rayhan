from __future__ import annotations

import json
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import Payment, SavingsGoal, Transaction, User, utcnow
from ..schemas import (
    PaymentCheckoutResponse,
    PaymentCreate,
    PaymentMethodInfo,
    PaymentMethodList,
    PaymentOut,
    PaymentSummary,
)
from ..services.audit import log_audit
from ..services.payments import (
    PaymentGatewayError,
    create_midtrans_transaction,
    create_xendit_invoice,
    map_midtrans_status,
    map_xendit_status,
    midtrans_configured,
    midtrans_mode,
    verify_midtrans_signature,
    verify_xendit_token,
    xendit_configured,
)

router = APIRouter(prefix="/api/payments", tags=["payments"])

GATEWAY_LABELS = {"midtrans": "Midtrans Snap", "xendit": "Xendit Invoice"}
GATEWAY_METHOD = {"midtrans": "Midtrans", "xendit": "Xendit"}


def _payment_or_404(db: Session, user_id: int, payment_id: int) -> Payment:
    payment = db.scalar(
        select(Payment).where(Payment.id == payment_id, Payment.user_id == user_id)
    )
    if payment is None:
        raise HTTPException(status_code=404, detail="Pembayaran tidak ditemukan.")
    return payment


def _reference(gateway: str) -> str:
    return f"ELPG-{gateway.upper()}-{uuid.uuid4().hex[:12].upper()}"


def _apply_paid(db: Session, payment: Payment) -> bool:
    """Credit a paid payment exactly once. Returns True when newly credited."""
    if payment.status == "paid":
        return False
    payment.status = "paid"
    payment.paid_at = utcnow()

    goal: SavingsGoal | None = None
    if payment.goal_id is not None:
        goal = db.scalar(
            select(SavingsGoal).where(
                SavingsGoal.id == payment.goal_id,
                SavingsGoal.user_id == payment.user_id,
            )
        )
    if goal is not None:
        goal.current_amount = round(goal.current_amount + payment.amount, 2)
        goal.is_completed = goal.current_amount >= goal.target_amount

    transaction = Transaction(
        user_id=payment.user_id,
        title=f"Top up {GATEWAY_LABELS.get(payment.gateway, payment.gateway)}"
        + (f" · {goal.title}" if goal else ""),
        amount=payment.amount,
        type="income",
        category="Lainnya",
        payment_method=GATEWAY_METHOD.get(payment.gateway, payment.gateway.title()),
        notes=f"Referensi {payment.reference}"
        + (f" · target {goal.title}" if goal else ""),
        tags="topup,payment",
        transaction_date=payment.paid_at or utcnow(),
        source="payment",
        is_reviewed=True,
    )
    db.add(transaction)
    db.flush()
    log_audit(
        db,
        payment.user_id,
        "PAYMENT_PAID",
        "Payment",
        payment.id,
        {
            "reference": payment.reference,
            "gateway": payment.gateway,
            "amount": payment.amount,
            "goal_id": payment.goal_id,
            "transaction_id": transaction.id,
            "simulated": payment.is_simulated,
        },
    )
    return True


@router.get("/methods", response_model=PaymentMethodList)
def list_methods(_user: User = Depends(get_current_user)) -> PaymentMethodList:
    demo_mode = not (midtrans_configured() or xendit_configured())
    items = [
        PaymentMethodInfo(
            gateway="midtrans",
            label="Midtrans Snap",
            configured=midtrans_configured(),
            mode="simulation" if not midtrans_configured() else midtrans_mode(),
            fee_flat=0,
            fee_percent=0,
            description="QRIS, GoPay, ShopeePay, VA bank, dan kartu lewat Snap redirect.",
        ),
        PaymentMethodInfo(
            gateway="xendit",
            label="Xendit Invoice",
            configured=xendit_configured(),
            mode="simulation" if not xendit_configured() else "production",
            fee_flat=0,
            fee_percent=0,
            description="Invoice universal dengan halaman pembayaran Xendit dan callback token.",
        ),
    ]
    return PaymentMethodList(items=items, demo_mode=demo_mode)


@router.get("/summary", response_model=PaymentSummary)
def payment_summary(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> PaymentSummary:
    rows = db.scalars(
        select(Payment).where(Payment.user_id == user.id).order_by(Payment.created_at.asc())
    ).all()
    total_paid = sum(row.amount for row in rows if row.status == "paid")
    total_pending = sum(row.amount for row in rows if row.status == "pending")
    monthly: dict[str, float] = {}
    for row in rows:
        if row.status != "paid":
            continue
        key = (row.paid_at or row.created_at).strftime("%Y-%m")
        monthly[key] = monthly.get(key, 0.0) + row.amount
    months = sorted(monthly.keys())[-6:]
    return PaymentSummary(
        total_paid=round(total_paid, 2),
        total_pending=round(total_pending, 2),
        count=len(rows),
        monthly=[
            {
                "month": key,
                "label": datetime.strptime(key, "%Y-%m").strftime("%b %y"),
                "amount": round(monthly[key], 2),
            }
            for key in months
        ],
    )


@router.get("", response_model=list[PaymentOut])
def list_payments(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[PaymentOut]:
    rows = db.scalars(
        select(Payment)
        .where(Payment.user_id == user.id)
        .order_by(Payment.created_at.desc())
        .limit(50)
    ).all()
    return [PaymentOut.model_validate(row) for row in rows]


@router.post("/checkout", response_model=PaymentCheckoutResponse, status_code=status.HTTP_201_CREATED)
async def checkout(
    payload: PaymentCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaymentCheckoutResponse:
    goal: SavingsGoal | None = None
    if payload.goal_id is not None:
        goal = db.scalar(
            select(SavingsGoal).where(
                SavingsGoal.id == payload.goal_id, SavingsGoal.user_id == user.id
            )
        )
        if goal is None:
            raise HTTPException(status_code=404, detail="Target tabungan tidak ditemukan.")

    configured = midtrans_configured() if payload.gateway == "midtrans" else xendit_configured()
    payment = Payment(
        user_id=user.id,
        gateway=payload.gateway,
        reference=_reference(payload.gateway),
        amount=payload.amount,
        fee=0.0,
        status="pending",
        description=payload.description.strip(),
        goal_id=payload.goal_id,
        is_simulated=not configured,
    )
    db.add(payment)
    db.flush()

    if configured:
        try:
            if payload.gateway == "midtrans":
                raw = await create_midtrans_transaction(payment, user.name, user.email)
                payment.external_id = str(raw.get("token") or raw.get("transaction_id") or "")
                payment.checkout_url = raw.get("redirect_url")
            else:
                raw = await create_xendit_invoice(payment, user.email)
                payment.external_id = str(raw.get("id") or "")
                payment.checkout_url = raw.get("invoice_url")
            payment.raw_response = json.dumps(raw, ensure_ascii=False, default=str)
        except PaymentGatewayError as exc:
            payment.status = "failed"
            db.commit()
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    log_audit(
        db,
        user.id,
        "PAYMENT_CREATED",
        "Payment",
        payment.id,
        {
            "gateway": payment.gateway,
            "amount": payment.amount,
            "reference": payment.reference,
            "simulated": payment.is_simulated,
            "goal_id": payment.goal_id,
        },
    )
    db.commit()
    db.refresh(payment)
    if payment.is_simulated:
        instructions = (
            "Mode simulasi aktif karena kredensial gateway belum diatur. "
            "Klik 'Simulasikan pembayaran' untuk menyelesaikan transaksi ini."
        )
    else:
        instructions = (
            f"Buka halaman pembayaran {GATEWAY_LABELS[payment.gateway]} untuk menyelesaikan "
            "pembayaran. Status akan diperbarui otomatis lewat webhook."
        )
    return PaymentCheckoutResponse(
        payment=PaymentOut.model_validate(payment),
        checkout_url=payment.checkout_url,
        simulated=payment.is_simulated,
        instructions=instructions,
    )


@router.post("/{payment_id}/simulate", response_model=PaymentOut)
def simulate_payment(
    payment_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaymentOut:
    payment = _payment_or_404(db, user.id, payment_id)
    if not payment.is_simulated:
        raise HTTPException(
            status_code=400,
            detail="Pembayaran gateway live tidak dapat disimulasikan.",
        )
    if payment.status == "paid":
        return PaymentOut.model_validate(payment)
    if payment.status not in {"pending", "failed"}:
        raise HTTPException(status_code=409, detail="Status pembayaran tidak dapat diproses.")
    _apply_paid(db, payment)
    db.commit()
    db.refresh(payment)
    return PaymentOut.model_validate(payment)


@router.post("/{payment_id}/cancel", response_model=PaymentOut)
def cancel_payment(
    payment_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaymentOut:
    payment = _payment_or_404(db, user.id, payment_id)
    if payment.status == "paid":
        raise HTTPException(status_code=409, detail="Pembayaran sudah lunas.")
    payment.status = "expired"
    log_audit(
        db,
        user.id,
        "PAYMENT_CANCELLED",
        "Payment",
        payment.id,
        {"reference": payment.reference, "gateway": payment.gateway},
    )
    db.commit()
    db.refresh(payment)
    return PaymentOut.model_validate(payment)


@router.post("/webhook/midtrans")
async def midtrans_webhook(request: Request, db: Session = Depends(get_db)) -> dict:
    if not midtrans_configured():
        raise HTTPException(status_code=503, detail="Midtrans belum dikonfigurasi.")
    payload = await request.json()
    if not verify_midtrans_signature(payload):
        raise HTTPException(status_code=401, detail="Signature Midtrans tidak valid.")
    reference = str(payload.get("order_id", ""))
    payment = db.scalar(select(Payment).where(Payment.reference == reference))
    if payment is None:
        raise HTTPException(status_code=404, detail="Referensi pembayaran tidak dikenal.")
    payment.external_id = str(payload.get("transaction_id") or payment.external_id or "")
    payment.raw_response = json.dumps(payload, ensure_ascii=False, default=str)
    mapped = map_midtrans_status(
        str(payload.get("transaction_status", "")),
        payload.get("fraud_status"),
    )
    credited = False
    if mapped == "paid":
        credited = _apply_paid(db, payment)
    elif payment.status != "paid":
        # Never downgrade an already-credited payment from duplicate/replayed events.
        payment.status = mapped
    db.commit()
    return {"status": "ok", "payment_status": payment.status, "credited": credited}


@router.post("/webhook/xendit")
async def xendit_webhook(request: Request, db: Session = Depends(get_db)) -> dict:
    if not xendit_configured():
        raise HTTPException(status_code=503, detail="Xendit belum dikonfigurasi.")
    if not verify_xendit_token(request.headers.get("x-callback-token")):
        raise HTTPException(status_code=401, detail="Callback token Xendit tidak valid.")
    payload = await request.json()
    reference = str(payload.get("external_id", ""))
    payment = db.scalar(select(Payment).where(Payment.reference == reference))
    if payment is None:
        raise HTTPException(status_code=404, detail="Referensi pembayaran tidak dikenal.")
    payment.external_id = str(payload.get("id") or payment.external_id or "")
    payment.raw_response = json.dumps(payload, ensure_ascii=False, default=str)
    mapped = map_xendit_status(str(payload.get("status", "")))
    credited = False
    if mapped == "paid":
        credited = _apply_paid(db, payment)
    elif payment.status != "paid":
        payment.status = mapped
    db.commit()
    return {"status": "ok", "payment_status": payment.status, "credited": credited}

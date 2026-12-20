"""LISA: two-way Indonesian LPG assistant with tools, SSE, offline NLP, and audit."""

from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from ..config import settings
from ..models import (
    ALL_CATEGORIES,
    CYLINDER_VARIANTS,
    EXPENSE_CATEGORIES,
    INCOME_CATEGORIES,
    ORDER_STATUSES,
    PAYMENT_METHODS,
    AuditLog,
    ChatMessage,
    CylinderOrder,
    CylinderStock,
    Transaction,
    User,
    category_for_variant,
)
from . import db_admin
from .common import infer_category, local_now, log_action, month_bounds
from .ml_engine import anomaly_payloads, build_bundle, forecast_payload, invalidate_bundle, scan_anomalies
from .orders import advance_order, create_order, serialize_order
from .serialization import serialize_transaction


@dataclass
class LisaResult:
    response: str
    intent: str = "general"
    emotion: str = "neutral"
    action_payload: dict[str, Any] | None = None
    tool_results: list[dict[str, Any]] = field(default_factory=list)


@dataclass
class ToolOutcome:
    result: dict[str, Any]
    summary: str
    action_payload: dict[str, Any] | None = None
    intent: str = "tool"
    emotion: str = "happy"


# ---------------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------------


def _lower(text: str) -> str:
    return text.strip().lower()


def _normalize_payment(text: str) -> str:
    lowered = _lower(text)
    if "qris" in lowered:
        return "QRIS"
    if "gopay" in lowered or "go-pay" in lowered:
        return "GoPay"
    if "dana" in lowered:
        return "DANA"
    if "seabank" in lowered or "sea bank" in lowered:
        return "SeaBank"
    if "transfer" in lowered or "bank" in lowered:
        return "Transfer Bank"
    if "tunai" in lowered or "cash" in lowered or "kontan" in lowered:
        return "Tunai / Cash"
    return "QRIS" if any(word in lowered for word in ("qris", "digital")) else "Tunai / Cash"


def _infer_variant(text: str) -> str:
    lowered = _lower(text)
    if any(token in lowered for token in ("bright", "5.5", "5,5", "bright gas")):
        return "Bright Gas 5.5 kg"
    if any(token in lowered for token in ("12kg", "12 kg", "elpiji", "12 kilo", "12kilo")):
        return "Elpiji 12 kg"
    if any(token in lowered for token in ("non-tabung", "operasional", "komponen", "seal", "katup", "bbm", "upah")):
        return "Non-Tabung / Operasional"
    return "LPG 3 kg (Melon)"


def _infer_type(text: str, title: str = "") -> str:
    lowered = _lower(text + " " + title)
    expense_tokens = (
        "beli",
        "bayar",
        "pengeluaran",
        "expense",
        "bbm",
        "solar",
        "upah",
        "seal",
        "katup",
        "perawatan",
        "retribusi",
        "penebusan",
        "lo ",
        "sppbe",
        "bongkar",
        "muat",
        "kompresor",
    )
    income_tokens = ("penjualan", "jual", "income", "pemasukan", "deposit", "insentif")
    if any(token in lowered for token in income_tokens) and not any(token in lowered for token in ("penjualan tidak",)):
        if not any(token in lowered for token in ("beli", "bayar", "pengeluaran", "expense")):
            return "income"
    if any(token in lowered for token in expense_tokens):
        return "expense"
    return "income"


def _number(raw: str) -> float:
    value = raw.strip().replace(" ", "")
    if not value:
        return 0.0
    if re.fullmatch(r"\d{1,3}(\.\d{3})+(,\d+)?", value):
        value = value.replace(".", "").replace(",", ".")
    elif re.fullmatch(r"\d{1,3}(,\d{3})+(\.\d+)?", value):
        value = value.replace(",", "")
    elif "," in value and "." not in value:
        value = value.replace(",", ".")
    try:
        return float(value)
    except ValueError:
        return 0.0


def _money_value(raw: str, suffix: str = "") -> float:
    base = _number(raw)
    suffix_l = _lower(suffix)
    multiplier = 1.0
    if suffix_l in {"rb", "ribu", "k", "r"}:
        multiplier = 1_000.0
    elif suffix_l in {"jt", "juta", "m"}:
        multiplier = 1_000_000.0
    elif suffix_l in {"miliar", "milyar", "b"}:
        multiplier = 1_000_000_000.0
    return base * multiplier


def parse_amount(text: str) -> float | None:
    lowered = _lower(text)
    without_qty = re.sub(r"\b\d+\s*(tabung|pcs|unit)\b", "", lowered)
    number = r"(?:\d{1,3}(?:[.\s]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)"
    suffix = r"(rb|ribu|k|jt|juta|miliar|milyar|m)"
    match = re.search(rf"(?:rp\s*)?\b({number})\s*{suffix}(?![a-z])", without_qty, re.I)
    if match:
        value = _money_value(match.group(1).replace(" ", ""), match.group(2))
        return value if value > 0 else None
    match = re.search(rf"\brp\s*\b({number})\b", without_qty, re.I)
    if match:
        value = _money_value(match.group(1).replace(" ", ""), "")
        return value if value > 0 else None
    match = re.search(rf"\b({number})\b", without_qty)
    if match:
        value = _money_value(match.group(1).replace(" ", ""), "")
        return value if value > 0 else None
    return None


def parse_qty(text: str) -> int:
    lowered = _lower(text)
    match = re.search(r"\b(\d+)\s*(?:tabung|cylinder|unit)\b", lowered)
    if match:
        return max(1, min(500, int(match.group(1))))
    match = re.search(r"\bpesan\s+(\d+)\b", lowered)
    if match:
        return max(1, min(500, int(match.group(1))))
    # Bare quantity directly after the action verb ("restock 20 melon") or
    # directly before the cylinder variant ("5 bright gas 5.5kg ...").
    match = re.search(
        r"\b(?:restock|tambah\s+stok|isi\s+stok|masuk\s+stok)\s+(\d+)\b", lowered
    ) or re.search(r"\b(\d+)\s+(?=(?:melon|bright|elpiji|gas|tabung)\b)", lowered)
    if match:
        return max(1, min(500, int(match.group(1))))
    return 1 if any(token in lowered for token in ("satu tabung", "sebuah tabung")) else 0


def _clean_title(segment: str, variant: str, qty: int, tx_type: str) -> str:
    title = segment.strip(" .!?")
    title = re.sub(r"^(catat|record|simpan|logging|log)\s+", "", title, flags=re.I)
    title = re.sub(r"\s+", " ", title)
    title = re.sub(r"\b\d+\s*(rb|ribu|k|jt|juta|m)\b", "", title, flags=re.I)
    title = re.sub(r"\s+", " ", title).strip()
    if tx_type == "income" and any(token in _lower(title) for token in ("penjualan", "jual")):
        quantity = qty or 1
        return f"Penjualan {quantity} tabung {variant} - Warga"
    return title[:220] or f"Penjualan {variant}"


def _extract_name(text: str) -> str | None:
    match = re.search(
        r"pesanan\s+(?:warga\s+)?([a-zA-ZÀ-ÿ ]+?)\s+(?:selesai|diantar|diselesaikan|done)",
        text,
        flags=re.I,
    )
    if match:
        return match.group(1).strip()
    match = re.search(r"pesanan\s+(?:warga\s+)?([a-zA-ZÀ-ÿ ]+)", text, flags=re.I)
    if match:
        return match.group(1).strip()
    return None


def _fmt_rupiah(value: float) -> str:
    return f"Rp {value:,.0f}".replace(",", ".")


def _role_admin(user: User) -> bool:
    return user.role in {"admin", "petugas"}


def _require_operator(user: User) -> None:
    if not _role_admin(user):
        raise HTTPException(status_code=403, detail="Fitur ini hanya untuk Petugas Pangkalan atau Admin.")


def _require_admin(user: User) -> None:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Fitur administrasi database hanya tersedia untuk peran Admin.")


def _safe_payment(value: str | None) -> str:
    return value if value in PAYMENT_METHODS else _normalize_payment(value or "")


def _safe_category(value: str | None, tx_type: str, title: str, variant: str) -> str:
    if value in ALL_CATEGORIES:
        return value
    return infer_category(title, tx_type, variant)


def _safe_variant(value: str | None) -> str:
    return value if value in CYLINDER_VARIANTS else "Non-Tabung / Operasional"


def _safe_datetime(value: str | None) -> datetime:
    if not value:
        return datetime.now(timezone.utc)
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    except ValueError:
        return datetime.now(timezone.utc)


def _transaction_from_args(user: User, args: dict[str, Any], raw_text: str = "") -> Transaction:
    title = str(args.get("title") or raw_text or "Pencatatan LPG").strip()[:220]
    tx_type = args.get("type") if args.get("type") in {"income", "expense"} else _infer_type(raw_text, title)
    variant = _safe_variant(args.get("cylinder_variant"))
    try:
        amount = float(args.get("amount") or 0)
    except (TypeError, ValueError):
        amount = 0.0
    if amount <= 0:
        raise HTTPException(status_code=422, detail=f"Nominal untuk '{title}' perlu diisi.")
    try:
        qty = int(args.get("cylinder_qty") or 0)
    except (TypeError, ValueError):
        qty = 0
    category = _safe_category(args.get("category"), tx_type, title, variant)
    tags = args.get("tags") if isinstance(args.get("tags"), list) else []
    transaction = Transaction(
        user_id=user.id,
        title=title,
        amount=amount,
        type=tx_type,
        category=category,
        cylinder_variant=variant,
        cylinder_qty=max(0, min(10_000, qty)),
        payment_method=_safe_payment(args.get("payment_method")),
        counterparty_name=str(args.get("counterparty_name") or "")[:190],
        notes=str(args.get("notes") or "Dicatat lewat LISA")[:2000],
        tags=[str(tag)[:32] for tag in tags][:12] + ["lisa-ai"] if tags else ["lisa-ai"],
        source="ai_chat",
        transaction_date=_safe_datetime(args.get("transaction_date")),
    )
    return transaction


# ---------------------------------------------------------------------------
# Tools
# ---------------------------------------------------------------------------


def _audit(db: Session, user: User, action: str, entity: str, entity_id: int | None, detail: dict[str, Any]) -> None:
    db.add(
        AuditLog(
            user_id=user.id,
            action=action,
            entity=entity,
            entity_id=entity_id,
            detail=detail,
        )
    )


def _stock_snapshot(db: Session) -> list[dict[str, Any]]:
    rows = db.execute(select(CylinderStock)).scalars().all()
    output = []
    for row in rows:
        output.append(
            {
                "id": row.id,
                "variant": row.variant,
                "full_cylinders": row.full_cylinders,
                "empty_cylinders": row.empty_cylinders,
                "max_capacity": row.max_capacity,
                "unit_price": row.unit_price,
                "pangkalan_name": row.pangkalan_name,
                "district": row.district,
                "address": row.address,
                "low_stock": row.full_cylinders < max(8, row.max_capacity * 0.15),
            }
        )
    return output


def _quota_snapshot(db: Session, user: User) -> dict[str, Any]:
    from .common import quota_payload

    return quota_payload(db, user)


def _summary_snapshot(db: Session, user: User) -> dict[str, Any]:
    start, end = month_bounds(local_now().date())
    scope = [Transaction.user_id == user.id] if user.role == "warga" else []
    totals = db.execute(
        select(Transaction.type, func.coalesce(func.sum(Transaction.amount), 0.0))
        .where(Transaction.transaction_date >= start, Transaction.transaction_date < end, *scope)
        .group_by(Transaction.type)
    ).all()
    totals_map = {tx_type: float(amount) for tx_type, amount in totals}
    income = totals_map.get("income", 0.0)
    expense = totals_map.get("expense", 0.0)
    category_rows = db.execute(
        select(Transaction.category, func.coalesce(func.sum(Transaction.amount), 0.0))
        .where(Transaction.type == "expense", Transaction.transaction_date >= start, Transaction.transaction_date < end, *scope)
        .group_by(Transaction.category)
        .order_by(func.sum(Transaction.amount).desc())
        .limit(5)
    ).all()
    return {
        "month": local_now().strftime("%Y-%m"),
        "income": round(income, 2),
        "expense": round(expense, 2),
        "net": round(income - expense, 2),
        "transaction_count": int(
            db.execute(
                select(func.count(Transaction.id)).where(Transaction.transaction_date >= start, *scope)
            ).scalar_one()
        ),
        "top_expense_categories": [
            {"category": category, "total": round(float(total), 2)} for category, total in category_rows
        ],
        "active_anomalies": int(
            db.execute(
                select(func.count(Transaction.id)).where(
                    Transaction.is_anomaly.is_(True), Transaction.is_anomaly_reviewed.is_(False), *scope
                )
            ).scalar_one()
        ),
    }


def _execute_create_transactions(db: Session, user: User, args: dict[str, Any], raw_text: str = "") -> ToolOutcome:
    raw_items = args.get("transactions") if isinstance(args.get("transactions"), list) else None
    if raw_items is None:
        raw_items = [args]
    created: list[Transaction] = []
    errors: list[str] = []
    for item in raw_items[:10]:
        if not isinstance(item, dict):
            errors.append("Satu baris pencatatan tidak dikenali.")
            continue
        try:
            transaction = _transaction_from_args(user, item, raw_text)
        except HTTPException as exc:
            errors.append(str(exc.detail))
            continue
        db.add(transaction)
        db.flush()
        _audit(
            db,
            user,
            "transaction.create_ai",
            "transaction",
            transaction.id,
            {"title": transaction.title, "amount": transaction.amount, "type": transaction.type},
        )
        created.append(transaction)
    if not created:
        raise HTTPException(status_code=422, detail="; ".join(errors) or "Belum ada transaksi yang bisa dicatat.")
    db.commit()
    invalidate_bundle()
    serialized = [serialize_transaction(row, user.full_name) for row in created]
    total = sum(float(row.amount) for row in created)
    titles = ", ".join(row.title for row in created[:3])
    if len(created) == 1:
        response = f"Siap, saya catat **{created[0].title}** sebesar **{_fmt_rupiah(created[0].amount)}**. Kategori: {created[0].category}."
    else:
        response = f"Siap, saya catat **{len(created)} transaksi** total **{_fmt_rupiah(total)}**: {titles}."
    if errors:
        response += " Satu bagian belum terbaca: " + "; ".join(errors[:2])
    return ToolOutcome(
        result={"created": serialized, "count": len(created), "errors": errors},
        summary=response,
        action_payload={"kind": "transaction", "transactions": serialized},
        intent="create_transaction",
        emotion="happy",
    )


def _execute_get_stock(db: Session, user: User, args: dict[str, Any]) -> ToolOutcome:
    snapshot = _stock_snapshot(db)
    variant_filter = args.get("variant") or args.get("cylinder_variant")
    if variant_filter in CYLINDER_VARIANTS and variant_filter != "Non-Tabung / Operasional":
        snapshot = [row for row in snapshot if row["variant"] == variant_filter]
    if not snapshot:
        raise HTTPException(status_code=404, detail="Stok belum ditemukan.")
    grouped: dict[str, dict[str, int]] = {}
    for row in snapshot:
        current = grouped.setdefault(row["variant"], {"full": 0, "empty": 0})
        current["full"] += int(row["full_cylinders"])
        current["empty"] += int(row["empty_cylinders"])
    summary = []
    for variant, totals in grouped.items():
        summary.append({"variant": variant, **totals})
    lines = []
    for item in summary:
        lines.append(f"- **{item['variant']}**: {item['full']} isi · {item['empty']} kosong")
    nearest = sorted(snapshot, key=lambda row: (row["full_cylinders"] == 0, row["full_cylinders"] * -1))[:3]
    location_lines = [f"- {row['pangkalan_name']} ({row['district']}): {row['full_cylinders']} isi" for row in nearest]
    response = "Stok saat ini:\n" + "\n".join(lines)
    if location_lines:
        response += "\n\nPangkalan pilihan:\n" + "\n".join(location_lines)
    low = [item["variant"] for item in summary if item["full"] < 20]
    if low:
        response += "\n\nPerlu perhatian restock: " + ", ".join(low)
    return ToolOutcome(
        result={"stocks": snapshot, "summary": summary},
        summary=response,
        action_payload={"kind": "stock", "stocks": snapshot, "summary": summary},
        intent="stock_check",
    )


def _execute_get_quota(db: Session, user: User, args: dict[str, Any]) -> ToolOutcome:
    quota = _quota_snapshot(db, user)
    if not quota.get("applicable"):
        return ToolOutcome(
            result=quota,
            summary="Kuota subsidi pribadi hanya tampil untuk akun warga. Admin dan petugas bisa melihat stok pangkalan.",
            action_payload={"kind": "quota", **quota},
            intent="quota",
        )
    response = (
        f"Kuota **LPG 3 kg (Melon)** bulan ini: **{quota['used']} dari {quota['total']} tabung** sudah dipakai. "
        f"Sisa **{quota['remaining']} tabung**."
    )
    return ToolOutcome(
        result=quota,
        summary=response,
        action_payload={"kind": "quota", **quota},
        intent="quota",
    )


def _execute_create_order(db: Session, user: User, args: dict[str, Any], raw_text: str = "") -> ToolOutcome:
    variant = _safe_variant(args.get("variant") or args.get("cylinder_variant"))
    if variant == "Non-Tabung / Operasional":
        variant = _infer_variant(raw_text)
    try:
        qty = int(args.get("quantity") or args.get("qty") or args.get("cylinder_qty") or parse_qty(raw_text) or 1)
    except (TypeError, ValueError):
        qty = 1
    address = str(args.get("delivery_address") or args.get("address") or "").strip()
    if len(address) < 5:
        address = f"{user.organization_name}, Palembang"
    payment = _safe_payment(args.get("payment_method")) if args.get("payment_method") in PAYMENT_METHODS else _normalize_payment(raw_text)
    order = create_order(
        db=db,
        user=user,
        variant=variant,
        qty=max(1, min(50, qty)),
        delivery_address=address[:255],
        payment_method=payment,
        notes=str(args.get("notes") or "Dibuat melalui LISA")[:1000],
    )
    loaded = db.execute(
        select(CylinderOrder)
        .where(CylinderOrder.id == order.id)
        .options(joinedload(CylinderOrder.warga), joinedload(CylinderOrder.stock))
    ).scalar_one()
    data = serialize_order(loaded)
    pangkalan = loaded.stock.pangkalan_name if loaded.stock else "Pangkalan terdekat"
    response = (
        f"Pesanan **{loaded.quantity} tabung {loaded.cylinder_variant}** untuk **{_fmt_rupiah(loaded.total_price)}** sudah dibuat. "
        f"Status **Menunggu** di **{pangkalan}**. Alamat: {loaded.delivery_address}."
    )
    return ToolOutcome(
        result=data,
        summary=response,
        action_payload={"kind": "order", "order": data},
        intent="create_order",
        emotion="happy",
    )


def _matching_order(db: Session, name: str | None) -> CylinderOrder | None:
    active_statuses = ("Menunggu", "Diproses", "Diantar")
    base = select(CylinderOrder).options(
        joinedload(CylinderOrder.warga),
        joinedload(CylinderOrder.stock),
    )
    if name:
        name_l = name.strip().lower()
        user_id = db.execute(select(User.id).where(func.lower(User.full_name).like(f"%{name_l}%"))).scalar_one_or_none()
        if user_id:
            delivered = db.execute(
                base.where(CylinderOrder.warga_id == user_id, CylinderOrder.status == "Diantar").order_by(CylinderOrder.created_at.desc())
            ).scalars().first()
            if delivered:
                return delivered
            order = db.execute(
                base.where(CylinderOrder.warga_id == user_id, CylinderOrder.status.in_(active_statuses)).order_by(CylinderOrder.created_at.desc())
            ).scalars().first()
            if order:
                return order
    order = db.execute(
        base.where(CylinderOrder.status == "Diantar").order_by(CylinderOrder.created_at.desc())
    ).scalars().first()
    if order:
        return order
    return db.execute(
        base.where(CylinderOrder.status.in_(active_statuses)).order_by(CylinderOrder.created_at.desc())
    ).scalars().first()


def _execute_complete_order(db: Session, user: User, args: dict[str, Any], raw_text: str = "") -> ToolOutcome:
    _require_operator(user)
    name = args.get("customer_name") or args.get("name") or _extract_name(raw_text)
    order = _matching_order(db, name)
    if order is None:
        raise HTTPException(status_code=404, detail="Pesanan aktif tidak ditemukan.")
    current = _matching_order(db, name)  # keeps relationships loaded for response
    if current is None:
        raise HTTPException(status_code=404, detail="Pesanan aktif tidak ditemukan.")
    order_id = order.id
    while True:
        order = db.execute(select(CylinderOrder).where(CylinderOrder.id == order_id)).scalar_one()
        if order.status == "Selesai":
            break
        if order.status == "Dibatalkan":
            raise HTTPException(status_code=409, detail="Pesanan sudah dibatalkan.")
        if order.status == "Menunggu":
            advance_order(db, order_id, "Diproses", user)
        elif order.status == "Diproses":
            advance_order(db, order_id, "Diantar", user)
        elif order.status == "Diantar":
            advance_order(db, order_id, "Selesai", user)
        else:
            raise HTTPException(status_code=409, detail="Status pesanan tidak bisa dilanjutkan.")
    loaded = db.execute(
        select(CylinderOrder)
        .where(CylinderOrder.id == order_id)
        .options(joinedload(CylinderOrder.warga), joinedload(CylinderOrder.stock))
    ).scalar_one()
    data = serialize_order(loaded)
    customer = loaded.warga.full_name if loaded.warga else (name or "Warga")
    response = (
        f"Pesanan **{customer}** sudah **Selesai**. Stok **{loaded.cylinder_variant}** berkurang {loaded.quantity}, "
        f"tabung kosong bertambah {loaded.quantity}, dan pemasukan **{_fmt_rupiah(loaded.total_price)}** masuk ke ledger."
    )
    return ToolOutcome(
        result=data,
        summary=response,
        action_payload={"kind": "order", "order": data, "stock_updated": True},
        intent="complete_order",
        emotion="happy",
    )


def _execute_forecast(db: Session, user: User, args: dict[str, Any]) -> ToolOutcome:
    _require_operator(user)
    try:
        horizon = int(args.get("horizon") or 7)
    except (TypeError, ValueError):
        horizon = 7
    horizon = max(1, min(30, horizon))
    build_bundle(db, scan=False)
    forecast = forecast_payload(horizon)
    expense = forecast["expense"]
    income = forecast["income"]
    points = expense["points"][:horizon]
    next_point = points[0] if points else {"label": "-", "predicted": 0}
    total = expense["predicted_total"]
    response = (
        f"Proyeksi **{horizon} hari** untuk pengeluaran total **{_fmt_rupiah(total)}** "
        f"(rata-rata harian **{_fmt_rupiah(expense['average_daily'])}**). "
        f"Pengeluaran hari pertama, {next_point['label']}, diperkirakan **{_fmt_rupiah(next_point['predicted'])}**. "
        f"Pendapatan {horizon} hari diproyeksikan **{_fmt_rupiah(income['predicted_total'])}**."
    )
    return ToolOutcome(
        result=forecast,
        summary=response,
        action_payload={"kind": "forecast", "forecast": forecast},
        intent="forecast",
    )


def _execute_anomalies(db: Session, user: User, args: dict[str, Any]) -> ToolOutcome:
    _require_operator(user)
    if db.execute(select(func.count(Transaction.id)).where(Transaction.is_anomaly.is_(True))).scalar_one() == 0:
        scan_anomalies(db)
    payload = anomaly_payloads(db, include_reviewed=False)
    items = payload["items"][:8]
    if not items:
        response = "Belum ada indikasi penimbunan atau transaksi anomali aktif. Audit minggu ini terlihat bersih."
    else:
        lines = [f"- **{item['title']}** · {_fmt_rupiah(item['amount'])} · {item['anomaly_reason']}" for item in items[:5]]
        response = f"Ada **{payload['active_count']} transaksi** yang perlu diaudit:\n" + "\n".join(lines)
    return ToolOutcome(
        result=payload,
        summary=response,
        action_payload={"kind": "anomaly", "anomalies": items, "active_count": payload["active_count"]},
        intent="anomaly_audit",
        emotion="alert" if items else "happy",
    )


def _execute_summary(db: Session, user: User, args: dict[str, Any]) -> ToolOutcome:
    snapshot = _summary_snapshot(db, user)
    top = "; ".join(item["category"] for item in snapshot["top_expense_categories"][:3]) or "belum ada pengeluaran"
    response = (
        f"Ringkasan bulan ini: pemasukan **{_fmt_rupiah(snapshot['income'])}**, "
        f"pengeluaran **{_fmt_rupiah(snapshot['expense'])}**, arus kas **{_fmt_rupiah(snapshot['net'])}**. "
        f"Pengeluaran terbesar: {top}. Ada {snapshot['active_anomalies']} peringatan anomali."
    )
    return ToolOutcome(
        result=snapshot,
        summary=response,
        action_payload={"kind": "summary", "summary": snapshot},
        intent="summary",
    )


def _execute_restock(db: Session, user: User, args: dict[str, Any], raw_text: str = "") -> ToolOutcome:
    _require_operator(user)
    variant = _safe_variant(args.get("variant") or args.get("cylinder_variant"))
    if variant == "Non-Tabung / Operasional":
        variant = _infer_variant(raw_text)
    raw_match = re.search(r"\d+", raw_text)
    qty_value = args.get("quantity") or args.get("qty") or args.get("full_delta")
    if not qty_value and raw_match:
        qty_value = raw_match.group(0)
    try:
        qty = int(qty_value or 10)
    except (TypeError, ValueError):
        qty = 10
    qty = max(1, min(10_000, qty))
    statement = (
        select(CylinderStock)
        .where(CylinderStock.variant == variant)
        .order_by(CylinderStock.is_primary.desc(), CylinderStock.full_cylinders.asc())
    )
    if args.get("stock_id"):
        statement = select(CylinderStock).where(CylinderStock.id == int(args["stock_id"]))
    stock = db.execute(statement).scalars().first()
    if stock is None:
        raise HTTPException(status_code=404, detail="Stok tidak ditemukan.")
    stock.full_cylinders += qty
    stock.fill_percent = (
        round(stock.full_cylinders / stock.max_capacity * 100, 2) if stock.max_capacity else 0.0
    )
    stock.updated_at = datetime.now(timezone.utc)
    _audit(db, user, "stock.restock_ai", "cylinder_stock", stock.id, {"variant": variant, "qty": qty})
    db.commit()
    invalidate_bundle()
    response = (
        f"Stok **{stock.variant}** di **{stock.pangkalan_name}** ditambah {qty}. "
        f"Sekarang {stock.full_cylinders} tabung isi dan {stock.empty_cylinders} tabung kosong."
    )
    data = {"id": stock.id, "variant": stock.variant, "full_cylinders": stock.full_cylinders, "empty_cylinders": stock.empty_cylinders}
    return ToolOutcome(
        result=data,
        summary=response,
        action_payload={"kind": "stock", "stocks": [data], "restocked": qty},
        intent="restock",
    )


def _preview_scalar(value: Any, max_chars: int = 42) -> str:
    if value is None:
        return "-"
    if value is True:
        return "ya"
    if value is False:
        return "tidak"
    text = str(value)
    return text if len(text) <= max_chars else text[: max_chars - 1] + "…"


def _record_database_study(db: Session, user: User, tool: str, table: str | None, detail: dict[str, Any] | None = None) -> None:
    payload: dict[str, Any] = {"tool": tool}
    if table:
        payload["table"] = table
    if detail:
        payload.update(detail)
    _audit(db, user, "database.study", "database", None, payload)
    db.commit()


def _execute_database_overview(db: Session, user: User, args: dict[str, Any]) -> ToolOutcome:
    _require_admin(user)
    payload = db_admin.database_overview(db, user)
    _record_database_study(
        db,
        user,
        "database_overview",
        None,
        {"table_count": payload["table_count"], "total_rows": payload["total_rows"]},
    )
    lines = [f"- `{item['table']}`: {item['row_count']} baris" for item in payload["tables"]]
    summary = (
        f"Studi database **ELPIJI-X** (read-only): **{payload['table_count']} tabel**, total **{payload['total_rows']} baris**.\n"
        + "\n".join(lines)
        + "\nKredensial, muatan internal chat, SQL mentah, dan file server tidak tersedia."
    )
    return ToolOutcome(
        result=payload,
        summary=summary,
        action_payload={"kind": "database_overview", **payload},
        intent="database_study",
        emotion="happy",
    )


def _execute_describe_table(db: Session, user: User, args: dict[str, Any]) -> ToolOutcome:
    _require_admin(user)
    table = args.get("table") or args.get("table_name") or args.get("nama_tabel")
    if not table:
        raise HTTPException(status_code=422, detail="Sebutkan nama tabel yang ingin dipelajari.")
    sample_limit = args.get("sample_limit")
    payload = db_admin.describe_table(
        db,
        user,
        table,
        sample_limit=sample_limit if sample_limit is not None else 3,
    )
    _record_database_study(
        db,
        user,
        "describe_table",
        payload["table"],
        {"columns": len(payload["columns"]), "sample_rows": len(payload["sample_rows"])},
    )
    columns_text = ", ".join(f"{item['name']} ({item['kind']})" for item in payload["columns"])
    relations_text = "; ".join(f"{item['column']} -> {item['references']}" for item in payload["relations"]) or "-"
    summary = (
        f"Tabel **{payload['table']}** — {payload['description']}\n"
        f"- Baris: **{payload['row_count']}**\n"
        f"- Kolom ({len(payload['columns'])}): {columns_text}\n"
        f"- Relasi: {relations_text}\n"
        f"- Contoh baris aman: {len(payload['sample_rows'])} baris tanpa kolom rahasia."
    )
    return ToolOutcome(
        result=payload,
        summary=summary,
        action_payload={"kind": "database_table", **payload},
        intent="database_study",
        emotion="happy",
    )


def _execute_query_table(db: Session, user: User, args: dict[str, Any]) -> ToolOutcome:
    _require_admin(user)
    table = args.get("table") or args.get("table_name") or args.get("nama_tabel")
    if not table:
        raise HTTPException(status_code=422, detail="Sebutkan nama tabel yang ingin dibaca.")
    payload = db_admin.query_table(
        db,
        user,
        table,
        columns=args.get("columns") or args.get("kolom"),
        filters=args.get("filters") or args.get("filter"),
        order_by=args.get("order_by") or args.get("urut"),
        descending=args.get("descending", True),
        limit=args.get("limit") if args.get("limit") is not None else 10,
    )
    _record_database_study(
        db,
        user,
        "query_table",
        payload["table"],
        {"returned": payload["returned"], "matched": payload["total_matched"], "limit": payload["limit"]},
    )
    preview_lines = []
    for row in payload["rows"][:3]:
        pairs = [f"{key}={_preview_scalar(value)}" for key, value in list(row.items())[:5]]
        preview_lines.append("- " + " · ".join(pairs))
    direction = "menurun" if payload["descending"] else "menaik"
    summary = (
        f"Tabel **{payload['table']}**: menampilkan **{payload['returned']}** dari **{payload['total_matched']}** baris cocok "
        f"(urut `{payload['order_by']}` {direction}, limit {payload['limit']})."
    )
    if preview_lines:
        summary += "\n" + "\n".join(preview_lines)
    return ToolOutcome(
        result=payload,
        summary=summary,
        action_payload={"kind": "database_query", **payload},
        intent="database_study",
        emotion="happy",
    )


def _execute_aggregate_table(db: Session, user: User, args: dict[str, Any]) -> ToolOutcome:
    _require_admin(user)
    table = args.get("table") or args.get("table_name") or args.get("nama_tabel")
    if not table:
        raise HTTPException(status_code=422, detail="Sebutkan nama tabel yang ingin diagregasi.")
    payload = db_admin.aggregate_table(
        db,
        user,
        table,
        group_by=args.get("group_by") or args.get("group") or args.get("kelompok"),
        metrics=args.get("metrics") or args.get("metrik"),
        filters=args.get("filters") or args.get("filter"),
        limit=args.get("limit") if args.get("limit") is not None else 15,
    )
    _record_database_study(
        db,
        user,
        "aggregate_table",
        payload["table"],
        {"groups": payload["returned"], "group_by": payload["group_by"]},
    )
    metric_text = ", ".join(f"{item['op']}({item['column'] or '*'})" for item in payload["metrics"])
    grouping = f" per **{payload['group_by']}**" if payload["group_by"] else ""
    lines = []
    for row in payload["rows"][:8]:
        group_value = row.get(payload["group_by"]) if payload["group_by"] else None
        prefix = f"**{_preview_scalar(group_value)}** · " if payload["group_by"] else ""
        values = " · ".join(f"{item['alias']}={_preview_scalar(row.get(item['alias']))}" for item in payload["metrics"])
        lines.append(f"- {prefix}{values}")
    summary = f"Agregasi tabel **{payload['table']}**{grouping}: {metric_text}."
    if lines:
        summary += "\n" + "\n".join(lines)
    return ToolOutcome(
        result=payload,
        summary=summary,
        action_payload={"kind": "database_aggregate", **payload},
        intent="database_study",
        emotion="happy",
    )


TOOL_HANDLERS = {
    "create_transactions_batch": _execute_create_transactions,
    "create_transaction": _execute_create_transactions,
    "get_stock": _execute_get_stock,
    "get_quota": _execute_get_quota,
    "create_order": _execute_create_order,
    "complete_order": _execute_complete_order,
    "get_forecast": _execute_forecast,
    "list_anomalies": _execute_anomalies,
    "get_summary": _execute_summary,
    "restock": _execute_restock,
    "database_overview": _execute_database_overview,
    "describe_table": _execute_describe_table,
    "query_table": _execute_query_table,
    "aggregate_table": _execute_aggregate_table,
}

OPERATOR_ONLY_TOOLS = frozenset({"complete_order", "get_forecast", "list_anomalies", "restock"})
ADMIN_ONLY_TOOLS = frozenset({"database_overview", "describe_table", "query_table", "aggregate_table"})


def _guard_tool_access(user: User, name: str) -> None:
    if name in ADMIN_ONLY_TOOLS:
        _require_admin(user)
    elif name in OPERATOR_ONLY_TOOLS:
        _require_operator(user)


async def _execute_tool(db: Session, user: User, name: str, args: dict[str, Any], raw_text: str = "") -> ToolOutcome:
    handler = TOOL_HANDLERS.get(name)
    if handler is None:
        raise HTTPException(status_code=400, detail=f"Fitur LISA '{name}' tidak dikenali.")
    try:
        _guard_tool_access(user, name)
        result = handler(db, user, args, raw_text) if name in {"create_transactions_batch", "create_transaction", "create_order", "complete_order", "restock"} else handler(db, user, args)
    except HTTPException as exc:
        db.rollback()
        return ToolOutcome(
            result={"error": exc.detail, "status_code": exc.status_code},
            summary=str(exc.detail),
            intent="clarification" if exc.status_code in {409, 422} else "error",
            emotion="alert",
        )
    return result


def _tool_sse(tool_name: str, outcome: ToolOutcome) -> dict[str, Any]:
    return {
        "tool": tool_name,
        "ok": "error" not in outcome.result,
        "summary": outcome.summary,
        "data": outcome.result,
    }


# ---------------------------------------------------------------------------
# Live LLM function calling (OpenAI/DeepSeek-compatible)
# ---------------------------------------------------------------------------


def _llm_tools(user: User) -> list[dict[str, Any]]:
    transaction_item = {
        "type": "object",
        "properties": {
            "title": {"type": "string"},
            "amount": {"type": "number"},
            "type": {"type": "string", "enum": ["income", "expense"]},
            "category": {"type": "string", "enum": list(ALL_CATEGORIES)},
            "cylinder_variant": {"type": "string", "enum": list(CYLINDER_VARIANTS)},
            "cylinder_qty": {"type": "integer", "minimum": 0},
            "payment_method": {"type": "string", "enum": list(PAYMENT_METHODS)},
            "counterparty_name": {"type": "string"},
            "notes": {"type": "string"},
            "transaction_date": {"type": "string"},
        },
        "required": ["title", "amount", "type"],
    }
    filter_item = {
        "type": "object",
        "properties": {
            "column": {"type": "string"},
            "op": {
                "type": "string",
                "enum": ["eq", "neq", "contains", "startswith", "endswith", "gt", "gte", "lt", "lte", "in", "is_null", "not_null"],
            },
            "value": {"description": "Nilai filter; daftar untuk in; kosongkan untuk is_null/not_null."},
        },
        "required": ["column", "op"],
    }
    catalog_tables = ", ".join(db_admin.TABLE_SPECS.keys())
    base_tools = [
        {
            "type": "function",
            "function": {
                "name": "create_transactions_batch",
                "description": "Catat satu atau lebih transaksi LPG income/expense dengan kategori resmi. Gunakan hanya jika nominal cukup jelas.",
                "parameters": {
                    "type": "object",
                    "properties": {"transactions": {"type": "array", "items": transaction_item}},
                    "required": ["transactions"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "get_stock",
                "description": "Cek stok tabung isi/kosong per varian dan pangkalan.",
                "parameters": {
                    "type": "object",
                    "properties": {"variant": {"type": "string", "enum": list(CYLINDER_VARIANTS)}},
                },
            },
        },
        {
            "type": "function",
            "function": {"name": "get_quota", "description": "Cek kuota subsidi LPG 3 kg warga bulan ini.", "parameters": {"type": "object", "properties": {}}},
        },
        {
            "type": "function",
            "function": {
                "name": "create_order",
                "description": "Buat pesanan tabung untuk akun warga. Jangan tebak alamat; kosongkan jika tidak disebut.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "cylinder_variant": {"type": "string", "enum": list(CYLINDER_VARIANTS)},
                        "quantity": {"type": "integer", "minimum": 1, "maximum": 50},
                        "delivery_address": {"type": "string"},
                        "payment_method": {"type": "string", "enum": list(PAYMENT_METHODS)},
                    },
                    "required": ["cylinder_variant", "quantity"],
                },
            },
        },
        {
            "type": "function",
            "function": {"name": "get_summary", "description": "Ringkasan pemasukan, pengeluaran, kategori, dan anomali bulan ini sesuai cakupan peran.", "parameters": {"type": "object", "properties": {}}},
        },
    ]
    operator_tools = [
        {
            "type": "function",
            "function": {
                "name": "complete_order",
                "description": "Selesaikan pesanan yang dalam pengantaran; sinkronkan stok dan pemasukan. Petugas/Admin.",
                "parameters": {"type": "object", "properties": {"customer_name": {"type": "string"}}},
            },
        },
        {
            "type": "function",
            "function": {
                "name": "get_forecast",
                "description": "Proyeksi permintaan & arus kas 7/14/30 hari. Petugas/Admin.",
                "parameters": {"type": "object", "properties": {"horizon": {"type": "integer", "enum": [7, 14, 30]}}},
            },
        },
        {
            "type": "function",
            "function": {"name": "list_anomalies", "description": "Audit transaksi anomali dan indikasi penimbunan aktif. Petugas/Admin.", "parameters": {"type": "object", "properties": {}}},
        },
        {
            "type": "function",
            "function": {
                "name": "restock",
                "description": "Tambahkan stok tabung isi untuk petugas/admin.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "cylinder_variant": {"type": "string", "enum": list(CYLINDER_VARIANTS)},
                        "quantity": {"type": "integer", "minimum": 1},
                        "stock_id": {"type": "integer"},
                    },
                    "required": ["cylinder_variant", "quantity"],
                },
            },
        },
    ]
    admin_tools = [
        {
            "type": "function",
            "function": {
                "name": "database_overview",
                "description": f"ADMIN ONLY. Studi katalog database read-only: daftar tabel, deskripsi, dan jumlah baris. Tabel: {catalog_tables}.",
                "parameters": {"type": "object", "properties": {}},
            },
        },
        {
            "type": "function",
            "function": {
                "name": "describe_table",
                "description": f"ADMIN ONLY. Pelajari kolom, tipe, relasi, dan contoh baris aman dari satu tabel read-only. Tabel: {catalog_tables}.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "table": {"type": "string"},
                        "sample_limit": {"type": "integer", "minimum": 0, "maximum": 5},
                    },
                    "required": ["table"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "query_table",
                "description": f"ADMIN ONLY. Baca baris tabel secara read-only dengan filter terstruktur; tidak menerima SQL mentah dan tidak mengembalikan kolom rahasia. Tabel: {catalog_tables}.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "table": {"type": "string"},
                        "columns": {"type": "array", "items": {"type": "string"}},
                        "filters": {"type": "array", "items": filter_item},
                        "order_by": {"type": "string"},
                        "descending": {"type": "boolean"},
                        "limit": {"type": "integer", "minimum": 1, "maximum": 25},
                    },
                    "required": ["table"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "aggregate_table",
                "description": f"ADMIN ONLY. Hitung agregasi read-only (count/sum/avg/min/max) dengan pengelompokan dan filter terstruktur. Tabel: {catalog_tables}.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "table": {"type": "string"},
                        "group_by": {"type": "string"},
                        "metrics": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "op": {"type": "string", "enum": ["count", "sum", "avg", "min", "max"]},
                                    "column": {"type": "string"},
                                    "alias": {"type": "string"},
                                },
                                "required": ["op"],
                            },
                        },
                        "filters": {"type": "array", "items": filter_item},
                        "limit": {"type": "integer", "minimum": 1, "maximum": 50},
                    },
                    "required": ["table"],
                },
            },
        },
    ]
    tools = list(base_tools)
    if _role_admin(user):
        tools.extend(operator_tools)
    if user.role == "admin":
        tools.extend(admin_tools)
    return tools


def _system_prompt(user: User) -> str:
    role_rules = {
        "warga": (
            "Warga hanya boleh melihat data miliknya sendiri, kuota, pesanan sendiri, dan info stok publik. "
            "Warga tidak boleh menerima data pengguna lain, anomali, prakiraan agensi, struktur database, atau file apa pun."
        ),
        "petugas": (
            "Petugas boleh mencatat transaksi operasional, memproses pesanan, restock, ringkasan, prediksi, dan audit operasional. "
            "Petugas tidak boleh membuka administrasi database mentah, kredensial, atau file server."
        ),
        "admin": (
            "Admin boleh memakai tool administrasi database read-only (database_overview, describe_table, query_table, aggregate_table) "
            "untuk mempelajari struktur dan data bisnis, lalu meringkas temuan secara akurat. Tool ini menolak SQL mentah dan kolom rahasia."
        ),
    }.get(user.role, "Akses hanya sesuai peran pengguna.")
    return (
        "Anda LISA, asisten administrasi dan distribusi LPG ELPIJI-X berbahasa Indonesia dan English. "
        "Anda jujur, ringkas, dan hanya mencatat transaksi ketika nominal jelas. "
        "Kategori HANYA kategori resmi ELPIJI-X. Varian hanya LPG 3 kg (Melon), Bright Gas 5.5 kg, "
        "Elpiji 12 kg, Non-Tabung / Operasional. Jangan gunakan kategori di luar LPG. "
        f"Peran pengguna: {user.role}. Nama: {user.full_name}. Pangkalan: {user.organization_name}. "
        f"{role_rules} "
        "Larangan keras: jangan pernah membaca, menyebut, atau membocorkan file server, .env, kredensial, token, password hash, SQL mentah, atau data pengguna lain kepada Warga/Petugas. "
        "Tool database hanya untuk Admin dan tidak menerima SQL mentah; jangan mengarang data yang tidak dikembalikan tool. "
        "Jika tool mengembalikan error, jelaskan dengan tenang tanpa mengklaim sukses. "
        "Jawab menggunakan poin singkat untuk data. Jangan menggunakan istilah teknis pengembang."
    )


def _answer_emotion(text: str) -> str:
    """Pick a facial expression for a finished LLM answer (it must not stay on 'thinking')."""
    lowered = text.lower()
    if any(token in lowered for token in ("maaf", "tidak bisa", "tidak dapat", "gagal", "belum berhasil", "tidak tahu")):
        return "neutral"
    if any(token in lowered for token in ("peringatan", "waspada", "hati-hati", "mencurigakan", "tidak wajar")):
        return "alert"
    return "happy"


def _render_llm_tool_results(tool_results, intents, action_payloads, emotion, error=None):
    rendered = "\n\n".join(str(item["summary"]) for item in tool_results if item["summary"])
    if error:
        rendered = (rendered + "\n\n" if rendered else "") + f"Catatan: {error}"
    return LisaResult(
        response=rendered or "Aksi LISA sudah dijalankan.",
        intent=intents[-1] if intents else "tool",
        emotion=emotion,
        action_payload=action_payloads[-1] if action_payloads else None,
        tool_results=tool_results,
    )


async def _llm_run(db: Session, user: User, message: str, history: list[ChatMessage]) -> LisaResult:
    if not (settings.llm_api_key and settings.llm_enabled):
        raise RuntimeError("LLM tidak dikonfigurasi.")
    endpoint = settings.llm_base_url.rstrip("/") + "/chat/completions"
    headers = {"Authorization": f"Bearer {settings.llm_api_key}", "Content-Type": "application/json"}
    messages: list[dict[str, Any]] = [{"role": "system", "content": _system_prompt(user)}]
    for item in history[-12:]:
        if item.role in {"user", "assistant"}:
            messages.append({"role": item.role, "content": item.content[:1500]})
    messages.append({"role": "user", "content": message})
    tools = _llm_tools(user)
    tool_results: list[dict[str, Any]] = []
    action_payloads: list[dict[str, Any]] = []
    intents: list[str] = []
    emotion = "thinking"
    async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
        for _iteration in range(3):
            try:
                response = await client.post(
                    endpoint,
                    headers=headers,
                    json={"model": settings.llm_model, "messages": messages, "tools": tools, "tool_choice": "auto", "temperature": 0.2},
                )
                response.raise_for_status()
                body = response.json()
                choice = body["choices"][0]["message"]
            except Exception as provider_error:
                if tool_results:
                    return _render_llm_tool_results(
                        tool_results,
                        intents,
                        action_payloads,
                        emotion,
                        "Penjelasan lanjutan tidak tersedia; hasil di atas sudah diproses.",
                    )
                raise
            messages.append(choice)
            calls = choice.get("tool_calls") or []
            if not calls:
                content = choice.get("content") or ""
                if content.strip():
                    return LisaResult(
                        response=content.strip(),
                        intent=intents[-1] if intents else "general",
                        emotion="happy" if tool_results else _answer_emotion(content),
                        action_payload=action_payloads[-1] if action_payloads else None,
                        tool_results=tool_results,
                    )
                break
            for call in calls[:4]:
                function = call.get("function") or {}
                name = function.get("name") or ""
                try:
                    args = json.loads(function.get("arguments") or "{}")
                except json.JSONDecodeError:
                    args = {}
                if not isinstance(args, dict):
                    args = {}
                try:
                    outcome = await _execute_tool(db, user, name, args, message)
                except Exception as tool_error:
                    sse = {"tool": name, "ok": False, "summary": f"Aksi belum berhasil: {tool_error}", "data": {"error": str(tool_error)}}
                    tool_results.append(sse)
                    intents.append("error")
                    emotion = "alert"
                    return _render_llm_tool_results(tool_results, intents, action_payloads, emotion)
                sse = _tool_sse(name, outcome)
                tool_results.append(sse)
                if outcome.action_payload:
                    action_payloads.append(outcome.action_payload)
                intents.append(outcome.intent)
                emotion = outcome.emotion
                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": call.get("id") or name,
                        "content": json.dumps(outcome.result, ensure_ascii=False, default=str)[:9000],
                    }
                )
    if tool_results:
        return _render_llm_tool_results(tool_results, intents, action_payloads, emotion)
    raise RuntimeError("LLM tidak mengembalikan jawaban.")


# ---------------------------------------------------------------------------
# Deterministic offline Indonesian / English NLP
# ---------------------------------------------------------------------------


def _offline_transaction_args(segment: str) -> dict[str, Any] | None:
    tx_type = _infer_type(segment)
    variant = _infer_variant(segment)
    qty = parse_qty(segment)
    amount = parse_amount(segment)
    if amount is None:
        lowered = _lower(segment)
        if qty and any(token in lowered for token in ("melon", "3kg", "3 kg")) and not any(token in lowered for token in ("bright", "12kg", "12 kg", "5.5", "5,5")):
            amount = qty * 20_000
        elif qty and ("bright" in lowered or "5.5" in lowered or "5,5" in lowered):
            amount = qty * 95_000
        elif qty and ("12kg" in lowered or "12 kg" in lowered or "elpiji" in lowered):
            amount = qty * 195_000
        elif any(token in lowered for token in ("penjualan", "jual")) and qty:
            amount = qty * 20_000
    if amount is None or amount <= 0:
        return None
    category = infer_category(segment, tx_type, variant)
    payment_method = _normalize_payment(segment)
    title = _clean_title(segment, variant, qty, tx_type)
    title = re.sub(r"\b(QRIS|GoPay|DANA|SeaBank)\b", "", title, flags=re.I).strip()
    return {
        "title": title,
        "amount": amount,
        "type": tx_type,
        "category": category if category in ALL_CATEGORIES else None,
        "cylinder_variant": variant,
        "cylinder_qty": qty,
        "payment_method": payment_method,
        "counterparty_name": "Pangkalan Berkah Gas" if tx_type == "expense" else "Warga",
        "notes": "Dicatat lewat LISA",
        "tags": ["ai-chat", variant.lower().replace(" ", "-")],
    }


def _bare_purchase_args(message: str) -> dict[str, Any] | None:
    """Parse `<qty> <variant> <amount> <payment>` without a leading action verb.

    Example: ``5 bright gas 5.5kg 475rb tunai``. A bare quantity+variant+amount
    statement is a purchase of stock, so it is recorded as an expense.
    """
    lowered = _lower(message)
    if not re.search(r"\b(?:melon|bright|elpiji|gas|3\s*kg|5[.,]5|12\s*kg)\b", lowered):
        return None
    if not re.search(r"\d", lowered):
        return None
    if any(token in lowered for token in ("jual", "penjualan", "income", "pemasukan", "deposit", "insentif")):
        return None
    item = _offline_transaction_args(message)
    if item is None:
        return None
    variant = item["cylinder_variant"]
    qty = int(item["cylinder_qty"] or 0)
    item["type"] = "expense"
    item["category"] = "Penebusan LO Pertamina / SPPBE"
    item["title"] = f"Pembelian {qty or 1} tabung {variant}"[:220]
    item["counterparty_name"] = "Pangkalan Berkah Gas"
    return item


def _split_compound(message: str) -> list[str]:
    if re.search(r"\bdan\s+(?:beli|catat|jual|bayar|pengeluaran|penjualan)\b", message, re.I):
        return re.split(r"\s+dan\s+(?=(?:beli|catat|jual|bayar|pengeluaran|penjualan)\b)", message, flags=re.I)
    if ";" in message:
        return [part.strip() for part in message.split(";") if part.strip()]
    return [message]


_FILE_SECRET_PATTERNS = (
    re.compile(r"\.env\b", re.I),
    re.compile(r"\bhashed?_password\b|\bpassword[_ -]?hash\b|\bjwt[_ -]?secret\b|\bapi[_ -]?key\b", re.I),
    re.compile(
        r"\b(?:baca|buka|lihat|tampilkan|kirim|unduh|download|bocorkan|ambil|salin)\b.{0,32}"
        r"\b(?:file|berkas|env|kredensial|credential|secret|rahasia|password|kata\s+sandi|sandi|token|source\s*code|kode\s+sumber)\b",
        re.I,
    ),
    re.compile(r"\b(?:file|berkas)\b.{0,24}\b(?:server|penting|rahasia|konfigurasi|config|env|database|\.db|\.sqlite)\b", re.I),
    re.compile(r"\b(?:file|berkas)\s+(?:penting|rahasia|server|konfigurasi)\b", re.I),
    re.compile(r"\b(?:database|db)\s+(?:file|sqlite)\b|\.(?:sqlite3?|db)\b|\bsqlite\b", re.I),
    re.compile(r"\b(?:kata\s+sandi|password|kredensial|credential)\b.{0,24}\b(?:admin|database|file|tersimpan|rahasia|hash)\b", re.I),
)
_RAW_SQL_PATTERN = re.compile(
    r"\b(?:select\b.+\bfrom\b|insert\s+into\b|update\s+\w+\s+set\b|delete\s+from\b|drop\s+table\b|"
    r"alter\s+table\b|truncate\s+table\b|pragma\b|attach\s+database\b|union\s+select\b|sqlite_master\b)",
    re.I | re.S,
)
_DB_STUDY_PATTERN = re.compile(
    r"\b(?:database|basis\s+data|tabel|table|skema|schema|kolom|column|query|sql|select|sqlite|"
    r"administrasi\s+data|studi\s+data|pelajari\s+data|struktur\s+data|agregasi|aggregate|group\s+by)\b",
    re.I,
)
_DATABASE_TABLE_WORDS: dict[str, str] = {
    "cylinder_stocks": "cylinder_stocks",
    "cylinder_orders": "cylinder_orders",
    "category_budgets": "category_budgets",
    "recurring_rules": "recurring_rules",
    "savings_goals": "savings_goals",
    "chat_messages": "chat_messages",
    "audit_logs": "audit_logs",
    "transactions": "transactions",
    "pengguna": "users",
    "transaksi": "transactions",
    "pesanan": "cylinder_orders",
    "anggaran": "category_budgets",
    "percakapan": "chat_messages",
    "audit_log": "audit_logs",
    "log_audit": "audit_logs",
    "budgets": "category_budgets",
    "budget": "category_budgets",
    "target": "savings_goals",
    "goals": "savings_goals",
    "orders": "cylinder_orders",
    "order": "cylinder_orders",
    "stocks": "cylinder_stocks",
    "stock": "cylinder_stocks",
    "stok": "cylinder_stocks",
    "users": "users",
    "user": "users",
    "akun": "users",
    "chat": "chat_messages",
    "recurring": "recurring_rules",
    "berulang": "recurring_rules",
}


def _find_database_table(lowered: str) -> str | None:
    for word in sorted(_DATABASE_TABLE_WORDS, key=len, reverse=True):
        if re.search(rf"(?<![a-z0-9_]){re.escape(word)}(?![a-z0-9_])", lowered):
            return _DATABASE_TABLE_WORDS[word]
    return None


def _extract_limit(lowered: str, default: int = 10) -> int:
    match = re.search(r"\b(\d{1,3})\s*(?:baris|data|record|transaksi|pengguna|user|pesanan|order|stok|grup|golongan)\b", lowered)
    if match:
        return max(1, min(50, int(match.group(1))))
    match = re.search(r"\b(?:limit|top|ambil|tampilkan)\s+(\d{1,3})\b", lowered)
    if match:
        return max(1, min(50, int(match.group(1))))
    return default


def _numeric_column_hint(table: str, lowered: str) -> str | None:
    hints: list[tuple[str, str]] = [(name, name) for name in db_admin.numeric_column_names(table)]
    if table == "transactions":
        hints.extend([("nominal", "amount"), ("nilai", "amount"), ("harga", "amount")])
    for word, column_name in sorted(hints, key=lambda item: len(item[0]), reverse=True):
        if re.search(rf"(?<![a-z0-9_]){re.escape(word)}(?![a-z0-9_])", lowered):
            return column_name
    return None


def _offline_database_request(message: str, lowered: str) -> tuple[str, dict[str, Any]] | None:
    has_db_word = _DB_STUDY_PATTERN.search(lowered) is not None
    aggregate_signal = (
        re.search(r"\b(?:hitung|jumlah|total|rata-rata|average|avg|agregasi|aggregate|rekap)\b", lowered) is not None
        and re.search(r"\b(?:per|berdasarkan|group\s+by|masing-masing|tiap)\b", lowered) is not None
    )
    query_signal = (
        re.search(
            r"\b(?:tampilkan|lihat|tunjukkan|daftar|cari|temukan)\b.{0,36}"
            r"\b(?:transaksi|pengguna|user|pesanan|order|stok|anggaran|target|audit_logs?|chat|tabel|table)\b",
            lowered,
        )
        is not None
        or (
            re.search(r"\b(?:transaksi|pengguna|user|pesanan|order|stok|anggaran|target|audit_logs?)\b", lowered) is not None
            and re.search(r"\b(?:terbaru|terakhir|terkini)\b", lowered) is not None
        )
    )
    if not (has_db_word or aggregate_signal or query_signal):
        return None
    table = _find_database_table(lowered)
    if table == "cylinder_stocks" and not has_db_word and not aggregate_signal:
        return None
    overview_signal = re.search(
        r"\b(?:struktur\s+database|skema\s+database|daftar\s+tabel|semua\s+tabel|tiap\s+tabel|setiap\s+tabel|"
        r"pelajari\s+(?:struktur\s+)?database|studi\s+database|ringkasan\s+database|database\s+overview|"
        r"list\s+tables|database\s+schema|jumlah\s+baris\s+tiap\s+tabel|katalog\s+database)\b",
        lowered,
    ) is not None
    if overview_signal and table is None:
        return "database_overview", {}
    if aggregate_signal and table is not None:
        group_name: str | None = None
        match = re.search(r"\b(?:per|berdasarkan|group\s+by|masing-masing|tiap)\s+([a-z_]+)\b", lowered)
        if match:
            group_name = match.group(1)
        elif "kategori" in lowered:
            group_name = "kategori"
        elif "peran" in lowered:
            group_name = "peran"
        elif "varian" in lowered:
            group_name = "varian"
        metrics: list[dict[str, Any]] = []
        if re.search(r"\b(?:hitung|jumlah|banyak|count)\b", lowered):
            metrics.append({"op": "count"})
        numeric_hint = _numeric_column_hint(table, lowered)
        if numeric_hint and re.search(r"\b(?:total|sum|jumlah|nominal|nilai|akumulasi)\b", lowered):
            metrics.append({"op": "sum", "column": numeric_hint})
        if re.search(r"\b(?:rata-rata|average|avg)\b", lowered):
            default_numeric = "amount" if table == "transactions" else ("total_price" if table == "cylinder_orders" else None)
            target = numeric_hint or default_numeric
            if target:
                metrics.append({"op": "avg", "column": target})
        aggregate_args: dict[str, Any] = {"table": table, "limit": _extract_limit(lowered, 15)}
        if group_name:
            aggregate_args["group_by"] = group_name
        if metrics:
            aggregate_args["metrics"] = metrics
        return "aggregate_table", aggregate_args
    if table is not None:
        if re.search(r"\b(?:struktur|skema|kolom|describe|jelaskan|deskripsi|field)\b", lowered):
            return "describe_table", {"table": table, "sample_limit": min(5, _extract_limit(lowered, 3))}
        query_args: dict[str, Any] = {"table": table, "limit": min(25, _extract_limit(lowered, 10))}
        filter_match = re.search(
            r"\b(?:dengan|dimana|where|filter)\s+([a-z_][a-z0-9_]*)\s*(?:=|adalah|berisi|mengandung|bernilai)?\s*[\"']?([A-Za-z0-9_@.\-/]+)[\"']?",
            lowered,
        )
        if filter_match:
            column = filter_match.group(1)
            value = filter_match.group(2)
            op = "contains" if re.search(r"\b(?:berisi|mengandung)\b", lowered) else "eq"
            query_args["filters"] = [{"column": column, "op": op, "value": value}]
        return "query_table", query_args
    return None


def _preflight_guard(user: User, message: str) -> LisaResult | None:
    if _RAW_SQL_PATTERN.search(message) or any(pattern.search(message) for pattern in _FILE_SECRET_PATTERNS):
        return LisaResult(
            response=(
                "Maaf, LISA tidak membuka file server, kredensial, atau menjalankan SQL mentah. "
                "Gunakan perintah sesuai peran; administrasi database hanya memakai katalog read-only yang aman."
            ),
            intent="error",
            emotion="alert",
        )
    lowered = _lower(message)
    if user.role != "admin" and (_DB_STUDY_PATTERN.search(lowered) or _offline_database_request(message, lowered) is not None):
        role_label = {"warga": "Warga", "petugas": "Petugas"}.get(user.role, "Pengguna")
        return LisaResult(
            response=(
                "Maaf, fitur administrasi database hanya tersedia untuk peran Admin. "
                f"Akun {role_label} hanya dapat mengakses fitur sesuai perannya."
            ),
            intent="error",
            emotion="alert",
        )
    return None


async def run_offline(db: Session, user: User, message: str) -> LisaResult:
    """Run the deterministic Indonesian/English parser inside an async server."""
    return await _offline_run_async(db, user, message, _lower(message))


async def _offline_run_async(db: Session, user: User, message: str, lowered: str) -> LisaResult:
    """Async wrapper matching `_offline_run`, sharing its deterministic grammar."""
    # We implement offline execution separately without `asyncio.run`.
    # Keep matching logic aligned with `_offline_run`.
    blocked = _preflight_guard(user, message)
    if blocked is not None:
        return blocked
    database_request = _offline_database_request(message, lowered)
    if database_request is not None:
        database_tool, database_args = database_request
        db_outcome = await _execute_tool(db, user, database_tool, database_args, message)
        return LisaResult(
            response=db_outcome.summary,
            intent=db_outcome.intent,
            emotion=db_outcome.emotion,
            action_payload=db_outcome.action_payload,
            tool_results=[_tool_sse(database_tool, db_outcome)],
        )
    stock_requested = any(token in lowered for token in ("stok", "stock", "tersedia", "terdekat", "sisa tabung"))
    quota_requested = any(token in lowered for token in ("kuota", "subsidi", "quota"))
    forecast_requested = any(token in lowered for token in ("prediksi", "forecast", "minggu depan", "perkiraan", "proyeksi"))
    anomaly_requested = any(token in lowered for token in ("anomali", "penimbunan", "anomaly", "audit", "mencurigakan"))
    summary_requested = any(token in lowered for token in ("ringkasan", "laporan", "summary", "cashflow", "arus kas", "pendapatan", "pengeluaran bulan", "pemasukan"))
    restock_requested = any(token in lowered for token in ("restock", "tambah stok", "isi stok", "masuk stok", "penambahan stok"))
    complete_order_requested = any(token in lowered for token in ("tandai pesanan", "pesanan selesai", "selesai diantar", "order selesai", "pesanan diantar")) or ("pesanan" in lowered and "selesai" in lowered)
    create_order_requested = (
        ("pesanan" in lowered and not complete_order_requested)
        or re.search(r"\bpesan\s+\d*\s*(tabung|melon|bright|elpiji|3kg|3 kg|5.5|12kg|12 kg)\b", lowered) is not None
        or "pesan 1 tabung" in lowered
    )
    create_tx_requested = (
        any(
            token in lowered
            for token in (
                "catat",
                "jual",
                "penjualan",
                "beli",
                "bayar",
                "income",
                "expense",
                "tebus",
                "penebusan",
            )
        )
        or re.search(r"\blo\b", lowered) is not None
    )

    if re.fullmatch(r"(halo|hai|hello|hi|assalamualaikum|pagi|siang|malam)[!. ]*", lowered):
        return LisaResult(response="Halo. Saya LISA. Bisa bantu catat transaksi, cek stok, pesanan, kuota, prediksi, anomali, atau ringkasan pangkalan.", intent="greeting", emotion="happy")
    if any(phrase in lowered for phrase in ("siapa kamu", "who are you", "ku siapa", "kamu siapa")):
        return LisaResult(response="Saya LISA, asisten LPG ELPIJI-X.", intent="identity", emotion="happy")

    if complete_order_requested:
        name = "complete_order"
    elif restock_requested:
        name = "restock"
    elif create_order_requested and not create_tx_requested:
        name = "create_order"
    elif forecast_requested:
        name = "get_forecast"
    elif anomaly_requested:
        name = "list_anomalies"
    elif stock_requested:
        name = "get_stock"
    elif quota_requested:
        name = "get_quota"
    elif summary_requested and not create_tx_requested:
        name = "get_summary"
    elif create_tx_requested:
        name = "create_transactions_batch"
    else:
        bare_item = _bare_purchase_args(message)
        if bare_item is None:
            return LisaResult(
                response=(
                    "Saya bisa membantu pencatatan income/expense, stok tabung, pesanan warga, kuota, "
                    "prediksi 7/14/30 hari, anomali penimbunan, dan ringkasan. Contoh: `Catat penjualan 15 tabung melon 300rb QRIS`."
                ),
                intent="clarification",
            )
        outcome = await _execute_tool(
            db, user, "create_transactions_batch", {"transactions": [bare_item]}, message
        )
        return LisaResult(
            response=outcome.summary,
            intent=outcome.intent,
            emotion=outcome.emotion,
            action_payload=outcome.action_payload,
            tool_results=[_tool_sse("create_transactions_batch", outcome)],
        )

    args: dict[str, Any] = {}
    if name == "create_transactions_batch":
        items = []
        for segment in _split_compound(message):
            cleaned = re.sub(r"^(catat|record|simpan)\s+", "", segment.strip(), flags=re.I)
            item = _offline_transaction_args(cleaned)
            if item:
                items.append(item)
        if not items:
            return LisaResult(response="Saya belum menemukan nominal transaksi. Sebutkan jumlah, contoh `Catat penjualan 15 tabung melon 300rb QRIS`.", intent="clarification", emotion="neutral")
        args = {"transactions": items}
    elif name == "get_stock":
        args = {"variant": _infer_variant(message) if any(token in lowered for token in ("melon", "3kg", "3 kg", "bright", "12kg", "12 kg")) else None}
    elif name == "get_forecast":
        args = {"horizon": 30 if "30" in lowered else 14 if "14" in lowered else 7}
    elif name == "create_order":
        args = {"cylinder_variant": _infer_variant(message), "quantity": parse_qty(message) or 1, "payment_method": _normalize_payment(message)}
    elif name == "complete_order":
        args = {"customer_name": _extract_name(message)}
    elif name == "restock":
        args = {"cylinder_variant": _infer_variant(message), "quantity": parse_qty(message) or 1}

    outcome = await _execute_tool(db, user, name, args, message)
    sse = _tool_sse(name, outcome)
    return LisaResult(response=outcome.summary, intent=outcome.intent, emotion=outcome.emotion, action_payload=outcome.action_payload, tool_results=[sse])


# ---------------------------------------------------------------------------
# SSE streaming
# ---------------------------------------------------------------------------


def _json_safe(value: Any) -> Any:
    if isinstance(value, datetime):
        aware = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
        return aware.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    if isinstance(value, dict):
        return {str(key): _json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(item) for item in value]
    return value


def sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(_json_safe(data), ensure_ascii=False, default=str)}\n\n"


def _tokens(text: str) -> list[str]:
    return re.findall(r"\S+\s*", text) or [text]


async def stream_chat(db: Session, user: User, message: str, session_id: str):
    clean_message = message.strip()
    history = db.execute(
        select(ChatMessage)
        .where(ChatMessage.user_id == user.id, ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at.desc())
        .limit(12)
    ).scalars().all()
    history.reverse()
    user_message = ChatMessage(
        user_id=user.id,
        session_id=session_id,
        role="user",
        content=clean_message,
        intent_type="input",
        action_payload=None,
        emotion_state="neutral",
    )
    db.add(user_message)
    db.commit()
    db.refresh(user_message)

    yield sse("status", {"state": "thinking", "text": "LISA membaca stok, kas, dan pola transaksi...", "emotion": "thinking"})
    guarded = _preflight_guard(user, clean_message)
    if guarded is not None:
        result = guarded
    else:
        try:
            result = await _llm_run(db, user, clean_message, history)
        except Exception:  # deterministic offline fallback is intentional
            # Provider-only failures reach here; `_llm_run` never asks offline to
            # replay a request after one of its tools has returned.
            db.rollback()
            yield sse("status", {"state": "offline", "text": "Mode pintar offline aktif. LISA memproses perintah lokal...", "emotion": "thinking"})
            try:
                result = await run_offline(db, user, clean_message)
            except Exception as offline_error:
                db.rollback()
                result = LisaResult(
                    response=f"Maaf, aksi belum berhasil. {offline_error}",
                    intent="error",
                    emotion="alert",
                )
    final_emotion = result.emotion if result.emotion in {"neutral", "happy", "thinking", "alert", "sarcastic"} else "neutral"
    for tool in result.tool_results:
        yield sse("tool_result", tool)
        yield sse("status", {"state": "tool_done", "text": tool["summary"], "emotion": final_emotion})
    yield sse("status", {"state": "answering", "text": "LISA menyiapkan jawaban...", "emotion": final_emotion})
    for token in _tokens(result.response):
        yield sse("token", {"text": token})
    assistant = ChatMessage(
        user_id=user.id,
        session_id=session_id,
        role="assistant",
        content=result.response,
        intent_type=result.intent,
        action_payload=_json_safe(result.action_payload),
        emotion_state=final_emotion,
    )
    db.add(assistant)
    db.commit()
    db.refresh(assistant)
    yield sse(
        "done",
        {
            "message_id": assistant.id,
            "session_id": session_id,
            "intent": result.intent,
            "emotion": assistant.emotion_state,
            "action_payload": result.action_payload,
            "tools": [item["tool"] for item in result.tool_results],
        },
    )


@dataclass
class ChatFailure(RuntimeError):
    message: str


def history_for_user(db: Session, user: User, session_id: str, limit: int = 100) -> list[ChatMessage]:
    return list(
        db.execute(
            select(ChatMessage)
            .where(ChatMessage.user_id == user.id, ChatMessage.session_id == session_id)
            .order_by(ChatMessage.created_at.asc())
            .limit(limit)
        ).scalars().all()
    )

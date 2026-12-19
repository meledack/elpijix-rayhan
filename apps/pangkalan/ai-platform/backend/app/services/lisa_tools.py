from __future__ import annotations

import json
import re
from datetime import datetime, timedelta
from typing import Any, Callable

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from ..constants import CATEGORY_COLORS, EXPENSE_CATEGORIES
from ..models import CategoryBudget, SavingsGoal, Transaction, User, utcnow
from ..schemas import SimulateRequest
from ..services.audit import log_audit
from ..services.common import budget_out, goal_out, month_bounds
from ..services.lisa_nlu import guess_category
from ..services.ml_engine import MLDataError, ml_engine


def rupiah(value: float) -> str:
    return "Rp {:,.0f}".format(float(value or 0)).replace(",", ".")


def _tx_dict(row: Transaction) -> dict[str, Any]:
    return {
        "id": row.id,
        "title": row.title,
        "amount": row.amount,
        "type": row.type,
        "category": row.category,
        "payment_method": row.payment_method,
        "transaction_date": row.transaction_date.isoformat(),
        "source": row.source,
        "notes": row.notes,
        "tags": row.tags,
        "is_anomaly": row.is_anomaly,
        "anomaly_score": row.anomaly_score,
        "anomaly_reason": row.anomaly_reason,
        "ml_confidence": row.ml_confidence,
    }


def _find_transaction(
    db: Session,
    user_id: int,
    transaction_id: int | None = None,
    search_title: str | None = None,
    latest: bool = True,
) -> Transaction | None:
    if transaction_id:
        return db.scalar(
            select(Transaction).where(
                Transaction.id == transaction_id, Transaction.user_id == user_id
            )
        )
    statement = select(Transaction).where(Transaction.user_id == user_id)
    if search_title:
        statement = statement.where(Transaction.title.ilike(f"%{search_title.strip()}%"))
    statement = statement.order_by(
        Transaction.transaction_date.desc(), Transaction.id.desc()
    ).limit(1)
    return db.scalar(statement)


def _match_goal(goals: list[SavingsGoal], query: str) -> SavingsGoal | None:
    text = (query or "").strip().lower()
    if not text and len(goals) == 1:
        return goals[0]
    if not text:
        return None
    direct = [goal for goal in goals if text in goal.title.lower() or goal.title.lower() in text]
    if direct:
        return max(direct, key=lambda goal: len(goal.title))

    tokens = set(re.findall(r"[a-z0-9]+", text))
    scored: list[tuple[int, SavingsGoal]] = []
    for goal in goals:
        goal_tokens = set(re.findall(r"[a-z0-9]+", goal.title.lower()))
        scored.append((len(tokens & goal_tokens), goal))
    scored.sort(key=lambda item: item[0], reverse=True)
    if scored and scored[0][0] > 0:
        return scored[0][1]
    return None


# ---------------------------------------------------------------------------
# INPUT / MUTATION TOOLS
# ---------------------------------------------------------------------------
def create_transactions_batch(
    db: Session, user: User, items: list[dict[str, Any]] | None = None, **_: Any
) -> dict[str, Any]:
    items = items or []
    created: list[Transaction] = []
    payloads: list[dict[str, Any]] = []
    anomaly_hit = False
    income_hit = False

    for item in items:
        try:
            amount = float(item.get("amount") or 0)
        except (TypeError, ValueError):
            amount = 0.0
        if amount <= 0:
            continue

        tx_type = item.get("type") if item.get("type") in ("income", "expense") else "expense"
        title = str(item.get("title") or "Transaksi").strip()[:200] or "Transaksi"
        category = str(item.get("category") or "Auto (ML)").strip()
        payment = str(item.get("payment_method") or "Cash").strip()
        confidence = 0.0

        if category.lower() in ("", "auto", "auto (ml)", "auto-ml"):
            try:
                prediction = ml_engine.predict_category(db, user.id, title, tx_type)
                category = prediction["category"]
                confidence = float(prediction["confidence"])
            except MLDataError:
                category = guess_category(title, tx_type)

        moment = utcnow()
        raw_date = item.get("transaction_date")
        if raw_date:
            try:
                moment = datetime.fromisoformat(str(raw_date).replace("Z", "+00:00")).replace(
                    tzinfo=None
                )
            except ValueError:
                moment = utcnow()

        is_anomaly = False
        anomaly_score = 0.0
        anomaly_reason = None
        try:
            scoring = ml_engine.score_transaction(db, user.id, amount, category, moment)
            is_anomaly = bool(scoring["is_anomaly"])
            anomaly_score = float(scoring["anomaly_score"])
            anomaly_reason = scoring["anomaly_reason"] or None
        except MLDataError:
            pass

        row = Transaction(
            user_id=user.id,
            title=title,
            amount=amount,
            type=tx_type,
            category=category,
            payment_method=payment,
            notes=item.get("notes"),
            tags=item.get("tags"),
            transaction_date=moment,
            source="ai_chat",
            is_anomaly=is_anomaly,
            anomaly_score=anomaly_score,
            anomaly_reason=anomaly_reason,
            ml_confidence=confidence,
        )
        db.add(row)
        db.flush()
        log_audit(
            db,
            user.id,
            "AI_CREATE_TRANSACTION",
            "Transaction",
            row.id,
            {"title": title, "amount": amount, "type": tx_type, "category": category},
        )
        created.append(row)
        payloads.append(_tx_dict(row))
        anomaly_hit = anomaly_hit or is_anomaly
        income_hit = income_hit or tx_type == "income"

    if not created:
        db.rollback()
        return {
            "ok": False,
            "summary": "Aku belum menemukan nominal yang valid. Coba tulis misalnya: "
            "*catat kopi 28rb pakai QRIS*.",
            "payload": None,
            "emotion": "neutral",
        }

    db.commit()
    total_expense = sum(row.amount for row in created if row.type == "expense")
    total_income = sum(row.amount for row in created if row.type == "income")
    lines = [
        f"- **{row.title}** · {rupiah(row.amount)} · {row.category} · {row.payment_method}"
        + (" · ⚠️ anomali" if row.is_anomaly else "")
        for row in created
    ]
    summary = f"Siap, {len(created)} transaksi tercatat:\n" + "\n".join(lines)
    if total_expense:
        summary += f"\n\nTotal pengeluaran baru: **{rupiah(total_expense)}**."
    if total_income:
        summary += f"\nTotal pemasukan baru: **{rupiah(total_income)}**."
    if anomaly_hit:
        summary += "\n\n⚠️ Ada transaksi yang langsung ditandai **Critical Alert** oleh model anomali. Cek kartu di bawah."

    return {
        "ok": True,
        "summary": summary,
        "payload": {
            "type": "transactions_created",
            "transactions": payloads,
            "total_expense": total_expense,
            "total_income": total_income,
            "anomaly_count": sum(1 for row in created if row.is_anomaly),
        },
        "transactions": payloads,
        "emotion": "alert" if anomaly_hit else ("happy" if income_hit else "neutral"),
    }


def update_transaction(
    db: Session,
    user: User,
    transaction_id: int | None = None,
    search_title: str | None = None,
    new_amount: float | None = None,
    new_category: str | None = None,
    new_title: str | None = None,
    **_: Any,
) -> dict[str, Any]:
    row = _find_transaction(db, user.id, transaction_id, search_title)
    if row is None:
        return {
            "ok": False,
            "summary": "Transaksi yang mau diubah tidak ketemu. Coba sebutkan judulnya lebih spesifik.",
            "payload": None,
            "emotion": "neutral",
        }

    before = _tx_dict(row)
    if new_title:
        row.title = str(new_title).strip()[:200]
    if new_amount is not None and float(new_amount) > 0:
        row.amount = float(new_amount)
    if new_category:
        category = str(new_category).strip()
        if category.lower() in ("auto", "auto (ml)"):
            try:
                prediction = ml_engine.predict_category(db, user.id, row.title, row.type)
                row.category = prediction["category"]
                row.ml_confidence = prediction["confidence"]
            except MLDataError:
                pass
        else:
            row.category = category

    try:
        scoring = ml_engine.score_transaction(
            db, user.id, float(row.amount), row.category, row.transaction_date
        )
        row.is_anomaly = scoring["is_anomaly"]
        row.anomaly_score = scoring["anomaly_score"]
        row.anomaly_reason = scoring["anomaly_reason"] or None
    except MLDataError:
        pass

    log_audit(
        db,
        user.id,
        "AI_UPDATE_TRANSACTION",
        "Transaction",
        row.id,
        {"before": before, "after": _tx_dict(row)},
    )
    db.commit()
    db.refresh(row)
    return {
        "ok": True,
        "summary": f"Sudah kuperbarui **{row.title}** menjadi {rupiah(row.amount)} "
        f"({row.category}).",
        "payload": {"type": "transaction_updated", "transaction": _tx_dict(row)},
        "emotion": "alert" if row.is_anomaly else "neutral",
    }


def delete_transaction(
    db: Session,
    user: User,
    transaction_id: int | None = None,
    search_title: str | None = None,
    delete_last: bool = False,
    **_: Any,
) -> dict[str, Any]:
    row = _find_transaction(db, user.id, transaction_id, search_title)
    if row is None:
        return {
            "ok": False,
            "summary": "Transaksi yang mau dihapus tidak ketemu.",
            "payload": None,
            "emotion": "neutral",
        }

    snapshot = _tx_dict(row)
    log_audit(
        db,
        user.id,
        "AI_DELETE_TRANSACTION",
        "Transaction",
        row.id,
        {"deleted": snapshot},
    )
    db.delete(row)
    db.commit()
    return {
        "ok": True,
        "summary": f"Transaksi **{snapshot['title']}** ({rupiah(snapshot['amount'])}) "
        "sudah dihapus. Kalau ini kesalahan, bilang saja mau kubuatkan ulang.",
        "payload": {"type": "transaction_deleted", "transaction": snapshot},
        "emotion": "neutral",
    }


def deposit_to_savings_goal(
    db: Session, user: User, goal_title: str = "", amount: float = 0, **_: Any
) -> dict[str, Any]:
    goals = list(
        db.scalars(select(SavingsGoal).where(SavingsGoal.user_id == user.id)).all()
    )
    if not goals:
        return {
            "ok": False,
            "summary": "Belum ada target tabungan. Buat dulu di halaman **Planning**.",
            "payload": None,
            "emotion": "neutral",
        }
    goal = _match_goal(goals, goal_title)
    if goal is None:
        options = ", ".join(goal.title for goal in goals[:4])
        return {
            "ok": False,
            "summary": f"Target tabungannya belum ketemu. Pilihan yang ada: {options}.",
            "payload": None,
            "emotion": "neutral",
        }
    if amount <= 0:
        return {
            "ok": False,
            "summary": "Nominal nabungnya belum kebaca. Contoh: *nabung 500rb buat MacBook*.",
            "payload": None,
            "emotion": "neutral",
        }

    before = goal.current_amount
    goal.current_amount = max(0.0, goal.current_amount + float(amount))
    goal.is_completed = goal.current_amount >= goal.target_amount
    log_audit(
        db,
        user.id,
        "AI_SAVINGS_DEPOSIT",
        "SavingsGoal",
        goal.id,
        {"before": before, "after": goal.current_amount, "amount": amount},
    )
    db.commit()
    db.refresh(goal)
    payload = goal_out(goal).model_dump()
    summary = (
        f"Masuk! **{rupiah(amount)}** ditambahkan ke **{goal.title}**. "
        f"Progress sekarang **{payload['progress_percentage']:.1f}%** "
        f"({rupiah(goal.current_amount)} / {rupiah(goal.target_amount)})."
    )
    if goal.is_completed:
        summary += "\n\n🎉 Target ini **selesai**! Selamat, kerja bagus."
    return {
        "ok": True,
        "summary": summary,
        "payload": {"type": "savings_updated", "goal": payload},
        "emotion": "happy",
    }


def set_category_budget(
    db: Session, user: User, category: str = "", monthly_limit: float = 0, **_: Any
) -> dict[str, Any]:
    category = (category or "").strip()
    if not category or monthly_limit <= 0:
        return {
            "ok": False,
            "summary": "Sebutkan kategori dan limitnya, misalnya: *batasi budget makanan 2 juta*.",
            "payload": None,
            "emotion": "neutral",
        }

    budget = db.scalar(
        select(CategoryBudget).where(
            CategoryBudget.user_id == user.id, CategoryBudget.category == category
        )
    )
    action = "update" if budget else "create"
    if budget is None:
        budget = CategoryBudget(
            user_id=user.id,
            category=category,
            monthly_limit=float(monthly_limit),
            alert_threshold_pct=80,
        )
        db.add(budget)
        db.flush()
    else:
        budget.monthly_limit = float(monthly_limit)

    start, end = month_bounds(utcnow())
    spent = float(
        db.scalar(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(
                Transaction.user_id == user.id,
                Transaction.type == "expense",
                Transaction.category == category,
                Transaction.transaction_date >= start,
                Transaction.transaction_date < end,
            )
        )
        or 0.0
    )
    log_audit(
        db,
        user.id,
        "AI_SET_BUDGET",
        "CategoryBudget",
        budget.id,
        {"category": category, "monthly_limit": monthly_limit, "action": action},
    )
    db.commit()
    db.refresh(budget)
    payload = budget_out(budget, spent).model_dump()
    return {
        "ok": True,
        "summary": f"Budget **{category}** diset ke **{rupiah(monthly_limit)}**/bulan. "
        f"Terpakai bulan ini {rupiah(spent)} ({payload['usage_percentage']:.1f}%).",
        "payload": {"type": "budget_updated", "budget": payload},
        "emotion": "alert" if payload["status_level"] == "exceeded" else "neutral",
    }


# ---------------------------------------------------------------------------
# OUTPUT / ANALYTICAL TOOLS
# ---------------------------------------------------------------------------
def get_financial_overview(
    db: Session, user: User, period_days: int = 30, **_: Any
) -> dict[str, Any]:
    end = utcnow() + timedelta(seconds=1)
    start = end - timedelta(days=max(1, int(period_days)))

    def total(tx_type: str) -> float:
        return float(
            db.scalar(
                select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(
                    Transaction.user_id == user.id,
                    Transaction.type == tx_type,
                    Transaction.transaction_date >= start,
                    Transaction.transaction_date < end,
                )
            )
            or 0.0
        )

    income = total("income")
    expense = total("expense")
    balance = float(
        db.scalar(
            select(
                func.coalesce(
                    func.sum(
                        case(
                            (Transaction.type == "income", Transaction.amount),
                            else_=-Transaction.amount,
                        )
                    ),
                    0.0,
                )
            ).where(Transaction.user_id == user.id)
        )
        or 0.0
    )
    savings_rate = (income - expense) / income * 100 if income > 0 else 0.0

    top_rows = db.execute(
        select(Transaction.category, func.sum(Transaction.amount))
        .where(
            Transaction.user_id == user.id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .group_by(Transaction.category)
        .order_by(func.sum(Transaction.amount).desc())
        .limit(3)
    ).all()

    payload = {
        "period_days": period_days,
        "balance": round(balance, 2),
        "income": round(income, 2),
        "expense": round(expense, 2),
        "net": round(income - expense, 2),
        "savings_rate_pct": round(savings_rate, 2),
        "top_categories": [
            {"category": row[0], "amount": round(float(row[1] or 0.0), 2)}
            for row in top_rows
        ],
        "monthly_income_target": user.monthly_income_target,
        "monthly_expense_limit": user.monthly_expense_limit,
    }
    top_text = ""
    if payload["top_categories"]:
        top_text = "\n" + "\n".join(
            f"- {item['category']}: **{rupiah(item['amount'])}**"
            for item in payload["top_categories"][:3]
        )
    summary = (
        f"**Ringkasan {period_days} hari terakhir**\n"
        f"- Pemasukan: **{rupiah(income)}**\n"
        f"- Pengeluaran: **{rupiah(expense)}**\n"
        f"- Arus kas bersih: **{rupiah(income - expense)}**\n"
        f"- Saldo all-time: **{rupiah(balance)}**\n"
        f"- Savings rate: **{savings_rate:.1f}%**"
        f"{top_text}"
    )
    return {
        "ok": True,
        "summary": summary,
        "payload": {"type": "financial_overview", "overview": payload},
        "emotion": "happy" if savings_rate >= 20 else "neutral",
    }


def get_category_spending_breakdown(
    db: Session,
    user: User,
    period_days: int = 30,
    category: str | None = None,
    **_: Any,
) -> dict[str, Any]:
    end = utcnow() + timedelta(seconds=1)
    start = end - timedelta(days=max(1, int(period_days)))
    statement = (
        select(
            Transaction.category,
            func.coalesce(func.sum(Transaction.amount), 0.0),
            func.count(Transaction.id),
        )
        .where(
            Transaction.user_id == user.id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .group_by(Transaction.category)
        .order_by(func.sum(Transaction.amount).desc())
    )
    if category:
        statement = statement.where(Transaction.category == category)
    rows = db.execute(statement).all()
    total = sum(float(row[1] or 0.0) for row in rows)
    items = [
        {
            "category": row[0],
            "amount": round(float(row[1] or 0.0), 2),
            "count": int(row[2] or 0),
            "share": (
                round(float(row[1] or 0.0) / total * 100, 2) if total > 0 else 0.0
            ),
            "color": CATEGORY_COLORS.get(row[0], "#64748B"),
        }
        for row in rows
    ]
    if not items:
        summary = "Belum ada pengeluaran pada periode ini."
    else:
        summary = f"**Breakdown pengeluaran {period_days} hari** (total {rupiah(total)})\n" + "\n".join(
            f"- {item['category']}: **{rupiah(item['amount'])}** "
            f"({item['share']:.1f}%, {item['count']} transaksi)"
            for item in items[:6]
        )
    return {
        "ok": True,
        "summary": summary,
        "payload": {
            "type": "category_breakdown",
            "total": round(total, 2),
            "items": items,
        },
        "emotion": "neutral",
    }


def search_recent_transactions(
    db: Session,
    user: User,
    keyword: str | None = None,
    tx_type: str | None = None,
    limit: int = 10,
    **_: Any,
) -> dict[str, Any]:
    statement = select(Transaction).where(Transaction.user_id == user.id)
    if tx_type in ("income", "expense"):
        statement = statement.where(Transaction.type == tx_type)
    if keyword:
        pattern = f"%{keyword.strip()}%"
        statement = statement.where(
            or_(
                Transaction.title.ilike(pattern),
                Transaction.category.ilike(pattern),
                Transaction.notes.ilike(pattern),
                Transaction.tags.ilike(pattern),
            )
        )
    rows = db.scalars(
        statement.order_by(Transaction.transaction_date.desc()).limit(min(max(limit, 1), 50))
    ).all()
    items = [_tx_dict(row) for row in rows]
    if not items:
        summary = "Tidak ada transaksi yang cocok dengan pencarian itu."
    else:
        summary = f"Aku menemukan {len(items)} transaksi terakhir:\n" + "\n".join(
            f"- {item['transaction_date'][:10]} · **{item['title']}** · "
            f"{rupiah(item['amount'])} · {item['category']}"
            for item in items
        )
    return {
        "ok": True,
        "summary": summary,
        "payload": {"type": "transaction_search", "items": items},
        "emotion": "neutral",
    }


def get_ml_forecast_and_anomalies(
    db: Session, user: User, **_: Any
) -> dict[str, Any]:
    try:
        insights = ml_engine.get_insights(db, user)
    except MLDataError as exc:
        return {
            "ok": False,
            "summary": f"Model ML belum bisa jalan: {exc}",
            "payload": None,
            "emotion": "neutral",
        }
    totals = insights["forecast_totals"]
    anomalies = insights["anomalies"][:5]
    summary = (
        f"**ML Forecast** (R² expense {insights['metrics']['expense']['r2']:.3f})\n"
        f"- Prediksi pengeluaran 7 hari: **{rupiah(totals['expense_7d'])}**\n"
        f"- Prediksi pengeluaran 30 hari: **{rupiah(totals['expense_30d'])}**\n"
        f"- Proyeksi saldo akhir bulan: **{rupiah(insights['projected_end_of_month_balance'])}**\n"
        f"- Persona: **{insights['persona']['persona']}**\n"
        f"- Anomali aktif: **{insights['anomaly_count']}**"
    )
    if anomalies:
        summary += "\n\nTransaksi paling mencurigakan:\n" + "\n".join(
            f"- {item['title']} · {rupiah(item['amount'])} · skor {item['anomaly_score']:.2f}"
            for item in anomalies[:3]
        )
    return {
        "ok": True,
        "summary": summary,
        "payload": {
            "type": "ml_forecast",
            "forecast_totals": totals,
            "projected_end_of_month_balance": insights["projected_end_of_month_balance"],
            "metrics": insights["metrics"],
            "persona": insights["persona"],
            "anomalies": anomalies,
            "anomaly_count": insights["anomaly_count"],
        },
        "emotion": "alert" if anomalies else "neutral",
    }


def run_what_if_scenario(
    db: Session,
    user: User,
    expense_cut_pct: float = 0,
    extra_monthly_income: float = 0,
    simulation_months: int = 12,
    **_: Any,
) -> dict[str, Any]:
    try:
        request = SimulateRequest(
            expense_reduction_pct=max(0, min(50, float(expense_cut_pct))),
            additional_monthly_income=max(0, float(extra_monthly_income)),
            simulation_months=max(1, min(24, int(simulation_months))),
        )
        result = ml_engine.simulate(db, user, request)
    except MLDataError as exc:
        return {
            "ok": False,
            "summary": f"Simulator belum bisa jalan: {exc}",
            "payload": None,
            "emotion": "neutral",
        }
    goals = [goal for goal in result["goals"] if goal["accelerated"]]
    summary = result["summary"]
    if goals:
        top = goals[0]
        summary += (
            f"\nTarget tercepat: **{top['title']}** selesai "
            f"{top['days_saved']} hari lebih cepat."
        )
    return {
        "ok": True,
        "summary": summary,
        "payload": {"type": "simulation", "simulation": result},
        "emotion": "happy" if result["simulated"]["monthly_net"] > result["baseline"]["monthly_net"] else "neutral",
    }


def list_goals(db: Session, user: User, **_: Any) -> dict[str, Any]:
    goals = db.scalars(select(SavingsGoal).where(SavingsGoal.user_id == user.id)).all()
    return {
        "ok": True,
        "summary": "Target tabungan aktif: "
        + ", ".join(goal.title for goal in goals or [])
        if goals
        else "Belum ada target tabungan.",
        "payload": {"type": "goal_list", "items": [goal_out(goal).model_dump() for goal in goals]},
        "emotion": "neutral",
    }


TOOL_REGISTRY: dict[str, Callable[..., dict[str, Any]]] = {
    "create_transactions_batch": create_transactions_batch,
    "update_transaction": update_transaction,
    "delete_transaction": delete_transaction,
    "deposit_to_savings_goal": deposit_to_savings_goal,
    "set_category_budget": set_category_budget,
    "get_financial_overview": get_financial_overview,
    "get_category_spending_breakdown": get_category_spending_breakdown,
    "search_recent_transactions": search_recent_transactions,
    "get_ml_forecast_and_anomalies": get_ml_forecast_and_anomalies,
    "run_what_if_scenario": run_what_if_scenario,
}

TOOL_INTENTS: dict[str, str] = {
    "create_transactions_batch": "crud_create",
    "update_transaction": "crud_update",
    "delete_transaction": "crud_delete",
    "deposit_to_savings_goal": "savings_deposit",
    "set_category_budget": "budget_set",
    "get_financial_overview": "analytics_query",
    "get_category_spending_breakdown": "analytics_query",
    "search_recent_transactions": "analytics_query",
    "get_ml_forecast_and_anomalies": "ml_forecast",
    "run_what_if_scenario": "analytics_query",
}

TOOL_SCHEMAS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "create_transactions_batch",
            "description": "Catat satu atau beberapa transaksi pemasukan/pengeluaran sekaligus.",
            "parameters": {
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "title": {"type": "string"},
                                "amount": {"type": "number"},
                                "type": {"type": "string", "enum": ["income", "expense"]},
                                "category": {"type": "string"},
                                "payment_method": {"type": "string"},
                                "notes": {"type": "string"},
                                "tags": {"type": "string"},
                            },
                            "required": ["title", "amount", "type"],
                        },
                    }
                },
                "required": ["items"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "update_transaction",
            "description": "Ubah nominal, kategori, atau judul transaksi terakhir yang cocok.",
            "parameters": {
                "type": "object",
                "properties": {
                    "transaction_id": {"type": "integer"},
                    "search_title": {"type": "string"},
                    "new_amount": {"type": "number"},
                    "new_category": {"type": "string"},
                    "new_title": {"type": "string"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_transaction",
            "description": "Hapus transaksi tertentu atau transaksi terakhir.",
            "parameters": {
                "type": "object",
                "properties": {
                    "transaction_id": {"type": "integer"},
                    "search_title": {"type": "string"},
                    "delete_last": {"type": "boolean"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "deposit_to_savings_goal",
            "description": "Tambah saldo ke target tabungan berdasarkan nama target.",
            "parameters": {
                "type": "object",
                "properties": {
                    "goal_title": {"type": "string"},
                    "amount": {"type": "number"},
                },
                "required": ["goal_title", "amount"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "set_category_budget",
            "description": "Buat atau ubah batas anggaran bulanan sebuah kategori.",
            "parameters": {
                "type": "object",
                "properties": {
                    "category": {"type": "string"},
                    "monthly_limit": {"type": "number"},
                },
                "required": ["category", "monthly_limit"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_financial_overview",
            "description": "Ringkasan saldo, pemasukan, pengeluaran, dan savings rate.",
            "parameters": {
                "type": "object",
                "properties": {"period_days": {"type": "integer", "default": 30}},
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_category_spending_breakdown",
            "description": "Rincian pengeluaran per kategori pada periode tertentu.",
            "parameters": {
                "type": "object",
                "properties": {
                    "period_days": {"type": "integer", "default": 30},
                    "category": {"type": "string"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_recent_transactions",
            "description": "Cari transaksi berdasarkan kata kunci, tipe, atau kata kunci judul.",
            "parameters": {
                "type": "object",
                "properties": {
                    "keyword": {"type": "string"},
                    "tx_type": {"type": "string", "enum": ["income", "expense"]},
                    "limit": {"type": "integer", "default": 10},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_ml_forecast_and_anomalies",
            "description": "Ambil forecast ML, proyeksi saldo, persona, dan anomali aktif.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "run_what_if_scenario",
            "description": "Simulasikan penghematan pengeluaran dan tambahan pemasukan.",
            "parameters": {
                "type": "object",
                "properties": {
                    "expense_cut_pct": {"type": "number"},
                    "extra_monthly_income": {"type": "number"},
                    "simulation_months": {"type": "integer", "default": 12},
                },
                "required": ["expense_cut_pct"],
            },
        },
    },
]


def execute_tool(name: str, db: Session, user: User, arguments: dict[str, Any]) -> dict[str, Any]:
    function = TOOL_REGISTRY.get(name)
    if function is None:
        return {
            "ok": False,
            "summary": f"Tool {name} tidak tersedia.",
            "payload": None,
            "emotion": "neutral",
        }
    try:
        return function(db, user, **arguments)
    except TypeError as exc:
        return {
            "ok": False,
            "summary": f"Argumen tool tidak valid: {exc}",
            "payload": None,
            "emotion": "neutral",
        }
    except Exception as exc:  # noqa: BLE001 - tool failure must not crash chat
        db.rollback()
        return {
            "ok": False,
            "summary": f"Terjadi kendala saat menjalankan aksi: {exc}",
            "payload": None,
            "emotion": "neutral",
        }

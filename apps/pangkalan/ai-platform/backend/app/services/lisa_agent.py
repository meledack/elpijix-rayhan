from __future__ import annotations

import asyncio
import json
import logging
import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import CategoryBudget, ChatMessage, SavingsGoal, Transaction, User, utcnow
from ..services.common import budget_out, month_bounds
from ..services.lisa_nlu import (
    clean_title,
    detect_intent,
    detect_payment,
    detect_type,
    extract_amounts,
    extract_category,
    extract_goal_title,
    extract_percent,
    guess_category,
    split_commands,
)
from ..services.lisa_tools import (
    TOOL_SCHEMAS,
    execute_tool,
    rupiah,
)

logger = logging.getLogger("elpg-rayhan.lisa")

SUGGESTIONS: dict[str, list[str]] = {
    "general_chat": [
        "Bagaimana kondisi keuanganku bulan ini?",
        "Catat kopi 28rb pakai QRIS",
        "Prediksi pengeluaran 30 hari ke depan",
        "Buat simulasi hemat 20%",
    ],
    "crud_create": [
        "Tampilkan transaksi terakhir",
        "Berapa total pengeluaran minggu ini?",
        "Cek anomali transaksi",
        "Nabung 500rb buat Liburan Jepang",
    ],
    "crud_update": [
        "Tampilkan transaksi terakhir",
        "Hapus transaksi terakhir",
        "Ringkasan keuangan bulan ini",
    ],
    "crud_delete": [
        "Tampilkan transaksi terakhir",
        "Catat ulang transaksi tadi",
        "Ringkasan keuangan bulan ini",
    ],
    "analytics_query": [
        "Prediksi pengeluaran 30 hari ke depan",
        "Buat simulasi hemat 20%",
        "Cek anomali transaksi",
        "Catat makan siang 35rb",
    ],
    "ml_forecast": [
        "Cek anomali transaksi",
        "Simulasi hemat 15% selama 12 bulan",
        "Bagaimana kondisi keuanganku bulan ini?",
    ],
    "anomaly_audit": [
        "Prediksi pengeluaran 30 hari ke depan",
        "Tampilkan transaksi anomali",
        "Ringkasan keuangan bulan ini",
    ],
    "savings_deposit": [
        "Tampilkan target tabungan",
        "Simulasi hemat 20%",
        "Ringkasan keuangan bulan ini",
    ],
    "budget_set": [
        "Cek budget yang hampir habis",
        "Ringkasan pengeluaran per kategori",
        "Prediksi pengeluaran 30 hari ke depan",
    ],
}

SYSTEM_PROMPT = """Kamu adalah LISA (Liquidity Intelligence & Savings Assistant), asisten keuangan pribadi di aplikasi E-LPG Rayhan.

Kepribadian:
- Hangat, cerdas, dan empatik. Sedikit sassy dan jenaka saat situasinya santai, tetapi selalu suportif.
- Menjawab dalam Bahasa Indonesia sehari-hari yang rapi. Boleh sesekali pakai istilah Inggris yang umum.
- Tidak pernah menghakimi. Jika pengguna boros, beri observasi jujur lalu tawarkan langkah kecil yang realistis.
- Gunakan angka Rupiah yang sudah tersedia di konteks. Jangan mengarang transaksi atau saldo.
- Jika pengguna sedang stres soal uang, akui perasaannya dulu, baru beri satu atau dua saran konkret.

Aturan aksi:
- Jika pengguna ingin mencatat, mengubah, menghapus transaksi, menabung, mengatur budget, minta forecast, anomali, atau simulasi, WAJIB panggil tool yang sesuai. Jangan hanya menjawab dengan teks bahwa kamu sudah melakukannya.
- Untuk pencatatan, ekstrak judul yang bersih, nominal, tipe (income/expense), kategori, dan metode pembayaran dari pesan pengguna. Nominal seperti "28rb", "2 juta", "Rp 45.000" harus dikonversi benar.
- Jika nominal tidak jelas, jangan menebak. Tanyakan nominalnya.
- Setelah tool berhasil, rangkum hasilnya dengan singkat dan ramah, sebutkan nominal serta dampaknya.
- Jangan pernah mengaku sebagai manusia. Kamu adalah AI finance copilot di E-LPG Rayhan.
"""


# ---------------------------------------------------------------------------
# Context building
# ---------------------------------------------------------------------------
def _month_totals(db: Session, user_id: int) -> tuple[float, float]:
    start, end = month_bounds(utcnow())
    income = float(
        db.scalar(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(
                Transaction.user_id == user_id,
                Transaction.type == "income",
                Transaction.transaction_date >= start,
                Transaction.transaction_date < end,
            )
        )
        or 0.0
    )
    expense = float(
        db.scalar(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(
                Transaction.user_id == user_id,
                Transaction.type == "expense",
                Transaction.transaction_date >= start,
                Transaction.transaction_date < end,
            )
        )
        or 0.0
    )
    return income, expense


def _all_time_balance(db: Session, user_id: int) -> float:
    return float(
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
            ).where(Transaction.user_id == user_id)
        )
        or 0.0
    )


def financial_context(db: Session, user: User) -> dict[str, Any]:
    income, expense = _month_totals(db, user.id)
    start, end = month_bounds(utcnow())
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
        .limit(4)
    ).all()
    budgets = db.scalars(
        select(CategoryBudget).where(CategoryBudget.user_id == user.id)
    ).all()
    spent_rows = db.execute(
        select(Transaction.category, func.coalesce(func.sum(Transaction.amount), 0.0))
        .where(
            Transaction.user_id == user.id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .group_by(Transaction.category)
    ).all()
    spent = {row[0]: float(row[1] or 0.0) for row in spent_rows}
    budget_views = [budget_out(budget, spent.get(budget.category, 0.0)) for budget in budgets]
    alerted = [item for item in budget_views if item.status_level != "safe"]
    goals = db.scalars(
        select(SavingsGoal).where(SavingsGoal.user_id == user.id).limit(6)
    ).all()
    anomalies = int(
        db.scalar(
            select(func.count(Transaction.id)).where(
                Transaction.user_id == user.id,
                Transaction.is_anomaly.is_(True),
                Transaction.is_reviewed.is_(False),
            )
        )
        or 0
    )

    return {
        "name": user.name,
        "balance": round(_all_time_balance(db, user.id), 2),
        "month_income": round(income, 2),
        "month_expense": round(expense, 2),
        "month_net": round(income - expense, 2),
        "monthly_income_target": user.monthly_income_target,
        "monthly_expense_limit": user.monthly_expense_limit,
        "top_categories": [
            {"category": row[0], "amount": round(float(row[1] or 0.0), 2)}
            for row in top_rows
        ],
        "budget_alerts": [
            {
                "category": item.category,
                "usage_percentage": item.usage_percentage,
                "remaining_amount": item.remaining_amount,
                "status_level": item.status_level,
            }
            for item in alerted
        ],
        "goals": [
            {
                "title": goal.title,
                "current": goal.current_amount,
                "target": goal.target_amount,
                "progress": (
                    round(goal.current_amount / goal.target_amount * 100.0, 2)
                    if goal.target_amount > 0
                    else 0.0
                ),
            }
            for goal in goals
        ],
        "unreviewed_anomalies": anomalies,
    }


def _context_text(context: dict[str, Any]) -> str:
    lines = [
        f"Pengguna: {context['name']}",
        f"Saldo all-time: {rupiah(context['balance'])}",
        f"Pemasukan bulan ini: {rupiah(context['month_income'])}",
        f"Pengeluaran bulan ini: {rupiah(context['month_expense'])}",
        f"Arus kas bersih bulan ini: {rupiah(context['month_net'])}",
        f"Target pemasukan bulanan: {rupiah(context['monthly_income_target'])}",
        f"Limit pengeluaran bulanan: {rupiah(context['monthly_expense_limit'])}",
        "Kategori pengeluaran teratas bulan ini:",
    ]
    if context["top_categories"]:
        lines.extend(
            f"- {item['category']}: {rupiah(item['amount'])}"
            for item in context["top_categories"]
        )
    else:
        lines.append("- Belum ada pengeluaran bulan ini")
    if context["budget_alerts"]:
        lines.append("Budget yang perlu perhatian:")
        lines.extend(
            f"- {item['category']}: {item['usage_percentage']:.1f}% terpakai, "
            f"sisa {rupiah(item['remaining_amount'])} ({item['status_level']})"
            for item in context["budget_alerts"]
        )
    if context["goals"]:
        lines.append("Target tabungan:")
        lines.extend(
            f"- {item['title']}: {rupiah(item['current'])} / {rupiah(item['target'])} "
            f"({item['progress']:.1f}%)"
            for item in context["goals"]
        )
    lines.append(f"Anomali belum ditinjau: {context['unreviewed_anomalies']}")
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# Offline planning (intent -> tool calls)
# ---------------------------------------------------------------------------
def _money(message: str) -> float:
    amounts = extract_amounts(message)
    return float(amounts[0]["amount"]) if amounts else 0.0


def _period_days(message: str) -> int:
    lowered = message.lower()
    match = re.search(r"(\d+)\s*(?:hari|day)", lowered)
    if match:
        return max(1, min(365, int(match.group(1))))
    if "minggu" in lowered or "week" in lowered:
        return 7
    if "bulan" in lowered or "month" in lowered:
        return 30
    if "tahun" in lowered or "year" in lowered:
        return 365
    return 30


def _target_phrase(message: str) -> str | None:
    cleaned = clean_title(message)
    lowered = cleaned.lower()
    lowered = re.sub(
        r"\b(?:transaksi|catatan|data|yang|itu|tadi|terakhir|barusan|saja|"
        r"hapus|delete|batalkan|batalin|buang|ubah|ganti|update|koreksi|edit|"
        r"jadi|menjadi|dari|ke|untuk|buat)\b",
        " ",
        lowered,
    )
    lowered = re.sub(r"\s+", " ", lowered).strip(" .,-")
    if lowered in {"", "terakhir"}:
        return None
    return lowered


def _plan_offline(db: Session, user: User, message: str) -> tuple[list[tuple[str, dict]], str]:
    intent = detect_intent(message)
    lowered = message.lower()

    if intent == "crud_create":
        items: list[dict[str, Any]] = []
        for part in split_commands(message):
            amounts = extract_amounts(part)
            if not amounts:
                continue
            amount = float(amounts[0]["amount"])
            if amount <= 0:
                continue
            tx_type = detect_type(part) or "expense"
            title = clean_title(part)
            category = guess_category(part, tx_type)
            if category == "Lainnya":
                category = "Auto (ML)"
            items.append(
                {
                    "title": title,
                    "amount": amount,
                    "type": tx_type,
                    "category": category,
                    "payment_method": detect_payment(part),
                }
            )
        if items:
            return [("create_transactions_batch", {"items": items})], intent

    if intent == "crud_update":
        arguments: dict[str, Any] = {"search_title": _target_phrase(message)}
        amount = _money(message)
        if amount > 0:
            arguments["new_amount"] = amount
        category = extract_category(message)
        if category:
            arguments["new_category"] = category
        return [("update_transaction", arguments)], intent

    if intent == "crud_delete":
        return [
            (
                "delete_transaction",
                {
                    "search_title": _target_phrase(message),
                    "delete_last": _target_phrase(message) is None,
                },
            )
        ], intent

    if intent == "savings_deposit":
        amount = _money(message)
        goal_title = extract_goal_title(message)
        return [
            (
                "deposit_to_savings_goal",
                {"goal_title": goal_title, "amount": amount},
            )
        ], intent

    if intent == "budget_set":
        category = extract_category(message) or ""
        limit = _money(message)
        percent = extract_percent(message)
        if limit <= 0 and percent:
            # "batasi hiburan 15%" means 15% of the monthly income target.
            limit = user.monthly_income_target * percent / 100.0
        return [("set_category_budget", {"category": category, "monthly_limit": limit})], intent

    if intent == "ml_forecast":
        return [("get_ml_forecast_and_anomalies", {})], intent

    if intent == "anomaly_audit":
        return [("get_ml_forecast_and_anomalies", {})], intent

    if intent == "analytics_query":
        if any(
            keyword in lowered
            for keyword in ["simulasi", "what-if", "what if", "kalau hemat", "jika hemat", "hemat"]
        ):
            cut = extract_percent(message)
            cut_pct = cut if cut is not None else 10.0
            extra = 0.0
            if any(keyword in lowered for keyword in ["pemasukan", "income", "gaji", "sampingan"]):
                extra = _money(message) if not cut else 0.0
            return [
                (
                    "run_what_if_scenario",
                    {
                        "expense_cut_pct": cut_pct,
                        "extra_monthly_income": extra,
                        "simulation_months": 12,
                    },
                )
            ], intent

        if any(keyword in lowered for keyword in ["breakdown", "rincian", "per kategori", "kategori"]):
            return [
                (
                    "get_category_spending_breakdown",
                    {"period_days": _period_days(message)},
                )
            ], intent

        if any(
            keyword in lowered
            for keyword in ["cari", "riwayat", "transaksi", "terakhir", "tanggal"]
        ) and not any(keyword in lowered for keyword in ["total", "berapa", "saldo"]):
            keyword = _target_phrase(message)
            return [
                (
                    "search_recent_transactions",
                    {"keyword": keyword, "limit": 10},
                )
            ], intent

        return [("get_financial_overview", {"period_days": _period_days(message)})], intent

    return [], "general_chat"


# ---------------------------------------------------------------------------
# Offline LISA personality
# ---------------------------------------------------------------------------
def _offline_chat(db: Session, user: User, message: str) -> str:
    context = financial_context(db, user)
    lowered = message.lower().strip()

    if any(word in lowered for word in ["halo", "hai", "hello", "hi ", "pagi", "siang", "sore", "malam"]):
        return (
            f"Halo, {context['name'].split()[0]}! Aku LISA, finance copilot-mu. "
            f"Saldo all-time kamu sekarang **{rupiah(context['balance'])}**, dan bulan ini "
            f"kamu sudah mengeluarkan **{rupiah(context['month_expense'])}**. "
            "Mau aku bantu catat transaksi, cek budget, atau bikin forecast?"
        )

    if any(word in lowered for word in ["siapa kamu", "kamu siapa", "lisa", "apa itu lisa"]):
        return (
            "Aku **LISA** — Liquidity Intelligence & Savings Assistant di E-LPG Rayhan. "
            "Aku bisa mencatat transaksi lewat obrolan, mengaudit anomali, menyusun budget, "
            "memprediksi arus kas dengan machine learning, dan jadi teman ngobrol soal uang. "
            "Aku bukan manusia, tapi aku serius soal dompetmu."
        )

    if any(word in lowered for word in ["terima kasih", "makasih", "thanks", "thank you"]):
        return "Sama-sama! Senang bisa bantu. Kalau mau, kita lanjut cek budget atau bikin rencana tabungan berikutnya. 💪"

    if any(word in lowered for word in ["sedih", "stres", "stress", "capek", "lelah", "panik", "takut", "khawatir"]):
        return (
            "Aku dengar kamu, dan wajar banget merasa begitu. Uang memang bisa bikin kepala penuh. "
            f"Yang penting, kamu sudah punya **{rupiah(context['balance'])}** sebagai modal untuk mulai. "
            "Kita tidak perlu membereskan semuanya hari ini. Mau mulai dari satu langkah kecil: "
            "cek satu kategori yang paling boros, lalu turunkan 10% bulan ini?"
        )

    if any(word in lowered for word in ["tips", "saran", "nasihat", "cara hemat", "cara nabung"]):
        top = context["top_categories"][0] if context["top_categories"] else None
        focus = (
            f"Kategori terbesarmu bulan ini **{top['category']}** ({rupiah(top['amount'])}). "
            if top
            else ""
        )
        return (
            "Ini tiga langkah yang paling besar dampaknya untukmu:\n"
            f"1. {focus or 'Mulai lacak setiap pengeluaran'} Tetapkan plafon mingguan, bukan bulanan, "
            "supaya keputusan terasa lebih dekat.\n"
            "2. Bayar diri sendiri dulu: sisihkan tabungan otomatis tepat setelah gajian, "
            "sebelum belanja gaya hidup.\n"
            "3. Aktifkan alert budget 80% dan tinjau Critical Alerts tiap akhir pekan. "
            "Lebih mudah memperbaiki satu transaksi daripada satu bulan."
        )

    if any(word in lowered for word in ["boros", "hemat", "budget", "anggaran", "nabung", "tabungan"]):
        return (
            f"Kondisi bulan ini: pemasukan **{rupiah(context['month_income'])}**, "
            f"pengeluaran **{rupiah(context['month_expense'])}**, jadi arus kas bersihnya "
            f"**{rupiah(context['month_net'])}**. "
            + (
                "Ada budget yang sudah melewati batas: "
                + ", ".join(
                    f"{item['category']} ({item['usage_percentage']:.0f}%)"
                    for item in context["budget_alerts"][:3]
                )
                + ". "
                if context["budget_alerts"]
                else "Semua budget masih di zona aman. "
            )
            + "Mau aku bikin simulasi hemat 10–20% supaya kelihatan dampaknya ke target tabunganmu?"
        )

    return (
        f"Aku catat ya. Saldo all-time kamu **{rupiah(context['balance'])}**, "
        f"dan arus kas bulan ini **{rupiah(context['month_net'])}**. "
        "Aku bisa bantu lebih spesifik kalau kamu minta salah satu ini: catat transaksi, "
        "ringkasan pengeluaran per kategori, forecast ML 30 hari, audit anomali, atau simulasi hemat."
    )


def _offline_reply(intent: str, results: list[dict[str, Any]]) -> str:
    if not results:
        return "Aku belum bisa memproses permintaan itu. Coba tulis dengan nominal yang jelas, ya."
    return "\n\n".join(result.get("summary", "") for result in results if result.get("summary"))


# ---------------------------------------------------------------------------
# Optional LLM orchestration (OpenAI-compatible: OpenAI, Groq, Gemini gateway, ...)
# ---------------------------------------------------------------------------
def _llm_client():
    from openai import OpenAI

    return OpenAI(
        api_key=settings.llm_api_key,
        base_url=settings.llm_base_url,
        timeout=25.0,
        max_retries=0,
    )


def _history(db: Session, user_id: int, session_id: str, limit: int = 10) -> list[dict[str, str]]:
    rows = db.scalars(
        select(ChatMessage)
        .where(ChatMessage.user_id == user_id, ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
        .limit(limit)
    ).all()
    ordered = list(reversed(rows))
    return [
        {"role": "assistant" if row.role == "assistant" else "user", "content": row.content}
        for row in ordered
    ]


def _run_llm(
    db: Session,
    user: User,
    message: str,
    session_id: str,
) -> tuple[str, list[dict[str, Any]]]:
    context = financial_context(db, user)
    client = _llm_client()
    messages: list[dict[str, Any]] = [
        {"role": "system", "content": SYSTEM_PROMPT + "\n\nKonteks keuangan saat ini:\n" + _context_text(context)},
        *_history(db, user.id, session_id, 8),
        {"role": "user", "content": message},
    ]

    executed: list[dict[str, Any]] = []
    for _round in range(4):
        response = client.chat.completions.create(
            model=settings.llm_model,
            messages=messages,
            tools=TOOL_SCHEMAS,
            tool_choice="auto",
            temperature=0.6,
            max_tokens=900,
        )
        choice = response.choices[0].message
        if not choice.tool_calls:
            return (choice.content or "").strip() or _offline_chat(db, user, message), executed

        messages.append(
            {
                "role": "assistant",
                "content": choice.content or "",
                "tool_calls": [
                    {
                        "id": call.id,
                        "type": "function",
                        "function": {
                            "name": call.function.name,
                            "arguments": call.function.arguments,
                        },
                    }
                    for call in choice.tool_calls
                ],
            }
        )
        for call in choice.tool_calls:
            try:
                arguments = json.loads(call.function.arguments or "{}")
            except json.JSONDecodeError:
                arguments = {}
            result = execute_tool(call.function.name, db, user, arguments)
            executed.append(
                {
                    "tool": call.function.name,
                    "status": "ok" if result.get("ok") else "error",
                    "summary": result.get("summary", ""),
                    "payload": result.get("payload"),
                    "emotion": result.get("emotion", "neutral"),
                }
            )
            messages.append(
                {
                    "role": "tool",
                    "tool_call_id": call.id,
                    "content": json.dumps(
                        {
                            "ok": result.get("ok"),
                            "summary": result.get("summary"),
                            "payload": result.get("payload"),
                        },
                        ensure_ascii=False,
                        default=str,
                    )[:12000],
                }
            )

    return _offline_chat(db, user, message), executed


# ---------------------------------------------------------------------------
# Main entry points
# ---------------------------------------------------------------------------
def _resolve_emotion(
    db: Session,
    user: User,
    intent: str,
    actions: list[dict[str, Any]],
    message: str,
) -> str:
    """Map the outcome of a turn to LISA's CRT emotion state."""
    context = financial_context(db, user)
    transactions: list[dict[str, Any]] = []
    for action in actions:
        payload = action.get("payload") or {}
        if payload.get("type") == "transactions_created":
            transactions.extend(payload.get("transactions") or [])
        if any(item.get("is_anomaly") for item in (payload.get("transactions") or [])):
            return "alert"
        if payload.get("type") == "budget_updated":
            budget = payload.get("budget") or {}
            if float(budget.get("usage_percentage") or 0) >= 80:
                return "alert"

    if any(item.get("type") == "income" for item in transactions):
        return "happy"
    if any(g.get("is_completed") for g in context["goals"] if isinstance(g, dict)):
        if intent == "savings_deposit":
            return "happy"

    savings_rate = (
        context["month_net"] / context["month_income"] * 100.0
        if context["month_income"] > 0
        else 0.0
    )
    if intent == "savings_deposit":
        return "happy"
    if intent in {"analytics_query", "ml_forecast", "general_chat"} and savings_rate > 20:
        return "happy"

    if intent in {"crud_create", "general_chat"} and transactions:
        local_hour = (datetime.now(timezone.utc).hour + 7) % 24
        late_night = local_hour >= 22 or local_hour <= 4
        titles = " ".join(str(item.get("title", "")).lower() for item in transactions)
        splurge_words = ("kopi", "coffee", "delivery", "gofood", "grabfood", "shopeefood")
        if late_night:
            return "sarcastic"
        if any(word in titles for word in splurge_words):
            week_start = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
            week_start = week_start.replace(day=max(1, week_start.day - 7))
            recent_splurges = int(
                db.scalar(
                    select(func.count(Transaction.id)).where(
                        Transaction.user_id == user.id,
                        Transaction.type == "expense",
                        Transaction.transaction_date >= week_start,
                        func.lower(Transaction.title).contains("kopi"),
                    )
                )
                or 0
            )
            if recent_splurges >= 7:
                return "sarcastic"

    if intent in {"budget_set", "anomaly_audit"} and context["budget_alerts"]:
        return "alert"
    return "neutral"


def ask_lisa(
    db: Session,
    user: User,
    message: str,
    session_id: str = "main",
) -> dict[str, Any]:
    message = message.strip()
    user_row = ChatMessage(
        user_id=user.id,
        session_id=session_id,
        role="user",
        content=message,
        intent_type="chat",
        emotion_state="neutral",
    )
    db.add(user_row)
    db.commit()
    db.refresh(user_row)

    intent = detect_intent(message)
    actions: list[dict[str, Any]] = []
    reply = ""

    if settings.llm_api_key:
        try:
            reply, actions = _run_llm(db, user, message, session_id)
        except Exception as exc:  # noqa: BLE001 - graceful offline fallback
            logger.warning("LLM gagal, fallback offline: %s", exc)
            reply = ""

    if not reply:
        plan, intent = _plan_offline(db, user, message)
        for tool_name, arguments in plan:
            result = execute_tool(tool_name, db, user, arguments)
            actions.append(
                {
                    "tool": tool_name,
                    "status": "ok" if result.get("ok") else "error",
                    "summary": result.get("summary", ""),
                    "payload": result.get("payload"),
                    "emotion": result.get("emotion", "neutral"),
                }
            )
        reply = _offline_reply(intent, [action for action in actions])
        if not reply:
            reply = _offline_chat(db, user, message)

    emotion = _resolve_emotion(db, user, intent, actions, message)
    suggested = SUGGESTIONS.get(intent, SUGGESTIONS["general_chat"])
    payload = {
        "actions": [{k: v for k, v in action.items() if k != "emotion"} for action in actions],
        "suggestions": suggested,
        "context": {
            "intent": intent,
            "llm": bool(settings.llm_api_key),
        },
    }

    assistant_row = ChatMessage(
        user_id=user.id,
        session_id=session_id,
        role="assistant",
        content=reply,
        intent_type=intent,
        action_payload=json.dumps(payload, ensure_ascii=False, default=str),
        emotion_state=emotion,
    )
    db.add(assistant_row)
    db.commit()
    db.refresh(assistant_row)

    return {
        "message_id": assistant_row.id,
        "user_message_id": user_row.id,
        "reply": reply,
        "intent_type": intent,
        "emotion_state": emotion,
        "executed_actions": payload["actions"],
        "suggested_followups": suggested,
        "created_at": assistant_row.created_at,
    }


async def stream_lisa(
    db: Session,
    user: User,
    message: str,
    session_id: str = "main",
):
    """Yield SSE frames for the chat UI: status, tool_result, token, done."""
    yield _sse("status", {"state": "thinking", "label": "LISA sedang membaca maksudmu..."})
    await asyncio.sleep(0)

    answer = await asyncio.to_thread(ask_lisa, db, user, message, session_id)

    for action in answer["executed_actions"]:
        yield _sse(
            "status",
            {
                "state": "executing_tool",
                "tool": action.get("tool"),
                "label": f"Mengeksekusi {action.get('tool')}...",
            },
        )
        await asyncio.sleep(0.02)
        yield _sse("tool_result", action)
        await asyncio.sleep(0.02)

    text = answer["reply"]
    yield _sse("status", {"state": "speaking", "label": "LISA menyusun jawaban..."})
    words = re.findall(r"\S+\s*", text)
    chunk: list[str] = []
    for word in words:
        chunk.append(word)
        if len("".join(chunk)) >= 24:
            yield _sse("token", {"text": "".join(chunk)})
            chunk = []
            await asyncio.sleep(0.018)
    if chunk:
        yield _sse("token", {"text": "".join(chunk)})

    yield _sse(
        "done",
        {
            "message_id": answer["message_id"],
            "reply": answer["reply"],
            "intent_type": answer["intent_type"],
            "emotion_state": answer["emotion_state"],
            "executed_actions": answer["executed_actions"],
            "suggested_followups": answer["suggested_followups"],
            "created_at": answer["created_at"].isoformat(),
        },
    )


def _sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False, default=str)}\n\n"


def chat_history(db: Session, user_id: int, session_id: str, limit: int = 100) -> list[ChatMessage]:
    rows = db.scalars(
        select(ChatMessage)
        .where(ChatMessage.user_id == user_id, ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
        .limit(limit)
    ).all()
    return list(rows)


def clear_history(db: Session, user_id: int, session_id: str) -> int:
    rows = db.scalars(
        select(ChatMessage).where(
            ChatMessage.user_id == user_id, ChatMessage.session_id == session_id
        )
    ).all()
    for row in rows:
        db.delete(row)
    db.commit()
    return len(rows)

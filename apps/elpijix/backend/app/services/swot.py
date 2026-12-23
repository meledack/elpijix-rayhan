"""Data-driven SWOT analysis built from live stocks, finance, and ML telemetry."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import CategoryBudget, CylinderOrder, CylinderStock, RecurringRule, SavingsGoal, Transaction
from .common import local_now, month_bounds, month_key
from .ml_engine import ML_BACKEND, MODEL_VERSION, build_bundle, insights_payload

FINISHED_ORDER_STATUSES = ("Selesai", "Dibatalkan")
RECURRING_PER_MONTH = {"daily": 30.0, "weekly": 30.0 / 7.0, "monthly": 1.0}


def _clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return round(max(low, min(high, float(value))), 1)


def _int(value: float | int) -> str:
    return f"{int(round(value)):,}".replace(",", ".")


def _dec(value: float, digits: int = 1) -> str:
    return f"{value:.{digits}f}".replace(".", ",")


def _rp(value: float) -> str:
    absolute = abs(value)
    if absolute >= 1_000_000_000:
        return f"Rp {_dec(value / 1_000_000_000, 1)} M"
    if absolute >= 1_000_000:
        return f"Rp {_dec(value / 1_000_000, 1)} jt"
    if absolute >= 1_000:
        return f"Rp {_int(value / 1_000)} rb"
    return f"Rp {_int(value)}"


def _short_variant(name: str) -> str:
    return name.replace(" (Melon)", "")


def _item(tag: str, title: str, detail: str, score: float, metric: str) -> dict[str, Any]:
    return {"tag": tag, "title": title, "detail": detail, "score": _clamp(score), "metric": metric}


def _quadrant(label: str, items: list[dict[str, Any]]) -> dict[str, Any]:
    score = round(sum(item["score"] for item in items) / len(items), 1) if items else 0.0
    return {"label": label, "score": score, "items": items}


def _stock_data(db: Session) -> dict[str, Any]:
    rows = db.execute(select(CylinderStock)).scalars().all()
    full = sum(int(row.full_cylinders or 0) for row in rows)
    empty = sum(int(row.empty_cylinders or 0) for row in rows)
    capacity = sum(int(row.max_capacity or 0) for row in rows)
    total = full + empty
    pangkalan = sorted({row.pangkalan_name for row in rows if row.pangkalan_name})
    buckets: dict[str, dict[str, Any]] = {}
    for row in rows:
        bucket = buckets.setdefault(row.variant, {"full": 0, "empty": 0, "capacity": 0, "pangkalan": set()})
        bucket["full"] += int(row.full_cylinders or 0)
        bucket["empty"] += int(row.empty_cylinders or 0)
        bucket["capacity"] += int(row.max_capacity or 0)
        bucket["pangkalan"].add(row.pangkalan_name)
    variants: list[dict[str, Any]] = []
    for name, bucket in buckets.items():
        variant_capacity = bucket["capacity"]
        variants.append(
            {
                "variant": name,
                "short": _short_variant(name),
                "full": bucket["full"],
                "empty": bucket["empty"],
                "capacity": variant_capacity,
                "pangkalan_count": len(bucket["pangkalan"]),
                "utilization_percent": _clamp(bucket["full"] / variant_capacity * 100) if variant_capacity else 0.0,
            }
        )
    weakest = min(variants, key=lambda item: item["utilization_percent"]) if variants else None
    return {
        "rows": len(rows),
        "pangkalan": pangkalan,
        "pangkalan_count": len(pangkalan),
        "variant_count": len(variants),
        "variants": variants,
        "full": full,
        "empty": empty,
        "capacity": capacity,
        "total": total,
        "headroom": max(capacity - full, 0),
        "utilization_percent": _clamp(full / capacity * 100) if capacity else 0.0,
        "ready_percent": _clamp(full / total * 100) if total else 0.0,
        "empty_percent": _clamp(empty / total * 100) if total else 0.0,
        "weakest": weakest,
    }


def _finance_data(db: Session) -> dict[str, Any]:
    transaction_count = int(db.execute(select(func.count(Transaction.id))).scalar_one())
    income = float(
        db.execute(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(Transaction.type == "income")
        ).scalar_one()
    )
    expense = float(
        db.execute(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(Transaction.type == "expense")
        ).scalar_one()
    )
    anomalies = int(
        db.execute(select(func.count(Transaction.id)).where(Transaction.is_anomaly.is_(True))).scalar_one()
    )
    orders_total = int(db.execute(select(func.count(CylinderOrder.id))).scalar_one())
    active_orders = int(
        db.execute(
            select(func.count(CylinderOrder.id)).where(CylinderOrder.status.notin_(FINISHED_ORDER_STATUSES))
        ).scalar_one()
    )

    goal_rows = db.execute(select(SavingsGoal)).scalars().all()
    goals = [
        {
            "name": row.name,
            "target": float(row.target_amount or 0.0),
            "current": float(row.current_amount or 0.0),
            "progress": _clamp((float(row.current_amount or 0.0) / float(row.target_amount)) * 100)
            if row.target_amount
            else 0.0,
        }
        for row in goal_rows
    ]
    goal_current = sum(goal["current"] for goal in goals)
    goal_target = sum(goal["target"] for goal in goals)
    goal_progress = _clamp(goal_current / goal_target * 100) if goal_target else 0.0

    now = local_now()
    start, end = month_bounds(now)
    budget_rows = db.execute(
        select(CategoryBudget).where(CategoryBudget.month == month_key(now))
    ).scalars().all()
    budget_limit = sum(float(row.monthly_limit or 0.0) for row in budget_rows)
    spent_month = float(
        db.execute(
            select(func.coalesce(func.sum(Transaction.amount), 0.0)).where(
                Transaction.type == "expense",
                Transaction.transaction_date >= start,
                Transaction.transaction_date < end,
            )
        ).scalar_one()
    )

    recurring_rows = db.execute(select(RecurringRule).where(RecurringRule.is_active.is_(True))).scalars().all()
    monthly_expense = sum(
        float(row.amount or 0.0) * RECURRING_PER_MONTH.get(row.frequency, 1.0)
        for row in recurring_rows
        if row.type == "expense"
    )
    return {
        "transactions": {
            "count": transaction_count,
            "income": round(income, 2),
            "expense": round(expense, 2),
            "anomalies": anomalies,
        },
        "orders": {"total": orders_total, "active": active_orders},
        "goals": {
            "items": goals,
            "count": len(goals),
            "current": round(goal_current, 2),
            "target": round(goal_target, 2),
            "progress_percent": goal_progress,
        },
        "budgets": {
            "count": len(budget_rows),
            "month": month_key(now),
            "monthly_limit": round(budget_limit, 2),
            "spent_month": round(spent_month, 2),
        },
        "recurring": {
            "active": len(recurring_rows),
            "monthly_expense": round(monthly_expense, 2),
        },
    }


def _ml_data(db: Session, transaction_count: int, anomalies: int) -> dict[str, Any]:
    info: dict[str, Any] = {
        "engine": ML_BACKEND,
        "model_version": MODEL_VERSION,
        "data_available": False,
        "transaction_count": transaction_count,
        "anomaly_count": anomalies,
        "accuracy_percent": 0.0,
        "forecast_7_total": None,
        "forecast_30_total": None,
    }
    try:
        bundle = build_bundle(db, scan=False)
        payload = insights_payload()
        metrics = payload.get("expense_metrics") or {}
        forecast_7 = payload.get("forecast_7") or {}
        forecast_30 = payload.get("forecast_30") or {}
        info.update(
            {
                "engine": ML_BACKEND,
                "model_version": MODEL_VERSION,
                "data_available": bool(bundle.data_available),
                "transaction_count": int(bundle.transaction_count),
                "anomaly_count": int(bundle.anomaly_count),
                "accuracy_percent": _clamp(max(0.0, min(1.0, float(metrics.get("r2") or 0.0))) * 100),
                "forecast_7_total": round(float(forecast_7.get("predicted_total") or 0.0), 2),
                "forecast_30_total": round(float(forecast_30.get("predicted_total") or 0.0), 2),
            }
        )
    except Exception:
        info["engine"] = "unavailable"
    return info


def build_swot(db: Session) -> dict[str, Any]:
    stocks = _stock_data(db)
    finance = _finance_data(db)
    tx = finance["transactions"]
    goals = finance["goals"]
    budgets = finance["budgets"]
    recurring = finance["recurring"]
    ml = _ml_data(db, tx["count"], tx["anomalies"])

    full = stocks["full"]
    empty = stocks["empty"]
    capacity = stocks["capacity"]
    total = stocks["total"]
    utilization = stocks["utilization_percent"]
    ready = stocks["ready_percent"]
    empty_percent = stocks["empty_percent"]
    headroom = stocks["headroom"]
    pangkalan_count = stocks["pangkalan_count"]
    variant_count = stocks["variant_count"]
    weakest = stocks["weakest"]
    weakest_short = weakest["short"] if weakest else "LPG 3 kg"
    variant_names = ", ".join(item["short"] for item in stocks["variants"]) or "belum ada varian"
    transaction_count = tx["count"]
    anomalies = tx["anomalies"]
    goal_count = goals["count"]
    goal_progress = goals["progress_percent"]
    goal_current = goals["current"]
    goal_target = goals["target"]
    budget_count = budgets["count"]
    recurring_count = recurring["active"]
    monthly_expense = recurring["monthly_expense"]

    strengths: list[dict[str, Any]] = []
    weaknesses: list[dict[str, Any]] = []
    opportunities: list[dict[str, Any]] = []
    threats: list[dict[str, Any]] = []

    if total > 0:
        strengths.append(
            _item(
                "Stok",
                f"{_int(full)} tabung isi siap jual",
                f"{_dec(ready)}% dari {_int(total)} tabung beredar berstatus isi dan tersebar di {pangkalan_count} pangkalan.",
                ready,
                f"{_int(full)}/{_int(total)} isi",
            )
        )
    if pangkalan_count > 0:
        strengths.append(
            _item(
                "Jaringan",
                f"{pangkalan_count} pangkalan aktif · {variant_count} varian LPG",
                f"Portofolio {variant_names} menjangkau segmen rumah tangga hingga usaha di {pangkalan_count} lokasi.",
                72 + min(variant_count, 3) * 4 + min(pangkalan_count, 3) * 3,
                f"{pangkalan_count} lokasi",
            )
        )
    if goal_count > 0:
        strengths.append(
            _item(
                "Keuangan",
                f"Dana target terkumpul {_rp(goal_current)}",
                f"{_dec(goal_progress)}% dari total target {_rp(goal_target)} pada {goal_count} target aktif.",
                max(goal_progress, 35.0),
                f"{_dec(goal_progress)}% tercapai",
            )
        )
    if budget_count > 0 or recurring_count > 0:
        strengths.append(
            _item(
                "Perencanaan",
                f"{budget_count} anggaran & {recurring_count} jadwal rutin aktif",
                f"Batas anggaran bulan ini {_rp(budgets['monthly_limit'])}; jadwal rutin memberi visibilitas beban operasional.",
                60 + min(budget_count, 5) * 3 + min(recurring_count, 6) * 2,
                f"{budget_count} kategori",
            )
        )

    if transaction_count == 0:
        weaknesses.append(
            _item(
                "Pembukuan",
                "Buku kas penjualan masih nol",
                "Belum ada transaksi pemasukan atau pengeluaran tercatat sehingga margin, arus kas, dan performa penjualan belum terukur.",
                92,
                "0 transaksi",
            )
        )
    else:
        expense_ratio = (tx["expense"] / tx["income"] * 100) if tx["income"] > 0 else 100.0
        weaknesses.append(
            _item(
                "Pembukuan",
                f"Pengeluaran {_dec(min(expense_ratio, 999))}% dari pemasukan",
                f"Total pemasukan {_rp(tx['income'])} dan pengeluaran {_rp(tx['expense'])} dari {transaction_count} transaksi tercatat.",
                min(95.0, max(20.0, expense_ratio)),
                f"{transaction_count} transaksi",
            )
        )
    if capacity > 0:
        weaknesses.append(
            _item(
                "Stok",
                f"Kapasitas stok baru terisi {_dec(utilization)}%",
                f"{_int(full)} dari {_int(capacity)} slot terisi; tersisa {_int(headroom)} slot yang belum termanfaatkan.",
                100 - utilization,
                f"{_int(headroom)} slot kosong",
            )
        )
    if empty > 0:
        weaknesses.append(
            _item(
                "Operasional",
                f"{_int(empty)} tabung kosong menunggu isi ulang",
                f"{_dec(empty_percent)}% dari stok beredar berstatus kosong; perputaran melambat jika tidak segera ditebus ke SPPBE.",
                empty_percent,
                f"{_int(empty)} kosong",
            )
        )
    if weakest and weakest["utilization_percent"] < 60:
        weaknesses.append(
            _item(
                "Stok",
                f"Varian {weakest_short} baru terisi {_dec(weakest['utilization_percent'])}%",
                f"Stok {_int(weakest['full'])} dari kapasitas {_int(weakest['capacity'])} tabung; paling rendah di antara {variant_count} varian.",
                100 - weakest["utilization_percent"],
                f"{_int(weakest['full'])}/{_int(weakest['capacity'])}",
            )
        )
    if goal_count == 0:
        weaknesses.append(
            _item(
                "Keuangan",
                "Belum ada target dana",
                "Target dana belum ditetapkan sehingga prioritas modal belum terukur.",
                70,
                "0 target",
            )
        )
    else:
        below = [goal for goal in goals["items"] if goal["progress"] < 65]
        if below:
            lowest = min(goals["items"], key=lambda goal: goal["progress"])
            weaknesses.append(
                _item(
                    "Keuangan",
                    f"{len(below)} dari {goal_count} target di bawah 65%",
                    f"Terendah: {lowest['name']} ({_dec(lowest['progress'])}% dari {_rp(lowest['target'])}).",
                    100 - goal_progress,
                    f"{_dec(goal_progress)}% total",
                )
            )

    if headroom > 0:
        opportunities.append(
            _item(
                "Kapasitas",
                f"{_int(headroom)} slot stok siap diisi",
                f"Utilitas kapasitas {_dec(utilization)}% memberi ruang menambah persediaan saat permintaan naik.",
                100 - utilization,
                f"{_int(headroom)} slot",
            )
        )
    if variant_count > 0:
        opportunities.append(
            _item(
                "Pasar",
                "Tiga segmen pasar dalam satu pangkalan",
                "LPG 3 kg (subsidi), Bright Gas 5,5 kg, dan Elpiji 12 kg membuka segmen rumah tangga, UMKM, dan usaha.",
                78,
                f"{variant_count} varian",
            )
        )
    if goal_count > 0:
        best = max(goals["items"], key=lambda goal: goal["progress"])
        opportunities.append(
            _item(
                "Keuangan",
                f"{best['name']} sudah {_dec(best['progress'])}%",
                "Dana target hampir tercapai dan siap dialokasikan untuk menambah stok atau mempercepat penebusan LO.",
                max(best["progress"], 45.0),
                f"{_dec(best['progress'])}%",
            )
        )
    if ml["data_available"]:
        opportunities.append(
            _item(
                "ML",
                "Model ML aktif untuk prakiraan & audit",
                f"Akurasi periode uji {_dec(ml['accuracy_percent'])}%; proyeksi pengeluaran 7 hari ke depan {_rp(ml['forecast_7_total'] or 0.0)}.",
                max(55.0, ml["accuracy_percent"]),
                f"akurasi {_dec(ml['accuracy_percent'])}%",
            )
        )
    else:
        opportunities.append(
            _item(
                "ML",
                "Mesin ML & LISA siap setelah transaksi pertama",
                f"Pipeline {ml['engine']} (model v{ml['model_version']}) untuk prakiraan, anomali, dan simulasi sudah berjalan; tinggal data penjualan untuk dilatih.",
                60,
                "siap dilatih",
            )
        )

    if recurring_count > 0:
        threats.append(
            _item(
                "Biaya",
                f"Beban rutin ±{_rp(monthly_expense)}/bulan",
                f"{recurring_count} jadwal rutin aktif (penebusan LO, BBM, upah, perawatan, retribusi) harus ditutup pendapatan penjualan.",
                55.0 + monthly_expense / 1_000_000,
                f"{_rp(monthly_expense)}/bln",
            )
        )
    else:
        threats.append(
            _item(
                "Biaya",
                "Belum ada jadwal beban rutin tercatat",
                "Beban operasional belum terjadwal sehingga risiko arus kas sulit dipantau.",
                45,
                "0 jadwal",
            )
        )
    if empty > 0:
        threats.append(
            _item(
                "Pasokan",
                f"Ketergantungan penebusan {_int(empty)} tabung kosong",
                f"Keterlambatan pasokan SPPBE/Pertamina dapat menahan penjualan karena hanya {_int(full)} tabung isi yang tersedia.",
                50.0 + empty_percent / 2,
                f"{_int(empty)} kosong",
            )
        )
    else:
        threats.append(
            _item(
                "Pasokan",
                "Ketergantungan pasokan SPPBE/Pertamina",
                "Ketersediaan stok bergantung pada jadwal penebusan LO berikutnya.",
                50,
                "pasokan eksternal",
            )
        )
    if ml["data_available"]:
        forecast_30 = float(ml["forecast_30_total"] or 0.0)
        threats.append(
            _item(
                "ML",
                f"Proyeksi pengeluaran 30 hari {_rp(forecast_30)}",
                f"Model ML memperkirakan pengeluaran {_rp(forecast_30)} dalam 30 hari ke depan (akurasi {_dec(ml['accuracy_percent'])}%); pastikan penjualan menutup biaya.",
                50.0 + (forecast_30 / max(monthly_expense, 1.0)) * 8,
                f"{_rp(forecast_30)}/30 hari",
            )
        )
    else:
        threats.append(
            _item(
                "Data",
                "Prediksi permintaan belum terlatih",
                "Tanpa riwayat transaksi, model ML belum dapat memperkirakan permintaan sehingga risiko overstock atau kehabisan stok meningkat.",
                76,
                "0 transaksi",
            )
        )
    if anomalies > 0 and transaction_count > 0:
        rate = anomalies / transaction_count * 100
        threats.append(
            _item(
                "Audit",
                f"{anomalies} transaksi terindikasi anomali",
                f"Rasio anomali {_dec(rate)}% dari {transaction_count} transaksi; perlu ditinjau untuk mencegah penimbunan atau salah catat.",
                45.0 + rate,
                f"{anomalies} kasus",
            )
        )
    else:
        threats.append(
            _item(
                "Kepatuhan",
                "Pengawasan kuota subsidi & penimbunan",
                "Pemantauan kuota subsidi dan pola transaksi tetap diperlukan agar tidak terjadi penyimpangan saat volume naik.",
                52,
                "pengawasan rutin",
            )
        )

    capital_phrase = f"dana target {_rp(goal_current)}" if goal_count else "perencanaan target yang belum diisi"
    if transaction_count == 0:
        summary = (
            f"Stok {_int(full)} tabung isi dan {capital_phrase} menjadi modal utama. "
            f"Prioritas: mencatat transaksi penjualan, mengisi ulang {_int(empty)} tabung kosong, "
            f"dan menutup beban rutin {_rp(monthly_expense)}/bulan."
        )
    else:
        summary = (
            f"Stok {_int(full)} tabung isi ({_dec(ready)}% siap jual) dan {transaction_count} transaksi tercatat menjadi dasar analisis. "
            f"Fokus pada margin, penutupan beban rutin {_rp(monthly_expense)}/bulan, dan pengawasan {anomalies} indikasi anomali."
        )

    def strategy(title: str, detail: str) -> dict[str, str]:
        return {"title": title, "detail": detail}

    strategies = {
        "so": [
            strategy(
                f"Maksimalkan {_int(full)} tabung isi untuk menangkap permintaan",
                f"Fokuskan penjualan pada varian dengan stok terkuat sambil menjaga ketersediaan di {pangkalan_count} pangkalan.",
            ),
            strategy(
                f"Percepat penebusan LO dengan {capital_phrase}",
                f"Gunakan dana yang sudah terkumpul ({_dec(goal_progress)}% dari target) untuk mengisi {_int(headroom)} slot kapasitas saat permintaan naik.",
            ),
        ],
        "wo": [
            strategy(
                "Aktifkan pencatatan transaksi harian",
                f"Catat penjualan dan pengeluaran agar {budget_count} anggaran kategori serta {goal_count} target dana dapat dievaluasi dengan data nyata.",
            ),
            strategy(
                f"Isi ulang {_int(empty)} tabung kosong dan tambah stok {weakest_short}",
                f"Prioritaskan penebusan varian {weakest_short} ({_int(weakest['full']) if weakest else 0} dari {_int(weakest['capacity']) if weakest else 0} tabung) agar kapasitas terpakai.",
            ),
        ],
        "st": [
            strategy(
                f"Gunakan stok siap jual untuk menutup beban rutin {_rp(monthly_expense)}/bulan",
                f"Stok {_int(full)} tabung isi menjadi buffer sambil menjaga arus kas terhadap {recurring_count} jadwal rutin aktif.",
            ),
            strategy(
                "Terapkan audit anomali sejak transaksi pertama",
                "Aktifkan pemindaian anomali ML agar penimbunan, selisih kas, dan transaksi menyimpang terdeteksi dini.",
            ),
        ],
        "wt": [
            strategy(
                "Catat penjualan pertama untuk melatih model ML"
                if transaction_count == 0
                else "Perbarui model ML secara berkala",
                "Tanpa riwayat transaksi, prakiraan permintaan dan peringatan stok dini belum dapat diandalkan."
                if transaction_count == 0
                else "Jalankan retrain setelah transaksi baru agar prakiraan dan deteksi anomali tetap akurat.",
            ),
            strategy(
                "Tetapkan prioritas penebusan LO dan batas risiko stok",
                f"Pantau rasio tabung kosong ({_dec(empty_percent)}%) dan jaga varian {weakest_short} tetap di atas 50% kapasitas.",
            ),
        ],
    }

    quadrants = {
        "strengths": _quadrant("Strengths (Kekuatan)", strengths),
        "weaknesses": _quadrant("Weaknesses (Kelemahan)", weaknesses),
        "opportunities": _quadrant("Opportunities (Peluang)", opportunities),
        "threats": _quadrant("Threats (Ancaman)", threats),
    }
    data_basis = {
        "stocks": stocks,
        **finance,
        "ml": ml,
    }
    return {
        "generated_at": datetime.now(timezone.utc),
        "summary": summary,
        "scores": {key: quadrant["score"] for key, quadrant in quadrants.items()},
        "quadrants": quadrants,
        "strategies": strategies,
        "data_basis": data_basis,
    }

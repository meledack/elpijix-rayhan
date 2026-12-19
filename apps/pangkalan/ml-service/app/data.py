from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import numpy as np

from . import db
from .config import settings


@dataclass
class Dataset:
    orders: list[dict[str, Any]]
    customers: list[dict[str, Any]]
    products: list[dict[str, Any]]
    daily: list[dict[str, Any]]
    rfm: list[dict[str, Any]]
    mode: str
    reason: str | None
    quality: dict[str, Any]


def _now() -> date:
    return datetime.now(ZoneInfo(settings.timezone_name)).date()


def _as_date(value: Any) -> date | None:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        try:
            return date.fromisoformat(value[:10])
        except ValueError:
            return None
    return None


def _as_int(value: Any, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _as_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _prepare_orders(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    prepared: list[dict[str, Any]] = []

    for row in rows:
        order_date = _as_date(row.get("tanggal"))
        if order_date is None:
            continue

        item = dict(row)
        item["tanggal"] = order_date
        item["pesanan_id"] = _as_int(row.get("pesanan_id"))
        item["pelanggan_id"] = _as_int(row.get("pelanggan_id"), -1)
        item["produk_id"] = _as_int(row.get("produk_id"))
        item["jumlah"] = max(0.0, _as_float(row.get("jumlah")))
        item["harga_satuan"] = max(0.0, _as_float(row.get("harga_satuan")))
        item["subtotal"] = max(0.0, _as_float(row.get("subtotal")))
        item["total"] = max(0.0, _as_float(row.get("total")))
        item["nama_pelanggan"] = row.get("nama_pelanggan") or "Pelanggan Umum"
        item["kode_pelanggan"] = row.get("kode_pelanggan") or "PLG-UMUM"
        item["nama_produk"] = row.get("nama_produk") or "Produk"
        item["satuan"] = row.get("satuan") or "tabung"
        prepared.append(item)

    prepared.sort(key=lambda item: (item["tanggal"], item["pesanan_id"]))
    return prepared


def _synthetic_dataset() -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]], str]:
    """Buat data simulasi deterministik untuk demonstrasi model saat data asli minim."""
    rng = np.random.default_rng(settings.random_seed)
    end = _now()
    start = end - timedelta(days=settings.demo_days - 1)

    profiles: list[dict[str, Any]] = []
    for index in range(settings.demo_customers):
        if index < 18:
            profiles.append({"kind": "loyal", "interval": (5, 8), "start": (0, 12), "stop": None})
        elif index < 34:
            profiles.append({"kind": "regular", "interval": (10, 16), "start": (0, 24), "stop": None})
        elif index < 48:
            profiles.append({"kind": "occasional", "interval": (20, 35), "start": (0, 40), "stop": None})
        elif index < 58:
            profiles.append({"kind": "new", "interval": (8, 14), "start": (settings.demo_days - 40, settings.demo_days - 18), "stop": None})
        else:
            profiles.append({"kind": "churned", "interval": (9, 16), "start": (0, 18), "stop": (70, 115)})

    customer_rows: list[dict[str, Any]] = []
    order_rows: list[dict[str, Any]] = []
    order_id = 900000

    for index, profile in enumerate(profiles, start=1):
        customer_id = index
        name = f"Pelanggan Demo {index:02d}"
        code = f"DEMO-{index:03d}"

        begin = start + timedelta(days=int(rng.integers(profile["start"][0], profile["start"][1] + 1)))
        stop = end if profile["stop"] is None else end - timedelta(days=int(rng.integers(profile["stop"][0], profile["stop"][1] + 1)))
        if begin > stop:
            begin = stop - timedelta(days=7)

        interval_low, interval_high = profile["interval"]
        current = begin
        first_order: date | None = None

        while current <= stop:
            # Akhir pekan dan awal bulan sedikit lebih ramai.
            probability = 0.83
            if current.weekday() >= 5:
                probability += 0.09
            if current.day in {1, 2, 25, 26, 27, 28, 29, 30, 31}:
                probability += 0.06
            probability = min(0.97, probability)

            if rng.random() <= probability:
                order_id += 1
                quantity = int(1 + rng.poisson(1.15))
                if profile["kind"] == "loyal" and rng.random() < 0.45:
                    quantity += 1
                quantity = max(1, min(6, quantity))
                price = 22000
                subtotal = quantity * price
                if first_order is None:
                    first_order = current
                order_rows.append(
                    {
                        "pesanan_id": order_id,
                        "nomor_pesanan": f"DEMO-{order_id}",
                        "tanggal": current,
                        "pelanggan_id": customer_id,
                        "status": "selesai",
                        "total": subtotal,
                        "jenis_pesanan": "antar" if rng.random() < 0.55 else "ambil",
                        "produk_id": 1,
                        "jumlah": quantity,
                        "harga_satuan": price,
                        "subtotal": subtotal,
                        "nama_produk": "Tabung Gas Elpiji 3 kg",
                        "satuan": "tabung",
                        "harga_jual": price,
                        "nama_pelanggan": name,
                        "kode_pelanggan": code,
                    }
                )

            jitter = int(rng.integers(-2, 3))
            current = current + timedelta(days=max(3, int(rng.integers(interval_low, interval_high + 1)) + jitter))

        registered = (
            first_order - timedelta(days=int(rng.integers(1, 25)))
            if first_order is not None
            else end - timedelta(days=int(rng.integers(1, 40)))
        )
        customer_rows.append(
            {
                "id": customer_id,
                "kode_pelanggan": code,
                "nama": name,
                "telepon": f"0812{index:04d}{index:04d}",
                "alamat": f"Jl. Simulasi No. {index}",
                "tanggal_daftar": registered.isoformat(),
                "status": "aktif",
            }
        )

    products = [
        {
            "id": 1,
            "kode_produk": "GAS3KG",
            "nama_produk": "Tabung Gas Elpiji 3 kg",
            "satuan": "tabung",
            "harga_beli": 18500,
            "harga_jual": 22000,
            "stok": 350,
            "stok_minimal": 25,
            "is_aktif": 1,
        }
    ]

    reason = (
        "Data transaksi asli belum mencapai ambang minimum untuk model ML. "
        f"Dataset simulasi {settings.demo_days} hari dan {settings.demo_customers} pelanggan "
        "dipakai agar seluruh model dapat dilatih dan diuji. Angka simulasi tidak boleh "
        "dipakai sebagai keputusan bisnis nyata."
    )

    return _prepare_orders(order_rows), customer_rows, products, reason


def _daily_frame(orders: list[dict[str, Any]]) -> list[dict[str, Any]]:
    by_date: dict[date, dict[str, Any]] = {}

    for row in orders:
        aggregate = by_date.setdefault(row["tanggal"], {"qty": 0.0, "revenue": 0.0, "orders": set()})
        aggregate["qty"] += float(row["jumlah"])
        aggregate["revenue"] += float(row["subtotal"])
        aggregate["orders"].add(row["pesanan_id"])

    if by_date:
        start = min(by_date)
        end = max(max(by_date), _now())
    else:
        start = end = _now()

    daily: list[dict[str, Any]] = []
    current = start
    while current <= end:
        aggregate = by_date.get(current)
        daily.append(
            {
                "tanggal": current,
                "qty": float(aggregate["qty"]) if aggregate else 0.0,
                "revenue": float(aggregate["revenue"]) if aggregate else 0.0,
                "orders": len(aggregate["orders"]) if aggregate else 0,
                "dow": current.weekday(),
                "is_weekend": int(current.weekday() >= 5),
                "date": current.isoformat(),
            }
        )
        current += timedelta(days=1)

    return daily


def _rfm_frame(orders: list[dict[str, Any]], customers: list[dict[str, Any]]) -> list[dict[str, Any]]:
    now = _now()
    grouped: dict[int, dict[str, Any]] = {}

    for row in orders:
        customer_id = int(row["pelanggan_id"])
        if customer_id <= 0:
            continue

        aggregate = grouped.setdefault(
            customer_id,
            {
                "first_order": row["tanggal"],
                "last_order": row["tanggal"],
                "orders": set(),
                "orders_30d": set(),
                "orders_90d": set(),
                "monetary": 0.0,
                "qty": 0.0,
            },
        )
        aggregate["first_order"] = min(aggregate["first_order"], row["tanggal"])
        aggregate["last_order"] = max(aggregate["last_order"], row["tanggal"])
        aggregate["orders"].add(row["pesanan_id"])
        aggregate["monetary"] += float(row["subtotal"])
        aggregate["qty"] += float(row["jumlah"])

        if row["tanggal"] >= now - timedelta(days=29):
            aggregate["orders_30d"].add(row["pesanan_id"])
        if row["tanggal"] >= now - timedelta(days=89):
            aggregate["orders_90d"].add(row["pesanan_id"])

    rfm: list[dict[str, Any]] = []
    for customer in customers:
        customer_id = _as_int(customer.get("id"), -1)
        aggregate = grouped.get(customer_id)

        if aggregate:
            frequency = len(aggregate["orders"])
            monetary = float(aggregate["monetary"])
            qty = float(aggregate["qty"])
            first_order = aggregate["first_order"]
            last_order = aggregate["last_order"]
            recency_days = max(0, (now - last_order).days)
            tenure_days = max(0, (last_order - first_order).days)
            avg_order_value = monetary / max(1, frequency)
            avg_days_between = tenure_days / (frequency - 1) if frequency > 1 else float(tenure_days)
            orders_30d = len(aggregate["orders_30d"])
            orders_90d = len(aggregate["orders_90d"])
            has_orders = 1
        else:
            frequency = 0
            monetary = 0.0
            qty = 0.0
            first_order = None
            last_order = None
            recency_days = 9999
            tenure_days = 0
            avg_order_value = 0.0
            avg_days_between = 0.0
            orders_30d = 0
            orders_90d = 0
            has_orders = 0

        rfm.append(
            {
                "pelanggan_id": customer_id,
                "nama": customer.get("nama") or "Pelanggan",
                "kode_pelanggan": customer.get("kode_pelanggan") or "-",
                "telepon": customer.get("telepon"),
                "status": customer.get("status"),
                "first_order": first_order.isoformat() if first_order else None,
                "last_order": last_order.isoformat() if last_order else None,
                "frequency": frequency,
                "monetary": monetary,
                "qty": qty,
                "avg_order_value": avg_order_value,
                "recency_days": recency_days,
                "tenure_days": tenure_days,
                "orders_30d": orders_30d,
                "orders_90d": orders_90d,
                "avg_days_between": avg_days_between,
                "has_orders": has_orders,
            }
        )

    rfm.sort(key=lambda item: (-item["has_orders"], -item["monetary"], -item["frequency"]))
    return rfm


def build_dataset() -> Dataset:
    raw_orders = _prepare_orders(db.load_orders())
    customers = db.load_customers()
    products = db.load_products()

    real_order_ids = {row["pesanan_id"] for row in raw_orders}
    real_dates = {row["tanggal"] for row in raw_orders}
    real_customer_ids = {row["pelanggan_id"] for row in raw_orders if row["pelanggan_id"] > 0}
    real_revenue = sum(float(row["subtotal"]) for row in raw_orders)

    quality = {
        "real_orders": len(real_order_ids),
        "real_days": len(real_dates),
        "real_customers": len(real_customer_ids),
        "real_revenue": round(real_revenue, 2),
        "min_orders": settings.min_real_orders,
        "min_days": settings.min_real_days,
        "min_customers": settings.min_real_customers,
        "is_sufficient": (
            len(real_order_ids) >= settings.min_real_orders
            and len(real_dates) >= settings.min_real_days
            and len(real_customer_ids) >= settings.min_real_customers
        ),
    }

    use_demo = False
    reason = None
    if settings.data_mode == "demo":
        use_demo = True
        reason = "ML_DATA_MODE=demo: seluruh model memakai dataset simulasi."
    elif settings.data_mode == "auto" and not quality["is_sufficient"] and settings.demo_fallback:
        use_demo = True

    if use_demo:
        orders, demo_customers, demo_products, demo_reason = _synthetic_dataset()
        reason = reason or demo_reason
        customers = demo_customers
        products = demo_products
        mode = "demo"
    else:
        orders = raw_orders
        mode = "real"
        if not quality["is_sufficient"]:
            reason = "Data asli belum mencapai ambang ideal; model memakai fallback statistik bila perlu."

    order_ids = {row["pesanan_id"] for row in orders}
    customer_ids = {row["pelanggan_id"] for row in orders if row["pelanggan_id"] > 0}
    dataset_dates = {row["tanggal"] for row in orders}
    dataset_revenue = sum(float(row["subtotal"]) for row in orders)

    quality["mode"] = mode
    quality["reason"] = reason
    quality["dataset_orders"] = len(order_ids)
    quality["dataset_customers"] = len(customer_ids)
    quality["dataset_days"] = len(dataset_dates)
    quality["dataset_revenue"] = round(dataset_revenue, 2)

    daily = _daily_frame(orders)
    rfm = _rfm_frame(orders, customers)

    return Dataset(
        orders=orders,
        customers=customers,
        products=products,
        daily=daily,
        rfm=rfm,
        mode=mode,
        reason=reason,
        quality=quality,
    )

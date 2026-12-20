"""Deterministic 180-day LPG-only demo seeder.

Only official ELPIJI-X categories, cylinder variants, and Palembang pangkalan
operations are generated. Five statistically deliberate anomalies are embedded
so the anomaly pillar has an immediate, explainable signal.
"""

from __future__ import annotations

import random
from datetime import date, datetime, time, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import settings
from .geo import PANGKALAN_GEO
from .models import (
    AuditLog,
    CategoryBudget,
    ChatMessage,
    CylinderOrder,
    CylinderStock,
    RecurringRule,
    SavingsGoal,
    Transaction,
    User,
    CYLINDER_THEME_COLORS,
    category_for_variant,
    generate_order_code,
)
from .security import hash_password
from .services.common import TZ, local_now, month_bounds, month_key, shift_month

CUSTOMERS = [
    "Toko Bu Yati",
    "Ibu Sri RT 04",
    "UMKM Laundry Pak Andi",
    "Toko Sederhana 30 Ilir",
    "Salon Ibu Ani",
    "Pangkalan Sinar Gas",
    "Toko Sembako Cahaya",
    "Ibu Dewi Jakabaring",
    "Warung Sembako Bukit Besar",
    "Agen Melon Sejahtera",
]
DISTRICTS = [
    "Ilir Barat II",
    "Seberang Ulu I",
    "Jakabaring",
    "Bukit Besar",
    "Sukarami",
]
VENDORS = [
    "SPPBE Melon Sejahtera",
    "PT Pertamina Patra Niaga",
    "SPPBE Sinar Energi",
    "Agen Elpiji 12 kg Palembang",
]


def _utc(day: date, hour: int = 9, minute: int = 0) -> datetime:
    return datetime.combine(day, time(hour=hour, minute=minute), tzinfo=TZ).astimezone(timezone.utc)


def _payment(rng: random.Random) -> str:
    return rng.choices(
        ["QRIS", "Tunai / Cash", "Transfer Bank", "SeaBank", "GoPay", "DANA"],
        weights=[44, 31, 9, 4, 6, 6],
        k=1,
    )[0]


def _add_transaction(
    db: Session,
    *,
    user_id: int,
    title: str,
    amount: float,
    tx_type: str,
    category: str,
    day: date,
    hour: int,
    variant: str = "Non-Tabung / Operasional",
    qty: int = 0,
    payment_method: str = "Tunai / Cash",
    counterparty_name: str = "",
    notes: str | None = None,
    tags: list[str] | None = None,
    source: str = "seed",
    is_anomaly: bool = False,
    anomaly_score: float = 0.0,
    anomaly_reason: str | None = None,
    order_id: int | None = None,
) -> Transaction:
    minute = sum(ord(char) for char in title) % 60
    if day == local_now().date():
        current_local = local_now()
        if hour > current_local.hour or (hour == current_local.hour and minute > current_local.minute):
            hour = max(0, current_local.hour - 1)
            minute = max(0, current_local.minute - 1)
    row = Transaction(
        user_id=user_id,
        title=title,
        amount=round(float(amount), 2),
        type=tx_type,
        category=category,
        cylinder_variant=variant,
        cylinder_qty=qty,
        payment_method=payment_method,
        counterparty_name=counterparty_name,
        notes=notes,
        tags=tags or ["seed"],
        is_anomaly=is_anomaly,
        anomaly_score=anomaly_score,
        anomaly_reason=anomaly_reason,
        ml_confidence=0.0,
        source=source,
        transaction_date=_utc(day, hour, minute),
        order_id=order_id,
    )
    db.add(row)
    return row


def seed_if_empty(db: Session) -> bool:
    existing = db.execute(select(func.count(User.id))).scalar_one()
    if existing:
        return False
    rng = random.Random(20261211)
    today = local_now().date()
    password_hash = hash_password(settings.demo_password)

    admin = User(
        full_name="Rahmat Hidayat",
        email="admin@elpijix.id",
        hashed_password=password_hash,
        role="admin",
        organization_name="PT Energi Melon Sejahtera",
        avatar_initials="RH",
        monthly_income_target=320_000_000,
        monthly_expense_limit=210_000_000,
        monthly_subsidy_quota=0,
        preferred_nav_style="floating_button",
    )
    petugas = User(
        full_name="Siti Puspita",
        email="petugas@elpijix.id",
        hashed_password=password_hash,
        role="petugas",
        organization_name="Pangkalan Berkah Gas",
        avatar_initials="SP",
        monthly_income_target=120_000_000,
        monthly_expense_limit=78_000_000,
        monthly_subsidy_quota=0,
        preferred_nav_style="neon_lens",
    )
    warga = User(
        full_name="Budi Santoso",
        email="warga@elpijix.id",
        hashed_password=password_hash,
        role="warga",
        organization_name="Rumah Tangga RT 04",
        avatar_initials="BS",
        nik_masked="W-0442-7731",
        monthly_income_target=9_000_000,
        monthly_expense_limit=7_000_000,
        monthly_subsidy_quota=10,
        preferred_nav_style="liquid_glass",
    )
    db.add_all([admin, petugas, warga])

    # Akun seeder tambahan dengan email yang diminta; password "password".
    # Akun demo bawaan di atas tetap dipertahankan untuk jembatan dasbor Laravel.
    password_seeder = hash_password("password")
    db.add_all([
        User(
            full_name="Gugugaga Admin",
            email="gugugaga@gmail.com",
            hashed_password=password_seeder,
            role="admin",
            organization_name="PT Energi Melon Sejahtera",
            avatar_initials="GA",
            monthly_income_target=320_000_000,
            monthly_expense_limit=210_000_000,
            monthly_subsidy_quota=0,
            preferred_nav_style="floating_button",
        ),
        User(
            full_name="Haijamet Petugas",
            email="haijamet@gmail.com",
            hashed_password=password_seeder,
            role="petugas",
            organization_name="Pangkalan Berkah Gas",
            avatar_initials="HP",
            monthly_income_target=120_000_000,
            monthly_expense_limit=78_000_000,
            monthly_subsidy_quota=0,
            preferred_nav_style="neon_lens",
        ),
        User(
            full_name="Warga Elpiji",
            email="warga@gmail.com",
            hashed_password=password_seeder,
            role="warga",
            organization_name="Rumah Tangga RT 04",
            avatar_initials="WE",
            nik_masked="W-0442-7731",
            monthly_income_target=9_000_000,
            monthly_expense_limit=7_000_000,
            monthly_subsidy_quota=10,
            preferred_nav_style="liquid_glass",
        ),
    ])
    db.flush()

    stocks = [
        CylinderStock(
            variant="LPG 3 kg (Melon)",
            full_cylinders=218,
            empty_cylinders=96,
            max_capacity=400,
            unit_price=20_000,
            pangkalan_name="Pangkalan Berkah Gas",
            district="Ilir Barat II",
            address="Jl. Rambutan Dalam No.1453, 30 Ilir, Palembang",
            is_primary=True,
        ),
        CylinderStock(
            variant="Bright Gas 5.5 kg",
            full_cylinders=64,
            empty_cylinders=28,
            max_capacity=120,
            unit_price=95_000,
            pangkalan_name="Pangkalan Berkah Gas",
            district="Ilir Barat II",
            address="Jl. Rambutan Dalam No.1453, 30 Ilir, Palembang",
            is_primary=True,
        ),
        CylinderStock(
            variant="Elpiji 12 kg",
            full_cylinders=42,
            empty_cylinders=18,
            max_capacity=90,
            unit_price=195_000,
            pangkalan_name="Pangkalan Berkah Gas",
            district="Ilir Barat II",
            address="Jl. Rambutan Dalam No.1453, 30 Ilir, Palembang",
            is_primary=True,
        ),
        CylinderStock(
            variant="LPG 3 kg (Melon)",
            full_cylinders=86,
            empty_cylinders=40,
            max_capacity=180,
            unit_price=20_000,
            pangkalan_name="Sinar Gas Seberang Ulu",
            district="Seberang Ulu I",
            address="Jl. K.H. Wahid Hasyim No.88, Palembang",
            is_primary=False,
        ),
        CylinderStock(
            variant="Bright Gas 5.5 kg",
            full_cylinders=22,
            empty_cylinders=9,
            max_capacity=60,
            unit_price=95_000,
            pangkalan_name="Sinar Gas Seberang Ulu",
            district="Seberang Ulu I",
            address="Jl. K.H. Wahid Hasyim No.88, Palembang",
            is_primary=False,
        ),
        CylinderStock(
            variant="Elpiji 12 kg",
            full_cylinders=12,
            empty_cylinders=6,
            max_capacity=40,
            unit_price=195_000,
            pangkalan_name="Sinar Gas Seberang Ulu",
            district="Seberang Ulu I",
            address="Jl. K.H. Wahid Hasyim No.88, Palembang",
            is_primary=False,
        ),
        CylinderStock(
            variant="LPG 3 kg (Melon)",
            full_cylinders=54,
            empty_cylinders=31,
            max_capacity=150,
            unit_price=20_000,
            pangkalan_name="Melon Jaya Jakabaring",
            district="Jakabaring",
            address="Jl. Gubernur H.A. Bastari No.12, Palembang",
            is_primary=False,
        ),
        CylinderStock(
            variant="Bright Gas 5.5 kg",
            full_cylinders=18,
            empty_cylinders=7,
            max_capacity=50,
            unit_price=95_000,
            pangkalan_name="Melon Jaya Jakabaring",
            district="Jakabaring",
            address="Jl. Gubernur H.A. Bastari No.12, Palembang",
            is_primary=False,
        ),
        CylinderStock(
            variant="Elpiji 12 kg",
            full_cylinders=9,
            empty_cylinders=4,
            max_capacity=30,
            unit_price=195_000,
            pangkalan_name="Melon Jaya Jakabaring",
            district="Jakabaring",
            address="Jl. Gubernur H.A. Bastari No.12, Palembang",
            is_primary=False,
        ),
    ]
    for stock in stocks:
        stock.theme_color = CYLINDER_THEME_COLORS.get(stock.variant, "#475569")
        stock.short_label = {
            "LPG 3 kg (Melon)": "Melon 3 kg",
            "Bright Gas 5.5 kg": "Bright Gas 5.5 kg",
            "Elpiji 12 kg": "Elpiji 12 kg",
        }.get(stock.variant, "Operasional")
        stock.weight_kg = {"LPG 3 kg (Melon)": 3.0, "Bright Gas 5.5 kg": 5.5, "Elpiji 12 kg": 12.0}.get(stock.variant, 0.0)
        stock.fill_percent = (
            round(stock.full_cylinders / stock.max_capacity * 100, 2) if stock.max_capacity else 0.0
        )
    db.add_all(stocks)
    db.flush()

    for stock in stocks:
        coords = PANGKALAN_GEO.get(stock.pangkalan_name)
        if coords:
            stock.latitude, stock.longitude = coords

    transactions: list[Transaction] = []
    for offset in range(settings.seed_days - 1, -1, -1):
        day = today - timedelta(days=offset)
        weekend = day.weekday() >= 5
        payday = day.day >= 25 or day.day <= 3
        demand_boost = 1.28 if weekend else 1.0
        demand_boost *= 1.18 if payday else 1.0

        melon_qty = max(3, int(rng.gauss(16 * demand_boost, 5)))
        melon = _add_transaction(
            db,
            user_id=petugas.id,
            title=f"Penjualan {melon_qty} tabung LPG 3 kg (Melon) - {rng.choice(CUSTOMERS)}",
            amount=melon_qty * 20_000,
            tx_type="income",
            category="Penjualan LPG 3 kg (Melon)",
            day=day,
            hour=rng.randint(7, 19),
            variant="LPG 3 kg (Melon)",
            qty=melon_qty,
            payment_method=_payment(rng),
            counterparty_name=rng.choice(CUSTOMERS),
            tags=["penjualan", "melon"],
        )
        transactions.append(melon)
        if offset % 2 == 0:
            bright_qty = max(1, int(rng.gauss(4 * demand_boost, 2)))
            transactions.append(
                _add_transaction(
                    db,
                    user_id=petugas.id,
                    title=f"Penjualan {bright_qty} tabung Bright Gas 5.5 kg - {rng.choice(CUSTOMERS)}",
                    amount=bright_qty * 95_000,
                    tx_type="income",
                    category="Penjualan Bright Gas 5.5 kg",
                    day=day,
                    hour=rng.randint(8, 19),
                    variant="Bright Gas 5.5 kg",
                    qty=bright_qty,
                    payment_method=_payment(rng),
                    counterparty_name=rng.choice(CUSTOMERS),
                    tags=["penjualan", "bright-gas"],
                )
            )
        if offset % 3 == 0:
            heavy_qty = max(1, int(rng.gauss(2.4, 1.1)))
            transactions.append(
                _add_transaction(
                    db,
                    user_id=petugas.id,
                    title=f"Penjualan {heavy_qty} tabung Elpiji 12 kg - {rng.choice(CUSTOMERS)}",
                    amount=heavy_qty * 195_000,
                    tx_type="income",
                    category="Penjualan Elpiji 12 kg",
                    day=day,
                    hour=rng.randint(9, 18),
                    variant="Elpiji 12 kg",
                    qty=heavy_qty,
                    payment_method=_payment(rng),
                    counterparty_name=rng.choice(CUSTOMERS),
                    tags=["penjualan", "elpiji-12"],
                )
            )
        if offset % 5 == 0:
            deposit_qty = rng.randint(10, 48)
            transactions.append(
                _add_transaction(
                    db,
                    user_id=petugas.id,
                    title=f"Deposit & tukar {deposit_qty} tabung kosong",
                    amount=deposit_qty * 3_000,
                    tx_type="income",
                    category="Deposit & Tukar Tabung",
                    day=day,
                    hour=rng.randint(8, 17),
                    payment_method=_payment(rng),
                    counterparty_name="Warga & UMKM sekitar pangkalan",
                    tags=["deposit", "tukar-tabung"],
                )
            )
        if day.weekday() == 0:
            transactions.append(
                _add_transaction(
                    db,
                    user_id=admin.id,
                    title="Insentif & margin distribusi mingguan agen",
                    amount=rng.randint(1_200_000, 2_600_000),
                    tx_type="income",
                    category="Insentif & Margin Distribusi",
                    day=day,
                    hour=10,
                    payment_method="Transfer Bank",
                    counterparty_name="PT Pertamina Patra Niaga",
                    tags=["insentif", "agen"],
                )
            )

        if offset % 7 == 0:
            lo_qty = rng.randint(45, 95)
            transactions.append(
                _add_transaction(
                    db,
                    user_id=petugas.id,
                    title=f"Penebusan LO Pertamina {lo_qty} tabung melon",
                    amount=lo_qty * 18_000,
                    tx_type="expense",
                    category="Penebusan LO Pertamina / SPPBE",
                    day=day,
                    hour=rng.randint(6, 10),
                    variant="LPG 3 kg (Melon)",
                    qty=lo_qty,
                    payment_method="Transfer Bank",
                    counterparty_name=rng.choice(VENDORS),
                    tags=["penebusan-lo"],
                )
            )
        if offset % 2 == 0:
            transactions.append(
                _add_transaction(
                    db,
                    user_id=petugas.id,
                    title=f"BBM truk distribusi rute {rng.choice(DISTRICTS)}",
                    amount=rng.randint(180_000, 430_000),
                    tx_type="expense",
                    category="Operasional Armada & BBM Truk",
                    day=day,
                    hour=rng.randint(6, 16),
                    payment_method=rng.choice(["Tunai / Cash", "QRIS", "SeaBank"]),
                    counterparty_name="SPBU Bukit Besar",
                    tags=["bbm", "armada"],
                )
            )
        if day.weekday() == 5:
            crew = rng.randint(3, 7)
            transactions.append(
                _add_transaction(
                    db,
                    user_id=petugas.id,
                    title=f"Upah bongkar muat {crew} petugas",
                    amount=crew * 85_000,
                    tx_type="expense",
                    category="Bongkar Muat & Upah Petugas",
                    day=day,
                    hour=17,
                    payment_method="Tunai / Cash",
                    counterparty_name="Tim bongkar muat pangkalan",
                    tags=["upah", "bongkar-muat"],
                )
            )
        if offset % 20 == 0:
            seals = rng.randint(8, 26)
            transactions.append(
                _add_transaction(
                    db,
                    user_id=petugas.id,
                    title=f"Perawatan katup & seal {seals} tabung",
                    amount=rng.randint(240_000, 720_000),
                    tx_type="expense",
                    category="Perawatan Katup, Seal & Uji Tabung",
                    day=day,
                    hour=14,
                    payment_method="Tunai / Cash",
                    counterparty_name="Bengkel tabung Sinar Teknik",
                    tags=["perawatan", "seal"],
                )
            )
        if day.day == 1:
            transactions.append(
                _add_transaction(
                    db,
                    user_id=petugas.id,
                    title="Retribusi & keamanan pangkalan bulanan",
                    amount=250_000,
                    tx_type="expense",
                    category="Retribusi & Keamanan Pangkalan",
                    day=day,
                    hour=8,
                    payment_method="Tunai / Cash",
                    counterparty_name="Kelurahan 30 Ilir",
                    tags=["retribusi"],
                )
            )
        if offset % 3 == 0:
            household_qty = rng.randint(1, 2)
            transactions.append(
                _add_transaction(
                    db,
                    user_id=warga.id,
                    title=f"Beli {household_qty} tabung melon di Pangkalan Berkah Gas",
                    amount=household_qty * 20_000,
                    tx_type="expense",
                    category="Penjualan LPG 3 kg (Melon)",
                    day=day,
                    hour=rng.randint(16, 20),
                    variant="LPG 3 kg (Melon)",
                    qty=household_qty,
                    payment_method=rng.choice(["Tunai / Cash", "QRIS", "DANA"]),
                    counterparty_name="Pangkalan Berkah Gas",
                    tags=["rumah-tangga", "melon"],
                    source="seed",
                )
            )

    # Five deliberate, explainable statistical anomalies.
    anomaly_specs = [
        {
            "offset": 150,
            "title": "Pembelian Mendadak 88 Tabung LPG 3 kg (Indikasi Penimbunan)",
            "amount": 1_760_000,
            "type": "expense",
            "category": "Penebusan LO Pertamina / SPPBE",
            "variant": "LPG 3 kg (Melon)",
            "qty": 88,
            "hour": 22,
            "vendor": "SPPBE Melon Sejahtera",
            "score": 0.97,
            "reason": "Volume 88 tabung dalam satu transaksi, lebih tinggi dari pola harian penebusan. Indikasi penimbunan.",
        },
        {
            "offset": 120,
            "title": "Perawatan Darurat Kompresor SPPBE",
            "amount": 4_750_000,
            "type": "expense",
            "category": "Perawatan Katup, Seal & Uji Tabung",
            "variant": "Non-Tabung / Operasional",
            "qty": 0,
            "hour": 23,
            "vendor": "CV Teknik Sinar Energi",
            "score": 0.94,
            "reason": "Nominal 7,1 kali rata-rata perawatan dan dicatat di luar jam operasional.",
        },
        {
            "offset": 90,
            "title": "Penjualan Melon Volume Ganda Malam Hari",
            "amount": 4_000_000,
            "type": "income",
            "category": "Penjualan LPG 3 kg (Melon)",
            "variant": "LPG 3 kg (Melon)",
            "qty": 200,
            "hour": 23,
            "vendor": "Pembeli tanpa identitas",
            "score": 0.92,
            "reason": "Penjualan 200 tabung pada pukul 23:00 WIB menyimpang dari pola harian.",
        },
        {
            "offset": 45,
            "title": "BBM Truk Rute Luar Kota Tanpa Surat Jalan",
            "amount": 2_300_000,
            "type": "expense",
            "category": "Operasional Armada & BBM Truk",
            "variant": "Non-Tabung / Operasional",
            "qty": 0,
            "hour": 4,
            "vendor": "SPBU Tanpa Nama",
            "score": 0.88,
            "reason": "Nominal 5,7 kali rata-rata BBM harian dan tidak memiliki surat jalan.",
        },
        {
            "offset": 12,
            "title": "Upah Bongkar Muat 12 Petugas",
            "amount": 3_600_000,
            "type": "expense",
            "category": "Bongkar Muat & Upah Petugas",
            "variant": "Non-Tabung / Operasional",
            "qty": 0,
            "hour": 2,
            "vendor": "Tim bongkar muat pangkalan",
            "score": 0.86,
            "reason": "Jumlah petugas 2,4 kali pola normal dan dicatat di luar jam kerja.",
        },
    ]
    for spec in anomaly_specs:
        day = today - timedelta(days=spec["offset"])
        transactions.append(
            _add_transaction(
                db,
                user_id=petugas.id,
                title=spec["title"],
                amount=spec["amount"],
                tx_type=spec["type"],
                category=spec["category"],
                day=day,
                hour=spec["hour"],
                variant=spec["variant"],
                qty=spec["qty"],
                payment_method="Transfer Bank",
                counterparty_name=spec["vendor"],
                notes="Ditandai otomatis oleh audit anomali ELPIJI-X.",
                tags=["anomali", "audit"],
                is_anomaly=True,
                anomaly_score=spec["score"],
                anomaly_reason=spec["reason"],
            )
        )

    db.add_all(transactions)
    db.flush()

    primary_melon = stocks[0]
    orders: list[CylinderOrder] = []
    order_specs = [
        ("Selesai", 14, 2, "Jl. Merdeka No.21, 30 Ilir", "QRIS"),
        ("Selesai", 9, 1, "Jl. Demang Lebar Daun No.7", "Tunai / Cash"),
        ("Diantar", 1, 1, "Jl. Basuki Rahmat No.45", "QRIS"),
        ("Diproses", 0, 2, "Jl. Kapten A. Rivai No.18", "GoPay"),
        ("Menunggu", 0, 1, "Jl. Radial No.9, Jakabaring", "DANA"),
        ("Dibatalkan", 4, 1, "Jl. Sudirman No.3", "QRIS"),
    ]
    for status, days_ago, qty, address, payment in order_specs:
        created_day = today - timedelta(days=days_ago)
        order = CylinderOrder(
            order_code=generate_order_code(),
            warga_id=warga.id,
            warga_name=warga.full_name,
            nik_verified=False,
            stock_id=primary_melon.id,
            cylinder_variant="LPG 3 kg (Melon)",
            quantity=qty,
            total_price=round(qty * 20_000, 2),
            payment_method=payment,
            status=status,
            delivery_address=address,
            notes="Pesanan demo warga Palembang.",
            created_at=_utc(created_day, 9, 30),
            updated_at=_utc(created_day, 11, 0),
            completed_at=_utc(created_day, 13, 0) if status == "Selesai" else None,
        )
        db.add(order)
        orders.append(order)
    db.flush()
    start, _end = month_bounds(local_now())
    warga.used_subsidy_quota = sum(
        order.quantity
        for order in orders
        if order.cylinder_variant == "LPG 3 kg (Melon)"
        and order.status not in {"Dibatalkan"}
        and (order.created_at is None or order.created_at >= start)
    )
    for order in orders:
        if order.status != "Selesai":
            continue
        created = order.created_at
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        tx = _add_transaction(
            db,
            user_id=petugas.id,
            title=f"Penjualan {order.quantity} Tabung LPG 3 kg (Melon) - {warga.full_name}",
            amount=order.total_price,
            tx_type="income",
            category="Penjualan LPG 3 kg (Melon)",
            day=created.astimezone(TZ).date(),
            hour=13,
            variant="LPG 3 kg (Melon)",
            qty=order.quantity,
            payment_method=order.payment_method,
            counterparty_name=warga.full_name,
            notes=f"Pesanan #{order.id} · {order.delivery_address}",
            tags=["pesanan-warga", "otomatis"],
            order_id=order.id,
        )
        transactions.append(tx)
    db.flush()

    goals = [
        SavingsGoal(
            user_id=admin.id,
            name="Dana Penebusan LO 1.000 Tabung Melon",
            target_amount=20_000_000,
            current_amount=14_600_000,
            deadline=today + timedelta(days=75),
        ),
        SavingsGoal(
            user_id=admin.id,
            name="Peremajaan Truk Angkut LPG",
            target_amount=180_000_000,
            current_amount=64_000_000,
            deadline=today + timedelta(days=420),
        ),
        SavingsGoal(
            user_id=admin.id,
            name="Cadangan Tabung Bright Gas 5.5 kg",
            target_amount=9_500_000,
            current_amount=6_080_000,
            deadline=today + timedelta(days=120),
        ),
        SavingsGoal(
            user_id=admin.id,
            name="Dana Darurat Pangkalan",
            target_amount=50_000_000,
            current_amount=47_500_000,
            deadline=today + timedelta(days=260),
        ),
        SavingsGoal(
            user_id=warga.id,
            name="Dana Tabung Cadangan Rumah",
            target_amount=600_000,
            current_amount=320_000,
            deadline=today + timedelta(days=90),
        ),
    ]
    db.add_all(goals)

    current_month = month_key(today)
    budget_specs = [
        ("Penebusan LO Pertamina / SPPBE", 80_000_000),
        ("Operasional Armada & BBM Truk", 12_000_000),
        ("Bongkar Muat & Upah Petugas", 6_000_000),
        ("Perawatan Katup, Seal & Uji Tabung", 4_000_000),
        ("Retribusi & Keamanan Pangkalan", 1_500_000),
    ]
    db.add_all(
        [
            CategoryBudget(
                user_id=admin.id,
                category=category,
                monthly_limit=limit,
                month=current_month,
            )
            for category, limit in budget_specs
        ]
    )

    recurring_specs = [
        ("Penebusan LO mingguan", 2_400_000, "expense", "Penebusan LO Pertamina / SPPBE", "LPG 3 kg (Melon)", 130, "Transfer Bank", "weekly", today + timedelta(days=2)),
        ("BBM truk harian", 350_000, "expense", "Operasional Armada & BBM Truk", "Non-Tabung / Operasional", 0, "SeaBank", "daily", today),
        ("Upah bongkar muat", 650_000, "expense", "Bongkar Muat & Upah Petugas", "Non-Tabung / Operasional", 0, "Tunai / Cash", "weekly", today + timedelta(days=3)),
        ("Perawatan seal bulanan", 450_000, "expense", "Perawatan Katup, Seal & Uji Tabung", "Non-Tabung / Operasional", 0, "Tunai / Cash", "monthly", today + timedelta(days=10)),
        ("Retribusi keamanan", 250_000, "expense", "Retribusi & Keamanan Pangkalan", "Non-Tabung / Operasional", 0, "Tunai / Cash", "monthly", today + timedelta(days=5)),
        ("Setoran margin agen", 1_200_000, "income", "Insentif & Margin Distribusi", "Non-Tabung / Operasional", 0, "Transfer Bank", "monthly", shift_month(today, 1)),
    ]
    db.add_all(
        [
            RecurringRule(
                user_id=admin.id,
                title=title,
                amount=amount,
                type=tx_type,
                category=category,
                cylinder_variant=variant,
                cylinder_qty=qty,
                payment_method=payment,
                counterparty_name="Operasional pangkalan",
                frequency=frequency,
                next_due=due,
                is_active=True,
            )
            for title, amount, tx_type, category, variant, qty, payment, frequency, due in recurring_specs
        ]
    )
    welcome = {
        admin.id: (
            "Selamat datang kembali, Pak Rahmat. Saya LISA. Saya sudah memeriksa 180 hari "
            "riwayat distribusi: ada 5 transaksi yang perlu diaudit. Mau saya ringkas?"
        ),
        petugas.id: (
            "Halo Bu Siti. Stok melon di Pangkalan Berkah Gas masih aman, tetapi dua pesanan "
            "warga menunggu diproses. Saya bisa bantu catat penjualan atau cek stok."
        ),
        warga.id: (
            "Halo Pak Budi. Kuota subsidi bulan ini tersedia. Mau cek stok melon terdekat "
            "atau pesan tabung untuk diantar?"
        ),
    }
    for user_id, content in welcome.items():
        db.add(
            ChatMessage(
                user_id=user_id,
                session_id="lisa-main",
                role="assistant",
                content=content,
                intent_type="greeting",
                action_payload=None,
                emotion_state="happy",
            )
        )

    for order in orders:
        if order.status == "Selesai":
            db.add(
                AuditLog(
                    user_id=petugas.id,
                    action="order.complete",
                    entity="cylinder_order",
                    entity_id=order.id,
                    detail={"status": "Selesai", "quantity": order.quantity, "seeded": True},
                )
            )
    db.add(
        AuditLog(
            user_id=admin.id,
            action="budget.seed",
            entity="category_budget",
            entity_id=None,
            detail={"month": current_month, "categories": len(budget_specs)},
        )
    )
    db.commit()
    return True

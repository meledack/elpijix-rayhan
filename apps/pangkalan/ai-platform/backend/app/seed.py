from __future__ import annotations

import random
from datetime import datetime, time, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import settings
from .constants import CATEGORY_COLORS
from .models import (
    AuditLog,
    CategoryBudget,
    ChatMessage,
    RecurringRule,
    SavingsGoal,
    Transaction,
    User,
)
from .security import hash_password

DEMO_NAME = "Adam Nugraha"

PAYMENTS = ["QRIS", "SeaBank", "GoPay", "DANA", "Cash", "Bank Transfer", "Kartu Kredit"]


def _r(value: float) -> float:
    """Round Rupiah amounts to the nearest hundred."""
    return float(round(value / 100.0) * 100)


def seed_database(db: Session) -> dict[str, object]:
    """Idempotently create the 180-day E-LPG Rayhan demo profile."""
    demo = db.scalar(select(User).where(User.email == settings.demo_email))

    if demo is not None:
        tx_count = db.scalar(
            select(func.count(Transaction.id)).where(Transaction.user_id == demo.id)
        ) or 0
        if tx_count > 0:
            return {
                "created": False,
                "user_id": demo.id,
                "transactions": tx_count,
                "message": "Database demo sudah terisi; seeder dilewati.",
            }

    if demo is None:
        demo = User(
            name=DEMO_NAME,
            email=settings.demo_email,
            password_hash=hash_password(settings.demo_password),
            currency="IDR",
            monthly_income_target=15_000_000,
            monthly_expense_limit=9_000_000,
            preferred_nav_style="liquid_glass",
            is_demo=True,
        )
        db.add(demo)
        db.flush()
    else:
        demo.password_hash = hash_password(settings.demo_password)
        demo.is_demo = True

    rng = random.Random(20261209)
    now = datetime.now().replace(hour=12, minute=0, second=0, microsecond=0)
    start_day = (now - timedelta(days=179)).replace(hour=7, minute=30)

    transactions: list[Transaction] = []

    def add(
        moment: datetime,
        title: str,
        amount: float,
        tx_type: str,
        category: str,
        payment: str,
        *,
        notes: str | None = None,
        tags: str | None = None,
        source: str = "seed",
        anomaly: tuple[bool, float, str] | None = None,
    ) -> None:
        is_anomaly, score, reason = anomaly if anomaly else (False, 0.0, None)
        transactions.append(
            Transaction(
                user_id=demo.id,
                title=title,
                amount=_r(amount),
                type=tx_type,
                category=category,
                payment_method=payment,
                notes=notes,
                tags=tags,
                transaction_date=moment,
                source=source,
                is_anomaly=is_anomaly,
                anomaly_score=score,
                anomaly_reason=reason,
                ml_confidence=0.0 if is_anomaly else 0.72,
                is_reviewed=False,
            )
        )

    # Deliberate statistical outliers, spread across the six months.
    anomaly_plan: dict[int, tuple[str, float, str, str]] = {
        150: ("Belanja Elektronik Mendadak", 4_850_000, "Belanja", "Kartu Kredit"),
        121: ("Jam Tangan Premium", 3_200_000, "Belanja", "Kartu Kredit"),
        93: ("Sneakers Limited Edition", 2_750_000, "Belanja", "QRIS"),
        58: ("Upgrade Handphone", 5_600_000, "Belanja", "Bank Transfer"),
        27: ("Dinner Anniversary Mewah", 1_950_000, "Makanan & Minuman", "Kartu Kredit"),
    }

    for offset in range(180):
        day = (start_day + timedelta(days=offset)).replace(
            hour=rng.randint(6, 21), minute=rng.choice([0, 10, 15, 20, 30, 40, 45])
        )
        days_ago = (now.date() - day.date()).days
        if day > now:
            continue

        # Monthly salary on the 25th.
        if day.day == 25:
            add(
                day.replace(hour=9, minute=0),
                "Gaji Bulanan",
                12_500_000,
                "income",
                "Gaji",
                "Bank Transfer",
                notes="Gaji tetap bulanan",
                tags="gaji,utama",
            )

        # Freelance and trading payouts a couple of times per month.
        if day.day in (8, 17) and rng.random() < 0.82:
            add(
                day.replace(hour=14, minute=20),
                rng.choice(["Proyek Freelance UI", "Payout Trading", "Jasa Desain Logo"]),
                rng.uniform(1_200_000, 4_200_000),
                "income",
                rng.choice(["Freelance", "Bonus & Trading"]),
                "SeaBank",
                tags="sampingan",
            )

        # Daily food & coffee rhythm.
        if rng.random() < 0.84:
            add(
                day.replace(hour=rng.choice([7, 8, 9]), minute=rng.choice([5, 15, 25, 40])),
                rng.choice(
                    [
                        "Kopi Kenangan",
                        "Kopi Susu Gula Aren",
                        "Americano Kantor",
                        "Kopi Janji Jiwa",
                        "Latte Takeaway",
                    ]
                ),
                rng.uniform(18_000, 38_000),
                "expense",
                "Makanan & Minuman",
                rng.choice(["QRIS", "GoPay", "DANA", "Cash"]),
                tags="kopi,harian",
            )
        if rng.random() < 0.9:
            add(
                day.replace(hour=12, minute=rng.choice([0, 15, 30, 45])),
                rng.choice(
                    [
                        "Makan Siang Warteg",
                        "Nasi Padang",
                        "Ayam Geprek",
                        "Bakso Urat",
                        "Soto Betawi",
                        "Nasi Goreng",
                    ]
                ),
                rng.uniform(22_000, 55_000),
                "expense",
                "Makanan & Minuman",
                rng.choice(["Cash", "QRIS", "GoPay"]),
                tags="makan,siang",
            )
        if rng.random() < 0.68:
            add(
                day.replace(hour=rng.choice([18, 19, 20]), minute=rng.choice([0, 20, 40])),
                rng.choice(
                    [
                        "Dinner Keluarga",
                        "Makan Malam Chinese Food",
                        "Pizza Delivery",
                        "Sate Ayam",
                        "Burger Delivery",
                    ]
                ),
                rng.uniform(35_000, 95_000),
                "expense",
                "Makanan & Minuman",
                rng.choice(["GoPay", "DANA", "Cash", "QRIS"]),
                tags="makan,malam",
            )

        # Transport / ride hailing.
        if rng.random() < 0.62:
            add(
                day.replace(hour=rng.choice([7, 8, 17, 18]), minute=rng.choice([0, 10, 30])),
                rng.choice(
                    ["Gojek ke Kantor", "Grab Pulang", "Bensin Pertalite", "Parkir & Tol"]
                ),
                rng.uniform(12_000, 48_000),
                "expense",
                "Transportasi",
                rng.choice(["GoPay", "DANA", "Cash", "QRIS"]),
                tags="transport",
            )

        # Weekly groceries.
        if day.weekday() == 5:
            add(
                day.replace(hour=10, minute=30),
                rng.choice(["Belanja Mingguan Superindo", "Sayur & Buah Pasar", "Stok Dapur"]),
                rng.uniform(180_000, 420_000),
                "expense",
                "Makanan & Minuman",
                rng.choice(["QRIS", "SeaBank", "Cash"]),
                tags="belanja,mingguan",
            )

        # Monthly bills.
        if day.day == 3:
            add(
                day.replace(hour=8, minute=0),
                "Listrik PLN",
                rng.uniform(380_000, 640_000),
                "expense",
                "Tagihan & Utilitas",
                "Bank Transfer",
                tags="tagihan,listrik",
            )
        if day.day == 5:
            add(
                day.replace(hour=8, minute=15),
                "Air PDAM",
                rng.uniform(120_000, 210_000),
                "expense",
                "Tagihan & Utilitas",
                "Bank Transfer",
                tags="tagihan,air",
            )
        if day.day == 10:
            add(
                day.replace(hour=8, minute=30),
                "Internet IndiHome",
                385_000,
                "expense",
                "Tagihan & Utilitas",
                "Bank Transfer",
                tags="tagihan,internet",
            )
        if day.day == 12:
            add(
                day.replace(hour=9, minute=0),
                "Spotify Premium",
                54_900,
                "expense",
                "Hiburan",
                "SeaBank",
                tags="langganan",
            )
        if day.day == 15:
            add(
                day.replace(hour=9, minute=10),
                "Netflix",
                186_000,
                "expense",
                "Hiburan",
                "Kartu Kredit",
                tags="langganan",
            )
        if day.day == 20:
            add(
                day.replace(hour=9, minute=20),
                "iCloud 200GB",
                49_000,
                "expense",
                "Tagihan & Utilitas",
                "Kartu Kredit",
                tags="langganan",
            )

        # Weekend lifestyle and occasional shopping/health/misc.
        if day.weekday() in (5, 6) and rng.random() < 0.48:
            add(
                day.replace(hour=rng.choice([13, 16, 19]), minute=rng.choice([0, 30])),
                rng.choice(["Nonton Bioskop", "Main Game Top Up", "Kafe & Nongkrong"]),
                rng.uniform(75_000, 320_000),
                "expense",
                "Hiburan",
                rng.choice(["QRIS", "GoPay", "Kartu Kredit"]),
                tags="hiburan,weekend",
            )
        if day.day == 21 and rng.random() < 0.8:
            add(
                day.replace(hour=15, minute=0),
                rng.choice(["Belanja Bulanan Tokopedia", "Skincare & Body Care", "Peralatan Rumah"]),
                rng.uniform(240_000, 850_000),
                "expense",
                "Belanja",
                rng.choice(["SeaBank", "Kartu Kredit", "QRIS"]),
                tags="belanja",
            )
        if rng.random() < 0.06:
            add(
                day.replace(hour=11, minute=0),
                rng.choice(["Vitamin & Obat", "Konsultasi Klinik", "Check-up Gigi"]),
                rng.uniform(90_000, 380_000),
                "expense",
                "Kesehatan",
                rng.choice(["Cash", "QRIS", "SeaBank"]),
                tags="kesehatan",
            )
        if rng.random() < 0.14:
            add(
                day.replace(hour=rng.choice([10, 14, 21]), minute=15),
                rng.choice(
                    ["Donasi Panti Asuhan", "Sedekah Jumat", "Top Up E-Wallet", "Laundry Kiloan"]
                ),
                rng.uniform(25_000, 120_000),
                "expense",
                "Donasi" if rng.random() < 0.4 else "Lainnya",
                rng.choice(["QRIS", "Cash", "GoPay"]),
                tags="lainnya",
            )

        # Big exam-month bonus.
        if day.day == 28 and rng.random() < 0.55:
            add(
                day.replace(hour=16, minute=0),
                "Bonus Proyek & Trading",
                rng.uniform(800_000, 2_800_000),
                "income",
                "Bonus & Trading",
                "SeaBank",
                tags="bonus",
            )

        if offset in anomaly_plan:
            title, amount, category, payment = anomaly_plan[offset]
            add(
                day.replace(hour=20, minute=10),
                title,
                amount,
                "expense",
                category,
                payment,
                notes="Transaksi besar di luar pola kebiasaan.",
                tags="anomali",
                anomaly=(
                    True,
                    round(rng.uniform(0.86, 0.98), 4),
                    "Pengeluaran Rp {:,} pada kategori {} jauh di atas median historis kategori ini.".format(
                        int(amount), category
                    ).replace(",", "."),
                ),
            )

    db.add_all(transactions)

    if not db.scalar(select(SavingsGoal.id).where(SavingsGoal.user_id == demo.id).limit(1)):
        db.add_all(
            [
                SavingsGoal(
                    user_id=demo.id,
                    title="MacBook Pro M4",
                    target_amount=32_000_000,
                    current_amount=12_800_000,
                    deadline=(now + timedelta(days=120)).date(),
                    accent_color="#00F5D4",
                    icon="laptop",
                ),
                SavingsGoal(
                    user_id=demo.id,
                    title="Dana Darurat 6 Bulan",
                    target_amount=30_000_000,
                    current_amount=22_500_000,
                    deadline=(now + timedelta(days=90)).date(),
                    accent_color="#8B5CF6",
                    icon="shield",
                ),
                SavingsGoal(
                    user_id=demo.id,
                    title="Motor Listrik",
                    target_amount=25_000_000,
                    current_amount=24_250_000,
                    deadline=(now + timedelta(days=45)).date(),
                    accent_color="#FF3B6B",
                    icon="bike",
                ),
                SavingsGoal(
                    user_id=demo.id,
                    title="Liburan Jepang",
                    target_amount=20_000_000,
                    current_amount=6_000_000,
                    deadline=(now + timedelta(days=240)).date(),
                    accent_color="#38BDF8",
                    icon="plane",
                ),
            ]
        )

    if not db.scalar(select(CategoryBudget.id).where(CategoryBudget.user_id == demo.id).limit(1)):
        budgets = [
            ("Makanan & Minuman", 2_500_000),
            ("Transportasi", 800_000),
            ("Belanja", 1_500_000),
            ("Tagihan & Utilitas", 1_200_000),
            ("Hiburan", 600_000),
            ("Kesehatan", 500_000),
            ("Pendidikan", 400_000),
            ("Cicilan & Utang", 1_000_000),
        ]
        db.add_all(
            [
                CategoryBudget(
                    user_id=demo.id,
                    category=category,
                    monthly_limit=limit,
                    alert_threshold_pct=80,
                )
                for category, limit in budgets
            ]
        )

    if not db.scalar(select(RecurringRule.id).where(RecurringRule.user_id == demo.id).limit(1)):
        db.add_all(
            [
                RecurringRule(
                    user_id=demo.id,
                    title="Gaji Bulanan",
                    amount=12_500_000,
                    type="income",
                    category="Gaji",
                    payment_method="Bank Transfer",
                    frequency="monthly",
                    next_run_date=(now + timedelta(days=16)).replace(hour=9, minute=0),
                ),
                RecurringRule(
                    user_id=demo.id,
                    title="Sewa Kos",
                    amount=1_200_000,
                    type="expense",
                    category="Tagihan & Utilitas",
                    payment_method="Bank Transfer",
                    frequency="monthly",
                    next_run_date=(now + timedelta(days=5)).replace(hour=8, minute=0),
                ),
                RecurringRule(
                    user_id=demo.id,
                    title="Internet IndiHome",
                    amount=385_000,
                    type="expense",
                    category="Tagihan & Utilitas",
                    payment_method="Bank Transfer",
                    frequency="monthly",
                    next_run_date=(now + timedelta(days=2)).replace(hour=8, minute=30),
                ),
                RecurringRule(
                    user_id=demo.id,
                    title="Spotify Premium",
                    amount=54_900,
                    type="expense",
                    category="Hiburan",
                    payment_method="SeaBank",
                    frequency="monthly",
                    next_run_date=now.replace(hour=9, minute=0) - timedelta(days=1),
                    notes="Jatuh tempo kemarin - akan diproses otomatis saat dashboard dibuka.",
                ),
                RecurringRule(
                    user_id=demo.id,
                    title="Netflix",
                    amount=186_000,
                    type="expense",
                    category="Hiburan",
                    payment_method="Kartu Kredit",
                    frequency="monthly",
                    next_run_date=(now + timedelta(days=12)).replace(hour=9, minute=10),
                ),
                RecurringRule(
                    user_id=demo.id,
                    title="Gym Membership",
                    amount=300_000,
                    type="expense",
                    category="Kesehatan",
                    payment_method="QRIS",
                    frequency="monthly",
                    next_run_date=(now + timedelta(days=9)).replace(hour=7, minute=0),
                ),
            ]
        )

    if not db.scalar(select(ChatMessage.id).where(ChatMessage.user_id == demo.id).limit(1)):
        db.add_all(
            [
                ChatMessage(
                    user_id=demo.id,
                    session_id="main",
                    role="assistant",
                    content=(
                        "Halo Adam! Aku **LISA**, co-pilot keuanganmu. Dataset 180 hari sudah aktif: "
                        "ada 5 transaksi anomali yang menunggu diinspeksi. Mau aku audit pengeluaran "
                        "terbesar bulan ini, atau catat transaksi baru?"
                    ),
                    intent_type="general_chat",
                    emotion_state="happy",
                ),
                ChatMessage(
                    user_id=demo.id,
                    session_id="main",
                    role="user",
                    content="Analisis pengeluaran terbesarku bulan ini dan cek transaksi aneh.",
                    intent_type="analytics_query",
                    emotion_state="neutral",
                ),
            ]
        )

    db.add(
        AuditLog(
            user_id=demo.id,
            action="SEED_DATABASE",
            entity_type="System",
            detail='{"days": 180, "transactions": %d, "anomalies": 5}' % len(transactions),
        )
    )

    demo.monthly_income_target = max(demo.monthly_income_target or 0, 15_000_000)
    demo.monthly_expense_limit = max(demo.monthly_expense_limit or 0, 9_000_000)

    db.commit()

    return {
        "created": True,
        "user_id": demo.id,
        "transactions": len(transactions),
        "anomalies": 5,
        "message": "Profil demo 180 hari berhasil dibuat.",
    }


def category_color(category: str) -> str:
    return CATEGORY_COLORS.get(category, "#64748B")

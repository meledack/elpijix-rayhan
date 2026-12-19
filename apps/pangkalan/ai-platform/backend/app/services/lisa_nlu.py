from __future__ import annotations

import re
from typing import Any

from ..constants import ALL_CATEGORIES, EXPENSE_CATEGORIES, INCOME_CATEGORIES

MONEY_TOKEN = re.compile(
    r"(?:(?:rp|idr)\.?\s*)?"
    r"(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d+)?)"
    r"\s*(miliar|juta|jutaan|jt|ribu|ribuan|rb|k|perak)?",
    re.IGNORECASE,
)

INCOME_WORDS = [
    "gaji",
    "gajian",
    "terima",
    "dapat",
    "pemasukan",
    "income",
    "profit",
    "cuan",
    "bonus",
    "freelance",
    "honor",
    "dividen",
    "refund",
    "cashback",
    "jual",
    "masuk",
    "salary",
    "payroll",
    "thr",
    "komisi",
    "royalti",
]

EXPENSE_WORDS = [
    "beli",
    "bayar",
    "byr",
    "makan",
    "ngopi",
    "kopi",
    "isi",
    "topup",
    "top up",
    "langganan",
    "pengeluaran",
    "jajan",
    "belanja",
    "transport",
    "bensin",
    "parkir",
    "sewa",
    "tagihan",
    "listrik",
    "internet",
    "donasi",
    "sedekah",
    "pulsa",
    "kuota",
    "nonton",
    "game",
    "obat",
    "kursus",
    "cicilan",
    "utang",
    "laundry",
]

PAYMENT_PATTERNS: list[tuple[str, str]] = [
    ("qris", "QRIS"),
    ("seabank", "SeaBank"),
    ("sea bank", "SeaBank"),
    ("gopay", "GoPay"),
    ("go pay", "GoPay"),
    ("dana", "DANA"),
    ("kartu kredit", "Kartu Kredit"),
    ("credit card", "Kartu Kredit"),
    ("bank transfer", "Bank Transfer"),
    ("transfer bank", "Bank Transfer"),
    ("tf", "Bank Transfer"),
    ("transfer", "Bank Transfer"),
    ("cash", "Cash"),
    ("tunai", "Cash"),
]

CATEGORY_KEYWORDS: dict[str, str] = {
    "kopi": "Makanan & Minuman",
    "makan": "Makanan & Minuman",
    "nasi": "Makanan & Minuman",
    "bakso": "Makanan & Minuman",
    "soto": "Makanan & Minuman",
    "ayam": "Makanan & Minuman",
    "pizza": "Makanan & Minuman",
    "burger": "Makanan & Minuman",
    "groceries": "Makanan & Minuman",
    "belanja dapur": "Makanan & Minuman",
    "bensin": "Transportasi",
    "pertalite": "Transportasi",
    "pertamax": "Transportasi",
    "gojek": "Transportasi",
    "grab": "Transportasi",
    "parkir": "Transportasi",
    "tol": "Transportasi",
    "tarif": "Transportasi",
    "ojek": "Transportasi",
    "taksi": "Transportasi",
    "baju": "Belanja",
    "sepatu": "Belanja",
    "sneakers": "Belanja",
    "tas": "Belanja",
    "elektronik": "Belanja",
    "handphone": "Belanja",
    "laptop": "Belanja",
    "skincare": "Belanja",
    "tokopedia": "Belanja",
    "shopee": "Belanja",
    "listrik": "Tagihan & Utilitas",
    "pln": "Tagihan & Utilitas",
    "air": "Tagihan & Utilitas",
    "pdam": "Tagihan & Utilitas",
    "internet": "Tagihan & Utilitas",
    "wifi": "Tagihan & Utilitas",
    "pulsa": "Tagihan & Utilitas",
    "kuota": "Tagihan & Utilitas",
    "sewa": "Tagihan & Utilitas",
    "kos": "Tagihan & Utilitas",
    "netflix": "Hiburan",
    "spotify": "Hiburan",
    "nonton": "Hiburan",
    "bioskop": "Hiburan",
    "game": "Hiburan",
    "konser": "Hiburan",
    "liburan": "Hiburan",
    "obat": "Kesehatan",
    "dokter": "Kesehatan",
    "klinik": "Kesehatan",
    "gym": "Kesehatan",
    "kursus": "Pendidikan",
    "buku": "Pendidikan",
    "spp": "Pendidikan",
    "cicilan": "Cicilan & Utang",
    "utang": "Cicilan & Utang",
    "paylater": "Cicilan & Utang",
    "donasi": "Donasi",
    "sedekah": "Donasi",
    "zakat": "Donasi",
    "gaji": "Gaji",
    "salary": "Gaji",
    "payroll": "Gaji",
    "freelance": "Freelance",
    "honor": "Freelance",
    "proyek": "Freelance",
    "cuan": "Bonus & Trading",
    "trading": "Bonus & Trading",
    "profit": "Bonus & Trading",
    "dividen": "Bonus & Trading",
    "bonus": "Bonus & Trading",
    "investasi": "Investasi",
    "reksadana": "Investasi",
    "deposito": "Investasi",
}

LEADING_NOISE = [
    "tolong",
    "coba",
    "bisakah",
    "bisa",
    "catat",
    "catatkan",
    "input",
    "tambahkan",
    "masukkan",
    "aku",
    "saya",
    "gue",
    "gua",
    "baru",
    "saja",
    "dong",
    "ya",
    "nih",
    "deh",
    "beli",
    "bayar",
    "byr",
    "terima",
    "dapat",
    "makan",
    "ngopi",
    "isi",
    "top up",
    "topup",
    "langganan",
    "jajan",
    "belanja",
]


def _parse_numeric(raw: str) -> float:
    raw = raw.strip()
    if "," in raw and "." in raw:
        if re.search(r"[.,]\d{1,2}$", raw) and raw.rfind(",") > raw.rfind("."):
            cleaned = raw.replace(".", "").replace(",", ".")
        else:
            cleaned = raw.replace(",", "")
    elif "," in raw:
        parts = raw.split(",")
        if len(parts) == 2 and len(parts[-1]) in (1, 2):
            cleaned = raw.replace(".", "").replace(",", ".")
        else:
            cleaned = raw.replace(",", "")
    elif "." in raw:
        parts = raw.split(".")
        if len(parts[-1]) == 3 and all(len(part) == 3 for part in parts[1:]):
            cleaned = raw.replace(".", "")
        else:
            cleaned = raw
    else:
        cleaned = raw
    try:
        return float(cleaned)
    except ValueError:
        return 0.0


def extract_amounts(text: str) -> list[dict[str, Any]]:
    amounts: list[dict[str, Any]] = []
    for match in MONEY_TOKEN.finditer(text):
        raw_number = match.group(1)
        unit = (match.group(2) or "").lower()
        has_currency_prefix = bool(
            re.match(r"(?:rp|idr)", match.group(0).strip(), re.IGNORECASE)
        )
        value = _parse_numeric(raw_number)
        if value <= 0:
            continue
        if unit in ("miliar",):
            value *= 1_000_000_000
        elif unit in ("juta", "jutaan", "jt"):
            value *= 1_000_000
        elif unit in ("ribu", "ribuan", "rb", "k"):
            value *= 1_000
        elif unit == "perak":
            pass
        elif not has_currency_prefix and value < 1_000:
            # Ignore incidental small numbers (dates, quantities) without a unit.
            continue
        amounts.append(
            {
                "amount": float(round(value, 2)),
                "raw": match.group(0).strip(),
                "start": match.start(),
                "end": match.end(),
                "unit": unit,
            }
        )
    return amounts


def split_commands(text: str) -> list[str]:
    normalized = text.replace("&", " dan ")
    parts = re.split(
        r"\s+(?:dan|sama|terus|kemudian|lalu)\s+|;\s*|,\s+(?=[A-Za-z])",
        normalized,
        flags=re.IGNORECASE,
    )
    parts = [part.strip(" .") for part in parts if part.strip(" .")]
    return parts or [text.strip()]


def detect_payment(text: str) -> str:
    lowered = text.lower()
    for pattern, label in PAYMENT_PATTERNS:
        if re.search(rf"\b{re.escape(pattern)}\b", lowered):
            return label
    return "Cash"


def detect_type(text: str) -> str | None:
    lowered = text.lower()
    income_hit = any(re.search(rf"\b{re.escape(word)}\b", lowered) for word in INCOME_WORDS)
    expense_hit = any(re.search(rf"\b{re.escape(word)}\b", lowered) for word in EXPENSE_WORDS)
    if income_hit and not expense_hit:
        return "income"
    if expense_hit and not income_hit:
        return "expense"
    if income_hit:
        return "income"
    if expense_hit:
        return "expense"
    return None


def guess_category(text: str, tx_type: str) -> str:
    lowered = text.lower()
    best: tuple[int, str] | None = None
    for keyword, category in CATEGORY_KEYWORDS.items():
        if keyword in lowered:
            score = len(keyword)
            if best is None or score > best[0]:
                best = (score, category)
    if best:
        category = best[1]
        if tx_type == "income" and category in INCOME_CATEGORIES:
            return category
        if tx_type == "expense" and category in EXPENSE_CATEGORIES:
            return category
    return "Lainnya"


def clean_title(text: str) -> str:
    cleaned = MONEY_TOKEN.sub(" ", text)
    lowered = cleaned.lower()
    for pattern, _label in PAYMENT_PATTERNS:
        lowered = re.sub(rf"\b{re.escape(pattern)}\b", " ", lowered)
    cleaned = lowered
    cleaned = re.sub(r"\b(?:rp|idr)\b", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .,-")

    changed = True
    while changed:
        changed = False
        for noise in LEADING_NOISE:
            if cleaned.startswith(noise + " "):
                cleaned = cleaned[len(noise) :].strip()
                changed = True
    cleaned = re.sub(r"\s+(?:dong|ya|nih|deh|sih|aja|saja)$", "", cleaned).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    if not cleaned:
        return "Transaksi"
    return cleaned[:1].upper() + cleaned[1:][:120]


def extract_goal_title(text: str) -> str:
    cleaned = MONEY_TOKEN.sub(" ", text)
    cleaned = re.sub(
        r"\b(?:nabung|menabung|tabung|tabungan|deposit|isi|tambah|buat|untuk|dana|goal|target|ke|di)\b",
        " ",
        cleaned,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(r"\b(?:rp|idr)\b", " ", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .,-\"'")
    return cleaned[:120]


def extract_category(text: str) -> str | None:
    lowered = text.lower()
    for category in ALL_CATEGORIES:
        if category.lower() in lowered:
            return category
    for keyword, category in CATEGORY_KEYWORDS.items():
        if keyword in lowered:
            return category
    return None


def extract_percent(text: str) -> float | None:
    match = re.search(r"(\d+(?:[.,]\d+)?)\s*%", text)
    if not match:
        return None
    return _parse_numeric(match.group(1))


def detect_intent(text: str) -> str:
    lowered = text.lower()
    amounts = extract_amounts(text)
    has_money = bool(amounts)

    if any(keyword in lowered for keyword in ["nabung", "menabung", "tabung", "deposit", "goal"]):
        return "savings_deposit"
    if any(keyword in lowered for keyword in ["budget", "anggaran", "batasi", "limit bulanan"]):
        return "budget_set"
    if any(keyword in lowered for keyword in ["hapus", "delete", "batalkan", "batalin", "buang"]):
        return "crud_delete"
    if any(keyword in lowered for keyword in ["ubah", "ganti", "update", "koreksi", "edit"]):
        return "crud_update"
    if any(
        keyword in lowered
        for keyword in [
            "prediksi",
            "forecast",
            "perkiraan",
            "proyeksi",
            "ramalan",
            "machine learning",
            "ml ",
        ]
    ):
        return "ml_forecast"
    if any(
        keyword in lowered
        for keyword in ["anomali", "aneh", "mencurigakan", "audit", "critical alert"]
    ):
        return "anomaly_audit"
    if any(
        keyword in lowered
        for keyword in [
            "simulasi",
            "what-if",
            "what if",
            "kalau aku hemat",
            "kalau hemat",
            "jika hemat",
            "hemat pengeluaran",
        ]
    ):
        return "analytics_query"
    if any(
        keyword in lowered
        for keyword in [
            "analisis",
            "breakdown",
            "rincian",
            "terbesar",
            "laporan",
            "saldo",
            "total",
            "berapa",
            "pengeluaran",
            "pemasukan",
            "kategori",
            "cari",
            "kapan terakhir",
            "riwayat",
            "transaksi terakhir",
            "daftar transaksi",
            "lihat transaksi",
            "tampilkan transaksi",
            "overview",
        ]
    ):
        return "analytics_query"
    if has_money or detect_type(text) is not None:
        return "crud_create"
    return "general_chat"

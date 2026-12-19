from __future__ import annotations

EXPENSE_CATEGORIES: list[str] = [
    "Makanan & Minuman",
    "Transportasi",
    "Belanja",
    "Tagihan & Utilitas",
    "Hiburan",
    "Kesehatan",
    "Pendidikan",
    "Cicilan & Utang",
    "Donasi",
    "Lainnya",
]

INCOME_CATEGORIES: list[str] = [
    "Gaji",
    "Freelance",
    "Bonus & Trading",
    "Investasi",
    "Lainnya",
]

ALL_CATEGORIES: list[str] = list(dict.fromkeys(EXPENSE_CATEGORIES + INCOME_CATEGORIES))

PAYMENT_METHODS: list[str] = [
    "QRIS",
    "SeaBank",
    "GoPay",
    "DANA",
    "Bank Transfer",
    "Kartu Kredit",
    "Cash",
]

SOURCES: list[str] = ["manual", "ai_chat", "recurring", "seed", "payment"]

NAV_STYLES: list[str] = [
    "liquid_glass",
    "neon_lens",
    "bounce",
    "neon_wave",
    "spotlight",
    "floating_button",
]

NAV_STYLE_LABELS: dict[str, str] = {
    "liquid_glass": "Liquid Glass",
    "neon_lens": "Dark Neon Lens",
    "bounce": "Bounce Medallion",
    "neon_wave": "Neon Wave",
    "spotlight": "Spotlight",
    "floating_button": "Floating Button",
}

INTENT_TYPES: list[str] = [
    "chat",
    "crud_create",
    "crud_update",
    "crud_delete",
    "analytics_query",
    "ml_forecast",
    "savings_deposit",
    "budget_set",
    "anomaly_audit",
    "general_chat",
]

EMOTION_STATES: list[str] = ["neutral", "happy", "thinking", "alert", "sarcastic"]

SOURCE_LABELS: dict[str, str] = {
    "manual": "Manual",
    "ai_chat": "AI Chat",
    "recurring": "Recurring",
    "seed": "Seed",
    "payment": "Payment Gateway",
}

CATEGORY_COLORS: dict[str, str] = {
    "Makanan & Minuman": "#F59E0B",
    "Transportasi": "#38BDF8",
    "Belanja": "#8B5CF6",
    "Tagihan & Utilitas": "#00F5D4",
    "Hiburan": "#FF3B6B",
    "Kesehatan": "#10B981",
    "Pendidikan": "#3B82F6",
    "Cicilan & Utang": "#F97316",
    "Donasi": "#EC4899",
    "Gaji": "#00F5D4",
    "Freelance": "#38BDF8",
    "Bonus & Trading": "#8B5CF6",
    "Investasi": "#10B981",
    "Lainnya": "#64748B",
}

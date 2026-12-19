import type { NavStyleMode } from "./types";

export const BRAND = {
  name: "E-LPG Rayhan",
  shortName: "E-LPG",
  tagline: "FINANCE, IN MOTION · AI TELEMETRY",
  appId: "com.elpgrayhan.finance.ai",
  version: "1.0.0",
};

export const EXPENSE_CATEGORIES = [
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
] as const;

export const INCOME_CATEGORIES = [
  "Gaji",
  "Freelance",
  "Bonus & Trading",
  "Investasi",
  "Lainnya",
] as const;

export const ALL_CATEGORIES = Array.from(
  new Set<string>([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]),
);

export const PAYMENT_METHODS = [
  "QRIS",
  "SeaBank",
  "GoPay",
  "DANA",
  "Bank Transfer",
  "Kartu Kredit",
  "Cash",
];

export const SOURCE_LABELS: Record<string, string> = {
  manual: "Manual",
  ai_chat: "AI Chat",
  recurring: "Recurring",
  payment: "Payment",
  seed: "Seed",
};

export const CATEGORY_COLORS: Record<string, string> = {
  "Makanan & Minuman": "#F59E0B",
  Transportasi: "#38BDF8",
  Belanja: "#8B5CF6",
  "Tagihan & Utilitas": "#00F5D4",
  Hiburan: "#FF3B6B",
  Kesehatan: "#10B981",
  Pendidikan: "#3B82F6",
  "Cicilan & Utang": "#F97316",
  Donasi: "#EC4899",
  Gaji: "#00F5D4",
  Freelance: "#38BDF8",
  "Bonus & Trading": "#8B5CF6",
  Investasi: "#10B981",
  Lainnya: "#64748B",
};

export const CATEGORY_ICONS: Record<string, string> = {
  "Makanan & Minuman": "☕",
  Transportasi: "🛵",
  Belanja: "🛍️",
  "Tagihan & Utilitas": "⚡",
  Hiburan: "🎬",
  Kesehatan: "🩺",
  Pendidikan: "🎓",
  "Cicilan & Utang": "🏦",
  Donasi: "🤝",
  Gaji: "💼",
  Freelance: "💻",
  "Bonus & Trading": "📈",
  Investasi: "🌱",
  Lainnya: "✨",
};

export const NAV_STYLES: { value: NavStyleMode; label: string; hint: string }[] = [
  { value: "liquid_glass", label: "Liquid Glass", hint: "Frosted pill glide" },
  { value: "neon_lens", label: "Dark Neon Lens", hint: "Plasma lens stretch" },
  { value: "bounce", label: "Bounce Medallion", hint: "Spring medallion pop" },
  { value: "neon_wave", label: "Neon Wave", hint: "Living crest outline" },
  { value: "spotlight", label: "Spotlight", hint: "Volumetric cone" },
  { value: "floating_button", label: "Floating Button", hint: "Concave notch lift" },
];

export const PERIODS: { value: "7D" | "30D" | "90D" | "ALL"; label: string }[] = [
  { value: "7D", label: "7D" },
  { value: "30D", label: "30D" },
  { value: "90D", label: "90D" },
  { value: "ALL", label: "ALL" },
];

export const LISA_PROMPTS = [
  "Catat beli kopi kenangan 28rb pakai QRIS dan isi bensin 50rb cash",
  "Terima gaji bulanan 12.5jt masuk ke SeaBank",
  "Nabung 500rb buat MacBook Pro",
  "Analisis pengeluaran terbesarku & cek apakah ada transaksi aneh!",
  "Prediksi sisa saldoku akhir bulan ini menurut Machine Learning",
  "Kalau aku hemat pengeluaran 20%, kapan target MacBook-ku tercapai?",
];

export const SHAPE_NAMES = [
  { id: "sage", label: "Wise Sage", hint: "Analytical calm" },
  { id: "owl", label: "Night Owl", hint: "Market watcher" },
  { id: "mountain", label: "Moon Peaks", hint: "Long horizon" },
  { id: "whale", label: "Liquidity Whale", hint: "Deep cashflow" },
  { id: "lighthouse", label: "Risk Beacon", hint: "Anomaly watch" },
  { id: "fox", label: "Blue Fox", hint: "Agile strategy" },
  { id: "stag", label: "Growth Stag", hint: "Compounding" },
  { id: "bonsai", label: "Wealth Bonsai", hint: "Patient growth" },
  { id: "astronaut", label: "Cosmic Explorer", hint: "Future ready" },
  { id: "bird", label: "Freedom Bird", hint: "Financial freedom" },
] as const;

export type ShapeId = (typeof SHAPE_NAMES)[number]["id"];

export const EMOTION_LINES: Record<string, string[]> = {
  neutral: [
    "Telemetry is calm. Your cashflow and I are both pretending to be composed.",
    "I see every transaction. Yes, even the 2 a.m. ones.",
    "Your data is live. My patience is also live, but thinner.",
  ],
  happy: [
    "Income detected. My circuits are doing a tiny, dignified dance.",
    "Savings rate looking healthy. Don't make me emotional.",
    "That's a good number. I would frame it if I had hands.",
  ],
  thinking: [
    "Running ensembles, feature transforms, and one very serious eyebrow raise.",
    "Forecasting your future. Spoiler: it involves fewer impulse purchases.",
    "Scanning 180 days of history. You are a creature of habit, mostly.",
  ],
  alert: [
    "Anomaly spotted. Your budget would like a word with you.",
    "That transaction is large enough to have its own postcode.",
    "Critical alert. I'm not mad, I'm just running IsolationForest.",
  ],
  sarcastic: [
    "Another coffee? Bold strategy. The budget is thrilled, I'm sure.",
    "Late-night spending again? My eye twitch is purely algorithmic.",
    "Your wallet called. It would like to know its rights.",
  ],
};

export const ANOMALY_REASONS = {
  score: "Modified z-score + IsolationForest hybrid",
  label: "Critical Alert",
};

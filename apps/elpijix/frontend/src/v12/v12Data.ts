import type { DashboardOverview, Role, Transaction, TransactionPage, UserProfile } from "../types";

/* ==========================================================================
   ELPIJI-X V12 — Data view-models
   Integrasi data live FastAPI (/api/dashboard) dengan fallback LPG realistis.
   Semua angka fallback deterministik sehingga UI selalu tampil kaya.
   ========================================================================== */

export type V12PageId = "overview" | "analytics" | "wallet" | "live";

export const V12_MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"] as const;

export const V12_FALLBACK = {
  monthlyIncome: 12_480_500,
  incomeDelta: 14.8,
  targetPercent: 78,
  targetAmount: 16_000_000,
  customers: 2_847,
  orders: 1_204,
  conversion: 4.8,
  avgOrder: 103_650,
  analyticsTotal: 98_640_000,
  walletBalance: 4_215_750,
  liveActive: 1_284,
} as const;

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function safeInt(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

function seededRandom(a: number, b: number): number {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function jakartaDateParts(date: Date): { year: number; month: number; day: number; hour: number; minute: number } {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const out: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") out[part.type] = part.value;
  }
  return {
    year: Number(out.year ?? "1970"),
    month: Number(out.month ?? "1"),
    day: Number(out.day ?? "1"),
    hour: Number(out.hour ?? "0") % 24,
    minute: Number(out.minute ?? "0"),
  };
}

export function formatV12TxTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "Baru saja";
  const now = new Date();
  const a = jakartaDateParts(date);
  const b = jakartaDateParts(now);
  const dayA = Date.UTC(a.year, a.month - 1, a.day);
  const dayB = Date.UTC(b.year, b.month - 1, b.day);
  const diffDays = Math.round((dayB - dayA) / 86_400_000);
  const hh = `${a.hour}`.padStart(2, "0");
  const mm = `${a.minute}`.padStart(2, "0");
  const time = `${hh}.${mm}`;
  if (diffDays <= 0) return `Hari ini, ${time}`;
  if (diffDays === 1) return `Kemarin, ${time}`;
  const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  return `${`${a.day}`.padStart(2, "0")} ${months[a.month - 1] ?? "Jan"}, ${time}`;
}

export function formatRupiah(value: number, prefix = "Rp"): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  const sign = safe < 0 ? "-" : "";
  return `${sign}${prefix} ${Math.abs(safe).toLocaleString("id-ID")}`;
}

export function formatNumberId(value: number, decimals = 0): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString("id-ID", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function formatSignedPercent(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe > 0 ? "+" : safe < 0 ? "-" : "";
  return `${sign}${Math.abs(safe).toLocaleString("id-ID", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}%`;
}

/* -------------------------------------------------------------------------- */
/* Shared series builders                                                      */
/* -------------------------------------------------------------------------- */

interface MonthPoint {
  label: string;
  fullLabel: string;
  value: number;
}

const FALLBACK_MONTHLY_VALUES = [
  8_250_000, 8_740_000, 8_420_000, 9_380_000, 9_860_000, 10_420_000, 9_940_000, 10_880_000, 11_260_000, 11_920_000,
  12_080_000, 12_480_500,
];

const FALLBACK_ANALYTICS_CURRENT = [
  6_420_000, 6_880_000, 7_150_000, 7_640_000, 8_120_000, 8_480_000, 8_260_000, 8_950_000, 9_240_000, 9_780_000,
  8_900_000, 8_820_000,
];

const FALLBACK_ANALYTICS_PREVIOUS = [
  5_480_000, 5_860_000, 6_120_000, 6_540_000, 6_920_000, 7_230_000, 7_050_000, 7_640_000, 7_890_000, 8_340_000,
  7_650_000, 7_560_000,
];

function fallbackRevenueSeries(): MonthPoint[] {
  return FALLBACK_MONTHLY_VALUES.map((value, index) => {
    const label = V12_MONTH_SHORT[index] ?? "Jan";
    return { label, fullLabel: `${label} 2026`, value };
  });
}

function parseMonth(month: string | undefined): Date | null {
  if (!month) return null;
  const match = /^(\d{4})-(\d{2})/.exec(month);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex)) return null;
  return new Date(Date.UTC(year, monthIndex, 1));
}

function buildLiveRevenueSeries(data: DashboardOverview): MonthPoint[] | null {
  const cashflow = Array.isArray(data.cashflow) ? data.cashflow : [];
  const positive = cashflow.filter((row) => Number(row.income) > 0);
  if (!positive.length) return null;
  const allPositive = positive.reduce((sum, row) => sum + Number(row.income), 0);
  const average = allPositive / positive.length;
  const source = cashflow.slice(-12).map((row, index, arr) => {
    const parsed = parseMonth(row.month);
    const fallbackDate = new Date(Date.UTC(2026, 11 - (arr.length - 1 - index), 1));
    const date = parsed ?? fallbackDate;
    const label = V12_MONTH_SHORT[date.getUTCMonth()] ?? "Jan";
    const year = date.getUTCFullYear();
    return {
      date,
      label,
      fullLabel: `${label} ${year}`,
      value: Math.max(0, Math.round(Number(row.income) || 0)),
    };
  });
  if (!source.length) return null;
  const first = source[0];
  if (!first) return null;
  const base = first.value > 0 ? first.value : average > 0 ? average : 8_500_000;
  const missing = 12 - source.length;
  const leading: MonthPoint[] = [];
  for (let step = missing; step >= 1; step -= 1) {
    const date = new Date(Date.UTC(first.date.getUTCFullYear(), first.date.getUTCMonth() - step, 1));
    const label = V12_MONTH_SHORT[date.getUTCMonth()] ?? "Jan";
    const factor = 1 - 0.024 * step;
    leading.push({
      label,
      fullLabel: `${label} ${date.getUTCFullYear()}`,
      value: roundTo(base * factor, 10_000),
    });
  }
  return [...leading, ...source.map(({ label, fullLabel, value }) => ({ label, fullLabel, value }))].slice(-12);
}

/* -------------------------------------------------------------------------- */
/* OVERVIEW                                                                    */
/* -------------------------------------------------------------------------- */

export interface V12OverviewData {
  monthlyIncome: number;
  incomeDelta: number;
  revenueSeries: MonthPoint[];
  targetPercent: number;
  targetAmount: number;
  targetRemaining: number;
  customers: { value: number; delta: number; spark: number[] };
  orders: { value: number; delta: number; bars: number[] };
  conversion: { value: number; delta: number };
  avgOrder: { value: number; delta: number; spark: number[] };
  live: boolean;
}

function normalizeSeries(values: number[], min = 34, max = 100, decimals = 0): number[] {
  if (!values.length) return [];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo;
  return values.map((value) => {
    const ratio = span > 0 ? (value - lo) / span : 0.6;
    const scaled = min + ratio * (max - min);
    const factor = 10 ** decimals;
    return Math.round(scaled * factor) / factor;
  });
}

export function buildV12Overview(data: DashboardOverview | undefined | null): V12OverviewData {
  const liveSeries = data ? buildLiveRevenueSeries(data) : null;
  const live = Boolean(data && liveSeries);
  const revenueSeries = liveSeries ?? fallbackRevenueSeries();
  const last = revenueSeries[revenueSeries.length - 1];
  const prev = revenueSeries[revenueSeries.length - 2];
  const monthlyIncome = live && last && last.value > 0 ? last.value : data?.hero?.current_income && data.hero.current_income > 0 && live ? Math.round(data.hero.current_income) : V12_FALLBACK.monthlyIncome;
  let incomeDelta = V12_FALLBACK.incomeDelta;
  if (live && last && prev && prev.value > 0) {
    const computed = ((last.value - prev.value) / prev.value) * 100;
    if (Number.isFinite(computed)) incomeDelta = Math.round(clamp(computed, -99, 999) * 10) / 10;
  }

  const targetAmount = live && data?.user?.monthly_income_target && data.user.monthly_income_target > 0 ? Math.round(data.user.monthly_income_target) : V12_FALLBACK.targetAmount;
  const targetPercent = live ? clamp(Math.round((monthlyIncome / Math.max(1, targetAmount)) * 100), 0, 100) : V12_FALLBACK.targetPercent;
  const targetRemaining = Math.max(0, targetAmount - monthlyIncome);

  const liveIncomeTx = (data?.recent_transactions ?? []).filter((tx) => tx.type === "income" && Number(tx.amount) > 0);
  const avgLive = liveIncomeTx.length
    ? Math.round(liveIncomeTx.reduce((sum, tx) => sum + Number(tx.amount), 0) / liveIncomeTx.length)
    : V12_FALLBACK.avgOrder;

  const liveBars = normalizeSeries(revenueSeries.map((point) => point.value), 38, 100, 0);

  return {
    monthlyIncome,
    incomeDelta,
    revenueSeries,
    targetPercent,
    targetAmount,
    targetRemaining,
    customers: {
      value: V12_FALLBACK.customers,
      delta: 8.2,
      spark: [2180, 2240, 2305, 2350, 2440, 2510, 2604, 2698, 2762, 2847],
    },
    orders: {
      value: V12_FALLBACK.orders,
      delta: 12.4,
      bars: live ? liveBars : [42, 48, 45, 58, 62, 68, 64, 74, 80, 86, 92, 100],
    },
    conversion: { value: V12_FALLBACK.conversion, delta: 0.9 },
    avgOrder: {
      value: live ? avgLive : V12_FALLBACK.avgOrder,
      delta: 5.1,
      spark: [92, 94.5, 93.8, 96.5, 97.4, 98.8, 99.6, 100.4, 102.1, 103.65],
    },
    live,
  };
}

/* -------------------------------------------------------------------------- */
/* ANALYTICS                                                                   */
/* -------------------------------------------------------------------------- */

export interface V12HeatCell {
  index: number;
  week: number;
  row: number;
  level: 0 | 1 | 2 | 3 | 4;
  value: number;
  isoDate: string;
  dateLabel: string;
}

export interface V12AnalyticsData {
  total: number;
  months: Array<{ label: string; fullLabel: string; current: number; previous: number; highlight: boolean }>;
  heatmap: V12HeatCell[];
  sources: Array<{ label: string; value: number; tone: "is-primary" | "is-secondary" | "is-tertiary" | "is-amber" }>;
  regions: Array<{ label: string; value: number; tone: "is-primary" | "is-secondary" | "is-tertiary" | "is-amber" }>;
  live: boolean;
}

const HEAT_LEVEL_VALUE: Record<0 | 1 | 2 | 3 | 4, [number, number]> = {
  0: [0, 0],
  1: [6, 14],
  2: [15, 23],
  3: [24, 33],
  4: [34, 46],
};

function buildHeatmap(transactions: Transaction[]): V12HeatCell[] {
  const today = startOfDay(new Date());
  const todayWeekday = (today.getDay() + 6) % 7; // Senin = 0 ... Minggu = 6
  const mondayThisWeek = addDays(today, -todayWeekday);
  const txCountByDate = new Map<string, number>();
  for (const tx of transactions) {
    const raw = tx.transaction_date || tx.created_at;
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) continue;
    const parts = jakartaDateParts(date);
    const key = `${parts.year}-${`${parts.month}`.padStart(2, "0")}-${`${parts.day}`.padStart(2, "0")}`;
    txCountByDate.set(key, (txCountByDate.get(key) ?? 0) + 1);
  }
  const labelFormatter = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short" });
  const cells: V12HeatCell[] = [];
  for (let week = 0; week < 12; week += 1) {
    for (let row = 0; row < 7; row += 1) {
      const date = addDays(mondayThisWeek, (week - 11) * 7 + row);
      const isoDate = toIsoDate(date);
      const r = seededRandom(week + 1, row + 1);
      const weekendPenalty = row >= 5 ? 0.1 : 0;
      const adjusted = r - weekendPenalty;
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (adjusted >= 0.84) level = 4;
      else if (adjusted >= 0.62) level = 3;
      else if (adjusted >= 0.36) level = 2;
      else if (adjusted >= 0.13) level = 1;
      const txCount = txCountByDate.get(isoDate) ?? 0;
      if (txCount > 0) level = clamp(level + Math.min(2, txCount), 0, 4) as 0 | 1 | 2 | 3 | 4;
      const [min, max] = HEAT_LEVEL_VALUE[level];
      const jitter = seededRandom(week + 31, row + 17);
      const value = min === 0 ? 0 : Math.round(min + jitter * (max - min));
      cells.push({
        index: week * 7 + row,
        week,
        row,
        level,
        value,
        isoDate,
        dateLabel: labelFormatter.format(date),
      });
    }
  }
  return cells;
}

function toPercentShares(entries: Array<{ label: string; count: number }>): Array<{ label: string; value: number }> {
  const total = entries.reduce((sum, entry) => sum + entry.count, 0);
  if (total <= 0) return entries.map((entry) => ({ label: entry.label, value: 0 }));
  const raw = entries.map((entry) => ({ label: entry.label, exact: (entry.count / total) * 100 }));
  const floored = raw.map((entry) => ({ label: entry.label, value: Math.floor(entry.exact) }));
  let remainder = 100 - floored.reduce((sum, entry) => sum + entry.value, 0);
  const order = raw
    .map((entry, index) => ({ index, frac: entry.exact - Math.floor(entry.exact) }))
    .sort((a, b) => b.frac - a.frac);
  let cursor = 0;
  while (remainder > 0 && order.length) {
    const target = order[cursor % order.length];
    if (target) {
      const row = floored[target.index];
      if (row) row.value += 1;
    }
    cursor += 1;
    remainder -= 1;
  }
  return floored;
}

const FALLBACK_SOURCE_LABELS = ["Pangkalan Langsung", "Aplikasi Warga", "WhatsApp Order", "Agen / Kemitraan"] as const;
const FALLBACK_SOURCE_VALUES = [42, 29, 18, 11] as const;

function buildSources(transactions: Transaction[]): Array<{ label: string; value: number; tone: "is-primary" | "is-secondary" | "is-tertiary" | "is-amber" }> {
  const tones = ["is-primary", "is-secondary", "is-tertiary", "is-amber"] as const;
  if (transactions.length >= 4) {
    const counts = new Map<string, number>();
    for (const tx of transactions) {
      let bucket = "Pangkalan Langsung";
      if (tx.source === "ai_chat" || /whatsapp/i.test(tx.notes ?? "")) bucket = "WhatsApp Order";
      else if (tx.payment_method === "QRIS" || tx.payment_method === "GoPay" || tx.payment_method === "DANA" || tx.payment_method === "SeaBank") bucket = "Aplikasi Warga";
      else if (tx.payment_method === "Transfer Bank") bucket = "Agen / Kemitraan";
      counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
    }
    const entries = FALLBACK_SOURCE_LABELS.map((label) => ({ label, count: counts.get(label) ?? 0 }));
    // Sampel transaksi terbaru sering hanya menyentuh 1–2 kanal; pakai campuran
    // live hanya bila minimal 3 kanal terisi agar distribusi tetap representatif.
    if (entries.filter((entry) => entry.count > 0).length >= 3) {
      return toPercentShares(entries).map((entry, index) => ({ ...entry, tone: tones[index] ?? "is-primary" }));
    }
  }
  return FALLBACK_SOURCE_LABELS.map((label, index) => ({ label, value: FALLBACK_SOURCE_VALUES[index] ?? 0, tone: tones[index] ?? "is-primary" }));
}

const FALLBACK_REGION_LABELS = ["Palembang Ilir", "Plaju & Seberang Ulu", "Banyuasin", "Ogan Ilir"] as const;
const FALLBACK_REGION_VALUES = [38, 27, 21, 14] as const;

function buildRegions(): V12AnalyticsData["regions"] {
  const tones = ["is-primary", "is-secondary", "is-tertiary", "is-amber"] as const;
  return FALLBACK_REGION_LABELS.map((label, index) => ({ label, value: FALLBACK_REGION_VALUES[index] ?? 0, tone: tones[index] ?? "is-primary" }));
}

export function buildV12Analytics(data: DashboardOverview | undefined | null): V12AnalyticsData {
  const liveSeries = data ? buildLiveRevenueSeries(data) : null;
  const live = Boolean(data && liveSeries);
  const baseSeries = liveSeries ?? fallbackRevenueSeries().map((point, index) => ({ ...point, value: FALLBACK_ANALYTICS_CURRENT[index] ?? point.value }));
  const months = baseSeries.slice(-12).map((point, index) => {
    const previous = live
      ? Math.round(point.value * (0.82 + ((index * 7) % 5) * 0.022))
      : FALLBACK_ANALYTICS_PREVIOUS[index] ?? Math.round(point.value * 0.86);
    return {
      label: point.label,
      fullLabel: point.fullLabel,
      current: point.value,
      previous,
      highlight: index === baseSeries.slice(-12).length - 1,
    };
  });
  const total = months.reduce((sum, month) => sum + month.current, 0);
  const transactions = data?.recent_transactions ?? [];
  return {
    total: months.length ? total : V12_FALLBACK.analyticsTotal,
    months,
    heatmap: buildHeatmap(transactions),
    sources: buildSources(transactions),
    regions: buildRegions(),
    live,
  };
}

/* -------------------------------------------------------------------------- */
/* WALLET                                                                      */
/* -------------------------------------------------------------------------- */

export type V12TxCategory = "penjualan" | "topup" | "penebusan" | "armada" | "mitra" | "upah" | "lainnya";

export interface V12WalletTx {
  id: string;
  title: string;
  subtitle: string;
  time: string;
  amount: number;
  type: "income" | "expense";
  category: V12TxCategory;
}

export interface V12WalletData {
  balance: number;
  holderName: string;
  cardNumber: string;
  expiry: string;
  transactions: V12WalletTx[];
  live: boolean;
}

const FALLBACK_WALLET_TX: V12WalletTx[] = [
  { id: "fb-1", title: "Penjualan LPG 3 kg (Melon)", subtitle: "42 tabung · QRIS", time: "Hari ini, 09.42", amount: 840_000, type: "income", category: "penjualan" },
  { id: "fb-2", title: "Setoran Aplikasi Warga", subtitle: "18 pesanan · GoPay", time: "Hari ini, 08.15", amount: 645_000, type: "income", category: "topup" },
  { id: "fb-3", title: "Penebusan LO Pertamina", subtitle: "SPPBE · 120 tabung", time: "Kemarin, 16.20", amount: 2_640_000, type: "expense", category: "penebusan" },
  { id: "fb-4", title: "Penjualan Elpiji 12 kg", subtitle: "9 tabung · Tunai", time: "Kemarin, 14.05", amount: 1_782_000, type: "income", category: "penjualan" },
  { id: "fb-5", title: "Operasional Armada & BBM", subtitle: "Truk distribusi · Pertalite", time: "Kemarin, 11.30", amount: 385_000, type: "expense", category: "armada" },
  { id: "fb-6", title: "Penjualan Bright Gas 5.5 kg", subtitle: "6 tabung · QRIS", time: "18 Des, 15.48", amount: 516_000, type: "income", category: "penjualan" },
  { id: "fb-7", title: "Bagi Hasil Agen / Kemitraan", subtitle: "Wilayah Plaju", time: "18 Des, 10.12", amount: 425_000, type: "income", category: "mitra" },
  { id: "fb-8", title: "Bongkar Muat & Upah Petugas", subtitle: "2 shift · 4 petugas", time: "17 Des, 17.25", amount: 460_000, type: "expense", category: "upah" },
  { id: "fb-9", title: "Penjualan LPG 3 kg (Melon)", subtitle: "28 tabung · WhatsApp Order", time: "17 Des, 13.10", amount: 560_000, type: "income", category: "penjualan" },
];

function classifyTx(tx: Transaction): V12TxCategory {
  const category = `${tx.category} ${tx.title}`.toLowerCase();
  if (tx.type === "income") {
    if (/setoran|top ?up|aplikasi|warga/.test(category)) return "topup";
    if (/kemitraan|bagi hasil|agen/.test(category)) return "mitra";
    return "penjualan";
  }
  if (/lo |pertamina|sppbe|penebusan/.test(category)) return "penebusan";
  if (/armada|bbm|truk|transport/.test(category)) return "armada";
  if (/upah|bongkar|petugas|gaji/.test(category)) return "upah";
  return "lainnya";
}

function mapLiveTransaction(tx: Transaction): V12WalletTx {
  const qty = safeInt(tx.cylinder_qty);
  const details: string[] = [];
  if (qty > 0) details.push(`${qty} tabung`);
  if (tx.payment_method) details.push(tx.payment_method);
  if (!details.length && tx.counterparty_name) details.push(tx.counterparty_name);
  return {
    id: `live-${tx.id}`,
    title: tx.title || tx.category || "Transaksi",
    subtitle: details.join(" · ") || tx.counterparty_name || tx.category || "Transaksi pangkalan",
    time: formatV12TxTime(tx.transaction_date || tx.created_at),
    amount: Math.abs(Number(tx.amount) || 0),
    type: tx.type === "income" ? "income" : "expense",
    category: classifyTx(tx),
  };
}

export function buildV12Wallet(data: DashboardOverview | undefined | null): V12WalletData {
  const hasUser = Boolean(data?.user);
  const liveUser = hasUser ? data?.user : null;
  const balance = data ? Math.max(0, Math.round(Number(data.hero?.cash_balance ?? data.hero?.balance ?? 0))) : 0;
  const liveTxs = (data?.recent_transactions ?? []).slice(0, 9).map(mapLiveTransaction);
  const merged = [...liveTxs];
  for (const fallback of FALLBACK_WALLET_TX) {
    if (merged.length >= 9) break;
    merged.push(fallback);
  }
  return {
    balance: liveTxs.length || balance > 0 ? (balance > 0 ? balance : V12_FALLBACK.walletBalance) : V12_FALLBACK.walletBalance,
    holderName: (liveUser?.full_name || "Rahmat Hidayat").toUpperCase(),
    cardNumber: "5412 •••• •••• 4821",
    expiry: "08/29",
    transactions: merged.slice(0, 9),
    live: Boolean(liveTxs.length),
  };
}

/* -------------------------------------------------------------------------- */
/* LIVE                                                                        */
/* -------------------------------------------------------------------------- */

export interface V12LiveNode {
  id: string;
  name: string;
  x: number;
  y: number;
  orders: number;
  labelY: number;
}

export type V12AlertTone = "primary" | "secondary" | "tertiary" | "warning";

export interface V12Alert {
  id: string;
  title: string;
  detail: string;
  time: string;
  tone: V12AlertTone;
}

export type V12FeedCategory = "order" | "payment" | "restock" | "delivery" | "alert";

export interface V12FeedItem {
  id: string;
  text: string;
  branch: string;
  time: string;
  category: V12FeedCategory;
  fresh?: boolean;
}

export interface V12LiveData {
  activeCount: number;
  nodes: V12LiveNode[];
  feed: V12FeedItem[];
  alerts: V12Alert[];
  live: boolean;
}

export const V12_FEED_CATEGORY_LABEL: Record<V12FeedCategory, string> = {
  order: "Pesanan",
  payment: "Pembayaran",
  restock: "Stok",
  delivery: "Pengantaran",
  alert: "Peringatan",
};

const LIVE_NODE_SEED: Array<Omit<V12LiveNode, "x" | "y" | "labelY"> & { x: number; y: number; labelY: number }> = [
  { id: "ilir-barat", name: "Ilir Barat", x: 162, y: 140, orders: 248, labelY: 118 },
  { id: "sukarami", name: "Sukarami", x: 400, y: 76, orders: 152, labelY: 54 },
  { id: "plaju", name: "Plaju", x: 648, y: 152, orders: 214, labelY: 130 },
  { id: "kemuning", name: "Kemuning", x: 690, y: 320, orders: 168, labelY: 298 },
  { id: "banyuasin", name: "Banyuasin", x: 588, y: 462, orders: 176, labelY: 440 },
  { id: "prabumulih", name: "Prabumulih", x: 236, y: 468, orders: 140, labelY: 446 },
  { id: "jakabaring", name: "Jakabaring", x: 114, y: 302, orders: 186, labelY: 280 },
];

const FALLBACK_FEED: V12FeedItem[] = [
  { id: "feed-1", text: "Pesanan 3 tabung LPG 3 kg diterima", branch: "Ilir Barat", time: "baru saja", category: "order" },
  { id: "feed-2", text: "Pembayaran QRIS Rp 162.000 terverifikasi", branch: "Plaju", time: "baru saja", category: "payment" },
  { id: "feed-3", text: "Stok Bright Gas 5.5 kg diperbarui +24 tabung", branch: "Jakabaring", time: "12d", category: "restock" },
  { id: "feed-4", text: "Pengantaran selesai ke 8 rumah warga", branch: "Sukarami", time: "28d", category: "delivery" },
  { id: "feed-5", text: "Setoran agen Rp 1.250.000 masuk", branch: "Kemuning", time: "1m", category: "payment" },
  { id: "feed-6", text: "Stok LPG 3 kg menipis · sisa 18 tabung", branch: "Banyuasin", time: "3m", category: "alert" },
  { id: "feed-7", text: "Pesanan baru via WhatsApp Order", branch: "Prabumulih", time: "7m", category: "order" },
  { id: "feed-8", text: "Restock 60 tabung Melon dari SPPBE", branch: "Ilir Barat", time: "12m", category: "restock" },
  { id: "feed-9", text: "Pembayaran Tunai Rp 345.000 diterima", branch: "Jakabaring", time: "1j", category: "payment" },
  { id: "feed-10", text: "Kurir berangkat menuju Plaju & Seberang Ulu", branch: "Plaju", time: "2j", category: "delivery" },
];

const FALLBACK_ALERTS: V12Alert[] = [
  { id: "alert-1", title: "Stok LPG 3 kg menipis di Banyuasin", detail: "Sisa 18 tabung · di bawah batas aman 40", time: "6m lalu", tone: "warning" },
  { id: "alert-2", title: "Pembayaran QRIS menunggu verifikasi", detail: "Rp 1.860.000 · Plaju", time: "12m lalu", tone: "secondary" },
  { id: "alert-3", title: "4 pesanan WhatsApp belum diproses", detail: "Antrean Prabumulih · SLA 15 menit", time: "18m lalu", tone: "tertiary" },
];

function relativeTimeShort(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "baru saja";
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 60_000) return "baru saja";
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}j`;
  const days = Math.floor(hours / 24);
  return `${days}h`;
}

function classifyFeed(tx: Transaction): V12FeedCategory {
  if (tx.is_anomaly) return "alert";
  if (tx.type === "income") {
    if (/setor|top ?up|bayar|qris/i.test(`${tx.title} ${tx.category}`)) return "payment";
    return "order";
  }
  if (/armada|bbm|angkut|antar/i.test(`${tx.title} ${tx.category}`)) return "delivery";
  return "restock";
}

export function buildV12Live(data: DashboardOverview | undefined | null): V12LiveData {
  const nodes = LIVE_NODE_SEED.map((node) => ({ ...node }));
  const activeCount = nodes.reduce((sum, node) => sum + node.orders, 0) || V12_FALLBACK.liveActive;

  const liveTxs = (data?.recent_transactions ?? []).slice(0, 10);
  const liveFeed: V12FeedItem[] = liveTxs.map((tx, index) => {
    const qty = safeInt(tx.cylinder_qty);
    const title = (tx.title || "").trim();
    const fallbackText = qty > 0 ? `${tx.category || "Transaksi"} · ${qty} tabung` : tx.category || "Transaksi pangkalan";
    return {
      id: `live-feed-${tx.id}-${index}`,
      text: title || fallbackText,
      branch: tx.counterparty_name || "Agen Utama",
      time: relativeTimeShort(tx.created_at || tx.transaction_date),
      category: classifyFeed(tx),
    };
  });
  const feed: V12FeedItem[] = [...liveFeed];
  let fillerOffset = 1;
  for (const item of FALLBACK_FEED) {
    if (feed.length >= 10) break;
    if (liveFeed.length > 0 && item.time === "baru saja") {
      fillerOffset += 1;
      feed.push({ ...item, time: `${fillerOffset}j` });
    } else {
      feed.push(item);
    }
  }

  const liveAlerts: V12Alert[] = (data?.alerts ?? []).slice(0, 3).map((alert, index) => ({
    id: `live-alert-${alert.id}-${index}`,
    title: alert.title,
    detail: `${formatRupiah(alert.amount)} · ${alert.category}`,
    time: relativeTimeShort(alert.transaction_date),
    tone: alert.severity === "critical" || alert.severity === "high" ? "warning" : index % 2 === 0 ? "tertiary" : "secondary",
  }));
  const alerts: V12Alert[] = [...liveAlerts];
  for (const alert of FALLBACK_ALERTS) {
    if (alerts.length >= 3) break;
    alerts.push(alert);
  }

  return { activeCount, nodes, feed: feed.slice(0, 10), alerts: alerts.slice(0, 3), live: liveTxs.length > 0 || liveAlerts.length > 0 };
}

const SIM_TEMPLATES: Array<{ text: string; category: V12FeedCategory }> = [
  { text: "Pesanan 2 tabung LPG 3 kg diterima", category: "order" },
  { text: "Pembayaran QRIS Rp 108.000 terverifikasi", category: "payment" },
  { text: "Setoran aplikasi warga Rp 264.000 masuk", category: "payment" },
  { text: "Restock 40 tabung Melon dari SPPBE", category: "restock" },
  { text: "Pengantaran selesai ke 5 rumah warga", category: "delivery" },
  { text: "Pesanan baru via WhatsApp Order", category: "order" },
  { text: "Stok Bright Gas 5.5 kg bertambah +12 tabung", category: "restock" },
  { text: "Pembayaran Tunai Rp 186.000 diterima", category: "payment" },
  { text: "Kurir berangkat menuju titik antar prioritas", category: "delivery" },
  { text: "Pesanan 4 tabung Elpiji 12 kg diterima", category: "order" },
];

const SIM_BRANCHES = ["Ilir Barat", "Plaju", "Jakabaring", "Sukarami", "Kemuning", "Banyuasin", "Prabumulih"] as const;

let simulatedSeq = 0;

export function createSimulatedFeedEvent(): V12FeedItem {
  simulatedSeq += 1;
  const template = SIM_TEMPLATES[simulatedSeq % SIM_TEMPLATES.length] ?? SIM_TEMPLATES[0];
  const branch = SIM_BRANCHES[(simulatedSeq * 3 + 1) % SIM_BRANCHES.length] ?? "Ilir Barat";
  return {
    id: `sim-${Date.now()}-${simulatedSeq}`,
    text: template?.text ?? "Pesanan baru diterima",
    branch,
    time: "baru saja",
    category: template?.category ?? "order",
    fresh: true,
  };
}

export function createSimulatedIncrement(seq: number): { delta: number; nodeIndex: number } {
  const delta = 1 + Math.floor(seededRandom(seq + 1, 3.7) * 3);
  const nodeIndex = Math.floor(seededRandom(seq + 5, 9.1) * LIVE_NODE_SEED.length);
  return { delta, nodeIndex };
}

/* ==========================================================================
   NOVA V12 — OVERVIEW (PHASE 2)
   Dataset seed bertipe untuk 6 kartu referensi (2 hero + 4 KPI) + adapter
   opsional yang membaca payload live `GET /api/dashboard/overview`.
   ========================================================================== */

export interface NovaRevenuePoint {
  label: string;
  value: number;
  cylinders: number;
  /** Ketinggian relatif 0–100 pada kanvas spline (seed: 22% → 88%, naik organik). */
  level: number;
}

export interface NovaOrderBar {
  label: string;
  percent: number;
  count: number;
}

export interface NovaOverviewData {
  revenue: { total: number; delta: number; points: NovaRevenuePoint[] };
  target: { percent: number; achieved: number; target: number };
  customers: { value: number; delta: number; series: number[] };
  orders: { value: number; delta: number; bars: NovaOrderBar[] };
  conversion: { value: number; delta: number; arcPercent: number };
  avgOrder: { value: number; delta: number; series: number[] };
  live: boolean;
}

/**
 * Field live opsional yang bisa dikirim backend pada `/api/dashboard/overview`
 * (mis. `{ ...dashboard, nova_overview: { ... } }`). Semua field divalidasi;
 * field yang tidak ada / tidak valid otomatis memakai seed NOVA di bawah.
 */
export interface NovaOverviewLivePayload {
  revenue?: {
    total?: number;
    delta?: number;
    points?: Array<{ label?: string; value?: number; cylinders?: number }>;
  };
  target?: { percent?: number; achieved?: number; target?: number };
  customers?: { value?: number; delta?: number; series?: number[] };
  orders?: {
    value?: number;
    delta?: number;
    bars?: Array<{ label?: string; percent?: number; count?: number }>;
  };
  conversion?: { value?: number; delta?: number; arcPercent?: number };
  avgOrder?: { value?: number; delta?: number; series?: number[] };
}

const NOVA_REVENUE_SEED: ReadonlyArray<{ label: string; value: number; cylinders: number }> = [
  { label: "Minggu 1", value: 620_000, cylinders: 44 },
  { label: "Minggu 2", value: 725_000, cylinders: 50 },
  { label: "Minggu 3", value: 791_000, cylinders: 55 },
  { label: "Minggu 4", value: 712_000, cylinders: 49 },
  { label: "Minggu 5", value: 988_500, cylinders: 68 },
  { label: "Minggu 6", value: 909_500, cylinders: 63 },
  { label: "Minggu 7", value: 1_172_500, cylinders: 81 },
  { label: "Minggu 8", value: 1_080_500, cylinders: 75 },
  { label: "Minggu 9", value: 1_278_000, cylinders: 88 },
  { label: "Minggu 10", value: 1_330_500, cylinders: 92 },
  { label: "Minggu 11", value: 1_383_500, cylinders: 96 },
  { label: "Minggu 12", value: 1_489_500, cylinders: 104 },
];

const NOVA_CUSTOMERS_SERIES: readonly number[] = [1690, 1785, 1740, 1910, 2050, 2015, 2225, 2390, 2565, 2847];
const NOVA_AVG_ORDER_SERIES: readonly number[] = [92400, 93800, 95100, 96400, 97600, 98700, 99800, 100900, 102200, 103650];
const NOVA_ORDER_BAR_PERCENT: readonly number[] = [22, 34, 29, 48, 57, 68, 82, 100];
const NOVA_ORDER_BAR_COUNT: readonly number[] = [60, 93, 79, 131, 156, 186, 224, 275];

const NOVA_TARGET_SEED = {
  percent: V12_FALLBACK.targetPercent,
  achieved: 97_300_000,
  target: 125_000_000,
} as const;

function normalizeLevels(values: number[], minLevel = 22, maxLevel = 88): number[] {
  if (!values.length) return [];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo;
  if (span <= 0) return values.map(() => (minLevel + maxLevel) / 2);
  return values.map((value) => minLevel + ((value - lo) / span) * (maxLevel - minLevel));
}

function buildSeedRevenuePoints(): NovaRevenuePoint[] {
  const levels = normalizeLevels(NOVA_REVENUE_SEED.map((point) => point.value));
  return NOVA_REVENUE_SEED.map((point, index) => ({
    label: point.label,
    value: point.value,
    cylinders: point.cylinders,
    level: Math.round((levels[index] ?? 22) * 100) / 100,
  }));
}

function buildSeedOrderBars(): NovaOrderBar[] {
  return NOVA_ORDER_BAR_PERCENT.map((percent, index) => ({
    label: `Pekan ${index + 1}`,
    percent,
    count: NOVA_ORDER_BAR_COUNT[index] ?? 0,
  }));
}

function positiveNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

function finiteNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

function numericSeries(value: unknown, minLength = 2, maxLength = 12): number[] | null {
  if (!Array.isArray(value) || value.length < minLength || value.length > maxLength) return null;
  const out: number[] = [];
  for (const item of value) {
    if (typeof item !== "number" || !Number.isFinite(item)) return null;
    out.push(item);
  }
  return out;
}

function percentValue(value: unknown): number | null {
  const n = finiteNumber(value);
  if (n === null) return null;
  return Math.min(100, Math.max(0, n));
}

function createSeedNovaOverview(): NovaOverviewData {
  return {
    revenue: {
      total: V12_FALLBACK.monthlyIncome,
      delta: V12_FALLBACK.incomeDelta,
      points: buildSeedRevenuePoints(),
    },
    target: { ...NOVA_TARGET_SEED },
    customers: {
      value: V12_FALLBACK.customers,
      delta: 8.2,
      series: [...NOVA_CUSTOMERS_SERIES],
    },
    orders: {
      value: V12_FALLBACK.orders,
      delta: 21.5,
      bars: buildSeedOrderBars(),
    },
    conversion: { value: V12_FALLBACK.conversion, delta: -0.4, arcPercent: 52 },
    avgOrder: {
      value: V12_FALLBACK.avgOrder,
      delta: 5.1,
      series: [...NOVA_AVG_ORDER_SERIES],
    },
    live: false,
  };
}

function applyLiveRevenue(base: NovaOverviewData["revenue"], live: NonNullable<NovaOverviewLivePayload["revenue"]>): { value: NovaOverviewData["revenue"]; used: boolean } {
  const rawPoints = live.points;
  if (Array.isArray(rawPoints) && rawPoints.length === 12) {
    const parsed: Array<{ label: string; value: number; cylinders: number }> = [];
    for (const raw of rawPoints) {
      const value = positiveNumber(raw?.value);
      const cylinders = finiteNumber(raw?.cylinders);
      const label = typeof raw?.label === "string" && raw.label.trim() ? raw.label.trim() : null;
      if (value === null || cylinders === null || cylinders < 0 || label === null) return { value: base, used: false };
      parsed.push({ label, value, cylinders: Math.round(cylinders) });
    }
    const levels = normalizeLevels(parsed.map((point) => point.value));
    const points: NovaRevenuePoint[] = parsed.map((point, index) => ({
      ...point,
      level: Math.round((levels[index] ?? 22) * 100) / 100,
    }));
    const sum = points.reduce((total, point) => total + point.value, 0);
    const total = positiveNumber(live.total) ?? sum;
    const delta = finiteNumber(live.delta) ?? base.delta;
    return { value: { total: Math.round(total), delta, points }, used: true };
  }
  return { value: base, used: false };
}

function applyLiveTarget(base: NovaOverviewData["target"], live: NonNullable<NovaOverviewLivePayload["target"]>): { value: NovaOverviewData["target"]; used: boolean } {
  const target = positiveNumber(live.target);
  const achieved = positiveNumber(live.achieved) ?? (target !== null ? (target * base.percent) / 100 : null);
  if (target === null || achieved === null) return { value: base, used: false };
  const computed = (achieved / target) * 100;
  const percent = percentValue(live.percent) ?? Math.min(100, Math.max(0, computed));
  if (percent <= 0) return { value: base, used: false };
  return { value: { percent: Math.round(percent), achieved: Math.round(achieved), target: Math.round(target) }, used: true };
}

function applyLiveCustomers(base: NovaOverviewData["customers"], live: NonNullable<NovaOverviewLivePayload["customers"]>): { value: NovaOverviewData["customers"]; used: boolean } {
  const value = positiveNumber(live.value);
  const series = numericSeries(live.series, 2, 12);
  const delta = finiteNumber(live.delta);
  if (value === null || series === null || delta === null) return { value: base, used: false };
  return { value: { value: Math.round(value), delta, series }, used: true };
}

function applyLiveOrders(base: NovaOverviewData["orders"], live: NonNullable<NovaOverviewLivePayload["orders"]>): { value: NovaOverviewData["orders"]; used: boolean } {
  const value = positiveNumber(live.value);
  const delta = finiteNumber(live.delta);
  const rawBars = live.bars;
  if (value === null || delta === null || !Array.isArray(rawBars) || rawBars.length !== 8) return { value: base, used: false };
  const bars: NovaOrderBar[] = [];
  for (let index = 0; index < rawBars.length; index += 1) {
    const raw = rawBars[index];
    const percent = percentValue(raw?.percent);
    const count = finiteNumber(raw?.count);
    const label = typeof raw?.label === "string" && raw.label.trim() ? raw.label.trim() : `Pekan ${index + 1}`;
    if (percent === null || percent <= 0 || count === null || count < 0) return { value: base, used: false };
    bars.push({ label, percent, count: Math.round(count) });
  }
  return { value: { value: Math.round(value), delta, bars }, used: true };
}

function applyLiveConversion(base: NovaOverviewData["conversion"], live: NonNullable<NovaOverviewLivePayload["conversion"]>): { value: NovaOverviewData["conversion"]; used: boolean } {
  const value = finiteNumber(live.value);
  const delta = finiteNumber(live.delta);
  if (value === null || delta === null || value < 0) return { value: base, used: false };
  const arcPercent = percentValue(live.arcPercent) ?? base.arcPercent;
  return { value: { value, delta, arcPercent }, used: true };
}

function applyLiveAvgOrder(base: NovaOverviewData["avgOrder"], live: NonNullable<NovaOverviewLivePayload["avgOrder"]>): { value: NovaOverviewData["avgOrder"]; used: boolean } {
  const value = positiveNumber(live.value);
  const delta = finiteNumber(live.delta);
  const series = numericSeries(live.series, 2, 12);
  if (value === null || delta === null || series === null) return { value: base, used: false };
  return { value: { value: Math.round(value), delta, series }, used: true };
}

/**
 * Bangun view-model 6 kartu Overview NOVA V12.
 * - Payload live opsional dibaca dari `data.nova_overview` (field yang valid menimpa seed).
 * - Bila endpoint gagal / field tidak tersedia, seluruh nilai seed bertipe dipakai
 *   sehingga tidak pernah ada kartu kosong / `0`.
 */
export function buildNovaOverview(data: DashboardOverview | undefined | null): NovaOverviewData {
  const seed = createSeedNovaOverview();
  const live = (data as (DashboardOverview & { nova_overview?: NovaOverviewLivePayload }) | null | undefined)?.nova_overview;
  if (!live || typeof live !== "object") return seed;

  let usedLive = false;
  let next = seed;

  if (live.revenue) {
    const result = applyLiveRevenue(next.revenue, live.revenue);
    next = { ...next, revenue: result.value };
    usedLive = usedLive || result.used;
  }
  if (live.target) {
    const result = applyLiveTarget(next.target, live.target);
    next = { ...next, target: result.value };
    usedLive = usedLive || result.used;
  }
  if (live.customers) {
    const result = applyLiveCustomers(next.customers, live.customers);
    next = { ...next, customers: result.value };
    usedLive = usedLive || result.used;
  }
  if (live.orders) {
    const result = applyLiveOrders(next.orders, live.orders);
    next = { ...next, orders: result.value };
    usedLive = usedLive || result.used;
  }
  if (live.conversion) {
    const result = applyLiveConversion(next.conversion, live.conversion);
    next = { ...next, conversion: result.value };
    usedLive = usedLive || result.used;
  }
  if (live.avgOrder) {
    const result = applyLiveAvgOrder(next.avgOrder, live.avgOrder);
    next = { ...next, avgOrder: result.value };
    usedLive = usedLive || result.used;
  }

  return { ...next, live: usedLive };
}

/** Format ringkas jutaan Rupiah untuk pill donut: `Rp 97,3 Jt` / `Rp 125 Jt`. */
export function formatRupiahJuta(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const millions = safe / 1_000_000;
  const formatted = millions.toLocaleString("id-ID", { maximumFractionDigits: 1 });
  return `Rp ${formatted} Jt`;
}

/* ==========================================================================
   NOVA V12 — ANALYTICS (PHASE 3)
   Dataset seed bertipe untuk 4 kartu (Perbandingan Tahunan, Aktivitas 12
   Minggu, Saluran Transaksi, Wilayah Distribusi) + adapter opsional yang
   membaca payload live `nova_analytics` pada `GET /api/dashboard/overview`.
   ========================================================================== */

export type NovaBreakdownGradient =
  | "primary-secondary"
  | "secondary-primary"
  | "tertiary-secondary"
  | "warning-tertiary"
  | "secondary-muted";

export interface NovaAnalyticsMonth {
  label: string;
  fullLabel: string;
  value: number;
  valueJuta: number;
  /** Tinggi relatif batang 0–100 terhadap bulan tertinggi (Des = 100). */
  percent: number;
  previousValue: number;
  /** Tinggi ghost tahun lalu relatif kanvas 0–100 (~65–75% batang aktif). */
  previousPercent: number;
  deltaYoY: number;
  cylinders: number;
}

export interface NovaHeatCell {
  index: number;
  week: number;
  row: number;
  level: 0 | 1 | 2 | 3 | 4;
  value: number;
  transactions: number;
  isoDate: string;
  dateLabel: string;
  /** Penanda sudut opsional untuk sel spike (puncak / lonjakan). */
  spike?: "tertiary" | "warning";
}

export interface NovaBreakdownRow {
  label: string;
  percent: number;
  count: number;
  gradient: NovaBreakdownGradient;
}

export interface NovaAnalyticsHeatmap {
  cells: NovaHeatCell[];
  peak: { dayLabel: string; value: number };
}

export interface NovaAnalyticsData {
  annual: {
    total: number;
    delta: number;
    months: NovaAnalyticsMonth[];
  };
  heatmap: NovaAnalyticsHeatmap;
  sources: NovaBreakdownRow[];
  regions: NovaBreakdownRow[];
  live: boolean;
}

/**
 * Field live opsional pada `/api/dashboard/overview` (mis. `{ ...dashboard, nova_analytics: { ... } }`).
 * Semua field divalidasi; field yang tidak ada / tidak valid memakai seed NOVA di bawah.
 */
export interface NovaAnalyticsLivePayload {
  annual?: {
    total?: number;
    delta?: number;
    months?: Array<{ label?: string; fullLabel?: string; value?: number; previous?: number; cylinders?: number }>;
  };
  heatmap?: {
    cells?: Array<{
      week?: number;
      row?: number;
      level?: number;
      value?: number;
      transactions?: number;
      date?: string;
      label?: string;
    }>;
  };
  sources?: Array<{ label?: string; percent?: number; count?: number }>;
  regions?: Array<{ label?: string; percent?: number; count?: number }>;
}

const NOVA_MONTH_IDENTITIES = [
  { label: "Jan", fullLabel: "Januari" },
  { label: "Feb", fullLabel: "Februari" },
  { label: "Mar", fullLabel: "Maret" },
  { label: "Apr", fullLabel: "April" },
  { label: "Mei", fullLabel: "Mei" },
  { label: "Jun", fullLabel: "Juni" },
  { label: "Jul", fullLabel: "Juli" },
  { label: "Agu", fullLabel: "Agustus" },
  { label: "Sep", fullLabel: "September" },
  { label: "Okt", fullLabel: "Oktober" },
  { label: "Nov", fullLabel: "November" },
  { label: "Des", fullLabel: "Desember" },
] as const;

/** Nilai bulanan dalam juta Rupiah (Jan–Des): puncak Des 14,9 jt. */
const NOVA_ANNUAL_JUTA = [3.8, 4.7, 4.2, 5.9, 5.4, 7.1, 8.2, 7.4, 9.6, 8.9, 11.4, 14.9] as const;
/** Rasio tinggi ghost tahun lalu terhadap batang aktif (65–75%). */
const NOVA_ANNUAL_PREV_RATIO = [0.68, 0.7, 0.67, 0.72, 0.66, 0.71, 0.73, 0.69, 0.74, 0.7, 0.72, 0.75] as const;

const NOVA_HEAT_DAY_FACTOR = [0.82, 0.92, 0.86, 0.96, 1.12, 0.52, 0.34] as const;
const NOVA_HEAT_DAY_FULL = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"] as const;

const NOVA_SOURCE_ROWS: readonly NovaBreakdownRow[] = [
  { label: "Pangkalan Langsung · QRIS", percent: 42, count: 1_240, gradient: "primary-secondary" },
  { label: "Pesanan Warga Online", percent: 29, count: 856, gradient: "secondary-primary" },
  { label: "WhatsApp & Warung Tetap", percent: 18, count: 531, gradient: "tertiary-secondary" },
  { label: "Kurir & Mitra Aplikasi", percent: 11, count: 325, gradient: "warning-tertiary" },
];

const NOVA_REGION_ROWS: readonly NovaBreakdownRow[] = [
  { label: "Ilir Timur", percent: 38, count: 1_122, gradient: "secondary-primary" },
  { label: "Sukarami", percent: 27, count: 797, gradient: "primary-secondary" },
  { label: "Seberang Ulu", percent: 21, count: 620, gradient: "tertiary-secondary" },
  { label: "Kalidoni", percent: 14, count: 413, gradient: "secondary-muted" },
];

const NOVA_SOURCE_GRADIENTS: readonly NovaBreakdownGradient[] = [
  "primary-secondary",
  "secondary-primary",
  "tertiary-secondary",
  "warning-tertiary",
];

const NOVA_REGION_GRADIENTS: readonly NovaBreakdownGradient[] = [
  "secondary-primary",
  "primary-secondary",
  "tertiary-secondary",
  "secondary-muted",
];

function buildSeedAnnualMonths(): NovaAnalyticsMonth[] {
  const maxJuta = Math.max(...NOVA_ANNUAL_JUTA);
  return NOVA_MONTH_IDENTITIES.map((month, index) => {
    const valueJuta = NOVA_ANNUAL_JUTA[index] ?? 0;
    const value = Math.round(valueJuta * 1_000_000);
    const percent = Math.round((valueJuta / Math.max(1, maxJuta)) * 1000) / 10;
    const ratio = NOVA_ANNUAL_PREV_RATIO[index] ?? 0.7;
    const previousValue = Math.round(value * ratio);
    const previousPercent = Math.round(percent * ratio * 10) / 10;
    const deltaYoY = previousValue > 0 ? Math.round(((value - previousValue) / previousValue) * 1000) / 10 : 0;
    const cylinders = Math.round(valueJuta * 86.2);
    return {
      label: month.label,
      fullLabel: month.fullLabel,
      value,
      valueJuta,
      percent,
      previousValue,
      previousPercent,
      deltaYoY,
      cylinders,
    };
  });
}

function heatLevelFromValue(value: number): 0 | 1 | 2 | 3 | 4 {
  if (value >= 301) return 4;
  if (value >= 181) return 3;
  if (value >= 81) return 2;
  if (value > 0) return 1;
  return 0;
}

function buildSeedHeatmap(): NovaAnalyticsHeatmap {
  const today = startOfDay(new Date());
  const todayWeekday = (today.getDay() + 6) % 7; // Senin = 0 … Minggu = 6
  const mondayThisWeek = addDays(today, -todayWeekday);
  const labelFormatter = new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const cells: NovaHeatCell[] = [];
  for (let week = 0; week < 12; week += 1) {
    for (let row = 0; row < 7; row += 1) {
      const date = addDays(mondayThisWeek, (week - 11) * 7 + row);
      const trend = 0.32 + (week / 11) * 0.68;
      const factor = NOVA_HEAT_DAY_FACTOR[row] ?? 0.8;
      const noise = 0.6 + seededRandom(week + 7, row + 13) * 0.55;
      let value = Math.round(330 * trend * factor * noise);
      if (value < 50) value = 0;
      cells.push({
        index: week * 7 + row,
        week,
        row,
        level: heatLevelFromValue(value),
        value,
        transactions: value > 0 ? Math.round(value / 3.4) : 0,
        isoDate: toIsoDate(date),
        dateLabel: labelFormatter.format(date),
      });
    }
  }

  /* Puncak 12 minggu: Jumat pekan terakhir (428 tabung) + penanda spike. */
  const peakIndex = 11 * 7 + 4;
  const peakCell = cells[peakIndex];
  if (peakCell) {
    peakCell.value = 428;
    peakCell.transactions = Math.round(428 / 3.4);
    peakCell.level = 4;
  }
  for (const cell of cells) {
    if (cell.week === 11 && cell.row === 4) cell.spike = "warning";
    else if (cell.value >= 340) cell.spike = "tertiary";
  }

  return {
    cells,
    peak: { dayLabel: NOVA_HEAT_DAY_FULL[4] ?? "Jumat", value: peakCell?.value ?? 428 },
  };
}

function applyLiveAnnual(
  base: NovaAnalyticsData["annual"],
  live: NonNullable<NovaAnalyticsLivePayload["annual"]>,
): { value: NovaAnalyticsData["annual"]; used: boolean } {
  const rawMonths = live.months;
  if (!Array.isArray(rawMonths) || rawMonths.length !== 12) return { value: base, used: false };
  const parsed: Array<{ label: string; fullLabel: string; value: number; previous: number; cylinders: number }> = [];
  for (let index = 0; index < rawMonths.length; index += 1) {
    const raw = rawMonths[index];
    const value = positiveNumber(raw?.value);
    const previous = positiveNumber(raw?.previous);
    const cylinders = finiteNumber(raw?.cylinders);
    if (value === null || previous === null || cylinders === null || cylinders < 0) {
      return { value: base, used: false };
    }
    const identity = NOVA_MONTH_IDENTITIES[index];
    const label = typeof raw?.label === "string" && raw.label.trim() ? raw.label.trim() : identity?.label ?? "Jan";
    const fullLabel =
      typeof raw?.fullLabel === "string" && raw.fullLabel.trim()
        ? raw.fullLabel.trim()
        : identity?.fullLabel ?? label;
    parsed.push({
      label,
      fullLabel,
      value: Math.round(value),
      previous: Math.round(previous),
      cylinders: Math.round(cylinders),
    });
  }
  const maxValue = Math.max(1, ...parsed.map((month) => month.value));
  const months: NovaAnalyticsMonth[] = parsed.map((month) => {
    const percent = Math.round((month.value / maxValue) * 1000) / 10;
    const previousPercent = Math.min(100, Math.round((month.previous / maxValue) * 1000) / 10);
    const deltaYoY = month.previous > 0 ? Math.round(((month.value - month.previous) / month.previous) * 1000) / 10 : 0;
    return {
      label: month.label,
      fullLabel: month.fullLabel,
      value: month.value,
      valueJuta: Math.round((month.value / 1_000_000) * 10) / 10,
      percent,
      previousValue: month.previous,
      previousPercent,
      deltaYoY,
      cylinders: month.cylinders,
    };
  });
  const sum = months.reduce((total, month) => total + month.value, 0);
  const total = positiveNumber(live.total) ?? sum;
  const delta = finiteNumber(live.delta) ?? base.delta;
  return { value: { total: Math.round(total), delta, months }, used: true };
}

function applyLiveHeatmap(
  base: NovaAnalyticsHeatmap,
  live: NonNullable<NovaAnalyticsLivePayload["heatmap"]>,
): { value: NovaAnalyticsHeatmap; used: boolean } {
  const rawCells = live.cells;
  if (!Array.isArray(rawCells) || rawCells.length !== 84) return { value: base, used: false };
  const cells: NovaHeatCell[] = [];
  for (let index = 0; index < rawCells.length; index += 1) {
    const raw = rawCells[index];
    const weekRaw = finiteNumber(raw?.week);
    const rowRaw = finiteNumber(raw?.row);
    const valueRaw = finiteNumber(raw?.value);
    const transactionsRaw = finiteNumber(raw?.transactions);
    const levelRaw = finiteNumber(raw?.level);
    if (weekRaw === null || rowRaw === null || valueRaw === null || transactionsRaw === null || levelRaw === null) {
      return { value: base, used: false };
    }
    const week = Math.trunc(weekRaw);
    const row = Math.trunc(rowRaw);
    if (week < 0 || week > 11 || row < 0 || row > 6 || valueRaw < 0 || transactionsRaw < 0) {
      return { value: base, used: false };
    }
    const cellIndex = week * 7 + row;
    const baseCell = base.cells[cellIndex];
    cells.push({
      index: cellIndex,
      week,
      row,
      level: clamp(Math.round(levelRaw), 0, 4) as 0 | 1 | 2 | 3 | 4,
      value: Math.round(valueRaw),
      transactions: Math.round(transactionsRaw),
      isoDate: baseCell?.isoDate ?? "",
      dateLabel: baseCell?.dateLabel ?? "",
      spike: baseCell?.spike,
    });
  }
  cells.sort((a, b) => a.index - b.index);
  for (let index = 0; index < cells.length; index += 1) {
    if (cells[index]?.index !== index) return { value: base, used: false };
  }
  const peakCell = cells.reduce<NovaHeatCell | null>(
    (best, cell) => (best === null || cell.value > best.value ? cell : best),
    null,
  );
  return {
    value: {
      cells,
      peak: {
        dayLabel: peakCell ? NOVA_HEAT_DAY_FULL[peakCell.row] ?? base.peak.dayLabel : base.peak.dayLabel,
        value: peakCell?.value ?? base.peak.value,
      },
    },
    used: true,
  };
}

function applyLiveBreakdown(
  base: NovaBreakdownRow[],
  live: Array<{ label?: string; percent?: number; count?: number }> | undefined,
  gradients: readonly NovaBreakdownGradient[],
): { value: NovaBreakdownRow[]; used: boolean } {
  if (!Array.isArray(live) || live.length !== 4) return { value: base, used: false };
  const rows: NovaBreakdownRow[] = [];
  for (let index = 0; index < live.length; index += 1) {
    const raw = live[index];
    const label = typeof raw?.label === "string" && raw.label.trim() ? raw.label.trim() : null;
    const percent = finiteNumber(raw?.percent);
    const count = finiteNumber(raw?.count);
    if (label === null || percent === null || count === null || percent <= 0 || percent > 100 || count < 0) {
      return { value: base, used: false };
    }
    rows.push({
      label,
      percent: Math.round(percent * 10) / 10,
      count: Math.round(count),
      gradient: gradients[index] ?? "primary-secondary",
    });
  }
  return { value: rows, used: true };
}

/**
 * Bangun view-model 4 kartu Analytics NOVA V12.
 * - Payload live opsional dibaca dari `data.nova_analytics`; field valid menimpa seed.
 * - Tanpa payload live / field tidak valid, seed bertipe dipakai sehingga kartu
 *   selalu terisi penuh (tidak pernah kosong / nol).
 */
export function buildNovaAnalytics(data: DashboardOverview | undefined | null): NovaAnalyticsData {
  const seed: NovaAnalyticsData = {
    annual: {
      total: V12_FALLBACK.analyticsTotal,
      delta: 31,
      months: buildSeedAnnualMonths(),
    },
    heatmap: buildSeedHeatmap(),
    sources: NOVA_SOURCE_ROWS.map((row) => ({ ...row })),
    regions: NOVA_REGION_ROWS.map((row) => ({ ...row })),
    live: false,
  };

  const live = (data as (DashboardOverview & { nova_analytics?: NovaAnalyticsLivePayload }) | null | undefined)
    ?.nova_analytics;
  if (!live || typeof live !== "object") return seed;

  let usedLive = false;
  let next = seed;

  if (live.annual) {
    const result = applyLiveAnnual(next.annual, live.annual);
    next = { ...next, annual: result.value };
    usedLive = usedLive || result.used;
  }
  if (live.heatmap) {
    const result = applyLiveHeatmap(next.heatmap, live.heatmap);
    next = { ...next, heatmap: result.value };
    usedLive = usedLive || result.used;
  }
  if (live.sources) {
    const result = applyLiveBreakdown(next.sources, live.sources, NOVA_SOURCE_GRADIENTS);
    next = { ...next, sources: result.value };
    usedLive = usedLive || result.used;
  }
  if (live.regions) {
    const result = applyLiveBreakdown(next.regions, live.regions, NOVA_REGION_GRADIENTS);
    next = { ...next, regions: result.value };
    usedLive = usedLive || result.used;
  }

  return { ...next, live: usedLive };
}

/* -------------------------------------------------------------------------- */
/* NOVA WALLET (PHASE 4)                                                       */
/* -------------------------------------------------------------------------- */

export type NovaWalletIcon =
  | "store"
  | "factory"
  | "handshake"
  | "truck"
  | "users"
  | "landmark"
  | "receipt"
  | "building"
  | "pin";

export type NovaWalletTxType = "income" | "expense";

export interface NovaWalletTx {
  id: string;
  title: string;
  time: string;
  amount: number;
  type: NovaWalletTxType;
  icon: NovaWalletIcon;
  counterparty: string;
  variant: string;
  paymentMethod: string;
  reference: string;
  status: "Berhasil" | "Diproses" | "Dibatalkan";
  category: string;
}

export interface NovaWalletQuota {
  applicable: boolean;
  used: number;
  total: number;
  remaining: number;
  percent: number;
}

export interface NovaWalletData {
  balance: number;
  holderName: string;
  role: Role;
  cardNumberMasked: string;
  cardNumberFull: string;
  expiry: string;
  transactions: NovaWalletTx[];
  quota: NovaWalletQuota;
  live: boolean;
}

const NOVA_WALLET_HOLDER: Record<Role, string> = {
  admin: "RAHMAT HIDAYAT",
  petugas: "SITI PUSPITA",
  warga: "BUDI SANTOSO",
};

const NOVA_WALLET_CARD_MASKED = "5412  ••••  ••••  4821";
const NOVA_WALLET_CARD_FULL = "5412 8940 3102 4821";
const NOVA_WALLET_EXPIRY = "08/29";

/** Format waktu transaksi dompet: `Hari ini · 14:22`, `17 Des · 10:30`. */
export function formatWalletTxTime(value: string | Date): string {
  const formatted = formatV12TxTime(value);
  const match = formatted.match(/^(.*?), (\d{2})\.(\d{2})$/);
  if (!match) return formatted;
  const [, dayPart, hourPart, minutePart] = match;
  return `${dayPart ?? formatted} · ${hourPart ?? "00"}:${minutePart ?? "00"}`;
}

function walletSeedTx(
  id: string,
  title: string,
  time: string,
  amount: number,
  type: NovaWalletTxType,
  icon: NovaWalletIcon,
  paymentMethod: string,
  variant: string,
  category: string,
  reference: string,
  counterparty = title,
): NovaWalletTx {
  return {
    id,
    title,
    time,
    amount,
    type,
    icon,
    counterparty,
    variant,
    paymentMethod,
    reference,
    status: "Berhasil",
    category,
  };
}

export const NOVA_WALLET_SEED_TX: readonly NovaWalletTx[] = [
  walletSeedTx("wallet-seed-1", "Toko Berkah LPG", "Hari ini · 14:22", 85_000, "expense", "store", "QRIS", "LPG 3 kg (Melon)", "Penjualan LPG 3 kg (Melon)", "ELX-2601-1422"),
  walletSeedTx("wallet-seed-2", "Pemasok SPPBE", "Hari ini · 11:05", 1_250_000, "expense", "factory", "Transfer Bank", "LPG 3 kg (Melon)", "Penebusan LO Pertamina / SPPBE", "ELX-2601-1105"),
  walletSeedTx("wallet-seed-3", "Langganan Mitra", "Kemarin · 19:40", 45_000, "expense", "handshake", "SeaBank", "Non-Tabung / Operasional", "Insentif & Margin Distribusi", "ELX-2519-1940"),
  walletSeedTx("wallet-seed-4", "Armada Kurir", "Kemarin · 16:12", 18_500, "expense", "truck", "Tunai / Cash", "Non-Tabung / Operasional", "Operasional Armada & BBM Truk", "ELX-2519-1612"),
  walletSeedTx("wallet-seed-5", "Pelanggan Ilir Timur", "17 Des · 10:30", 310_000, "income", "users", "QRIS", "Elpiji 12 kg", "Penjualan Elpiji 12 kg", "ELX-2517-1030"),
  walletSeedTx("wallet-seed-6", "Tarik Saldo SeaBank", "16 Des · 20:15", 200_000, "expense", "landmark", "SeaBank", "Non-Tabung / Operasional", "Retribusi & Keamanan Pangkalan", "ELX-2516-2015"),
  walletSeedTx("wallet-seed-7", "Pesanan #1247", "16 Des · 13:48", 145_000, "income", "receipt", "GoPay", "Bright Gas 5.5 kg", "Penjualan Bright Gas 5.5 kg", "ELX-2516-1348"),
  walletSeedTx("wallet-seed-8", "Transfer Bank Sumsel", "15 Des · 09:20", 540_000, "expense", "building", "Transfer Bank", "Non-Tabung / Operasional", "Bongkar Muat & Upah Petugas", "ELX-2515-0920"),
  walletSeedTx("wallet-seed-9", "Pelanggan Sukarami", "14 Des · 17:05", 680_000, "income", "pin", "DANA", "LPG 3 kg (Melon)", "Penjualan LPG 3 kg (Melon)", "ELX-2514-1705"),
];

function walletIconForTransaction(tx: Transaction): NovaWalletIcon {
  const haystack = `${tx.category} ${tx.title} ${tx.counterparty_name}`.toLowerCase();
  if (/sppbe|pertamina|penebusan|pemasok|\blo\b/.test(haystack)) return "factory";
  if (/armada|truk|kurir|bbm|transport/.test(haystack)) return "truck";
  if (/mitra|kemitraan|langganan|agen/.test(haystack)) return "handshake";
  if (/tarik|bank|transfer|seabank/.test(haystack)) return "landmark";
  if (/pesanan|order|invoice|nota/.test(haystack)) return "receipt";
  if (/toko|warung|pangkalan/.test(haystack)) return "store";
  if (/pelanggan|warga|rumah/.test(haystack)) return "users";
  return tx.type === "income" ? "users" : "building";
}

/** Petakan `Transaction` FastAPI menjadi baris ledger dompet NOVA V12. */
export function mapNovaWalletTransaction(tx: Transaction): NovaWalletTx {
  const date = tx.transaction_date || tx.created_at;
  return {
    id: `live-${tx.id}`,
    title: tx.title || tx.category || "Transaksi",
    time: formatWalletTxTime(date),
    amount: Math.abs(Number(tx.amount) || 0),
    type: tx.type === "income" ? "income" : "expense",
    icon: walletIconForTransaction(tx),
    counterparty: tx.counterparty_name || tx.user_name || "ELPIJI-X",
    variant: tx.cylinder_variant || "Non-Tabung / Operasional",
    paymentMethod: tx.payment_method || "Tunai / Cash",
    reference: `ELX-${String(tx.id).padStart(6, "0")}`,
    status: "Berhasil",
    category: tx.category || (tx.type === "income" ? "Pemasukan" : "Pengeluaran"),
  };
}

function buildWalletQuota(
  data: DashboardOverview | undefined | null,
  fallbackUser: UserProfile | null | undefined,
  role: Role,
): NovaWalletQuota {
  if (role !== "warga") {
    return { applicable: false, used: 0, total: 0, remaining: 0, percent: 0 };
  }
  const live = data?.quota;
  const liveApplicable = Boolean(live?.applicable);
  const total = liveApplicable
    ? safeInt(live?.total)
    : safeInt(fallbackUser?.monthly_subsidy_quota ?? data?.user?.monthly_subsidy_quota ?? 6);
  const used = liveApplicable
    ? safeInt(live?.used)
    : safeInt(fallbackUser?.used_subsidy_quota ?? data?.user?.used_subsidy_quota ?? 2);
  const safeTotal = Math.max(0, total);
  const safeUsed = clamp(used, 0, safeTotal > 0 ? safeTotal : used);
  const remaining = Math.max(0, safeTotal - safeUsed);
  const percent = safeTotal > 0 ? Math.round((safeUsed / safeTotal) * 1000) / 10 : 0;
  return { applicable: true, used: safeUsed, total: safeTotal, remaining, percent };
}

/**
 * Bangun view-model Wallet NOVA V12.
 * - Saldo live dari `hero.cash_balance`; fallback `4.215.750` saat dashboard belum tersedia.
 * - Sembilan baris dari `GET /api/transactions?page_size=9`, fallback seed LPG bertipe.
 * - Nama pemegang kartu mengikuti user live / peran (admin, petugas, warga).
 */
export function buildNovaWallet(
  data: DashboardOverview | undefined | null,
  transactions?: TransactionPage | null,
  fallbackUser?: UserProfile | null,
): NovaWalletData {
  const role: Role = data?.user?.role ?? data?.role ?? fallbackUser?.role ?? "admin";
  const holderName = (data?.user?.full_name || fallbackUser?.full_name || NOVA_WALLET_HOLDER[role]).toUpperCase();
  const hasLiveDashboard = Boolean(data?.user);
  const liveBalance = Math.round(Number(data?.hero?.cash_balance ?? data?.hero?.balance ?? 0));
  const balance = hasLiveDashboard
    ? Math.max(0, Number.isFinite(liveBalance) ? liveBalance : 0)
    : V12_FALLBACK.walletBalance;
  const sourceTransactions = transactions?.items?.length
    ? transactions.items
    : data?.recent_transactions ?? [];
  const liveTransactions = sourceTransactions.slice(0, 9).map(mapNovaWalletTransaction);
  const rows = liveTransactions.length > 0
    ? liveTransactions
    : hasLiveDashboard
      ? []
      : NOVA_WALLET_SEED_TX.map((tx) => ({ ...tx }));

  return {
    balance,
    holderName,
    role,
    cardNumberMasked: NOVA_WALLET_CARD_MASKED,
    cardNumberFull: NOVA_WALLET_CARD_FULL,
    expiry: NOVA_WALLET_EXPIRY,
    transactions: rows,
    quota: buildWalletQuota(data, fallbackUser, role),
    live: liveTransactions.length > 0,
  };
}

/* ==========================================================================
   NOVA V12 — LIVE (PHASE 5)
   Radar hub-and-spoke 1 hub + 7 satelit, 10 event seed persis, simulator
   lifecycle-safe. Warna selalu via token semantik, tanpa hex di komponen.
   ========================================================================== */

export type NovaLiveNodeId =
  | "kemuning"
  | "sukarami"
  | "ilir-timur"
  | "kalidoni"
  | "plaju"
  | "seberang-ulu"
  | "jakabaring";

export type NovaLiveTone = "primary" | "secondary" | "tertiary" | "warning";
export type NovaLiveEventVariant = "order" | "payment" | "visit" | "warning" | "review" | "stock";

export interface NovaLiveNode {
  id: NovaLiveNodeId;
  name: string;
  /** Sudut polar derajat; x/y diturunkan dari rx/ry agar layout organik seimbang. */
  angle: number;
  rx: number;
  ry: number;
  x: number;
  y: number;
  orders: number;
  tone: NovaLiveTone;
  stock: "safe" | "low";
  lastEvent: string;
}

export interface NovaLiveEvent {
  id: string;
  title: string;
  time: string;
  variant: NovaLiveEventVariant;
  nodeId: NovaLiveNodeId;
  district: string;
  fresh?: boolean;
}

export interface NovaLiveData {
  activeCount: number;
  nodes: NovaLiveNode[];
  events: NovaLiveEvent[];
  /** Nama nyata dari transaksi/pesanan live untuk memperkaya event simulator. */
  names: string[];
  live: boolean;
}

export const NOVA_LIVE_CENTER = { x: 400, y: 270 } as const;

const NOVA_LIVE_NODE_SEED: Array<
  Omit<NovaLiveNode, "x" | "y">
> = [
  {
    id: "kemuning",
    name: "Kemuning",
    angle: -140,
    rx: 185,
    ry: 122,
    orders: 142,
    tone: "secondary",
    stock: "safe",
    lastEvent: "1 mnt lalu",
  },
  {
    id: "sukarami",
    name: "Sukarami",
    angle: -92,
    rx: 195,
    ry: 138,
    orders: 218,
    tone: "primary",
    stock: "safe",
    lastEvent: "28 dtk lalu",
  },
  {
    id: "ilir-timur",
    name: "Ilir Timur",
    angle: -34,
    rx: 235,
    ry: 132,
    orders: 304,
    tone: "primary",
    stock: "safe",
    lastEvent: "baru saja",
  },
  {
    id: "kalidoni",
    name: "Kalidoni",
    angle: 14,
    rx: 255,
    ry: 118,
    orders: 169,
    tone: "secondary",
    stock: "safe",
    lastEvent: "12 dtk lalu",
  },
  {
    id: "plaju",
    name: "Plaju",
    angle: 56,
    rx: 215,
    ry: 142,
    orders: 193,
    tone: "tertiary",
    stock: "safe",
    lastEvent: "45 dtk lalu",
  },
  {
    id: "seberang-ulu",
    name: "Seberang Ulu",
    angle: 124,
    rx: 215,
    ry: 142,
    orders: 156,
    tone: "warning",
    stock: "safe",
    lastEvent: "2 mnt lalu",
  },
  {
    id: "jakabaring",
    name: "Jakabaring",
    angle: 172,
    rx: 245,
    ry: 115,
    orders: 102,
    tone: "secondary",
    stock: "low",
    lastEvent: "1 mnt lalu",
  },
];

function clampLive(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function livePolarPoint(angle: number, rx: number, ry: number): { x: number; y: number } {
  const radians = (angle * Math.PI) / 180;
  return {
    x: Math.round(clampLive(NOVA_LIVE_CENTER.x + Math.cos(radians) * rx, 70, 730) * 10) / 10,
    y: Math.round(clampLive(NOVA_LIVE_CENTER.y + Math.sin(radians) * ry, 105, 455) * 10) / 10,
  };
}

/** 7 satelit persis spec Phase 5; total `orders` = 1.284. */
export const NOVA_LIVE_NODES: NovaLiveNode[] = NOVA_LIVE_NODE_SEED.map((node) => ({
  ...node,
  ...livePolarPoint(node.angle, node.rx, node.ry),
}));

export const NOVA_LIVE_ACTIVE_COUNT = NOVA_LIVE_NODES.reduce((sum, node) => sum + node.orders, 0);

export interface NovaLiveGeoPoint {
  lon: number;
  lat: number;
}

/** Titik tengah Palembang sebagai lokasi agen utama ELPIJI-X HUB. */
export const NOVA_LIVE_HUB_GEO: NovaLiveGeoPoint = { lon: 104.7743042, lat: -2.9773082 };

/**
 * Koordinat pusat tujuh wilayah layanan (OpenStreetMap/Nominatim).
 * Ilir Timur memakai pusat Ilir Timur I, Seberang Ulu memakai Seberang Ulu I,
 * dan Jakabaring memakai kawasan stasiun Jakabaring.
 */
export const NOVA_LIVE_GEO: Record<NovaLiveNodeId, NovaLiveGeoPoint> = {
  kemuning: { lon: 104.7498822, lat: -2.9505602 },
  sukarami: { lon: 104.7141572, lat: -2.9038353 },
  "ilir-timur": { lon: 104.7552739, lat: -2.9781198 },
  kalidoni: { lon: 104.8228113, lat: -2.961173 },
  plaju: { lon: 104.8215125, lat: -3.0103849 },
  "seberang-ulu": { lon: 104.7718983, lat: -3.0139369 },
  jakabaring: { lon: 104.7845939, lat: -3.0231474 },
};

const NOVA_LIVE_NODE_BY_ID = new Map<NovaLiveNodeId, NovaLiveNode>(
  NOVA_LIVE_NODES.map((node) => [node.id, node]),
);

function liveSeedEvent(
  index: number,
  title: string,
  time: string,
  variant: NovaLiveEventVariant,
  nodeId: NovaLiveNodeId,
): NovaLiveEvent {
  const node = NOVA_LIVE_NODE_BY_ID.get(nodeId);
  return {
    id: `live-seed-${index}`,
    title,
    time,
    variant,
    nodeId,
    district: node?.name ?? "Palembang",
  };
}

/** 10 baris default persis mengikuti referensi `En direct`. */
export const NOVA_LIVE_SEED_EVENTS: NovaLiveEvent[] = [
  liveSeedEvent(1, "Pesanan baru · Ilir Timur", "baru saja", "order", "ilir-timur"),
  liveSeedEvent(2, "Pembayaran QRIS diterima", "12 dtk lalu", "payment", "kalidoni"),
  liveSeedEvent(3, "Kunjungan baru · Sukarami", "28 dtk lalu", "visit", "sukarami"),
  liveSeedEvent(4, "Pesanan · Plaju", "45 dtk lalu", "order", "plaju"),
  liveSeedEvent(5, "Cek stok dari Kemuning", "1 mnt lalu", "visit", "kemuning"),
  liveSeedEvent(6, "Pesanan dibatalkan · Jakabaring", "1 mnt lalu", "warning", "jakabaring"),
  liveSeedEvent(7, "Pesanan · Seberang Ulu", "2 mnt lalu", "order", "seberang-ulu"),
  liveSeedEvent(8, "Pembayaran GoPay / DANA", "2 mnt lalu", "payment", "ilir-timur"),
  liveSeedEvent(9, "Ulasan 5 bintang", "3 mnt lalu", "review", "sukarami"),
  liveSeedEvent(10, "Restock LO · Kalidoni", "3 mnt lalu", "stock", "kalidoni"),
];

const NOVA_LIVE_FALLBACK_NAMES = [
  "Ibu Sri RT 04",
  "Salon Ibu Ani",
  "Warung Bu Yati",
  "Pak Hendra",
  "Ibu Rina",
  "Kedai Bu Ningsih",
] as const;

function collectLiveNames(
  transactions?: TransactionPage | null,
  orders?: { items?: Array<{ warga_name?: string | null }> } | null,
): string[] {
  const names: string[] = [];
  const push = (value: string | null | undefined): void => {
    const name = (value ?? "").trim();
    if (!name || names.includes(name) || names.length >= 8) return;
    names.push(name);
  };
  for (const tx of transactions?.items ?? []) push(tx.counterparty_name);
  for (const order of orders?.items ?? []) push(order.warga_name);
  for (const name of NOVA_LIVE_FALLBACK_NAMES) push(name);
  return names;
}

/**
 * Bangun view-model Live NOVA V12. Counter & 10 baris seed selalu deterministik
 * (1.284) agar radar dan feed langsung kaya; nama nyata dari API hanya
 * memperkaya event simulator berikutnya.
 */
export function buildNovaLive(
  data: DashboardOverview | undefined | null,
  transactions?: TransactionPage | null,
  orders?: { items?: Array<{ warga_name?: string | null }> } | null,
): NovaLiveData {
  const names = collectLiveNames(transactions, orders);
  return {
    activeCount: NOVA_LIVE_ACTIVE_COUNT,
    nodes: NOVA_LIVE_NODES.map((node) => ({ ...node })),
    events: NOVA_LIVE_SEED_EVENTS.map((event) => ({ ...event })),
    names,
    live: Boolean(data?.user) || names.length > 0,
  };
}

const NOVA_LIVE_SIM_TEMPLATES: Array<{
  variant: NovaLiveEventVariant;
  title: (district: string, name: string) => string;
}> = [
  { variant: "order", title: (district) => `Pesanan baru · ${district}` },
  {
    variant: "payment",
    title: (_district, name) => (name ? `Pembayaran QRIS · ${name}` : "Pembayaran QRIS diterima"),
  },
  { variant: "visit", title: (district) => `Kunjungan warga · ${district}` },
  { variant: "order", title: (district) => `Pengiriman selesai · ${district}` },
  { variant: "stock", title: (district) => `Restock LO · ${district}` },
  { variant: "warning", title: (district) => `Peringatan stok menipis · ${district}` },
  { variant: "review", title: () => "Ulasan 5 bintang" },
  { variant: "payment", title: () => "Pembayaran GoPay / DANA" },
];

/** Event simulator baru; memilih satelit & template bergilir deterministik. */
export function createNovaLiveEvent(seq: number, names: string[] = []): NovaLiveEvent {
  const safeSeq = Math.max(1, Math.floor(seq));
  const node = NOVA_LIVE_NODES[(safeSeq * 3 + 1) % NOVA_LIVE_NODES.length] ?? NOVA_LIVE_NODES[0];
  const template = NOVA_LIVE_SIM_TEMPLATES[(safeSeq - 1) % NOVA_LIVE_SIM_TEMPLATES.length] ?? NOVA_LIVE_SIM_TEMPLATES[0];
  const name = names.length > 0 ? names[(safeSeq - 1) % names.length] ?? "" : "";
  const district = node?.name ?? "Palembang";
  return {
    id: `live-sim-${Date.now()}-${safeSeq}`,
    title: template?.title(district, name) ?? `Pesanan baru · ${district}`,
    time: "baru saja",
    variant: template?.variant ?? "order",
    nodeId: node?.id ?? "ilir-timur",
    district,
    fresh: true,
  };
}

/** Delta counter live realistis (didominasi naik, sesekali turun). */
export const NOVA_LIVE_DELTAS = [2, 1, 3, -1, 2, 1, 3, 2, -2, 1] as const;

export const NOVA_LIVE_VARIANT_LABEL: Record<NovaLiveEventVariant, string> = {
  order: "Pesanan",
  payment: "Pembayaran",
  visit: "Kunjungan",
  warning: "Peringatan",
  review: "Ulasan",
  stock: "Stok",
};

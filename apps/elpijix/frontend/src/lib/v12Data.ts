import type { DashboardOverview, Transaction } from "../types";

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

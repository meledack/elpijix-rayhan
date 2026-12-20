import type { DashboardOverview, OrderPage, Role, Transaction, TransactionPage, UserProfile } from "../types";

/* ==========================================================================
   ELPIJI-X V12 — Data view-models
   Semua builder hanya membaca data live FastAPI (`/api/dashboard/overview`,
   `/api/transactions`, `/api/orders`). Tidak ada angka atau deret seed /
   fallback: bila data belum tersedia, builder mengembalikan bentuk netral yang
   jujur (0 dan array kosong) sehingga UI menampilkan keadaan kosong.
   ========================================================================== */

export type V12PageId = "overview" | "analytics" | "wallet" | "live";

export const V12_MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"] as const;

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function safeInt(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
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

function jakartaIsoDate(value: string | Date): string | null {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return null;
  const parts = jakartaDateParts(date);
  return `${parts.year}-${`${parts.month}`.padStart(2, "0")}-${`${parts.day}`.padStart(2, "0")}`;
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

/** Format ringkas jutaan Rupiah untuk pill donut: `Rp 97,3 Jt` / `Rp 125 Jt`. */
export function formatRupiahJuta(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const millions = safe / 1_000_000;
  const formatted = millions.toLocaleString("id-ID", { maximumFractionDigits: 1 });
  return `Rp ${formatted} Jt`;
}

/* -------------------------------------------------------------------------- */
/* Shared series helpers                                                       */
/* -------------------------------------------------------------------------- */

export function normalizeSeries(values: number[], min = 34, max = 100, decimals = 0): number[] {
  if (!values.length) return [];
  let lo = Infinity;
  let hi = -Infinity;
  for (const value of values) {
    const safe = Number.isFinite(value) ? value : 0;
    if (safe < lo) lo = safe;
    if (safe > hi) hi = safe;
  }
  const span = hi - lo;
  const factor = 10 ** decimals;
  return values.map((value) => {
    const safe = Number.isFinite(value) ? value : 0;
    const ratio = span > 0 ? (safe - lo) / span : 0.5;
    return Math.round((min + ratio * (max - min)) * factor) / factor;
  });
}

export function normalizeLevels(values: number[], minLevel = 22, maxLevel = 88): number[] {
  if (!values.length) return [];
  let lo = Infinity;
  let hi = -Infinity;
  for (const value of values) {
    const safe = Number.isFinite(value) ? value : 0;
    if (safe < lo) lo = safe;
    if (safe > hi) hi = safe;
  }
  const span = hi - lo;
  if (span <= 0) return values.map(() => (minLevel + maxLevel) / 2);
  return values.map((value) => {
    const safe = Number.isFinite(value) ? value : lo;
    return minLevel + ((safe - lo) / span) * (maxLevel - minLevel);
  });
}

export function positiveNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

export function finiteNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

export function numericSeries(value: unknown, minLength = 2, maxLength = 12): number[] | null {
  if (!Array.isArray(value) || value.length < minLength || value.length > maxLength) return null;
  const out: number[] = [];
  for (const item of value) {
    if (typeof item !== "number" || !Number.isFinite(item)) return null;
    out.push(item);
  }
  return out;
}

export function percentValue(value: unknown): number | null {
  const n = finiteNumber(value);
  if (n === null) return null;
  return Math.min(100, Math.max(0, n));
}

export function heatLevelFromValue(value: number): 0 | 1 | 2 | 3 | 4 {
  if (value >= 301) return 4;
  if (value >= 181) return 3;
  if (value >= 81) return 2;
  if (value > 0) return 1;
  return 0;
}

/** Bagi 100% bulat tanpa kehilangan sisa pembulatan (metode sisa terbesar). */
export function toPercentShares(entries: Array<{ label: string; count: number }>): Array<{ label: string; value: number }> {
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

interface MonthPoint {
  label: string;
  fullLabel: string;
  value: number;
}

/**
 * Deret pemasukan bulanan dari `cashflow` live: hanya bulan yang memiliki
 * pemasukan > 0 dengan format bulan valid. Tidak ada bulan sintetis / tren
 * leading; `null` bila belum ada pemasukan tercatat.
 */
function buildLiveRevenueSeries(data: DashboardOverview): MonthPoint[] | null {
  const cashflow = Array.isArray(data.cashflow) ? data.cashflow : [];
  const source: MonthPoint[] = [];
  for (const row of cashflow.slice(-12)) {
    const parsed = parseMonth(row.month);
    const value = Math.max(0, Math.round(Number(row.income) || 0));
    if (!parsed || value <= 0) continue;
    const label = V12_MONTH_SHORT[parsed.getUTCMonth()] ?? "Jan";
    const year = parsed.getUTCFullYear();
    source.push({ label, fullLabel: `${label} ${year}`, value });
  }
  return source.length ? source : null;
}

/* -------------------------------------------------------------------------- */
/* OVERVIEW (legacy V12 view-model)                                            */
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

export function buildV12Overview(data: DashboardOverview | undefined | null): V12OverviewData {
  const liveSeries = data ? buildLiveRevenueSeries(data) : null;
  const live = Boolean(data && liveSeries);
  const revenueSeries = liveSeries ?? [];
  const last = revenueSeries[revenueSeries.length - 1];
  const prev = revenueSeries[revenueSeries.length - 2];
  const heroIncome = Math.max(0, Math.round(Number(data?.hero?.current_income) || 0));
  const monthlyIncome = last && last.value > 0 ? last.value : live ? heroIncome : 0;

  let incomeDelta = 0;
  if (live && last && prev && prev.value > 0) {
    const computed = ((last.value - prev.value) / prev.value) * 100;
    if (Number.isFinite(computed)) incomeDelta = round1(clamp(computed, -99, 999));
  }

  const targetAmount =
    live && data?.user?.monthly_income_target && data.user.monthly_income_target > 0
      ? Math.round(data.user.monthly_income_target)
      : 0;
  const targetPercent = targetAmount > 0 ? clamp(Math.round((monthlyIncome / targetAmount) * 100), 0, 100) : 0;
  const targetRemaining = Math.max(0, targetAmount - monthlyIncome);

  const liveIncomeTx = (data?.recent_transactions ?? []).filter((tx) => tx.type === "income" && Number(tx.amount) > 0);
  const avgLive = liveIncomeTx.length
    ? Math.round(liveIncomeTx.reduce((sum, tx) => sum + Number(tx.amount), 0) / liveIncomeTx.length)
    : 0;

  return {
    monthlyIncome,
    incomeDelta,
    revenueSeries,
    targetPercent,
    targetAmount,
    targetRemaining,
    customers: { value: 0, delta: 0, spark: [] },
    orders: {
      value: 0,
      delta: 0,
      bars: live && revenueSeries.length ? normalizeSeries(revenueSeries.map((point) => point.value), 38, 100, 0) : [],
    },
    conversion: { value: 0, delta: 0 },
    avgOrder: { value: avgLive, delta: 0, spark: [] },
    live,
  };
}

/* -------------------------------------------------------------------------- */
/* ANALYTICS (legacy V12 view-model)                                           */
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

const HEAT_WEEKS = 12;
const HEAT_ROWS = 7;

/** 84 sel (7 hari × 12 minggu) yang seluruhnya dihitung dari jumlah transaksi nyata per tanggal. */
function buildHeatmap(transactions: Transaction[]): V12HeatCell[] {
  const today = startOfDay(new Date());
  const todayWeekday = (today.getDay() + 6) % 7; // Senin = 0 ... Minggu = 6
  const mondayThisWeek = addDays(today, -todayWeekday);
  const txCountByDate = new Map<string, number>();
  for (const tx of transactions) {
    const iso = jakartaIsoDate(tx.transaction_date || tx.created_at);
    if (!iso) continue;
    txCountByDate.set(iso, (txCountByDate.get(iso) ?? 0) + 1);
  }
  const labelFormatter = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short" });
  const cells: V12HeatCell[] = [];
  for (let week = 0; week < HEAT_WEEKS; week += 1) {
    for (let row = 0; row < HEAT_ROWS; row += 1) {
      const date = addDays(mondayThisWeek, (week - 11) * 7 + row);
      const isoDate = toIsoDate(date);
      const count = txCountByDate.get(isoDate) ?? 0;
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (count >= 12) level = 4;
      else if (count >= 6) level = 3;
      else if (count >= 3) level = 2;
      else if (count > 0) level = 1;
      cells.push({
        index: week * 7 + row,
        week,
        row,
        level,
        value: count,
        isoDate,
        dateLabel: labelFormatter.format(date),
      });
    }
  }
  return cells;
}

const SOURCE_LABELS = ["Pangkalan Langsung", "Aplikasi Warga", "WhatsApp Order", "Agen / Kemitraan"] as const;
type SourceLabel = (typeof SOURCE_LABELS)[number];
const SOURCE_TONES = ["is-primary", "is-secondary", "is-tertiary", "is-amber"] as const;
type SourceTone = (typeof SOURCE_TONES)[number];

function sourceBucket(tx: Transaction): SourceLabel {
  if (tx.source === "ai_chat" || /whatsapp/i.test(tx.notes ?? "")) return "WhatsApp Order";
  if (tx.payment_method === "QRIS" || tx.payment_method === "GoPay" || tx.payment_method === "DANA" || tx.payment_method === "SeaBank") {
    return "Aplikasi Warga";
  }
  if (tx.payment_method === "Transfer Bank") return "Agen / Kemitraan";
  return "Pangkalan Langsung";
}

/** Saluran transaksi dari transaksi nyata; array kosong bila belum ada transaksi. */
function buildSources(transactions: Transaction[]): V12AnalyticsData["sources"] {
  if (transactions.length === 0) return [];
  const counts = new Map<SourceLabel, number>();
  for (const tx of transactions) {
    const bucket = sourceBucket(tx);
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }
  const entries = SOURCE_LABELS.map((label) => ({ label, count: counts.get(label) ?? 0 }));
  const shares = toPercentShares(entries);
  const rows: V12AnalyticsData["sources"] = [];
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const share = shares[index];
    if (!entry || !share || entry.count <= 0) continue;
    rows.push({ label: share.label, value: share.value, tone: SOURCE_TONES[index] ?? "is-primary" });
  }
  return rows;
}

function emptyV12Heatmap(): V12HeatCell[] {
  return buildHeatmap([]);
}

export function buildV12Analytics(data: DashboardOverview | undefined | null): V12AnalyticsData {
  const liveSeries = data ? buildLiveRevenueSeries(data) : null;
  const live = Boolean(data && liveSeries);
  const baseSeries = liveSeries ?? [];
  const sliced = baseSeries.slice(-12);
  const months = sliced.map((point, index) => ({
    label: point.label,
    fullLabel: point.fullLabel,
    current: point.value,
    previous: 0,
    highlight: index === sliced.length - 1,
  }));
  const total = months.reduce((sum, month) => sum + month.current, 0);
  const transactions = data?.recent_transactions ?? [];
  return {
    total: months.length ? total : 0,
    months,
    heatmap: buildHeatmap(transactions),
    sources: buildSources(transactions),
    regions: [],
    live,
  };
}

/* -------------------------------------------------------------------------- */
/* WALLET (legacy V12 view-model)                                              */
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
  const rawBalance = Number(data?.hero?.cash_balance ?? data?.hero?.balance ?? 0);
  const balance = data && Number.isFinite(rawBalance) ? Math.max(0, Math.round(rawBalance)) : 0;
  const liveTxs = (data?.recent_transactions ?? []).slice(0, 9).map(mapLiveTransaction);
  return {
    balance,
    holderName: (data?.user?.full_name || "").toUpperCase(),
    cardNumber: "",
    expiry: "",
    transactions: liveTxs,
    live: liveTxs.length > 0,
  };
}

/* -------------------------------------------------------------------------- */
/* LIVE (legacy V12 view-model)                                                */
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

function countOpenOrders(orders: ReadonlyArray<{ status?: string }>): number {
  return orders.filter((order) => order.status !== "Selesai" && order.status !== "Dibatalkan").length;
}

function activeOrderCount(data: DashboardOverview | undefined | null): number {
  if (!data) return 0;
  const vitals = Number(data.vitals?.active_orders);
  if (Number.isFinite(vitals) && vitals > 0) return Math.round(vitals);
  return countOpenOrders(data.recent_orders ?? []);
}

export function buildV12Live(data: DashboardOverview | undefined | null): V12LiveData {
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

  const liveAlerts: V12Alert[] = (data?.alerts ?? []).slice(0, 3).map((alert, index) => ({
    id: `live-alert-${alert.id}-${index}`,
    title: alert.title,
    detail: `${formatRupiah(alert.amount)} · ${alert.category}`,
    time: relativeTimeShort(alert.transaction_date),
    tone: alert.severity === "critical" || alert.severity === "high" ? "warning" : index % 2 === 0 ? "tertiary" : "secondary",
  }));

  return {
    activeCount: activeOrderCount(data),
    nodes: [],
    feed: liveFeed.slice(0, 10),
    alerts: liveAlerts.slice(0, 3),
    live: liveFeed.length > 0 || liveAlerts.length > 0,
  };
}

/* ==========================================================================
   NOVA V12 — OVERVIEW (PHASE 2)
   Baseline nol untuk 6 kartu (2 hero + 4 KPI). Payload live opsional dibaca
   dari `data.nova_overview`; turunan wajar (pendapatan dari cashflow, target
   dari target user + pemasukan berjalan) dihitung dari data nyata. Tanpa seed.
   ========================================================================== */

export interface NovaRevenuePoint {
  label: string;
  value: number;
  cylinders: number;
  /** Ketinggian relatif 0–100 pada kanvas spline. */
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
 * field yang tidak ada / tidak valid dibiarkan pada baseline nol.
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

function emptyNovaOverview(): NovaOverviewData {
  return {
    revenue: { total: 0, delta: 0, points: [] },
    target: { percent: 0, achieved: 0, target: 0 },
    customers: { value: 0, delta: 0, series: [] },
    orders: { value: 0, delta: 0, bars: [] },
    conversion: { value: 0, delta: 0, arcPercent: 0 },
    avgOrder: { value: 0, delta: 0, series: [] },
    live: false,
  };
}

export function applyLiveRevenue(
  base: NovaOverviewData["revenue"],
  live: NonNullable<NovaOverviewLivePayload["revenue"]>,
): { value: NovaOverviewData["revenue"]; used: boolean } {
  const rawPoints = live.points;
  if (!Array.isArray(rawPoints) || rawPoints.length !== 12) return { value: base, used: false };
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
    level: round2(levels[index] ?? 55),
  }));
  const sum = points.reduce((total, point) => total + point.value, 0);
  const total = positiveNumber(live.total) ?? sum;
  const delta = finiteNumber(live.delta) ?? base.delta;
  return { value: { total: Math.round(total), delta, points }, used: true };
}

export function applyLiveTarget(
  base: NovaOverviewData["target"],
  live: NonNullable<NovaOverviewLivePayload["target"]>,
): { value: NovaOverviewData["target"]; used: boolean } {
  const target = positiveNumber(live.target);
  const achieved = positiveNumber(live.achieved) ?? (target !== null ? (target * base.percent) / 100 : null);
  if (target === null || achieved === null) return { value: base, used: false };
  const computed = (achieved / target) * 100;
  const percent = percentValue(live.percent) ?? Math.min(100, Math.max(0, computed));
  if (percent <= 0) return { value: base, used: false };
  return {
    value: { percent: Math.round(percent), achieved: Math.round(achieved), target: Math.round(target) },
    used: true,
  };
}

export function applyLiveCustomers(
  base: NovaOverviewData["customers"],
  live: NonNullable<NovaOverviewLivePayload["customers"]>,
): { value: NovaOverviewData["customers"]; used: boolean } {
  const value = positiveNumber(live.value);
  const series = numericSeries(live.series, 2, 12);
  const delta = finiteNumber(live.delta);
  if (value === null || series === null || delta === null) return { value: base, used: false };
  return { value: { value: Math.round(value), delta, series }, used: true };
}

export function applyLiveOrders(
  base: NovaOverviewData["orders"],
  live: NonNullable<NovaOverviewLivePayload["orders"]>,
): { value: NovaOverviewData["orders"]; used: boolean } {
  const value = positiveNumber(live.value);
  const delta = finiteNumber(live.delta);
  const rawBars = live.bars;
  if (value === null || delta === null || !Array.isArray(rawBars) || rawBars.length !== 8) {
    return { value: base, used: false };
  }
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

export function applyLiveConversion(
  base: NovaOverviewData["conversion"],
  live: NonNullable<NovaOverviewLivePayload["conversion"]>,
): { value: NovaOverviewData["conversion"]; used: boolean } {
  const value = finiteNumber(live.value);
  const delta = finiteNumber(live.delta);
  if (value === null || delta === null || value < 0) return { value: base, used: false };
  const arcPercent = percentValue(live.arcPercent) ?? base.arcPercent;
  return { value: { value, delta, arcPercent }, used: true };
}

export function applyLiveAvgOrder(
  base: NovaOverviewData["avgOrder"],
  live: NonNullable<NovaOverviewLivePayload["avgOrder"]>,
): { value: NovaOverviewData["avgOrder"]; used: boolean } {
  const value = positiveNumber(live.value);
  const delta = finiteNumber(live.delta);
  const series = numericSeries(live.series, 2, 12);
  if (value === null || delta === null || series === null) return { value: base, used: false };
  return { value: { value: Math.round(value), delta, series }, used: true };
}

/**
 * Bangun view-model 6 kartu Overview NOVA V12 tanpa seed:
 * - Payload live opsional `data.nova_overview` (field valid menimpa baseline nol).
 * - Bila payload tidak ada, pendapatan diturunkan dari `cashflow` live dan
 *   target dari `user.monthly_income_target` + `hero.current_income`.
 * - Tanpa data sama sekali, kartu menampilkan 0 / deret kosong.
 */
export function buildNovaOverview(data: DashboardOverview | undefined | null): NovaOverviewData {
  let next = emptyNovaOverview();
  let revenueLive = false;
  let targetLive = false;
  let customersLive = false;
  let ordersLive = false;
  let conversionLive = false;
  let avgOrderLive = false;

  const live = (data as (DashboardOverview & { nova_overview?: NovaOverviewLivePayload }) | null | undefined)?.nova_overview;
  if (live && typeof live === "object") {
    if (live.revenue) {
      const result = applyLiveRevenue(next.revenue, live.revenue);
      next = { ...next, revenue: result.value };
      revenueLive = revenueLive || result.used;
    }
    if (live.target) {
      const result = applyLiveTarget(next.target, live.target);
      next = { ...next, target: result.value };
      targetLive = targetLive || result.used;
    }
    if (live.customers) {
      const result = applyLiveCustomers(next.customers, live.customers);
      next = { ...next, customers: result.value };
      customersLive = customersLive || result.used;
    }
    if (live.orders) {
      const result = applyLiveOrders(next.orders, live.orders);
      next = { ...next, orders: result.value };
      ordersLive = ordersLive || result.used;
    }
    if (live.conversion) {
      const result = applyLiveConversion(next.conversion, live.conversion);
      next = { ...next, conversion: result.value };
      conversionLive = conversionLive || result.used;
    }
    if (live.avgOrder) {
      const result = applyLiveAvgOrder(next.avgOrder, live.avgOrder);
      next = { ...next, avgOrder: result.value };
      avgOrderLive = avgOrderLive || result.used;
    }
  }

  if (!revenueLive && data) {
    const series = buildLiveRevenueSeries(data);
    if (series && series.length > 0) {
      const values = series.map((point) => point.value);
      const levels = normalizeLevels(values);
      const points: NovaRevenuePoint[] = series.map((point, index) => ({
        label: point.label,
        value: point.value,
        cylinders: 0,
        level: round2(levels[index] ?? 55),
      }));
      const total = values.reduce((sum, value) => sum + value, 0);
      const last = values[values.length - 1] ?? 0;
      const prev = values[values.length - 2] ?? 0;
      const delta = prev > 0 ? round1(clamp(((last - prev) / prev) * 100, -99, 999)) : 0;
      next = { ...next, revenue: { total, delta, points } };
      revenueLive = true;
    }
  }

  if (!targetLive && data?.user?.monthly_income_target && data.user.monthly_income_target > 0) {
    const target = Math.round(data.user.monthly_income_target);
    const rawAchieved = Number(data.hero?.current_income);
    const achieved = Number.isFinite(rawAchieved) ? Math.max(0, Math.round(rawAchieved)) : 0;
    const percent = clamp(Math.round((achieved / target) * 100), 0, 100);
    next = { ...next, target: { percent, achieved, target } };
    targetLive = true;
  }

  const usedLive = revenueLive || targetLive || customersLive || ordersLive || conversionLive || avgOrderLive;
  return { ...next, live: usedLive };
}

/* ==========================================================================
   NOVA V12 — ANALYTICS (PHASE 3)
   Baseline nol untuk 4 kartu (Perbandingan Tahunan, Aktivitas 12 Minggu,
   Saluran Transaksi, Wilayah Distribusi). Payload opsional `nova_analytics`
   dibaca bila ada; tanpa payload, tahunan diisi dari cashflow live, heatmap
   dari transaksi nyata, dan saluran dari kanal transaksi nyata.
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
  /** Tinggi relatif batang 0–100 terhadap bulan tertinggi. */
  percent: number;
  previousValue: number;
  /** Tinggi ghost tahun lalu relatif kanvas 0–100. */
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
 * Semua field divalidasi; field yang tidak ada / tidak valid dibiarkan pada baseline nol.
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

export const NOVA_MONTH_IDENTITIES = [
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

export const NOVA_HEAT_DAY_FULL = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"] as const;

export const NOVA_SOURCE_GRADIENTS: readonly NovaBreakdownGradient[] = [
  "primary-secondary",
  "secondary-primary",
  "tertiary-secondary",
  "warning-tertiary",
];

export const NOVA_REGION_GRADIENTS: readonly NovaBreakdownGradient[] = [
  "secondary-primary",
  "primary-secondary",
  "tertiary-secondary",
  "secondary-muted",
];

function emptyAnnualMonths(): NovaAnalyticsMonth[] {
  return NOVA_MONTH_IDENTITIES.map((month) => ({
    label: month.label,
    fullLabel: month.fullLabel,
    value: 0,
    valueJuta: 0,
    percent: 0,
    previousValue: 0,
    previousPercent: 0,
    deltaYoY: 0,
    cylinders: 0,
  }));
}

/** 84 sel (7 hari × 12 minggu terakhir) netral: semua level 0, tanpa aktivitas. */
function emptyNovaHeatmap(): NovaAnalyticsHeatmap {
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
  for (let week = 0; week < HEAT_WEEKS; week += 1) {
    for (let row = 0; row < HEAT_ROWS; row += 1) {
      const date = addDays(mondayThisWeek, (week - 11) * 7 + row);
      cells.push({
        index: week * 7 + row,
        week,
        row,
        level: 0,
        value: 0,
        transactions: 0,
        isoDate: toIsoDate(date),
        dateLabel: labelFormatter.format(date),
      });
    }
  }
  return { cells, peak: { dayLabel: "", value: 0 } };
}

export function applyLiveAnnual(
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

export function applyLiveHeatmap(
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

export function applyLiveBreakdown(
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

/** Susun 12 bulan kalender dari deret pemasukan bulanan live (bulan tanpa pemasukan = 0). */
function buildAnnualFromSeries(series: MonthPoint[]): NovaAnalyticsData["annual"] {
  const values = new Array<number>(12).fill(0);
  for (const point of series) {
    const slot = V12_MONTH_SHORT.indexOf(point.label as (typeof V12_MONTH_SHORT)[number]);
    if (slot >= 0) values[slot] = Math.round(point.value);
  }
  const maxValue = Math.max(1, ...values);
  const months: NovaAnalyticsMonth[] = NOVA_MONTH_IDENTITIES.map((identity, index) => {
    const value = values[index] ?? 0;
    return {
      label: identity.label,
      fullLabel: identity.fullLabel,
      value,
      valueJuta: round1(value / 1_000_000),
      percent: round1((value / maxValue) * 100),
      previousValue: 0,
      previousPercent: 0,
      deltaYoY: 0,
      cylinders: 0,
    };
  });
  const total = months.reduce((sum, month) => sum + month.value, 0);
  return { total, delta: 0, months };
}

/** Heatmap 12 minggu dari transaksi nyata (count + tabung per tanggal); tanpa aktivitas → null. */
function buildNovaHeatmapFromTransactions(transactions: Transaction[]): NovaAnalyticsHeatmap | null {
  const countByDate = new Map<string, number>();
  const qtyByDate = new Map<string, number>();
  for (const tx of transactions) {
    const iso = jakartaIsoDate(tx.transaction_date || tx.created_at);
    if (!iso) continue;
    countByDate.set(iso, (countByDate.get(iso) ?? 0) + 1);
    qtyByDate.set(iso, (qtyByDate.get(iso) ?? 0) + Math.max(0, safeInt(tx.cylinder_qty)));
  }
  const base = emptyNovaHeatmap();
  let hasActivity = false;
  let peak: NovaHeatCell | null = null;
  for (const cell of base.cells) {
    const count = countByDate.get(cell.isoDate) ?? 0;
    if (count <= 0) continue;
    hasActivity = true;
    const qty = qtyByDate.get(cell.isoDate) ?? 0;
    cell.transactions = count;
    cell.value = qty;
    cell.level = Math.max(1, heatLevelFromValue(qty)) as 1 | 2 | 3 | 4;
    if (
      peak === null ||
      cell.transactions > peak.transactions ||
      (cell.transactions === peak.transactions && cell.value > peak.value)
    ) {
      peak = cell;
    }
  }
  if (!hasActivity) return null;
  return {
    cells: base.cells,
    peak: peak
      ? { dayLabel: NOVA_HEAT_DAY_FULL[peak.row] ?? "", value: peak.value }
      : base.peak,
  };
}

/** Saluran transaksi 4 baris dari kanal nyata (pembagian persen via `toPercentShares`). */
function buildNovaSourcesFromTransactions(transactions: Transaction[]): NovaBreakdownRow[] {
  if (transactions.length === 0) return [];
  const counts = new Map<SourceLabel, number>();
  for (const tx of transactions) {
    const bucket = sourceBucket(tx);
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }
  const entries = SOURCE_LABELS.map((label) => ({ label, count: counts.get(label) ?? 0 }));
  const shares = toPercentShares(entries);
  const rows: NovaBreakdownRow[] = [];
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const share = shares[index];
    if (!entry || !share) continue;
    rows.push({
      label: entry.label,
      percent: share.value,
      count: entry.count,
      gradient: NOVA_SOURCE_GRADIENTS[index] ?? "primary-secondary",
    });
  }
  return rows;
}

/**
 * Bangun view-model 4 kartu Analytics NOVA V12 tanpa seed:
 * - Payload live opsional `data.nova_analytics` (field valid menimpa baseline nol).
 * - Tanpa payload: tahunan dari cashflow live, heatmap dari transaksi nyata,
 *   saluran dari kanal transaksi nyata; wilayah tetap kosong (belum ada data wilayah).
 */
export function buildNovaAnalytics(data: DashboardOverview | undefined | null): NovaAnalyticsData {
  let next: NovaAnalyticsData = {
    annual: { total: 0, delta: 0, months: emptyAnnualMonths() },
    heatmap: emptyNovaHeatmap(),
    sources: [],
    regions: [],
    live: false,
  };
  let annualLive = false;
  let heatmapLive = false;
  let sourcesLive = false;
  let regionsLive = false;

  const live = (data as (DashboardOverview & { nova_analytics?: NovaAnalyticsLivePayload }) | null | undefined)
    ?.nova_analytics;
  if (live && typeof live === "object") {
    if (live.annual) {
      const result = applyLiveAnnual(next.annual, live.annual);
      next = { ...next, annual: result.value };
      annualLive = annualLive || result.used;
    }
    if (live.heatmap) {
      const result = applyLiveHeatmap(next.heatmap, live.heatmap);
      next = { ...next, heatmap: result.value };
      heatmapLive = heatmapLive || result.used;
    }
    if (live.sources) {
      const result = applyLiveBreakdown(next.sources, live.sources, NOVA_SOURCE_GRADIENTS);
      next = { ...next, sources: result.value };
      sourcesLive = sourcesLive || result.used;
    }
    if (live.regions) {
      const result = applyLiveBreakdown(next.regions, live.regions, NOVA_REGION_GRADIENTS);
      next = { ...next, regions: result.value };
      regionsLive = regionsLive || result.used;
    }
  }

  if (data) {
    if (!annualLive) {
      const series = buildLiveRevenueSeries(data);
      if (series && series.length > 0) {
        next = { ...next, annual: buildAnnualFromSeries(series) };
        annualLive = true;
      }
    }
    const transactions = data.recent_transactions ?? [];
    if (transactions.length > 0) {
      if (!heatmapLive) {
        const derivedHeatmap = buildNovaHeatmapFromTransactions(transactions);
        if (derivedHeatmap) {
          next = { ...next, heatmap: derivedHeatmap };
          heatmapLive = true;
        }
      }
      if (!sourcesLive) {
        next = { ...next, sources: buildNovaSourcesFromTransactions(transactions) };
        sourcesLive = true;
      }
    }
  }

  const usedLive = annualLive || heatmapLive || sourcesLive || regionsLive;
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

/** Format waktu transaksi dompet: `Hari ini · 14:22`, `17 Des · 10:30`. */
export function formatWalletTxTime(value: string | Date): string {
  const formatted = formatV12TxTime(value);
  const match = formatted.match(/^(.*?), (\d{2})\.(\d{2})$/);
  if (!match) return formatted;
  const [, dayPart, hourPart, minutePart] = match;
  return `${dayPart ?? formatted} · ${hourPart ?? "00"}:${minutePart ?? "00"}`;
}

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
    : safeInt(fallbackUser?.monthly_subsidy_quota ?? data?.user?.monthly_subsidy_quota ?? 0);
  const used = liveApplicable
    ? safeInt(live?.used)
    : safeInt(fallbackUser?.used_subsidy_quota ?? data?.user?.used_subsidy_quota ?? 0);
  const safeTotal = Math.max(0, total);
  const safeUsed = safeTotal > 0 ? Math.max(0, Math.min(safeTotal, used)) : 0;
  const remaining = Math.max(0, safeTotal - safeUsed);
  const percent = safeTotal > 0 ? Math.round((safeUsed / safeTotal) * 1000) / 10 : 0;
  return { applicable: safeTotal > 0, used: safeUsed, total: safeTotal, remaining, percent };
}

/**
 * Bangun view-model Wallet NOVA V12 dari data live:
 * - Saldo dari `hero.cash_balance` / `hero.balance` (0 bila belum tersedia).
 * - Sembilan baris dari `transactions.items` atau `recent_transactions`.
 * - Nama pemegang, peran, dan kuota mengikuti user live; kartu & kedaluwarsa
 *   kosong sampai backend menyediakan data kartu sungguhan.
 */
export function buildNovaWallet(
  data: DashboardOverview | undefined | null,
  transactions?: TransactionPage | null,
  fallbackUser?: UserProfile | null,
): NovaWalletData {
  const role: Role = data?.user?.role ?? data?.role ?? fallbackUser?.role ?? "warga";
  const holderName = (data?.user?.full_name || fallbackUser?.full_name || "").toUpperCase();
  const rawBalance = Number(data?.hero?.cash_balance ?? data?.hero?.balance ?? 0);
  const balance = Number.isFinite(rawBalance) ? Math.max(0, Math.round(rawBalance)) : 0;
  const sourceTransactions = transactions?.items?.length
    ? transactions.items
    : data?.recent_transactions ?? [];
  const liveTransactions = sourceTransactions.slice(0, 9).map(mapNovaWalletTransaction);

  return {
    balance,
    holderName,
    role,
    cardNumberMasked: "",
    cardNumberFull: "",
    expiry: "",
    transactions: liveTransactions,
    quota: buildWalletQuota(data, fallbackUser, role),
    live: liveTransactions.length > 0,
  };
}

/* ==========================================================================
   NOVA V12 — LIVE (PHASE 5)
   Tanpa seed: node radar kosong sampai ada data wilayah nyata; event dan nama
   hanya berasal dari transaksi/pesanan live. Warna via token semantik.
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
  /** Nama nyata dari transaksi/pesanan live (maks. 8). */
  names: string[];
  live: boolean;
}

export const NOVA_LIVE_CENTER = { x: 400, y: 270 } as const;

export interface NovaLiveGeoPoint {
  lon: number;
  lat: number;
}

/**
 * Titik pangkalan ELPIJI-X Rayhan sebagai lokasi agen utama ELPIJI-X HUB
 * (patokan RM Lintau Buo, Jl. Mujahidin, Talang Semut, Kec. Bukit Kecil, Palembang).
 * Sumber: https://maps.app.goo.gl/D5gKmfJBuByx9WMY8 (lat -2.9903155, lon 104.7544846).
 */
export const NOVA_LIVE_HUB_GEO: NovaLiveGeoPoint = { lon: 104.7544846, lat: -2.9903155 };

/**
 * Koordinat pusat wilayah layanan (OpenStreetMap/Nominatim).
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

function liveNodeIdForDistrict(district: string): NovaLiveNodeId {
  const haystack = district.toLowerCase();
  if (/kemuning/.test(haystack)) return "kemuning";
  if (/sukarami/.test(haystack)) return "sukarami";
  if (/kalidoni/.test(haystack)) return "kalidoni";
  if (/plaju/.test(haystack)) return "plaju";
  if (/seberang ulu/.test(haystack)) return "seberang-ulu";
  if (/jakabaring/.test(haystack)) return "jakabaring";
  return "ilir-timur";
}

function liveVariantFromFeed(category: V12FeedCategory): NovaLiveEventVariant {
  switch (category) {
    case "payment":
      return "payment";
    case "delivery":
      return "visit";
    case "restock":
      return "stock";
    case "alert":
      return "warning";
    default:
      return "order";
  }
}

function collectLiveNames(
  transactions?: TransactionPage | null,
  orders?: OrderPage | null,
): string[] {
  const names: string[] = [];
  const push = (value: string | null | undefined): void => {
    const name = (value ?? "").trim();
    if (!name || names.includes(name) || names.length >= 8) return;
    names.push(name);
  };
  for (const tx of transactions?.items ?? []) push(tx.counterparty_name);
  for (const order of orders?.items ?? []) push(order.warga_name);
  return names;
}

/**
 * Bangun view-model Live NOVA V12 dari data nyata:
 * - `nodes` kosong (belum ada data agregat wilayah dari backend).
 * - Event (maks. 10) dari transaksi & pesanan live, terbaru dulu.
 * - `activeCount` = pesanan terbuka, atau jumlah event live bila tidak ada.
 * - `names` hanya dari transaksi/pesanan nyata (maks. 8).
 */
export function buildNovaLive(
  data: DashboardOverview | undefined | null,
  transactions?: TransactionPage | null,
  orders?: OrderPage | null,
): NovaLiveData {
  const names = collectLiveNames(transactions, orders);
  const transactionItems = transactions?.items ?? data?.recent_transactions ?? [];
  const orderItems = orders?.items ?? data?.recent_orders ?? [];

  const rawEvents: Array<{ ts: number; event: NovaLiveEvent }> = [];

  for (const tx of transactionItems) {
    const dateValue = tx.transaction_date || tx.created_at;
    const ts = Date.parse(dateValue);
    const district = (tx.counterparty_name || tx.user_name || "").trim() || "Palembang";
    const category = classifyFeed(tx);
    const qty = safeInt(tx.cylinder_qty);
    const title = (tx.title || "").trim() || (qty > 0 ? `${tx.category || "Transaksi"} · ${qty} tabung` : tx.category || "Transaksi pangkalan");
    rawEvents.push({
      ts: Number.isFinite(ts) ? ts : 0,
      event: {
        id: `live-tx-${tx.id}`,
        title,
        time: relativeTimeShort(tx.created_at || dateValue),
        variant: liveVariantFromFeed(category),
        nodeId: liveNodeIdForDistrict(district),
        district,
      },
    });
  }

  for (const order of orderItems) {
    const dateValue = order.created_at || order.updated_at;
    const ts = Date.parse(dateValue);
    const district = (order.delivery_address || order.warga_name || order.pangkalan_name || "").trim() || "Palembang";
    const variant: NovaLiveEventVariant = order.status === "Dibatalkan" ? "warning" : "order";
    const title = `Pesanan ${order.order_code || `#${order.id}`} · ${order.cylinder_variant || "Elpiji"}`.trim();
    rawEvents.push({
      ts: Number.isFinite(ts) ? ts : 0,
      event: {
        id: `live-order-${order.id}`,
        title,
        time: relativeTimeShort(dateValue),
        variant,
        nodeId: liveNodeIdForDistrict(district),
        district,
      },
    });
  }

  rawEvents.sort((a, b) => b.ts - a.ts);
  const events = rawEvents.slice(0, 10).map((entry) => entry.event);
  const openOrders = orderItems.filter(
    (order) => order.status !== "Selesai" && order.status !== "Dibatalkan",
  ).length;
  const activeCount = openOrders > 0 ? openOrders : events.length;

  return {
    activeCount,
    nodes: [],
    events,
    names,
    live: events.length > 0,
  };
}

export const NOVA_LIVE_SIM_TEMPLATES: Array<{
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

/** Event simulator baru; memilih template bergilir deterministik tanpa node seed. */
export function createNovaLiveEvent(seq: number, names: string[] = []): NovaLiveEvent {
  const safeSeq = Math.max(1, Math.floor(seq));
  const template =
    NOVA_LIVE_SIM_TEMPLATES[(safeSeq - 1) % NOVA_LIVE_SIM_TEMPLATES.length] ?? NOVA_LIVE_SIM_TEMPLATES[0];
  const name = names.length > 0 ? names[(safeSeq - 1) % names.length] ?? "" : "";
  return {
    id: `live-sim-${Date.now()}-${safeSeq}`,
    title: template?.title("Palembang", name) ?? "Pesanan baru · Palembang",
    time: "baru saja",
    variant: template?.variant ?? "order",
    nodeId: "ilir-timur",
    district: "Palembang",
    fresh: true,
  };
}

export const NOVA_LIVE_VARIANT_LABEL: Record<NovaLiveEventVariant, string> = {
  order: "Pesanan",
  payment: "Pembayaran",
  visit: "Kunjungan",
  warning: "Peringatan",
  review: "Ulasan",
  stock: "Stok",
};

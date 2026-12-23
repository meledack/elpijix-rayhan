
export type Role = "admin" | "petugas" | "warga";
export type TxType = "income" | "expense";
export type CylinderVariant =
  | "LPG 3 kg (Melon)"
  | "Bright Gas 5.5 kg"
  | "Elpiji 12 kg"
  | "Non-Tabung / Operasional";
export type PaymentMethod = "QRIS" | "Tunai / Cash" | "Transfer Bank" | "SeaBank" | "GoPay" | "DANA";
export type OrderStatus = "Menunggu" | "Diproses" | "Diantar" | "Selesai" | "Dibatalkan";
export type Source = "manual" | "ai_chat" | "recurring" | "seed";
export type NavStyleMode =
  | "liquid_glass"
  | "neon_lens"
  | "bounce"
  | "neon_wave"
  | "spotlight"
  | "floating_button";
export type EmotionState = "neutral" | "happy" | "thinking" | "sad" | "alert" | "sarcastic";

export interface UserProfile {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  organization_name: string;
  avatar_initials: string;
  monthly_income_target: number;
  monthly_expense_limit: number;
  monthly_subsidy_quota: number;
  used_subsidy_quota: number;
  nik_masked?: string | null;
  preferred_nav_style: NavStyleMode;
  created_at: string;
}

export interface Transaction {
  id: number;
  user_id: number;
  user_name?: string | null;
  title: string;
  amount: number;
  type: TxType;
  category: string;
  cylinder_variant: CylinderVariant;
  cylinder_qty: number;
  payment_method: PaymentMethod;
  counterparty_name: string;
  notes?: string | null;
  tags: string[];
  is_anomaly: boolean;
  is_anomaly_reviewed: boolean;
  anomaly_score: number;
  anomaly_reason?: string | null;
  ml_confidence: number;
  source: Source;
  transaction_date: string;
  created_at: string;
  order_id?: number | null;
}

export interface TransactionPage {
  items: Transaction[];
  total: number;
  page: number;
  page_size: number;
  totals: { income: number; expense: number; net: number };
}

export interface TransactionListResponse {
  items: Transaction[];
  total: number;
  page: number;
  page_size: number;
}

export interface TransactionInput {
  title: string;
  amount: number;
  type: TxType;
  category?: string | null;
  cylinder_variant: CylinderVariant;
  cylinder_qty: number;
  payment_method: PaymentMethod;
  counterparty_name: string;
  notes?: string | null;
  tags?: string[];
  transaction_date?: string | null;
}

export interface CylinderStock {
  id: number;
  variant: CylinderVariant;
  full_cylinders: number;
  empty_cylinders: number;
  max_capacity: number;
  unit_price: number;
  weight_kg?: number;
  short_label?: string;
  fill_percent?: number;
  theme_color: string;
  pangkalan_name: string;
  district: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  is_primary: boolean;
  updated_at: string;
}

export interface StockAggregate {
  variant: CylinderVariant;
  full_cylinders: number;
  empty_cylinders: number;
  max_capacity: number;
  unit_price: number;
  low_stock: boolean;
  pangkalan_count: number;
}

export interface CylinderOrder {
  id: number;
  order_code: string;
  warga_id: number;
  warga_name?: string | null;
  nik_verified: boolean;
  stock_id: number;
  cylinder_variant: CylinderVariant;
  quantity: number;
  total_price: number;
  payment_method: PaymentMethod;
  status: OrderStatus;
  delivery_address: string;
  destination_lat?: number | null;
  destination_lon?: number | null;
  origin_lat?: number | null;
  origin_lon?: number | null;
  courier_name?: string;
  courier_lat?: number | null;
  courier_lon?: number | null;
  courier_accuracy_m?: number | null;
  courier_located_at?: string | null;
  dispatched_at?: string | null;
  notes?: string | null;
  pangkalan_name?: string | null;
  created_at: string;
  updated_at: string;
  completed_at?: string | null;
}

export interface OrderPage { items: CylinderOrder[]; total: number; page: number; page_size: number }

export interface OrderTrackingPoint {
  latitude: number;
  longitude: number;
  accuracy_m?: number | null;
  recorded_at: string;
}

export interface OrderTracking {
  order: CylinderOrder;
  points: OrderTrackingPoint[];
  distance_km: number | null;
  eta_minutes: number | null;
  distance_source: "courier" | "pangkalan" | null;
  eta_note: string;
  server_time: string;
}

export interface SavingsGoal {
  id: number;
  user_id: number;
  user_name?: string | null;
  name: string;
  target_amount: number;
  current_amount: number;
  deadline?: string | null;
  created_at: string;
}

export interface CategoryBudget {
  id: number;
  user_id: number;
  category: string;
  monthly_limit: number;
  month: string;
  spent: number;
  remaining: number;
  percent: number;
  status: "safe" | "warning" | "exceeded";
  created_at: string;
}

export interface RecurringRule {
  id: number;
  user_id: number;
  title: string;
  amount: number;
  type: TxType;
  category: string;
  cylinder_variant: CylinderVariant;
  cylinder_qty: number;
  payment_method: PaymentMethod;
  counterparty_name: string;
  frequency: "daily" | "weekly" | "monthly";
  next_due: string;
  is_active: boolean;
  last_run_at?: string | null;
  created_at: string;
}

export interface ForecastPoint { label: string; date: string; predicted: number; lower: number; upper: number }
export interface MetricSet { r2: number; mae: number; rmse: number }
export interface ForecastSeries {
  metric: "expense" | "income" | "net";
  predicted_total: number;
  average_daily: number;
  points: ForecastPoint[];
  metrics: MetricSet;
  weights: Record<string, number>;
  model_version: number;
}
export interface ForecastResponse { horizon: number; generated_at: string; expense: ForecastSeries; income: ForecastSeries; net: ForecastSeries; note: string }
export type ForecastMetric = "expense" | "income" | "net";

export interface AnomalyItem {
  id: number;
  title: string;
  amount: number;
  type: TxType;
  category: string;
  cylinder_variant: string;
  cylinder_qty: number;
  transaction_date: string;
  anomaly_score: number;
  anomaly_reason?: string | null;
  severity: "low" | "medium" | "high" | "critical";
  is_reviewed: boolean;
  user_name?: string | null;
}
export interface AnomalyList { items: AnomalyItem[]; active_count: number; total_flagged: number }

export interface PersonaPoint { date: string; x: number; y: number; cluster: number; label: string }
export interface PersonaSummary { label: string; description: string; points: PersonaPoint[]; clusters: Array<Record<string, unknown>> }
export interface DriverItem { label: string; weight: number; description: string }

export interface InsightCluster {
  id: number;
  count: number;
  avg_income: number;
  avg_expense: number;
  avg_qty: number;
  avg_count: number;
  label: string;
}
export interface ForecastTimelinePoint {
  date: string;
  label: string;
  kind: "actual" | "forecast";
  actual: number | null;
  predicted: number | null;
  lower: number | null;
  upper: number | null;
}

export interface MLInsights {
  model_version: number;
  trained_at: string;
  transaction_count: number;
  anomaly_count: number;
  data_available?: boolean;
  expense_metrics: MetricSet;
  income_metrics: MetricSet;
  drivers: DriverItem[];
  persona: PersonaSummary;
  forecast_7: ForecastSeries;
  forecast_30: ForecastSeries;
  next_day_expense: number;
  accuracy_percent?: number;
  r2_score?: number;
  mae_rupiah?: number;
  rmse_rupiah?: number;
  anomaly_rate_percent?: number;
  top_drivers?: DriverItem[];
  clusters?: InsightCluster[];
  anomalies?: AnomalyItem[];
  forecast_timeline?: ForecastTimelinePoint[];
}

export type ProfitOutcome = "profit" | "rugi";

export interface ProfitAmounts {
  income: number;
  expense: number;
  net: number;
}

export interface ProfitHistoryItem {
  month: string;
  label: string;
  income: number;
  expense: number;
  net: number;
  outcome: ProfitOutcome;
  is_partial: boolean;
}

export interface ProfitFactor {
  label: string;
  amount: number;
  tone: "positive" | "negative" | "neutral";
  description: string;
}

export interface ProfitPrediction {
  month: string;
  month_label: string;
  as_of: string;
  period_start: string;
  period_end: string;
  days_elapsed: number;
  days_remaining: number;
  simulations: number;
  model_version: number;
  actual: ProfitAmounts;
  projected_remaining: ProfitAmounts;
  projected_month_end: ProfitAmounts;
  prediction: ProfitOutcome;
  probability_profit: number;
  probability_loss: number;
  confidence_percent: number;
  net_interval_90: { lower: number; upper: number };
  history: ProfitHistoryItem[];
  factors: ProfitFactor[];
  metrics: Record<"income" | "expense", MetricSet>;
  method: string;
  summary: string;
  note: string;
  generated_at: string;
}

export interface WhatIfSimulation {
  months: number;
  baseline_monthly_net: number;
  scenario_monthly_net: number;
  cumulative_extra_profit?: number;
  baseline_trajectory: Array<{ month: string; value: number }>;
  scenario_trajectory: Array<{ month: string; value: number }>;
  goals: Array<{
    id: number;
    name: string;
    target_amount: number;
    current_amount: number;
    baseline_months?: number | null;
    scenario_months?: number | null;
    baseline_date?: string | null;
    scenario_date?: string | null;
    accelerated_days?: number | null;
  }>;
  summary: string;
}

export interface ChatMessage {
  id: number;
  session_id: string;
  role: string;
  content: string;
  intent_type: string;
  action_payload?: Record<string, unknown> | null;
  emotion_state: EmotionState | string;
  created_at: string;
}

export type ChatActionKind = "transaction" | "stock" | "quota" | "order" | "forecast" | "anomaly" | "summary";

export interface ChatExecutedAction {
  kind: ChatActionKind;
  [key: string]: unknown;
}

export interface Kpi { key?: string; label: string; value: number; delta: number; format: "currency" | "number" | string; hint?: string; trend_inverse?: boolean; breakdown?: string[] }

export interface DashboardOverview {
  generated_at: string;
  role: Role;
  user: UserProfile;
  greeting: string;
  hero: {
    value: number;
    balance: number;
    growth: number;
    label: string;
    subtitle: string;
    cash_balance: number;
    current_income: number;
    current_expense: number;
    monthly_spent: number;
    remaining_quota: number;
  };
  kpis: Kpi[];
  weekly: Array<{ day: string; date: string; label: string; income: number; expense: number; net: number; cylinders: number; top_item: string }>;
  cashflow: Array<{ month: string; name: string; label: string; income: number; expense: number; net: number }>;
  mix: Array<{ name: string; value: number; variant: string }>;
  vitals: {
    health_score: number;
    daily_burn: number;
    stock_runway_days: number;
    cash_runway_days: number;
    waveform: number[];
    alerts: AnomalyItem[];
    income_14d: number;
    expense_14d: number;
    cash_balance: number;
    active_orders: number;
  };
  goals: SavingsGoal[];
  budgets: CategoryBudget[];
  recent_transactions: Transaction[];
  recent_orders: CylinderOrder[];
  alerts: AnomalyItem[];
  stock_summary: StockAggregate[];
  quota: { applicable: boolean; used: number; total: number; remaining: number; percent: number };
  period: { month: string; start: string; end: string };
}

export interface AuditEntry { id: number; user_id?: number | null; user_name?: string | null; action: string; entity: string; entity_id?: number | null; detail: Record<string, unknown>; created_at: string }

export type SwotQuadrantKey = "strengths" | "weaknesses" | "opportunities" | "threats";

export interface SwotItem {
  tag: string;
  title: string;
  detail: string;
  score: number;
  metric: string;
}

export interface SwotQuadrant {
  label: string;
  score: number;
  items: SwotItem[];
}

export interface SwotStrategy {
  title: string;
  detail: string;
}

export interface SwotDataBasis {
  stocks: {
    rows: number;
    pangkalan: string[];
    pangkalan_count: number;
    variant_count: number;
    variants: Array<{ variant: string; short: string; full: number; empty: number; capacity: number; utilization_percent: number; pangkalan_count: number }>;
    full: number;
    empty: number;
    capacity: number;
    total: number;
    headroom: number;
    utilization_percent: number;
    ready_percent: number;
    empty_percent: number;
  };
  transactions: { count: number; income: number; expense: number; anomalies: number };
  orders: { total: number; active: number };
  goals: { items: Array<{ name: string; target: number; current: number; progress: number }>; count: number; current: number; target: number; progress_percent: number };
  budgets: { count: number; month: string; monthly_limit: number; spent_month: number };
  recurring: { active: number; monthly_expense: number };
  ml: { engine: string; model_version: number; data_available: boolean; transaction_count: number; anomaly_count: number; accuracy_percent: number; forecast_7_total: number | null; forecast_30_total: number | null };
}

export interface SwotResponse {
  generated_at: string;
  summary: string;
  scores: Record<SwotQuadrantKey, number>;
  quadrants: Record<SwotQuadrantKey, SwotQuadrant>;
  strategies: { so: SwotStrategy[]; wo: SwotStrategy[]; st: SwotStrategy[]; wt: SwotStrategy[] };
  data_basis: SwotDataBasis;
}

export const INCOME_CATEGORIES = [
  "Penjualan LPG 3 kg (Melon)",
  "Penjualan Bright Gas 5.5 kg",
  "Penjualan Elpiji 12 kg",
  "Deposit & Tukar Tabung",
  "Insentif & Margin Distribusi",
] as const;

export const EXPENSE_CATEGORIES = [
  "Penebusan LO Pertamina / SPPBE",
  "Operasional Armada & BBM Truk",
  "Bongkar Muat & Upah Petugas",
  "Perawatan Katup, Seal & Uji Tabung",
  "Retribusi & Keamanan Pangkalan",
] as const;

export const ALL_CATEGORIES = [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES] as const;
export const CYLINDER_VARIANTS: CylinderVariant[] = [
  "LPG 3 kg (Melon)",
  "Bright Gas 5.5 kg",
  "Elpiji 12 kg",
  "Non-Tabung / Operasional",
];
export const LPG_VARIANTS = CYLINDER_VARIANTS.filter((value) => value !== "Non-Tabung / Operasional");
export const PAYMENT_METHODS: PaymentMethod[] = ["QRIS", "Tunai / Cash", "Transfer Bank", "SeaBank", "GoPay", "DANA"];
export const ORDER_STATUSES: OrderStatus[] = ["Menunggu", "Diproses", "Diantar", "Selesai", "Dibatalkan"];
export const NAV_STYLES: NavStyleMode[] = ["liquid_glass", "neon_lens", "bounce", "neon_wave", "spotlight", "floating_button"];
export const ROLES: Role[] = ["warga", "petugas", "admin"];

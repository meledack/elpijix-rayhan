export type NavStyleMode =
  | "liquid_glass"
  | "neon_lens"
  | "bounce"
  | "neon_wave"
  | "spotlight"
  | "floating_button";

export type TransactionType = "income" | "expense";
export type TransactionSource = "manual" | "ai_chat" | "recurring" | "seed" | "payment";
export type Frequency = "daily" | "weekly" | "monthly";
export type EmotionState = "neutral" | "happy" | "thinking" | "alert" | "sarcastic";
export type IntentType =
  | "chat"
  | "general_chat"
  | "crud_create"
  | "crud_update"
  | "crud_delete"
  | "analytics_query"
  | "ml_forecast"
  | "savings_deposit"
  | "budget_set"
  | "anomaly_audit";

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  currency: string;
  monthly_income_target: number;
  monthly_expense_limit: number;
  preferred_nav_style: NavStyleMode;
  is_demo: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: UserProfile;
}

export interface MetaResponse {
  app_name: string;
  brand: string;
  version: string;
  categories: string[];
  payment_methods: string[];
  sources: { value: string; label: string }[];
  nav_styles: { value: NavStyleMode; label: string }[];
  intent_types: string[];
  emotion_states: string[];
  currency: string;
  llm_configured: boolean;
}

export interface Transaction {
  id: number;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  payment_method: string;
  notes: string | null;
  tags: string | null;
  transaction_date: string;
  source: TransactionSource;
  is_anomaly: boolean;
  anomaly_score: number;
  anomaly_reason: string | null;
  ml_confidence: number;
  is_reviewed: boolean;
  created_at: string;
  updated_at: string;
}

export interface TransactionInput {
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  payment_method: string;
  notes?: string | null;
  tags?: string | null;
  transaction_date?: string | null;
  source?: TransactionSource;
}

export interface TransactionFilters {
  page?: number;
  page_size?: number;
  type?: TransactionType | "";
  category?: string;
  payment_method?: string;
  source?: string;
  is_anomaly?: boolean;
  min_amount?: number;
  max_amount?: number;
  start_date?: string;
  end_date?: string;
  search?: string;
  sort?: string;
}

export interface TransactionListResponse {
  items: Transaction[];
  total_count: number;
  filtered_income: number;
  filtered_expense: number;
  filtered_net: number;
  page: number;
  page_size: number;
  pages: number;
}

export interface SavingsGoal {
  id: number;
  title: string;
  target_amount: number;
  current_amount: number;
  deadline: string | null;
  accent_color: string;
  icon: string;
  is_completed: boolean;
  progress_percentage: number;
  estimated_days_to_completion: number | null;
}

export interface SavingsGoalInput {
  title: string;
  target_amount: number;
  current_amount?: number;
  deadline?: string | null;
  accent_color?: string;
  icon?: string;
}

export interface CategoryBudget {
  id: number;
  category: string;
  monthly_limit: number;
  alert_threshold_pct: number;
  spent_amount: number;
  remaining_amount: number;
  usage_percentage: number;
  status_level: "safe" | "warning" | "exceeded";
}

export interface BudgetInput {
  category: string;
  monthly_limit: number;
  alert_threshold_pct: number;
}

export interface RecurringRule {
  id: number;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  payment_method: string;
  frequency: Frequency;
  next_run_date: string;
  is_active: boolean;
  notes: string | null;
  created_at: string;
}

export interface RecurringInput {
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  payment_method: string;
  frequency: Frequency;
  next_run_date: string;
  is_active: boolean;
  notes?: string | null;
}

export interface WeekDay {
  date: string;
  label: string;
  total: number;
  count: number;
  top_title: string | null;
  top_amount: number;
  is_today: boolean;
}

export interface MonthlyCashflowPoint {
  key: string;
  label: string;
  income: number;
  expense: number;
  net_savings: number;
}

export interface CategorySlice {
  category: string;
  amount: number;
  count: number;
  share: number;
  color: string;
}

export interface FinancialVitals {
  liquidity_ratio: number;
  monthly_expense_average: number;
  daily_burn_rate: number;
  runway_days: number | null;
  savings_rate_pct: number;
  financial_health_score: number;
  waveform: number[];
  status: "healthy" | "warning" | "critical";
}

export interface AuditEntry {
  id: number;
  action: string;
  entity_type: string;
  entity_id: number | null;
  detail: unknown;
  created_at: string;
}

export interface PersonaPoint {
  x: number;
  y: number;
  week: string;
  cluster: number;
}

export interface SpendingPersona {
  persona: string;
  description: string;
  recommendations: string[];
  cluster_count: number;
  current_point: { x: number; y: number };
  points: PersonaPoint[];
  signals: {
    food_share: number;
    entertainment_share: number;
    utility_share: number;
    weekend_ratio: number;
    impulse_frequency: number;
    savings_velocity: number;
  };
}

// ---------------------------------------------------------------------------
// Payments (Midtrans / Xendit)
// ---------------------------------------------------------------------------
export type GatewayType = "midtrans" | "xendit";
export type PaymentStatus = "pending" | "paid" | "expired" | "failed";

export interface Payment {
  id: number;
  gateway: GatewayType;
  reference: string;
  external_id: string | null;
  amount: number;
  fee: number;
  status: PaymentStatus;
  description: string;
  goal_id: number | null;
  checkout_url: string | null;
  is_simulated: boolean;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentMethodInfo {
  gateway: GatewayType;
  label: string;
  configured: boolean;
  mode: "sandbox" | "production" | "simulation";
  fee_flat: number;
  fee_percent: number;
  description: string;
}

export interface PaymentMethodList {
  items: PaymentMethodInfo[];
  demo_mode: boolean;
}

export interface PaymentCheckoutResponse {
  payment: Payment;
  checkout_url: string | null;
  simulated: boolean;
  instructions: string;
}

export interface PaymentSummary {
  total_paid: number;
  total_pending: number;
  count: number;
  monthly: { month: string; label: string; amount: number }[];
}

// ---------------------------------------------------------------------------
// Notes (Tiptap)
// ---------------------------------------------------------------------------
export interface Note {
  id: number;
  title: string;
  content_html: string;
  content_json: Record<string, unknown> | null;
  tags: string | null;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface NoteInput {
  title: string;
  content_html: string;
  content_json: Record<string, unknown> | null;
  tags: string | null;
  is_pinned: boolean;
}

// ---------------------------------------------------------------------------
// Pangkalan network
// ---------------------------------------------------------------------------
export interface Depot {
  name: string;
  address: string;
  phone: string;
  latitude: number;
  longitude: number;
  operational_hours: string;
  capacity_3kg: number;
  capacity_12kg: number;
}

export interface Reseller {
  id: string;
  name: string;
  area: string;
  address: string;
  latitude: number;
  longitude: number;
  stock_3kg: number;
  stock_12kg: number;
  monthly_orders: number;
  status: "active" | "low_stock" | "maintenance";
  distance_km: number;
}

export interface DeliveryRoute {
  id: string;
  day: string;
  reseller_ids: string[];
  vehicle: string;
  departure: string;
  estimated_return: string;
}

export interface PangkalanOverview {
  depot: Depot;
  resellers: Reseller[];
  routes: DeliveryRoute[];
  stock: Record<string, number>;
  totals: Record<string, number>;
  generated_at: string;
}

// ---------------------------------------------------------------------------
// Supabase cloud backup
// ---------------------------------------------------------------------------
export interface CloudSnapshot {
  id: string;
  created_at: string;
  payload: Record<string, unknown>;
  version: number;
}

export interface DashboardOverview {
  generated_at: string;
  period_days: number;
  user: {
    id: number;
    name: string;
    email: string;
    currency: string;
    preferred_nav_style: NavStyleMode;
    monthly_income_target: number;
    monthly_expense_limit: number;
  };
  kpis: {
    total_balance: number;
    total_balance_delta: number;
    income: number;
    income_delta: number;
    expense: number;
    expense_delta: number;
    critical_alerts: number;
    critical_alerts_delta: number;
    period_net: number;
    month_income: number;
    month_expense: number;
    month_net: number;
  };
  week: {
    start: string;
    end: string;
    total: number;
    days: WeekDay[];
    highlight_day: string | null;
  };
  monthly_cashflow: MonthlyCashflowPoint[];
  categories: CategorySlice[];
  monthly_expense_total: number;
  vitals: FinancialVitals;
  budgets: CategoryBudget[];
  budget_alerts: {
    id: number;
    category: string;
    usage_percentage: number;
    remaining_amount: number;
  }[];
  savings_goals: SavingsGoal[];
  recent_transactions: {
    id: number;
    title: string;
    amount: number;
    type: TransactionType;
    category: string;
    payment_method: string;
    transaction_date: string;
    source: string;
    is_anomaly: boolean;
    anomaly_score: number;
  }[];
  anomalies: {
    id: number;
    title: string;
    amount: number;
    category: string;
    transaction_date: string;
    anomaly_score: number;
    anomaly_reason: string | null;
  }[];
  audit_trail: AuditEntry[];
  persona: SpendingPersona | null;
  recurring: {
    processed: number;
    created_transaction_ids: number[];
    message: string;
  };
  limits: {
    monthly_income_target: number;
    monthly_expense_limit: number;
    income_vs_target_pct: number;
    expense_vs_limit_pct: number;
  };
  expense_categories: string[];
}

export interface ForecastPoint {
  date: string;
  predicted: number;
  lower_bound: number;
  upper_bound: number;
  predicted_income: number;
  income_lower_bound: number;
  income_upper_bound: number;
  net: number;
}

export interface AnomalyItem {
  id: number;
  title: string;
  amount: number;
  category: string;
  transaction_date: string;
  anomaly_score: number;
  anomaly_reason: string | null;
  is_reviewed?: boolean;
  payment_method?: string;
}

export interface FeatureImportance {
  feature: string;
  label: string;
  importance: number;
  percentage: number;
}

export interface MLInsights {
  generated_at: string;
  model_version: number;
  transaction_count: number;
  training_range: { start: string; end: string };
  metrics: {
    expense: { r2: number; mae: number; rmse: number };
    income: { r2: number; mae: number; rmse: number };
    expense_components: Record<string, { r2: number; mae: number; rmse: number }>;
    income_components: Record<string, { r2: number; mae: number; rmse: number }>;
    holdout_days: number;
    ensemble_weights: {
      random_forest: number;
      gradient_boosting: number;
      ridge: number;
    };
  };
  feature_importance: FeatureImportance[];
  forecast: ForecastPoint[];
  forecast_totals: {
    expense_7d: number;
    expense_14d: number;
    expense_30d: number;
    income_7d: number;
    income_14d: number;
    income_30d: number;
  };
  current_balance: number;
  projected_end_of_month_balance: number;
  anomalies: AnomalyItem[];
  anomaly_count: number;
  persona: SpendingPersona;
  explanation: string;
  daily_series?: {
    dates: string[];
    income: number[];
    expense: number[];
  };
}

export interface RetrainResponse {
  status: string;
  trained_at: string;
  transactions_used: number;
  metrics: {
    expense: { r2: number; mae: number; rmse: number };
    income: { r2: number; mae: number; rmse: number };
  };
  anomalies_rescanned: number;
  duration_ms: number;
}

export interface PredictCategoryResponse {
  category: string;
  confidence: number;
  top_3_candidates: { category: string; confidence: number }[];
}

export interface SimulateRequest {
  expense_reduction_pct: number;
  additional_monthly_income: number;
  target_category_cuts?: Record<string, number>;
  simulation_months: number;
}

export interface TrajectoryPoint {
  month: number;
  label: string;
  balance: number;
  gain_vs_baseline?: number;
}

export interface GoalAcceleration {
  id: number;
  title: string;
  remaining_amount: number;
  baseline_completion_date: string | null;
  accelerated_completion_date: string | null;
  days_saved: number;
  accelerated: boolean;
}

export interface WhatIfSimulation {
  assumptions: {
    average_monthly_income: number;
    average_monthly_expense: number;
    expense_reduction_pct: number;
    additional_monthly_income: number;
    simulation_months: number;
    fixed_categories: string[];
  };
  baseline: {
    monthly_net: number;
    runway_days: number | null;
    trajectory: TrajectoryPoint[];
  };
  simulated: {
    monthly_net: number;
    monthly_saving_vs_baseline: number;
    runway_days: number | null;
    trajectory: TrajectoryPoint[];
  };
  category_cuts: Record<string, { baseline: number; optimized: number }>;
  goals: GoalAcceleration[];
  summary: string;
}

export interface ChatExecutedAction {
  tool: string;
  status: "ok" | "error";
  summary: string;
  payload: Record<string, unknown> | null;
}

export interface ChatMessage {
  id: number | string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  intent_type: string;
  action_payload: string | null;
  emotion_state: EmotionState;
  created_at: string;
  pending?: boolean;
  actions?: ChatExecutedAction[];
  suggestions?: string[];
}

export interface ChatDonePayload {
  message_id: number;
  reply: string;
  intent_type: string;
  emotion_state: EmotionState;
  executed_actions: ChatExecutedAction[];
  suggested_followups: string[];
  created_at: string;
}

export interface ChatResponse {
  message_id: number;
  reply: string;
  intent_type: string;
  emotion_state: EmotionState;
  executed_actions: ChatExecutedAction[];
  suggested_followups: string[];
  created_at: string;
}

export interface ChatHistoryResponse {
  session_id: string;
  messages: ChatMessage[];
  total: number;
}

export interface SSEEvent {
  event: string;
  data: Record<string, unknown>;
}

export interface MonthlyReport {
  period: {
    year: number;
    month: number;
    label: string;
    start: string;
    end: string;
    days_in_month: number;
  };
  summary: {
    income: number;
    expense: number;
    net: number;
    savings_rate_pct: number;
    transaction_count: number;
    income_delta: number;
    expense_delta: number;
    previous: { income: number; expense: number; net: number };
  };
  daily: { date: string; day: number; income: number; expense: number; count: number }[];
  categories: CategorySlice[];
  budgets: CategoryBudget[];
  top_expenses: {
    id: number;
    title: string;
    amount: number;
    category: string;
    transaction_date: string;
    payment_method: string;
  }[];
}

export interface AuditTrailResponse {
  items: AuditEntry[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
  action_counts: { action: string; count: number }[];
}

export interface TrendResponse {
  months: number;
  labels: string[];
  totals: { income: number; expense: number; net: number }[];
  categories: {
    category: string;
    color: string;
    series: number[];
    total: number;
  }[];
}

export interface HeatmapCell {
  date: string;
  amount: number;
  count: number;
  level: number;
  weekday: number;
}

export interface HeatmapResponse {
  days: number;
  peak: number;
  cells: HeatmapCell[];
}

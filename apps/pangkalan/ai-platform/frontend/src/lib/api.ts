import type { AxiosProgressEvent } from "axios";
import { api, getApiBaseUrl } from "./client";
import type {
  AnomalyItem,
  AuditTrailResponse,
  AuthResponse,
  BudgetInput,
  CategoryBudget,
  ChatHistoryResponse,
  ChatResponse,
  DashboardOverview,
  HeatmapResponse,
  MLInsights,
  MetaResponse,
  MonthlyReport,
  Note,
  NoteInput,
  PangkalanOverview,
  Payment,
  PaymentCheckoutResponse,
  PaymentMethodList,
  PaymentSummary,
  PredictCategoryResponse,
  RecurringInput,
  RecurringRule,
  RetrainResponse,
  SavingsGoal,
  SavingsGoalInput,
  SimulateRequest,
  Transaction,
  TransactionFilters,
  TransactionInput,
  TransactionListResponse,
  TrendResponse,
  UserProfile,
  WhatIfSimulation,
} from "./types";

export const authApi = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const { data } = await api.post<AuthResponse>("/api/auth/login", { email, password });
    return data;
  },
  async register(payload: {
    name: string;
    email: string;
    password: string;
    currency?: string;
  }): Promise<AuthResponse> {
    const { data } = await api.post<AuthResponse>("/api/auth/register", payload);
    return data;
  },
  async demoLogin(): Promise<AuthResponse> {
    const { data } = await api.post<AuthResponse>("/api/auth/demo-login");
    return data;
  },
  async me(): Promise<UserProfile> {
    const { data } = await api.get<UserProfile>("/api/auth/me");
    return data;
  },
  async updatePreferences(payload: {
    preferred_nav_style?: string;
    monthly_income_target?: number;
    monthly_expense_limit?: number;
    name?: string;
  }): Promise<UserProfile> {
    const { data } = await api.patch<UserProfile>("/api/auth/preferences", payload);
    return data;
  },
};

export const metaApi = {
  async get(): Promise<MetaResponse> {
    const { data } = await api.get<MetaResponse>("/api/meta");
    return data;
  },
  async health(): Promise<{ status: string; [key: string]: unknown }> {
    const { data } = await api.get<{ status: string }>("/api/health");
    return data;
  },
};

export const dashboardApi = {
  async overview(days = 30): Promise<DashboardOverview> {
    const { data } = await api.get<DashboardOverview>("/api/dashboard", {
      params: { days },
    });
    return data;
  },
};

export const transactionApi = {
  async list(filters: TransactionFilters = {}): Promise<TransactionListResponse> {
    const params: Record<string, string | number | boolean> = {};
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "" && value !== "all") {
        params[key] = value as string | number | boolean;
      }
    });
    const { data } = await api.get<TransactionListResponse>("/api/transactions", { params });
    return data;
  },
  async create(payload: TransactionInput): Promise<Transaction> {
    const { data } = await api.post<Transaction>("/api/transactions", payload);
    return data;
  },
  async update(id: number, payload: Partial<TransactionInput>): Promise<Transaction> {
    const { data } = await api.put<Transaction>(`/api/transactions/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/api/transactions/${id}`);
  },
  async bulkDelete(ids: number[]): Promise<{ deleted_count: number }> {
    const { data } = await api.post<{ deleted_count: number }>("/api/transactions/bulk-delete", {
      transaction_ids: ids,
    });
    return data;
  },
  async exportCsv(filters: TransactionFilters = {}): Promise<Blob> {
    const params: Record<string, string | number | boolean> = {};
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "" && value !== "all") {
        params[key] = value as string | number | boolean;
      }
    });
    const response = await api.get("/api/transactions/export", {
      params,
      responseType: "blob",
    });
    return response.data as Blob;
  },
  async downloadCsv(filters: TransactionFilters = {}): Promise<void> {
    const blob = await transactionApi.exportCsv(filters);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `elpg-rayhan-transaksi-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  },
};

export const budgetApi = {
  async list(): Promise<CategoryBudget[]> {
    const { data } = await api.get<CategoryBudget[]>("/api/budgets");
    return data;
  },
  async create(payload: BudgetInput): Promise<CategoryBudget> {
    const { data } = await api.post<CategoryBudget>("/api/budgets", payload);
    return data;
  },
  async update(id: number, payload: Partial<BudgetInput>): Promise<CategoryBudget> {
    const { data } = await api.patch<CategoryBudget>(`/api/budgets/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/api/budgets/${id}`);
  },
};

export const goalApi = {
  async list(): Promise<SavingsGoal[]> {
    const { data } = await api.get<SavingsGoal[]>("/api/goals");
    return data;
  },
  async create(payload: SavingsGoalInput): Promise<SavingsGoal> {
    const { data } = await api.post<SavingsGoal>("/api/goals", payload);
    return data;
  },
  async update(id: number, payload: Partial<SavingsGoalInput>): Promise<SavingsGoal> {
    const { data } = await api.patch<SavingsGoal>(`/api/goals/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/api/goals/${id}`);
  },
  async mutate(
    id: number,
    payload: { action: "deposit" | "withdraw"; amount: number; notes?: string | null },
  ): Promise<SavingsGoal> {
    const { data } = await api.post<SavingsGoal>(`/api/goals/${id}/mutate`, payload);
    return data;
  },
};

export const recurringApi = {
  async list(): Promise<RecurringRule[]> {
    const { data } = await api.get<RecurringRule[]>("/api/recurring");
    return data;
  },
  async create(payload: RecurringInput): Promise<RecurringRule> {
    const { data } = await api.post<RecurringRule>("/api/recurring", payload);
    return data;
  },
  async update(id: number, payload: Partial<RecurringInput>): Promise<RecurringRule> {
    const { data } = await api.patch<RecurringRule>(`/api/recurring/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/api/recurring/${id}`);
  },
  async process(): Promise<{
    processed: number;
    created_transaction_ids: number[];
    message: string;
  }> {
    const { data } = await api.post("/api/recurring/process");
    return data;
  },
};

export const mlApi = {
  async insights(): Promise<MLInsights> {
    const { data } = await api.get<MLInsights>("/api/ml/insights");
    return data;
  },
  async predictCategory(title: string, type: "expense" | "income" = "expense"): Promise<PredictCategoryResponse> {
    const { data } = await api.post<PredictCategoryResponse>("/api/ml/predict-category", {
      title,
      type,
    });
    return data;
  },
  async simulate(payload: SimulateRequest): Promise<WhatIfSimulation> {
    const { data } = await api.post<WhatIfSimulation>("/api/ml/simulate", payload);
    return data;
  },
  async retrain(): Promise<RetrainResponse> {
    const { data } = await api.post<RetrainResponse>("/api/ml/retrain");
    return data;
  },
  async anomalies(): Promise<{ items: AnomalyItem[]; total: number }> {
    const { data } = await api.get<{ items: AnomalyItem[]; total: number }>("/api/ml/anomalies");
    return data;
  },
  async dismissAnomaly(id: number): Promise<void> {
    await api.post(`/api/ml/anomalies/${id}/dismiss`);
  },
  async rescan(): Promise<{ updated: number }> {
    const { data } = await api.post<{ updated: number }>("/api/ml/anomalies/rescan");
    return data;
  },
};

export const chatApi = {
  async history(params: { session_id?: string; page?: number; page_size?: number } = {}): Promise<ChatHistoryResponse> {
    const { data } = await api.get<ChatHistoryResponse>("/api/ai/chat/history", { params });
    return data;
  },
  async send(payload: { message: string; session_id?: string }): Promise<ChatResponse> {
    const { data } = await api.post<ChatResponse>("/api/ai/chat", payload);
    return data;
  },
  async reset(sessionId?: string): Promise<{ deleted: number }> {
    const { data } = await api.delete<{ deleted: number }>("/api/ai/chat/history", {
      params: sessionId ? { session_id: sessionId } : {},
    });
    return data;
  },
  async suggestions(): Promise<{ suggestions: string[] }> {
    const { data } = await api.get<{ suggestions: string[] }>("/api/ai/chat/suggestions");
    return data;
  },
  streamUrl(sessionId: string, token: string, message: string): string {
    const base = getApiBaseUrl();
    const params = new URLSearchParams({ token, session_id: sessionId, message });
    return `${base}/api/ai/chat/stream?${params.toString()}`;
  },
  async uploadExport(filters: TransactionFilters, onProgress?: (event: AxiosProgressEvent) => void): Promise<Blob> {
    const { data } = await api.get("/api/transactions/export", {
      params: filters,
      responseType: "blob",
      onDownloadProgress: onProgress,
    });
    return data as Blob;
  },
};

export const reportApi = {
  async monthly(year?: number, month?: number): Promise<MonthlyReport> {
    const { data } = await api.get<MonthlyReport>("/api/reports/monthly", {
      params: { ...(year ? { year } : {}), ...(month ? { month } : {}) },
    });
    return data;
  },
  async trends(months = 6): Promise<TrendResponse> {
    const { data } = await api.get<TrendResponse>("/api/reports/trends", { params: { months } });
    return data;
  },
  async heatmap(days = 120): Promise<HeatmapResponse> {
    const { data } = await api.get<HeatmapResponse>("/api/reports/heatmap", { params: { days } });
    return data;
  },
  async statement(): Promise<unknown> {
    const { data } = await api.get("/api/reports/statement");
    return data;
  },
  async audit(params: { page?: number; page_size?: number; action?: string } = {}): Promise<AuditTrailResponse> {
    const { data } = await api.get<AuditTrailResponse>("/api/reports/audit", { params });
    return data;
  },
};

export const paymentApi = {
  async methods(): Promise<PaymentMethodList> {
    const { data } = await api.get<PaymentMethodList>("/api/payments/methods");
    return data;
  },
  async summary(): Promise<PaymentSummary> {
    const { data } = await api.get<PaymentSummary>("/api/payments/summary");
    return data;
  },
  async list(): Promise<Payment[]> {
    const { data } = await api.get<Payment[]>("/api/payments");
    return data;
  },
  async checkout(payload: {
    gateway: "midtrans" | "xendit";
    amount: number;
    goal_id?: number | null;
    description?: string;
  }): Promise<PaymentCheckoutResponse> {
    const { data } = await api.post<PaymentCheckoutResponse>("/api/payments/checkout", payload);
    return data;
  },
  async simulate(id: number): Promise<Payment> {
    const { data } = await api.post<Payment>(`/api/payments/${id}/simulate`);
    return data;
  },
  async cancel(id: number): Promise<Payment> {
    const { data } = await api.post<Payment>(`/api/payments/${id}/cancel`);
    return data;
  },
};

export const noteApi = {
  async list(): Promise<Note[]> {
    const { data } = await api.get<Note[]>("/api/notes");
    return data;
  },
  async create(payload: NoteInput): Promise<Note> {
    const { data } = await api.post<Note>("/api/notes", payload);
    return data;
  },
  async update(id: number, payload: Partial<NoteInput>): Promise<Note> {
    const { data } = await api.put<Note>(`/api/notes/${id}`, payload);
    return data;
  },
  async remove(id: number): Promise<{ deleted: number; id: number }> {
    const { data } = await api.delete<{ deleted: number; id: number }>(`/api/notes/${id}`);
    return data;
  },
};

export const pangkalanApi = {
  async overview(): Promise<PangkalanOverview> {
    const { data } = await api.get<PangkalanOverview>("/api/pangkalan/overview");
    return data;
  },
};

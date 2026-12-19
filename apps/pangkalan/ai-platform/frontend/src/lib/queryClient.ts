import { MutationCache, QueryClient } from "@tanstack/react-query";
import { hapticSuccess, hapticWarning } from "@/lib/native";

export const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onSuccess: () => {
      void hapticSuccess();
    },
    onError: () => {
      void hapticWarning();
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: (failureCount, error) => {
        const status = (error as { response?: { status?: number } })?.response?.status;
        if (status === 401 || status === 403 || status === 404) return false;
        return failureCount < 2;
      },
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 0,
    },
  },
});

export const queryKeys = {
  meta: ["meta"] as const,
  dashboard: (days: number) => ["dashboard", days] as const,
  transactions: (filters: Record<string, unknown>) => ["transactions", filters] as const,
  budgets: ["budgets"] as const,
  goals: ["goals"] as const,
  recurring: ["recurring"] as const,
  mlInsights: ["ml", "insights"] as const,
  mlAnomalies: ["ml", "anomalies"] as const,
  chatHistory: (sessionId: string) => ["chat", "history", sessionId] as const,
  chatSuggestions: ["chat", "suggestions"] as const,
  reportMonthly: (year: number, month: number) => ["reports", "monthly", year, month] as const,
  audit: (page: number, action: string) => ["reports", "audit", page, action] as const,
  payments: ["payments"] as const,
  paymentMethods: ["payments", "methods"] as const,
  paymentSummary: ["payments", "summary"] as const,
  notes: ["notes"] as const,
  pangkalan: ["pangkalan"] as const,
};

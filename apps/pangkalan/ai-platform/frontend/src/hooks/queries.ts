import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  budgetApi,
  dashboardApi,
  goalApi,
  metaApi,
  mlApi,
  noteApi,
  pangkalanApi,
  paymentApi,
  recurringApi,
  reportApi,
  transactionApi,
} from "@/lib/api";
import { queryKeys } from "@/lib/queryClient";
import type {
  BudgetInput,
  NoteInput,
  RecurringInput,
  SavingsGoalInput,
  SimulateRequest,
  TransactionFilters,
  TransactionInput,
} from "@/lib/types";

export function useMeta() {
  return useQuery({
    queryKey: queryKeys.meta,
    queryFn: metaApi.get,
    staleTime: 10 * 60_000,
  });
}

export function useDashboard(days = 30) {
  return useQuery({
    queryKey: queryKeys.dashboard(days),
    queryFn: () => dashboardApi.overview(days),
    refetchInterval: 90_000,
  });
}

export function useTransactions(filters: TransactionFilters) {
  const stableFilters = useMemo(() => ({ ...filters }), [JSON.stringify(filters)]);
  return useQuery({
    queryKey: queryKeys.transactions(stableFilters),
    queryFn: () => transactionApi.list(stableFilters),
    placeholderData: (previous) => previous,
  });
}

export function useBudgets() {
  return useQuery({ queryKey: queryKeys.budgets, queryFn: budgetApi.list });
}

export function useGoals() {
  return useQuery({ queryKey: queryKeys.goals, queryFn: goalApi.list });
}

export function useRecurring() {
  return useQuery({ queryKey: queryKeys.recurring, queryFn: recurringApi.list });
}

export function useMlInsights() {
  return useQuery({
    queryKey: queryKeys.mlInsights,
    queryFn: mlApi.insights,
    staleTime: 120_000,
  });
}

export function useAnomalies() {
  return useQuery({ queryKey: queryKeys.mlAnomalies, queryFn: mlApi.anomalies });
}

export function useMonthlyReport(year: number, month: number) {
  return useQuery({
    queryKey: queryKeys.reportMonthly(year, month),
    queryFn: () => reportApi.monthly(year, month),
    staleTime: 60_000,
  });
}

export function useAuditTrail(page: number, action: string) {
  return useQuery({
    queryKey: queryKeys.audit(page, action),
    queryFn: () => reportApi.audit({ page, page_size: 12, ...(action ? { action } : {}) }),
  });
}

function useInvalidateFinancials() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    void queryClient.invalidateQueries({ queryKey: ["budgets"] });
    void queryClient.invalidateQueries({ queryKey: ["goals"] });
    void queryClient.invalidateQueries({ queryKey: ["ml"] });
    void queryClient.invalidateQueries({ queryKey: ["reports"] });
  };
}

export function useTransactionMutations() {
  const invalidate = useInvalidateFinancials();
  const create = useMutation({
    mutationFn: (payload: TransactionInput) => transactionApi.create(payload),
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<TransactionInput> }) =>
      transactionApi.update(id, payload),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: number) => transactionApi.remove(id),
    onSuccess: invalidate,
  });
  const bulkRemove = useMutation({
    mutationFn: (ids: number[]) => transactionApi.bulkDelete(ids),
    onSuccess: invalidate,
  });
  return { create, update, remove, bulkRemove };
}

export function useBudgetMutations() {
  const invalidate = useInvalidateFinancials();
  const create = useMutation({
    mutationFn: (payload: BudgetInput) => budgetApi.create(payload),
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<BudgetInput> }) =>
      budgetApi.update(id, payload),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: number) => budgetApi.remove(id),
    onSuccess: invalidate,
  });
  return { create, update, remove };
}

export function useGoalMutations() {
  const invalidate = useInvalidateFinancials();
  const create = useMutation({
    mutationFn: (payload: SavingsGoalInput) => goalApi.create(payload),
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<SavingsGoalInput> }) =>
      goalApi.update(id, payload),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: number) => goalApi.remove(id),
    onSuccess: invalidate,
  });
  const mutate = useMutation({
    mutationFn: ({
      id,
      action,
      amount,
      notes,
    }: {
      id: number;
      action: "deposit" | "withdraw";
      amount: number;
      notes?: string | null;
    }) => goalApi.mutate(id, { action, amount, notes }),
    onSuccess: invalidate,
  });
  return { create, update, remove, mutate };
}

export function useRecurringMutations() {
  const invalidate = useInvalidateFinancials();
  const create = useMutation({
    mutationFn: (payload: RecurringInput) => recurringApi.create(payload),
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<RecurringInput> }) =>
      recurringApi.update(id, payload),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: number) => recurringApi.remove(id),
    onSuccess: invalidate,
  });
  const process = useMutation({
    mutationFn: () => recurringApi.process(),
    onSuccess: invalidate,
  });
  return { create, update, remove, process };
}

export function useMlMutations() {
  const invalidate = useInvalidateFinancials();
  const retrain = useMutation({
    mutationFn: () => mlApi.retrain(),
    onSuccess: invalidate,
  });
  const rescan = useMutation({
    mutationFn: () => mlApi.rescan(),
    onSuccess: invalidate,
  });
  const dismiss = useMutation({
    mutationFn: (id: number) => mlApi.dismissAnomaly(id),
    onSuccess: invalidate,
  });
  return { retrain, rescan, dismiss };
}

export function useSimulation(payload: SimulateRequest) {
  return useQuery({
    queryKey: ["ml", "simulate", payload],
    queryFn: () => mlApi.simulate(payload),
    enabled: payload.simulation_months > 0,
    staleTime: 30_000,
  });
}

export function usePaymentMethods() {
  return useQuery({
    queryKey: queryKeys.paymentMethods,
    queryFn: paymentApi.methods,
    staleTime: 120_000,
  });
}

export function usePayments() {
  return useQuery({
    queryKey: queryKeys.payments,
    queryFn: paymentApi.list,
    refetchInterval: 45_000,
  });
}

export function usePaymentSummary() {
  return useQuery({
    queryKey: queryKeys.paymentSummary,
    queryFn: paymentApi.summary,
    refetchInterval: 45_000,
  });
}

export function usePaymentMutations() {
  const invalidate = useInvalidateFinancials();
  const queryClient = useQueryClient();
  const refresh = () => {
    invalidate();
    void queryClient.invalidateQueries({ queryKey: ["payments"] });
  };
  const checkout = useMutation({
    mutationFn: (payload: {
      gateway: "midtrans" | "xendit";
      amount: number;
      goal_id?: number | null;
      description?: string;
    }) => paymentApi.checkout(payload),
    onSuccess: refresh,
  });
  const simulate = useMutation({
    mutationFn: (id: number) => paymentApi.simulate(id),
    onSuccess: refresh,
  });
  const cancel = useMutation({
    mutationFn: (id: number) => paymentApi.cancel(id),
    onSuccess: refresh,
  });
  return { checkout, simulate, cancel };
}

export function useNotes() {
  return useQuery({
    queryKey: queryKeys.notes,
    queryFn: noteApi.list,
    staleTime: 15_000,
  });
}

export function useNoteMutations() {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["notes"] });
    void queryClient.invalidateQueries({ queryKey: ["reports"] });
  };
  const create = useMutation({
    mutationFn: (payload: NoteInput) => noteApi.create(payload),
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<NoteInput> }) =>
      noteApi.update(id, payload),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => noteApi.remove(id),
    onSuccess: refresh,
  });
  return { create, update, remove };
}

export function usePangkalan() {
  return useQuery({
    queryKey: queryKeys.pangkalan,
    queryFn: pangkalanApi.overview,
    staleTime: 60_000,
  });
}

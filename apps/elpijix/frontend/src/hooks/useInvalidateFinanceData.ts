import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

export const FINANCE_QUERY_KEYS = ["dashboard", "transactions", "stocks", "orders", "goals", "budgets", "recurring", "ml", "audit", "summary", "lisa"] as const;

export function useInvalidateFinanceData() {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await Promise.all(
      FINANCE_QUERY_KEYS.map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    );
    await queryClient.invalidateQueries({ queryKey: ["dashboard", "overview"] });
  }, [queryClient]);
}

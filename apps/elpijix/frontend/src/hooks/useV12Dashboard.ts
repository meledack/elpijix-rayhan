import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { DashboardOverview } from "../types";

/** Query dasbor live FastAPI — dipakai bersama shell & 4 halaman V12 (cache react-query). */
export function useV12Dashboard() {
  return useQuery<DashboardOverview>({
    queryKey: ["dashboard"],
    queryFn: async () => (await api.get<DashboardOverview>("/api/dashboard")).data,
    staleTime: 60_000,
    retry: 0,
    refetchOnWindowFocus: false,
  });
}

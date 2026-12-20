import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { api } from "../lib/api";
import type { DashboardOverview } from "../types";

/**
 * Ambil ringkasan dasbor live dari `GET /api/dashboard/overview`.
 * Bila rute khusus belum tersedia (404) jatuh ke `GET /api/dashboard` (payload sama).
 * Kegagalan jaringan/auth dibiarkan naik; halaman V12 memakai baseline nol
 * (tanpa seed/fallback palsu) ketika data live tidak tersedia.
 */
async function fetchDashboardOverview(): Promise<DashboardOverview> {
  try {
    const response = await api.get<DashboardOverview>("/api/dashboard/overview");
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      const fallback = await api.get<DashboardOverview>("/api/dashboard");
      return fallback.data;
    }
    throw error;
  }
}

/** Query dasbor live FastAPI — dipakai bersama shell & 4 halaman V12 (cache react-query). */
export function useV12Dashboard() {
  return useQuery<DashboardOverview>({
    queryKey: ["dashboard"],
    queryFn: fetchDashboardOverview,
    staleTime: 60_000,
    retry: 0,
    refetchOnWindowFocus: false,
  });
}

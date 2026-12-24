import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "../../lib/api";
import type { V12PageProps } from "../../pages/v12/pageProps";
import type { DashboardOverview } from "../../types";
import { ActivityHeatmapCard } from "../components/analytics/ActivityHeatmapCard";
import { AnnualComparisonCard } from "../components/analytics/AnnualComparisonCard";
import { BreakdownProgressCard } from "../components/analytics/BreakdownProgressCard";
import type { AnalyticsSearchState } from "../components/analytics/types";
import { buildNovaAnalytics, type NovaAnalyticsData } from "../v12Data";

type AnalyticsCardId = "annual" | "heatmap" | "sources" | "regions";

/** Kata kunci per kartu untuk pencarian topbar (ring highlight / redup 0.55). */
const CARD_KEYWORDS: Record<AnalyticsCardId, readonly string[]> = {
  annual: [
    "perbandingan tahunan",
    "perbandingan",
    "tahunan",
    "tahun",
    "annual",
    "yearly",
    "yoy",
    "penjualan",
    "omzet",
    "revenue",
    "pendapatan",
    "grafik",
    "chart",
    "batang",
    "bar",
    "bulanan",
    "bulan",
    "tren",
    "2025",
    "2026",
  ],
  heatmap: [
    "aktivitas",
    "heatmap",
    "heat map",
    "peta panas",
    "kalender",
    "minggu",
    "mingguan",
    "harian",
    "84",
    "sel",
    "intensitas",
    "puncak",
    "jumat",
    "riwayat",
    "frekuensi",
  ],
  sources: [
    "saluran transaksi",
    "saluran",
    "kanal",
    "kanal penjualan",
    "sumber transaksi",
    "sumber",
    "transaksi",
    "qris",
    "pangkalan",
    "langsung",
    "pangkalan langsung",
    "online",
    "warga",
    "pesanan warga",
    "whatsapp",
    "warung",
    "kurir",
    "mitra",
    "aplikasi",
    "pembayaran",
    "channel",
  ],
  regions: [
    "wilayah distribusi",
    "wilayah",
    "distribusi",
    "daerah",
    "region",
    "area",
    "ilir",
    "ilir timur",
    "timur",
    "sukarami",
    "seberang",
    "seberang ulu",
    "ulu",
    "kalidoni",
    "pengiriman",
    "lokasi",
    "zona",
  ],
};

function resolveCardState(id: AnalyticsCardId, tokens: string[]): AnalyticsSearchState {
  if (tokens.length === 0) return null;
  const keywords = CARD_KEYWORDS[id];
  const matched = tokens.every((token) => keywords.some((keyword) => keyword.includes(token) || token.includes(keyword)));
  return matched ? "hit" : "dim";
}

/**
 * AnalyticsPage — NOVA-V12 `Analytique`.
 * Empat kartu: Perbandingan Tahunan (12 batang + pill) + Aktivitas · 12 Minggu
 * (heatmap 7×12) di baris pertama, lalu Saluran Transaksi + Wilayah Distribusi
 * (progress 4 baris) di baris kedua. Data live `GET /api/dashboard/overview`;
 * tanpa data builder mengembalikan baseline nol. Pencarian topbar menyoroti
 * kartu/baris cocok.
 */
export function AnalyticsPage({ search, revealVersion }: V12PageProps) {
  const analyticsQuery = useQuery<DashboardOverview>({
    queryKey: ["analytics", "overview"],
    queryFn: async () => (await api.get<DashboardOverview>("/api/analytics/overview")).data,
    staleTime: 60_000,
    retry: 0,
    refetchOnWindowFocus: false,
  });
  const data = useMemo<NovaAnalyticsData>(() => buildNovaAnalytics(analyticsQuery.data), [analyticsQuery.data]);

  const tokens = useMemo(
    () =>
      search
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [search],
  );

  const cardStates = useMemo<Record<AnalyticsCardId, AnalyticsSearchState>>(
    () => ({
      annual: resolveCardState("annual", tokens),
      heatmap: resolveCardState("heatmap", tokens),
      sources: resolveCardState("sources", tokens),
      regions: resolveCardState("regions", tokens),
    }),
    [tokens],
  );

  return (
    <section className="v12-stage-3d flex w-full flex-col gap-5 pb-8" aria-label="Halaman Analitik NOVA V12">
      { }
      <div className="v12-stage-3d grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
        <AnnualComparisonCard
          annual={data.annual}
          revealVersion={revealVersion}
          searchState={cardStates.annual}
          className="min-w-0 min-h-[320px] sm:min-h-[350px] lg:col-span-7"
        />
        <ActivityHeatmapCard
          heatmap={data.heatmap}
          revealVersion={revealVersion}
          searchState={cardStates.heatmap}
          className="min-w-0 min-h-[320px] sm:min-h-[350px] lg:col-span-5"
        />
      </div>

      { }
      <div className="v12-stage-3d grid grid-cols-1 items-stretch gap-5 md:grid-cols-2">
        <BreakdownProgressCard
          title="Saluran Transaksi"
          dotClassName="bg-[var(--v12-accent-tertiary)] shadow-[0_0_8px_var(--v12-accent-tertiary-glow)]"
          rows={data.sources}
          revealVersion={revealVersion}
          searchState={cardStates.sources}
          searchTokens={tokens}
          className="min-w-0 min-h-[210px]"
        />
        <BreakdownProgressCard
          title="Wilayah Distribusi"
          dotClassName="bg-[var(--v12-accent-primary)] shadow-[0_0_8px_var(--v12-accent-primary-glow)]"
          rows={data.regions}
          revealVersion={revealVersion}
          searchState={cardStates.regions}
          searchTokens={tokens}
          className="min-w-0 min-h-[210px]"
        />
      </div>
    </section>
  );
}

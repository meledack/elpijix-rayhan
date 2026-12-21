import { useMemo } from "react";
import { useV12Dashboard } from "../../hooks/useV12Dashboard";
import { useAuthStore } from "../../stores/authStore";
import type { V12PageProps } from "../../pages/v12/pageProps";
import { KpiMiniCards, type KpiSearchStates } from "../components/overview/KpiMiniCards";
import { MonthlyGoalDonutCard } from "../components/overview/MonthlyGoalDonutCard";
import { MonthlyRevenueCard } from "../components/overview/MonthlyRevenueCard";
import { RoleOverviewPanel } from "../components/overview/RoleOverviewPanel";
import type { OverviewSearchState } from "../components/overview/types";
import { buildNovaOverview, type NovaOverviewData } from "../v12Data";

type NovaCardId = "revenue" | "target" | "customers" | "orders" | "conversion" | "avgOrder";

/** Kata kunci per kartu untuk pencarian topbar (highlight ring / redup 0.55). */
const CARD_KEYWORDS: Record<NovaCardId, readonly string[]> = {
  revenue: [
    "pendapatan bulanan",
    "pendapatan",
    "bulanan",
    "omzet",
    "revenue",
    "pemasukan",
    "penjualan",
    "tren",
    "grafik",
    "minggu",
    "tabung",
  ],
  target: ["target bulanan", "target", "bulanan", "capaian", "sasaran", "goal", "donut", "persen", "omzet"],
  customers: ["pelanggan aktif", "pelanggan", "aktif", "customer", "customers", "pengguna", "konsumen", "users"],
  orders: ["total pesanan", "pesanan", "total", "order", "orders", "transaksi", "pembelian", "tabung"],
  conversion: ["rasio konversi", "rasio", "konversi", "conversion", "efisiensi", "rate"],
  avgOrder: ["rata-rata order", "rata-rata", "rata rata", "average", "avg", "tiket", "nilai order"],
};

function resolveCardState(id: NovaCardId, tokens: string[]): OverviewSearchState {
  if (tokens.length === 0) return null;
  const keywords = CARD_KEYWORDS[id];
  const matched = tokens.every((token) => keywords.some((keyword) => keyword.includes(token) || token.includes(keyword)));
  return matched ? "hit" : "dim";
}

/**
 * OverviewPage — NOVA-V12 `Vue d'ensemble`.
 * Enam kartu (2 hero + 4 KPI) dalam urutan DOM Top-Left → Top-Right → KPI 1–4 agar GSAP
 * Phase 1 men-tilt berurutan. Data live `GET /api/dashboard/overview`; tanpa data
 * builder mengembalikan nilai netral (0 / deret kosong). Pencarian topbar
 * menyoroti kartu cocok tanpa mengubah geometri grid.
 */
export function OverviewPage({ search, revealVersion }: V12PageProps) {
  const dashboard = useV12Dashboard();
  const role = useAuthStore((state) => state.user?.role) ?? "warga";
  const data = useMemo<NovaOverviewData>(() => buildNovaOverview(dashboard.data), [dashboard.data]);
  const trendHint =
    role === "admin"
      ? "Konsolidasi performa agen dari data live — kosong berarti belum ada transaksi tercatat."
      : role === "petugas"
        ? "Tren kasir, stok, dan pesanan pangkalan dari data live."
        : "Tren belanja dan capaian rumah tangga dari data live.";

  const query = search.trim().toLowerCase();
  const tokens = useMemo(() => query.split(/\s+/).filter(Boolean), [query]);

  const cardStates = useMemo<Record<NovaCardId, OverviewSearchState>>(
    () => ({
      revenue: resolveCardState("revenue", tokens),
      target: resolveCardState("target", tokens),
      customers: resolveCardState("customers", tokens),
      orders: resolveCardState("orders", tokens),
      conversion: resolveCardState("conversion", tokens),
      avgOrder: resolveCardState("avgOrder", tokens),
    }),
    [tokens],
  );

  const kpiStates = useMemo<KpiSearchStates>(
    () => ({
      customers: cardStates.customers,
      orders: cardStates.orders,
      conversion: cardStates.conversion,
      avgOrder: cardStates.avgOrder,
    }),
    [cardStates],
  );

  return (
    <div className="flex w-full flex-col gap-5 pb-8">
      <RoleOverviewPanel
        role={role}
        dashboard={dashboard.data}
        loading={dashboard.isLoading}
        failed={dashboard.isError}
        onRetry={() => void dashboard.refetch()}
      />

      <div className="v12-section-head">
        <div>
          <p className="v12-section-eyebrow">Analitik NOVA V12</p>
          <h2 className="v12-section-title">Tren &amp; capaian</h2>
        </div>
        <p className="v12-section-hint">{trendHint}</p>
      </div>

      <section className="v12-stage-3d flex w-full flex-col gap-5" aria-label="Tren dan capaian NOVA V12">
        { }
        <div className="v12-stage-3d grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
          <MonthlyRevenueCard
            revenue={data.revenue}
            revealVersion={revealVersion}
            searchState={cardStates.revenue}
            className="min-w-0 min-h-[290px] sm:min-h-[320px] lg:col-span-8"
          />
          <MonthlyGoalDonutCard
            target={data.target}
            revealVersion={revealVersion}
            searchState={cardStates.target}
            className="min-w-0 min-h-[290px] sm:min-h-[320px] lg:col-span-4"
          />
        </div>

        { }
        <KpiMiniCards data={data} revealVersion={revealVersion} searchStates={kpiStates} />
      </section>
    </div>
  );
}

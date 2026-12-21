import { MapPin, PieChart } from "lucide-react";
import { useMemo, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { SmoothCounter } from "../../../components/v12/V12Counters";
import { cn } from "../../../lib/format";
import { formatNumberId, type NovaBreakdownRow } from "../../v12Data";
import { V12EmptyCompact } from "../EmptyCompact";
import {
  rowMatchesSearch,
  searchStateClass,
  V12_ANALYTICS_DELAY,
  type AnalyticsSearchState,
} from "./types";

const GRADIENT_CLASS: Record<NovaBreakdownRow["gradient"], string> = {
  "primary-secondary": "v12-an-grad-primary-secondary",
  "secondary-primary": "v12-an-grad-secondary-primary",
  "tertiary-secondary": "v12-an-grad-tertiary-secondary",
  "warning-tertiary": "v12-an-grad-warning-tertiary",
  "secondary-muted": "v12-an-grad-secondary-muted",
};

export interface BreakdownProgressCardProps {
  title: string;
  dotClassName: string;
  rows: NovaBreakdownRow[];
  revealVersion: number;
  searchState: AnalyticsSearchState;
  searchTokens: readonly string[];
  className?: string;
}

/**
 * Kartu progres horizontal reusable (Saluran Transaksi / Wilayah Distribusi).
 * Tiap baris: label + counter persen `<SmoothCounter>`, track 7px, fill gradient
 * `scaleX(0→1)` origin kiri 0.9s delay `280ms + 150ms + idx*90ms`, hover baris
 * menyalakan glow + subtitle jumlah transaksi tanpa menggeser spacing.
 */
export function BreakdownProgressCard({
  title,
  dotClassName,
  rows,
  revealVersion,
  searchState,
  searchTokens,
  className,
}: BreakdownProgressCardProps) {
  const navigate = useNavigate();
  const rowHits = useMemo(
    () => rows.map((row) => rowMatchesSearch(row.label, searchTokens)),
    [rows, searchTokens],
  );
  const isEmpty = rows.length === 0;
  const EmptyIcon = title.toLowerCase().includes("wilayah") ? MapPin : PieChart;

  return (
    <article
      className={cn(
        "v12-glass-card v12-carte v12-card-3d p-5 sm:p-6 flex flex-col justify-between gap-4",
        isEmpty && "v12-card-compact",
        searchStateClass(searchState),
        className,
      )}
      aria-label={`Kartu ${title}`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className={cn("h-2 w-2 shrink-0 rounded-full", dotClassName)} aria-hidden="true" />
        <h2 className="text-[13px] font-medium text-[var(--v12-text-muted)]">{title}</h2>
      </div>

      <div key={revealVersion} className="flex flex-col gap-3.5">
        {isEmpty ? (
          <V12EmptyCompact
            icon={EmptyIcon}
            title={`Belum ada data ${title.toLowerCase()}`}
            description="Rincian proporsi akan tampil otomatis setelah transaksi tercatat pada periode ini."
            action={{
              label: "Catat transaksi",
              onClick: () => navigate("/app/transactions?action=new&type=income"),
            }}
          />
        ) : null}
        {rows.map((row, index) => {
          const percent = Math.min(100, Math.max(0, Number.isFinite(row.percent) ? row.percent : 0));
          const delaySec = V12_ANALYTICS_DELAY + 0.15 + index * 0.09;
          const hit = rowHits[index] === true;
          return (
            <div
              key={`${row.label}-${index}`}
              data-search-hit={hit ? "true" : undefined}
              className={cn("v12-an-row min-w-0 rounded-[10px]", hit && "ring-2 ring-[var(--v12-border-strong)]")}
            >
              <div className="flex items-center gap-2">
                <span className="v12-an-row-label min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--v12-text-secondary)]">
                  {row.label}
                </span>
                <span className="v12-an-row-sub shrink-0 whitespace-nowrap text-[10px] font-semibold text-[var(--v12-text-muted)] v12-tabular">
                  {formatNumberId(row.count)} trx
                </span>
                <SmoothCounter
                  value={percent}
                  suffix="%"
                  duration={0.9}
                  delay={delaySec}
                  replayKey={revealVersion}
                  className="v12-an-counter shrink-0 text-[13px] font-bold text-[var(--v12-text-primary)] v12-tabular"
                  ariaLabel={`${row.label} ${percent}%`}
                />
              </div>
              <div className="mt-1.5 h-[7px] w-full overflow-hidden rounded-full bg-[var(--v12-surface-track)]">
                <span
                  className={cn(
                    "v12-an-progress-fill relative block h-full rounded-full",
                    GRADIENT_CLASS[row.gradient],
                  )}
                  style={{ width: `${percent}%`, "--fill-delay": `${delaySec}s` } as CSSProperties}
                  aria-hidden="true"
                />
              </div>
            </div>
          );
        })}
      </div>
    </article>
  );
}

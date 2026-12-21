import { Activity } from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { cn } from "../../../lib/format";
import { formatNumberId, type NovaAnalyticsData, type NovaHeatCell } from "../../v12Data";
import { V12EmptyCompact } from "../EmptyCompact";
import { searchStateClass, type AnalyticsSearchState } from "./types";

const HEAT_LEVELS = [0, 1, 2, 3, 4] as const;
const HEAT_ROW_COUNT = 7;
const HEAT_WEEK_COUNT = 12;
const DAY_INITIALS = ["S", "S", "R", "K", "J", "S", "M"] as const;

export interface ActivityHeatmapCardProps {
  heatmap: NovaAnalyticsData["heatmap"];
  revealVersion: number;
  searchState: AnalyticsSearchState;
  className?: string;
}

/**
 * Kartu Aktivitas · 12 Minggu — heatmap 7 hari × 12 minggu (84 sel) dengan
 * gelombang diagonal CSS (`--cell-delay = col*32 + row*22` ms) yang di-replay
 * lewat `key={revealVersion}`. Hover/tap sel membesar `scale(1.18)` + ring dan
 * memperbarui footer tinggi tetap; idle menampilkan puncak 12 minggu bila ada.
 */
export function ActivityHeatmapCard({ heatmap, revealVersion, searchState, className }: ActivityHeatmapCardProps) {
  const navigate = useNavigate();
  const cells = heatmap.cells;
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);

  useEffect(() => {
    setHoverKey(null);
    setPinnedKey(null);
  }, [revealVersion]);

  const matrix = useMemo<Array<Array<NovaHeatCell | null>>>(() => {
    const rows: Array<Array<NovaHeatCell | null>> = [];
    for (let row = 0; row < HEAT_ROW_COUNT; row += 1) {
      const line: Array<NovaHeatCell | null> = [];
      for (let week = 0; week < HEAT_WEEK_COUNT; week += 1) {
        line.push(cells[week * HEAT_ROW_COUNT + row] ?? null);
      }
      rows.push(line);
    }
    return rows;
  }, [cells]);

  const activeKey = hoverKey ?? pinnedKey;
  const activeCell = useMemo(() => {
    if (!activeKey) return null;
    return cells.find((cell) => cell.isoDate === activeKey) ?? null;
  }, [activeKey, cells]);
  const hasActivity = useMemo(
    () => cells.some((cell) => cell.transactions > 0 || cell.value > 0),
    [cells],
  );

  if (!hasActivity) {
    return (
      <article
        className={cn(
          "v12-glass-card v12-carte v12-card-3d p-5 sm:p-6 flex flex-col gap-3 relative overflow-hidden v12-card-compact",
          searchStateClass(searchState),
          className,
        )}
        aria-label="Kartu Aktivitas 12 Minggu"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-[var(--v12-accent-primary)] shadow-[0_0_8px_var(--v12-accent-primary-glow)]"
              aria-hidden="true"
            />
            <h2 className="whitespace-nowrap text-[13px] font-medium text-[var(--v12-text-muted)]">
              Aktivitas · 12 Minggu
            </h2>
          </div>
          <span className="v12-chip shrink-0">Belum ada data</span>
        </div>
        <V12EmptyCompact
          icon={Activity}
          title="Belum ada aktivitas tercatat"
          description="Heatmap 7 hari × 12 minggu terisi otomatis setelah transaksi harian tercatat di sistem."
          action={{
            label: "Catat transaksi",
            onClick: () => navigate("/app/transactions?action=new&type=income"),
          }}
        />
      </article>
    );
  }

  const footerText = activeCell
    ? `${activeCell.dateLabel} · ${formatNumberId(activeCell.transactions)} transaksi · ${formatNumberId(activeCell.value)} tabung`
    : heatmap.peak.value > 0 && heatmap.peak.dayLabel
      ? `12 Minggu Terakhir · Puncak: ${heatmap.peak.dayLabel} (${formatNumberId(heatmap.peak.value)} tabung)`
      : "12 Minggu Terakhir · Belum ada aktivitas tercatat";

  return (
    <article
      className={cn(
        "v12-glass-card v12-carte v12-card-3d p-5 sm:p-6 flex flex-col justify-between relative overflow-hidden",
        searchStateClass(searchState),
        className,
      )}
      aria-label="Kartu Aktivitas 12 Minggu"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-[var(--v12-accent-primary)] shadow-[0_0_8px_var(--v12-accent-primary-glow)]"
            aria-hidden="true"
          />
          <h2 className="whitespace-nowrap text-[13px] font-medium text-[var(--v12-text-muted)]">
            Aktivitas · 12 Minggu
          </h2>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--v12-text-muted)]" aria-hidden="true">
          <span>Rendah</span>
          <span className="flex items-center gap-[3px]">
            {HEAT_LEVELS.map((level) => (
              <i key={level} data-level={level} className="v12-an-heat-swatch block h-[10px] w-[10px] rounded-[3px]" />
            ))}
          </span>
          <span>Tinggi</span>
        </div>
      </div>

      <div className="flex flex-1 items-center py-1">
        <div className="flex w-full items-stretch gap-1.5 sm:gap-2">
          { }
          <div className="v12-an-heat-days grid shrink-0 grid-rows-7 gap-[5px] sm:gap-[6px]" aria-hidden="true">
            {DAY_INITIALS.map((initial, index) => (
              <span
                key={`${initial}-${index}`}
                className="flex items-center justify-center text-[9px] font-bold leading-none text-[var(--v12-text-muted)]"
              >
                {initial}
              </span>
            ))}
          </div>

          <div
            key={revealVersion}
            className="v12-an-heat-grid grid w-full flex-1 grid-cols-12 grid-rows-7 items-center gap-[5px] sm:gap-[6px]"
            role="group"
            aria-label="Heatmap aktivitas 7 hari × 12 minggu terakhir"
          >
            {matrix.map((line, rowIndex) =>
              line.map((cell, weekIndex) => {
                if (!cell) {
                  return (
                    <span
                      key={`empty-${rowIndex}-${weekIndex}`}
                      className="aspect-square w-full rounded-[6px] bg-[var(--v12-surface-track)] opacity-50"
                      aria-hidden="true"
                    />
                  );
                }
                const isActive = activeKey === cell.isoDate;
                const delayMs = weekIndex * 32 + rowIndex * 22;
                return (
                  <button
                    key={cell.isoDate}
                    type="button"
                    data-level={cell.level}
                    data-spike={cell.spike}
                    data-active={isActive ? "true" : undefined}
                    data-week={cell.week}
                    data-row={cell.row}
                    style={{ "--cell-delay": `${delayMs}ms` } as CSSProperties}
                    className="v12-an-heat-cell relative aspect-square w-full translate-x-0 cursor-pointer rounded-[6px] transition-transform duration-150"
                    aria-label={`${cell.dateLabel}: ${formatNumberId(cell.transactions)} transaksi, ${formatNumberId(cell.value)} tabung`}
                    aria-pressed={pinnedKey === cell.isoDate}
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "touch") setHoverKey(cell.isoDate);
                    }}
                    onPointerLeave={(event) => {
                      if (event.pointerType !== "touch") {
                        setHoverKey((current) => (current === cell.isoDate ? null : current));
                      }
                    }}
                    onFocus={(event) => {
                      try {
                        if (event.currentTarget.matches(":focus-visible")) setHoverKey(cell.isoDate);
                      } catch {
                        setHoverKey(cell.isoDate);
                      }
                    }}
                    onBlur={() => {
                      setHoverKey((current) => (current === cell.isoDate ? null : current));
                    }}
                    onClick={() => {
                      setHoverKey(null);
                      setPinnedKey((current) => (current === cell.isoDate ? null : cell.isoDate));
                    }}
                  />
                );
              }),
            )}
          </div>
        </div>
      </div>

      { }
      <div
        className="h-[18px] truncate text-[10px] font-medium leading-[18px] text-[var(--v12-text-muted)] v12-tabular sm:text-[11px]"
        aria-live="polite"
        title={footerText}
      >
        {footerText}
      </div>
    </article>
  );
}

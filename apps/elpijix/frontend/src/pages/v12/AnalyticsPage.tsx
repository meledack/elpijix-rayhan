import gsap from "gsap";
import { ArrowUpRight, CalendarRange, Layers, MapPin } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SlotOdometer, useSmoothNumber } from "../../components/v12/V12Counters";
import { useV12Dashboard } from "../../hooks/useV12Dashboard";
import { prefersReducedMotion } from "../../hooks/useV12Transition";
import { cn } from "../../lib/format";
import {
  buildV12Analytics,
  formatNumberId,
  formatRupiah,
  formatSignedPercent,
  type V12AnalyticsData,
  type V12HeatCell,
} from "../../lib/v12Data";
import type { V12PageProps } from "./pageProps";

const HEAT_DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const;
const HEAT_LEVELS = [0, 1, 2, 3, 4] as const;

/* -------------------------------------------------------------------------- */
/* 12-month comparison bars (spring scaleY)                                    */
/* -------------------------------------------------------------------------- */

function SalesBars({ months, revealVersion }: { months: V12AnalyticsData["months"]; revealVersion: number }) {
  const fillRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const ghostRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const dotRef = useRef<HTMLSpanElement>(null);
  const maxValue = useMemo(() => Math.max(1, ...months.flatMap((month) => [month.current, month.previous])), [months]);

  useEffect(() => {
    const fills = fillRefs.current.filter((node): node is HTMLSpanElement => Boolean(node));
    const ghosts = ghostRefs.current.filter((node): node is HTMLSpanElement => Boolean(node));
    const dot = dotRef.current;
    if (!fills.length) return;
    if (prefersReducedMotion()) {
      gsap.set([...fills, ...ghosts, ...(dot ? [dot] : [])], { clearProps: "transform,opacity" });
      return;
    }
    const timeline = gsap.timeline();
    if (ghosts.length) {
      timeline.fromTo(
        ghosts,
        { scaleY: 0.05, opacity: 0 },
        { scaleY: 1, opacity: 1, duration: 0.8, ease: "power3.out", stagger: 0.045, delay: 0.15, clearProps: "transform,opacity" },
        0,
      );
    }
    timeline.fromTo(
      fills,
      { scaleY: 0.05 },
      { scaleY: 1, duration: 0.95, ease: "back.out(1.7)", stagger: 0.055, clearProps: "transform" },
      0.1,
    );
    if (dot) {
      timeline.fromTo(
        dot,
        { scale: 0, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.55, ease: "back.out(2.6)", clearProps: "transform,opacity" },
        ">-0.55",
      );
    }
    return () => {
      timeline.kill();
      gsap.set([...fills, ...ghosts, ...(dot ? [dot] : [])], { clearProps: "transform,opacity" });
    };
  }, [months, revealVersion]);

  const lastIndex = months.length - 1;

  return (
    <div
      className="v12-chart-wrap flex h-[248px] items-stretch gap-1 sm:h-[284px] sm:gap-1.5"
      role="img"
      aria-label="Grafik batang perbandingan penjualan 12 bulan tahun 2025 dan 2026"
    >
      {months.map((month, index) => {
        const currentHeight = Math.max(5, Math.round((month.current / maxValue) * 1000) / 10);
        const previousHeight = Math.max(4, Math.round((month.previous / maxValue) * 1000) / 10);
        const isFinal = month.highlight || index === lastIndex;
        const tipAlign = index <= 1 ? "is-start" : index >= months.length - 2 ? "is-end" : "";
        return (
          <div
            key={`${month.label}-${index}`}
            className={cn("v12-bar-col", isFinal && "is-final")}
            tabIndex={0}
            aria-label={`${month.fullLabel}: ${formatRupiah(month.current)}, tahun sebelumnya ${formatRupiah(month.previous)}`}
          >
            <div className="v12-bar-track">
              <span
                ref={(node) => {
                  ghostRefs.current[index] = node;
                }}
                className="v12-bar-ghost"
                style={{ height: `${previousHeight}%` }}
                aria-hidden="true"
              />
              <span
                ref={(node) => {
                  fillRefs.current[index] = node;
                }}
                className={cn("v12-bar-fill", isFinal && "is-final")}
                style={{ height: `${currentHeight}%` }}
                aria-hidden="true"
              />
              {isFinal ? (
                <span
                  ref={dotRef}
                  className="v12-bar-dot"
                  style={{ top: `${100 - currentHeight}%` }}
                  aria-hidden="true"
                />
              ) : null}
              <span className={cn("v12-bar-tip", tipAlign)} aria-hidden="true">
                {month.label} · {formatRupiah(month.current)} <span style={{ opacity: 0.7 }}>vs {formatRupiah(month.previous)}</span>
              </span>
            </div>
            <span className="v12-bar-label">{month.label}</span>
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7 × 12 activity heatmap (diagonal wave reveal + hover tooltip)              */
/* -------------------------------------------------------------------------- */

function ActivityHeatmap({ cells, revealVersion }: { cells: V12HeatCell[]; revealVersion: number }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ cell: V12HeatCell; left: number; top: number } | null>(null);
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);

  const gridCells = useMemo(() => {
    const ordered: V12HeatCell[] = [];
    for (let row = 0; row < 7; row += 1) {
      for (let week = 0; week < 12; week += 1) {
        const cell = cells[week * 7 + row];
        if (cell) ordered.push(cell);
      }
    }
    return ordered;
  }, [cells]);

  const summary = useMemo(() => {
    const active = gridCells.filter((cell) => cell.level > 0);
    const total = active.reduce((sum, cell) => sum + cell.value, 0);
    return { active: active.length, total };
  }, [gridCells]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const cellEls = Array.from(wrap.querySelectorAll<HTMLButtonElement>(".v12-heat-cell"));
    if (!cellEls.length) return;
    if (prefersReducedMotion()) {
      gsap.set(cellEls, { clearProps: "transform,opacity" });
      return;
    }
    const diagonalOrder = [...cellEls].sort((a, b) => {
      const da = Number(a.dataset.week ?? 0) + (6 - Number(a.dataset.row ?? 0));
      const db = Number(b.dataset.week ?? 0) + (6 - Number(b.dataset.row ?? 0));
      return da - db;
    });
    const tween = gsap.fromTo(
      diagonalOrder,
      { scale: 0.2, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.5, ease: "back.out(2.2)", stagger: 0.032, delay: 0.2, clearProps: "transform,opacity" },
    );
    return () => {
      tween.kill();
      gsap.set(cellEls, { clearProps: "transform,opacity" });
    };
  }, [gridCells, revealVersion]);

  const showTip = (cell: V12HeatCell, el: HTMLElement): void => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const half = 82;
    const rawLeft = el.offsetLeft + el.offsetWidth / 2;
    const left = Math.min(Math.max(rawLeft, half), Math.max(half, wrap.clientWidth - half));
    setTip({ cell, left, top: el.offsetTop });
  };

  return (
    <div>
      <div ref={wrapRef} className="v12-heat-wrap">
        <div className="v12-heat-grid has-days" role="group" aria-label="Heatmap aktivitas 7 hari × 12 minggu terakhir">
          {HEAT_DAYS.map((day, row) => (
            <div key={day} className="contents">
              <span className="v12-heat-day" aria-hidden="true">
                {day}
              </span>
              {Array.from({ length: 12 }, (_, week) => {
                const cell = cells[week * 7 + row];
                if (!cell) return null;
                const isPinned = pinnedKey === cell.isoDate;
                return (
                  <button
                    key={cell.isoDate}
                    type="button"
                    data-week={cell.week}
                    data-row={cell.row}
                    className={cn("v12-heat-cell translate-x-0", `v12-heat-bg-${cell.level}`, isPinned && "is-active")}
                    aria-label={`${cell.dateLabel}: ${cell.value > 0 ? `${cell.value} tabung` : "tidak ada aktivitas"}`}
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "touch") {
                        setPinnedKey(null);
                        showTip(cell, event.currentTarget);
                      }
                    }}
                    onPointerLeave={(event) => {
                      if (event.pointerType !== "touch") setTip(null);
                    }}
                    onFocus={(event) => showTip(cell, event.currentTarget)}
                    onBlur={() => {
                      if (!pinnedKey) setTip(null);
                    }}
                    onClick={(event) => {
                      if (pinnedKey === cell.isoDate) {
                        setPinnedKey(null);
                        setTip(null);
                      } else {
                        setPinnedKey(cell.isoDate);
                        showTip(cell, event.currentTarget);
                      }
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
        {tip ? (
          <div className="v12-heat-tip" role="tooltip" style={{ left: `${tip.left}px`, top: `${tip.top}px` }}>
            <b>{tip.cell.dateLabel}</b>
            {tip.cell.value > 0 ? `${formatNumberId(tip.cell.value)} tabung · intensitas ${tip.cell.level + 1}/5` : "Tidak ada aktivitas"}
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span className="v12-legend">
          <span>
            <i className="v12-legend-dot is-ghost" aria-hidden="true" />
            Sepi
          </span>
          <span className="v12-heat-scale" aria-hidden="true">
            {HEAT_LEVELS.map((level) => (
              <i key={level} className={`v12-heat-bg-${level}`} />
            ))}
          </span>
          <span>Ramai</span>
        </span>
        <span className="v12-chip">
          {formatNumberId(summary.total)} tabung · {summary.active}/84 hari aktif
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Horizontal progress rows (Sumber Transaksi / Distribusi Wilayah)            */
/* -------------------------------------------------------------------------- */

function ProgressRow({
  label,
  value,
  tone,
  index,
  revealVersion,
}: {
  label: string;
  value: number;
  tone: "is-primary" | "is-secondary" | "is-tertiary" | "is-amber";
  index: number;
  revealVersion: number;
}) {
  const animated = useSmoothNumber(value, { duration: 1.15, delay: 0.22 + index * 0.08, replayKey: revealVersion });
  const rounded = Math.round(animated);
  return (
    <div className="v12-progress-row">
      <div className="v12-progress-head">
        <span>{label}</span>
        <span className="v12-progress-value">
          <SlotOdometer value={rounded} suffix="%" animated={false} ariaLabel={`${label} ${value}%`} />
        </span>
      </div>
      <div className="v12-progress-track" role="presentation">
        <span className={cn("v12-progress-fill", tone)} style={{ width: `${animated}%` }} />
      </div>
    </div>
  );
}

function ProgressCard({
  label,
  title,
  caption,
  icon,
  iconTile,
  rows,
  revealVersion,
}: {
  label: string;
  title: string;
  caption: string;
  icon: ReactNode;
  iconTile: string;
  rows: Array<{ label: string; value: number; tone: "is-primary" | "is-secondary" | "is-tertiary" | "is-amber" }>;
  revealVersion: number;
}) {
  return (
    <article className="v12-carte v12-card-3d v12-glass-card min-w-0 p-5 sm:p-6">
      <div className="v12-card-head">
        <div className="min-w-0">
          <p className="v12-card-label">{label}</p>
          <h2 className="v12-card-title">{title}</h2>
        </div>
        <span className={iconTile}>{icon}</span>
      </div>
      <p className="v12-card-sub">{caption}</p>
      <div className="mt-5 space-y-4">
        {rows.map((row, index) => (
          <ProgressRow
            key={row.label}
            label={row.label}
            value={row.value}
            tone={row.tone}
            index={index}
            revealVersion={revealVersion}
          />
        ))}
      </div>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* PAGE                                                                         */
/* -------------------------------------------------------------------------- */

export function AnalyticsPage({ revealVersion }: V12PageProps) {
  const dashboard = useV12Dashboard();
  const analytics = useMemo(() => buildV12Analytics(dashboard.data), [dashboard.data]);

  const totals = useMemo(() => {
    const current = analytics.months.reduce((sum, month) => sum + month.current, 0);
    const previous = analytics.months.reduce((sum, month) => sum + month.previous, 0);
    const growth = previous > 0 ? ((current - previous) / previous) * 100 : 0;
    const peak = analytics.months.reduce(
      (best, month) => (month.current > best.value ? { label: month.fullLabel, value: month.current } : best),
      { label: "-", value: 0 },
    );
    return { current, previous, growth, peak };
  }, [analytics.months]);

  return (
    <section className="space-y-5" aria-label="Halaman Analitik">
      {/* ROW 1 — 12-month bars + activity heatmap */}
      <div className="v12-stage-3d grid grid-cols-1 gap-5 lg:grid-cols-12">
        <article className="v12-carte v12-card-3d v12-glass-card min-w-0 p-5 sm:p-6 lg:col-span-7">
          <div className="v12-card-head">
            <div className="min-w-0">
              <p className="v12-card-label">Analitik Penjualan · 12 Bulan</p>
              <h2 className="v12-card-title">Perbandingan Penjualan 12 Bulan</h2>
            </div>
            <span className="v12-chip is-primary">
              <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
              2025 vs 2026
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-x-3 gap-y-2">
            <div className="min-w-0 text-[28px] font-black leading-none tracking-[-0.035em] sm:text-[36px]" style={{ color: "var(--v12-text-primary)" }}>
              <SlotOdometer value={analytics.total} prefix="Rp" replayKey={revealVersion} delay={0.12} />
            </div>
            <span className="v12-delta mb-1">
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              {formatSignedPercent(totals.growth)}
            </span>
            <span className="v12-chip mb-1">vs 2025</span>
          </div>
          <p className="mt-1.5 text-[11px] font-medium" style={{ color: "var(--v12-text-muted)" }}>
            Total penjualan 12 bulan berjalan. Batang biru = 2026, bayangan abu = 2025, bulan berjalan disorot dengan gradien aksen.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <span className="v12-legend">
              <span>
                <i className="v12-legend-dot is-current" aria-hidden="true" />
                2026 · {formatRupiah(totals.current)}
              </span>
              <span>
                <i className="v12-legend-dot is-ghost" aria-hidden="true" />
                2025 · {formatRupiah(totals.previous)}
              </span>
            </span>
            <span className="v12-chip is-secondary">
              Puncak {totals.peak.label} · {formatRupiah(totals.peak.value)}
            </span>
          </div>

          <div className="mt-3">
            <SalesBars months={analytics.months} revealVersion={revealVersion} />
          </div>
        </article>

        <article className="v12-carte v12-card-3d v12-glass-card min-w-0 p-5 sm:p-6 lg:col-span-5">
          <div className="v12-card-head">
            <div className="min-w-0">
              <p className="v12-card-label">Aktivitas · 12 Minggu</p>
              <h2 className="v12-card-title">Heatmap Aktivitas Harian</h2>
            </div>
            <span className="v12-chip is-tertiary">7 × 12 sel</span>
          </div>
          <p className="v12-card-sub">
            Intensitas transaksi tabung per hari selama 12 minggu terakhir. Arahkan kursor atau ketuk sel untuk detail tanggal.
          </p>
          <div className="mt-5">
            <ActivityHeatmap cells={analytics.heatmap} revealVersion={revealVersion} />
          </div>
        </article>
      </div>

      {/* ROW 2 — Sumber Transaksi + Distribusi Wilayah */}
      <div className="v12-stage-3d grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ProgressCard
          label="Kanal Penjualan"
          title="Sumber Transaksi"
          caption="Kontribusi empat kanal utama terhadap total transaksi tabung LPG."
          icon={<Layers className="h-4 w-4" />}
          iconTile="v12-icon-tile"
          rows={analytics.sources}
          revealVersion={revealVersion}
        />
        <ProgressCard
          label="Sebaran Pengiriman"
          title="Distribusi Wilayah"
          caption="Pangsa pesanan tabung berdasarkan wilayah layanan agen ELPIJI-X."
          icon={<MapPin className="h-4 w-4" />}
          iconTile="v12-icon-tile is-blue"
          rows={analytics.regions}
          revealVersion={revealVersion}
        />
      </div>
    </section>
  );
}

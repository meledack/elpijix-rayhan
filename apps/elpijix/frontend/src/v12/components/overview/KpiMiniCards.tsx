import gsap from "gsap";
import { Activity, PackageSearch, Percent, ReceiptText, Users, type LucideIcon } from "lucide-react";
import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { SlotOdometer } from "../../../components/v12/V12Counters";
import { prefersReducedMotion } from "../../../hooks/useV12Transition";
import { cn } from "../../../lib/format";
import { formatNumberId, formatSignedPercent, type NovaOrderBar, type NovaOverviewData } from "../../v12Data";
import { V12EmptyCompact, type EmptyCompactAction } from "../EmptyCompact";
import {
  buildAreaLine,
  buildSmoothLine,
  clampNumber,
  mapSeriesToPoints,
  sanitizeSvgId,
  useMeasuredChart,
  V12_EASE_FALL,
  V12_EASE_SPRING,
  V12_REVEAL_DELAY,
} from "./chartUtils";
import { searchStateClass, type OverviewSearchState } from "./types";

export interface KpiSearchStates {
  customers: OverviewSearchState;
  orders: OverviewSearchState;
  conversion: OverviewSearchState;
  avgOrder: OverviewSearchState;
}

export interface KpiMiniCardsProps {
  data: NovaOverviewData;
  revealVersion: number;
  searchStates: KpiSearchStates;
}

const DOT_PRIMARY = "bg-[var(--v12-accent-primary)] shadow-[0_0_8px_var(--v12-accent-primary-glow)]";
const DOT_SECONDARY = "bg-[var(--v12-accent-secondary)] shadow-[0_0_8px_var(--v12-accent-secondary-glow)]";
const DOT_TERTIARY = "bg-[var(--v12-accent-tertiary)] shadow-[0_0_8px_var(--v12-accent-tertiary-glow)]";


interface KpiEmptyState {
  icon: LucideIcon;
  title: string;
  description: string;
  action: EmptyCompactAction;
}

interface KpiCardProps {
  label: string;
  dotClassName: string;
  badge: string;
  badgeTone: "positive" | "warning";
  value: ReactNode;
  visual: ReactNode;
  searchState: OverviewSearchState;
  empty?: KpiEmptyState;
}

function KpiCard({ label, dotClassName, badge, badgeTone, value, visual, searchState, empty }: KpiCardProps) {
  if (empty) {
    return (
      <article
        className={cn(
          "v12-glass-card v12-carte v12-card-3d p-4 flex flex-col gap-2.5 min-w-0 v12-card-compact",
          searchStateClass(searchState),
        )}
        aria-label={`Kartu ${label}`}
      >
        <div className="flex items-center gap-2">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", dotClassName)} aria-hidden="true" />
          <h3 className="truncate text-[12px] font-medium leading-tight text-[var(--v12-text-muted)] xl:text-[13px]">
            {label}
          </h3>
        </div>
        <V12EmptyCompact
          icon={empty.icon}
          title={empty.title}
          description={empty.description}
          action={empty.action}
        />
      </article>
    );
  }

  return (
    <article
      className={cn(
        "v12-glass-card v12-carte v12-card-3d p-5 flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--v12-card-shadow-hover)] min-h-[175px] min-w-0",
        searchStateClass(searchState),
      )}
      aria-label={`Kartu ${label}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", dotClassName)} aria-hidden="true" />
          <h3 className="text-[12px] font-medium leading-tight text-[var(--v12-text-muted)] xl:text-[13px]">{label}</h3>
        </div>
        <span
          className={cn(
            "shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-none v12-tabular",
            badgeTone === "positive"
              ? "border-[var(--v12-border-strong)] bg-[var(--v12-accent-primary-soft)] text-[var(--v12-accent-positive)]"
              : "border-[var(--v12-accent-warning-soft)] bg-[var(--v12-accent-warning-soft)] text-[var(--v12-accent-warning)]",
          )}
        >
          {badge}
        </span>
      </div>

      <div className="mt-2 min-w-0 text-[24px] sm:text-[26px] font-extrabold tracking-tight text-[var(--v12-text-primary)] leading-[1.18] v12-tabular">
        {value}
      </div>

      <div className="mt-3 h-[58px] w-full min-w-0">{visual}</div>
    </article>
  );
}


function CustomersAreaChart({ values, revealVersion }: { values: number[]; revealVersion: number }) {
  const uid = sanitizeSvgId(useId());
  const fillId = `v12-kpi-cust-fill-${uid}`;
  const { ref, width, height } = useMeasuredChart<HTMLDivElement>();
  const lineRef = useRef<SVGPathElement>(null);
  const fillRef = useRef<SVGPathElement>(null);

  const ready = width > 0 && height > 0 && values.length >= 2;
  const valuesKey = useMemo(() => values.join("|"), [values]);

  const chart = useMemo(() => {
    if (width <= 0 || height <= 0 || values.length < 2) return null;
    const coords = mapSeriesToPoints(values, width, height, { top: 5, right: 2, bottom: 3, left: 2 });
    if (coords.length < 2) return null;
    const line = buildSmoothLine(coords);
    const area = buildAreaLine(line, coords, height - 1);
    return { line, area };
  }, [width, height, values]);

  useLayoutEffect(() => {
    const line = lineRef.current;
    const fill = fillRef.current;
    if (!ready || !line) return;

    const applyFinal = (): void => {
      gsap.set(line, { clearProps: "strokeDasharray,strokeDashoffset" });
      if (fill) gsap.set(fill, { opacity: 1, clearProps: "opacity" });
    };

    if (prefersReducedMotion()) {
      applyFinal();
      return;
    }

    const length = typeof line.getTotalLength === "function" ? line.getTotalLength() : 0;
    if (!(length > 0)) {
      applyFinal();
      return;
    }

    gsap.set(line, { strokeDasharray: length, strokeDashoffset: length });
    if (fill) gsap.set(fill, { opacity: 0 });
    const timeline = gsap.timeline({ delay: V12_REVEAL_DELAY });
    timeline.to(line, { strokeDashoffset: 0, duration: 0.95, ease: V12_EASE_FALL, clearProps: "strokeDasharray,strokeDashoffset" }, 0);
    if (fill) timeline.to(fill, { opacity: 1, duration: 0.8, ease: "power2.out", clearProps: "opacity" }, 0.08);

    return () => {
      timeline.kill();
      gsap.set(line, { clearProps: "strokeDasharray,strokeDashoffset" });
      if (fill) gsap.set(fill, { clearProps: "opacity" });
    };
  }, [ready, revealVersion, valuesKey]);

  return (
    <div ref={ref} className="h-full w-full">
      {chart ? (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block h-full w-full overflow-visible"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id={fillId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--v12-accent-primary)" stopOpacity="0.26" />
              <stop offset="100%" stopColor="var(--v12-accent-primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path ref={fillRef} d={chart.area} fill={`url(#${fillId})`} />
          <path
            ref={lineRef}
            d={chart.line}
            fill="none"
            stroke="var(--v12-accent-primary)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : null}
    </div>
  );
}


function OrdersBarChart({ bars, revealVersion }: { bars: NovaOrderBar[]; revealVersion: number }) {
  const uid = sanitizeSvgId(useId());
  const gradId = `v12-kpi-bar-grad-${uid}`;
  const finalGradId = `v12-kpi-bar-final-${uid}`;
  const glowId = `v12-kpi-bar-glow-${uid}`;
  const { ref, width, height } = useMeasuredChart<HTMLDivElement>();
  const barRefs = useRef<Array<SVGGElement | null>>([]);
  const [hovered, setHovered] = useState<number | null>(null);

  const ready = width > 0 && height > 0 && bars.length > 0;
  const barsKey = useMemo(() => bars.map((bar) => `${bar.label}:${bar.percent}:${bar.count}`).join("|"), [bars]);

  const layout = useMemo(() => {
    if (width <= 0 || height <= 0 || bars.length === 0) return null;
    const count = bars.length;
    const slot = width / count;
    const barWidth = Math.min(18, Math.max(6, slot * 0.58));
    const usableHeight = Math.max(1, height - 2);
    const items = bars.map((bar, index) => {
      const percent = clampNumber(Number.isFinite(bar.percent) ? bar.percent : 0, 0, 100);
      const barHeight = Math.max(6, (percent / 100) * usableHeight);
      return {
        bar,
        index,
        x: slot * index + (slot - barWidth) / 2,
        width: barWidth,
        height: barHeight,
        y: height - barHeight,
        centerX: slot * index + slot / 2,
        slotX: slot * index,
        slotWidth: slot,
      };
    });
    return { items, slot };
  }, [bars, width, height]);

  useLayoutEffect(() => {
    const groups = barRefs.current.slice(0, bars.length).filter((el): el is SVGGElement => Boolean(el));
    if (!ready || groups.length === 0) return;

    setHovered(null);

    if (prefersReducedMotion()) {
      gsap.set(groups, { clearProps: "transform" });
      return;
    }

    gsap.set(groups, { scaleY: 0, transformOrigin: "50% 100%" });
    const tween = gsap.to(groups, {
      scaleY: 1,
      duration: 0.72,
      delay: V12_REVEAL_DELAY,
      stagger: 0.045,
      ease: V12_EASE_SPRING,
      clearProps: "transform",
      overwrite: true,
    });
    return () => {
      tween.kill();
      gsap.set(groups, { clearProps: "transform" });
    };
  }, [ready, revealVersion, barsKey, bars.length]);

  const hoveredItem = hovered !== null && layout ? layout.items[hovered] ?? null : null;
  const tooltipCenter = hoveredItem ? clampNumber(hoveredItem.centerX, 72, Math.max(72, width - 72)) : 0;

  return (
    <div ref={ref} className="relative h-full w-full select-none">
      {layout ? (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block h-full w-full overflow-visible"
          role="img"
          aria-label={`Grafik 8 pekan total pesanan: ${bars.map((bar) => `${bar.label} ${formatNumberId(bar.count)} pesanan`).join(", ")}`}
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--v12-accent-secondary)" />
              <stop offset="100%" stopColor="var(--v12-accent-secondary-soft)" />
            </linearGradient>
            <linearGradient id={finalGradId} x1="0%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="var(--v12-accent-secondary)" />
              <stop offset="100%" stopColor="var(--v12-accent-primary)" />
            </linearGradient>
            <filter id={glowId} x="-80%" y="-40%" width="260%" height="180%">
              <feGaussianBlur stdDeviation="3.2" />
            </filter>
          </defs>

          {layout.items.map((item) => {
            const isFinal = item.index === layout.items.length - 1;
            const active = hovered === item.index;
            return (
              <g
                key={`bar-${item.index}`}
                ref={(node) => {
                  barRefs.current[item.index] = node;
                }}
              >
                {isFinal ? (
                  <rect
                    x={item.x}
                    y={item.y}
                    width={item.width}
                    height={item.height}
                    rx={4}
                    ry={4}
                    fill="var(--v12-accent-primary)"
                    opacity="0.5"
                    filter={`url(#${glowId})`}
                    aria-hidden="true"
                  />
                ) : null}
                <rect
                  className="v12-kpi-bar"
                  x={item.x}
                  y={item.y}
                  width={item.width}
                  height={item.height}
                  rx={4}
                  ry={4}
                  fill={isFinal ? `url(#${finalGradId})` : `url(#${gradId})`}
                  opacity={active ? 1 : 0.94}
                  style={active ? { filter: "brightness(1.14) saturate(1.18)" } : undefined}
                />
              </g>
            );
          })}

          <g>
            {layout.items.map((item) => (
              <rect
                key={`hit-${item.index}`}
                x={item.slotX}
                y={0}
                width={item.slotWidth}
                height={height}
                fill="transparent"
                pointerEvents="all"
                onPointerEnter={() => setHovered(item.index)}
                onPointerLeave={() => setHovered((prev) => (prev === item.index ? null : prev))}
                onPointerDown={() => setHovered(item.index)}
              />
            ))}
          </g>
        </svg>
      ) : null}

      {hoveredItem && layout ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-[var(--v12-border-subtle)] bg-[var(--v12-surface-card-strong)] px-2.5 py-1 text-[11px] font-semibold text-[var(--v12-text-primary)] shadow-[var(--v12-shadow-chip)] backdrop-blur-md"
          style={{ left: `${tooltipCenter}px`, top: `${Math.max(2, hoveredItem.y - 4)}px` }}
        >
          {hoveredItem.bar.label} · {formatNumberId(hoveredItem.bar.count)} pesanan
        </div>
      ) : null}
    </div>
  );
}


function ConversionArc({ percent, revealVersion }: { percent: number; revealVersion: number }) {
  const uid = sanitizeSvgId(useId());
  const gradId = `v12-kpi-arc-grad-${uid}`;
  const arcRef = useRef<SVGCircleElement>(null);

  const clamped = clampNumber(Number.isFinite(percent) ? percent : 0, 0, 100);
  const radius = 21;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference * (1 - clamped / 100);

  useLayoutEffect(() => {
    const arc = arcRef.current;
    if (!arc) return;
    if (prefersReducedMotion()) {
      gsap.set(arc, { strokeDashoffset: targetOffset, overwrite: true });
      return;
    }
    const tween = gsap.fromTo(
      arc,
      { strokeDashoffset: circumference },
      {
        strokeDashoffset: targetOffset,
        duration: 1.0,
        delay: V12_REVEAL_DELAY,
        ease: V12_EASE_FALL,
        overwrite: true,
      },
    );
    return () => {
      tween.kill();
    };
  }, [revealVersion, targetOffset, circumference]);

  return (
    <div className="flex h-full w-full items-center justify-center">
      <svg
        width="54"
        height="54"
        viewBox="0 0 54 54"
        className="h-[54px] w-[54px] overflow-visible"
        role="img"
        aria-label={`Busur konversi terisi ${Math.round(clamped)}%`}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--v12-accent-tertiary)" />
            <stop offset="100%" stopColor="var(--v12-accent-secondary)" />
          </linearGradient>
        </defs>
        <circle cx="27" cy="27" r={radius} fill="none" stroke="var(--v12-surface-track)" strokeWidth="6" />
        <circle
          ref={arcRef}
          cx="27"
          cy="27"
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference}
          transform="rotate(-90 27 27)"
          style={{ filter: "drop-shadow(0 0 5px var(--v12-accent-tertiary-glow))" }}
        />
      </svg>
    </div>
  );
}


function AvgOrderSparkline({ values, revealVersion }: { values: number[]; revealVersion: number }) {
  const uid = sanitizeSvgId(useId());
  const fillId = `v12-kpi-avg-fill-${uid}`;
  const { ref, width, height } = useMeasuredChart<HTMLDivElement>();
  const lineRef = useRef<SVGPathElement>(null);
  const fillRef = useRef<SVGPathElement>(null);
  const endpointRef = useRef<SVGGElement>(null);

  const ready = width > 0 && height > 0 && values.length >= 2;
  const valuesKey = useMemo(() => values.join("|"), [values]);

  const chart = useMemo(() => {
    if (width <= 0 || height <= 0 || values.length < 2) return null;
    const coords = mapSeriesToPoints(values, width, height, { top: 6, right: 8, bottom: 4, left: 2 });
    const last = coords[coords.length - 1];
    if (coords.length < 2 || !last) return null;
    const line = buildSmoothLine(coords);
    const area = buildAreaLine(line, coords, height - 1);
    return { line, area, last };
  }, [width, height, values]);

  useLayoutEffect(() => {
    const line = lineRef.current;
    const fill = fillRef.current;
    const dot = endpointRef.current;
    if (!ready || !line) return;

    const applyFinal = (): void => {
      gsap.set(line, { clearProps: "strokeDasharray,strokeDashoffset" });
      if (fill) gsap.set(fill, { opacity: 1, clearProps: "opacity" });
      if (dot) gsap.set(dot, { scale: 1, opacity: 1, clearProps: "transform,opacity" });
    };

    if (prefersReducedMotion()) {
      applyFinal();
      return;
    }

    const length = typeof line.getTotalLength === "function" ? line.getTotalLength() : 0;
    if (!(length > 0)) {
      applyFinal();
      return;
    }

    gsap.set(line, { strokeDasharray: length, strokeDashoffset: length });
    if (fill) gsap.set(fill, { opacity: 0 });
    if (dot) gsap.set(dot, { scale: 0, opacity: 0, transformOrigin: "50% 50%" });

    const timeline = gsap.timeline({ delay: V12_REVEAL_DELAY });
    timeline.to(line, { strokeDashoffset: 0, duration: 0.95, ease: V12_EASE_FALL, clearProps: "strokeDasharray,strokeDashoffset" }, 0);
    if (fill) timeline.to(fill, { opacity: 1, duration: 0.8, ease: "power2.out", clearProps: "opacity" }, 0.08);
    if (dot) timeline.to(dot, { scale: 1, opacity: 1, duration: 0.5, ease: V12_EASE_SPRING, clearProps: "transform,opacity" }, 0.92);

    return () => {
      timeline.kill();
      gsap.set(line, { clearProps: "strokeDasharray,strokeDashoffset" });
      if (fill) gsap.set(fill, { clearProps: "opacity" });
      if (dot) gsap.set(dot, { clearProps: "transform,opacity" });
    };
  }, [ready, revealVersion, valuesKey]);

  return (
    <div ref={ref} className="h-full w-full">
      {chart ? (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block h-full w-full overflow-visible"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id={fillId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--v12-accent-primary)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--v12-accent-primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path ref={fillRef} d={chart.area} fill={`url(#${fillId})`} />
          <path
            ref={lineRef}
            d={chart.line}
            fill="none"
            stroke="var(--v12-accent-primary)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g ref={endpointRef}>
            <circle
              className="v12-chart-dot-pulse"
              cx={chart.last.x}
              cy={chart.last.y}
              r="7"
              fill="var(--v12-accent-primary)"
              opacity="0.3"
            />
            <circle
              cx={chart.last.x}
              cy={chart.last.y}
              r="3.6"
              fill="var(--v12-accent-primary)"
              stroke="var(--v12-surface-card-strong)"
              strokeWidth="1.8"
              style={{ filter: "drop-shadow(0 0 4px var(--v12-accent-primary-glow))" }}
            />
          </g>
        </svg>
      ) : null}
    </div>
  );
}


/** Empat kartu KPI (Pelanggan Aktif, Total Pesanan, Rasio Konversi, Rata-Rata Order). */
export function KpiMiniCards({ data, revealVersion, searchStates }: KpiMiniCardsProps) {
  const navigate = useNavigate();

  const customersEmpty = data.customers.series.length < 2 && data.customers.value <= 0;
  const ordersEmpty = data.orders.bars.length === 0 && data.orders.value <= 0;
  const conversionEmpty = data.conversion.value <= 0 && data.conversion.arcPercent <= 0;
  const avgOrderEmpty = data.avgOrder.series.length < 2 && data.avgOrder.value <= 0;
  const anyEmpty = customersEmpty || ordersEmpty || conversionEmpty || avgOrderEmpty;

  const goTransactions = (): void => {
    navigate("/app/transactions");
  };
  const goNewIncome = (): void => {
    navigate("/app/transactions?action=new&type=income");
  };
  const goTracking = (): void => {
    navigate("/app/tracking");
  };

  return (
    <>
      <div className="v12-stage-3d grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Pelanggan Aktif"
          dotClassName={DOT_PRIMARY}
          badge={formatSignedPercent(data.customers.delta)}
          badgeTone={data.customers.delta < 0 ? "warning" : "positive"}
          searchState={searchStates.customers}
          value={<SlotOdometer value={data.customers.value} replayKey={revealVersion} delay={V12_REVEAL_DELAY} duration={1.2} />}
          visual={<CustomersAreaChart values={data.customers.series} revealVersion={revealVersion} />}
          empty={
            customersEmpty
              ? {
                  icon: Users,
                  title: "Belum ada pelanggan aktif",
                  description: "Pelanggan aktif terhitung setelah ada transaksi atau pesanan warga.",
                  action: { label: "Lihat transaksi", onClick: goTransactions },
                }
              : undefined
          }
        />

        <KpiCard
          label="Total Pesanan"
          dotClassName={DOT_SECONDARY}
          badge={formatSignedPercent(data.orders.delta)}
          badgeTone={data.orders.delta < 0 ? "warning" : "positive"}
          searchState={searchStates.orders}
          value={<SlotOdometer value={data.orders.value} replayKey={revealVersion} delay={V12_REVEAL_DELAY} duration={1.2} />}
          visual={<OrdersBarChart bars={data.orders.bars} revealVersion={revealVersion} />}
          empty={
            ordersEmpty
              ? {
                  icon: PackageSearch,
                  title: "Belum ada pesanan",
                  description: "Grafik delapan pekan muncul setelah pesanan warga tercatat.",
                  action: { label: "Lacak pengantaran", onClick: goTracking },
                }
              : undefined
          }
        />

        <KpiCard
          label="Rasio Konversi"
          dotClassName={DOT_TERTIARY}
          badge={formatSignedPercent(data.conversion.delta)}
          badgeTone={data.conversion.delta < 0 ? "warning" : "positive"}
          searchState={searchStates.conversion}
          value={
            <SlotOdometer
              value={data.conversion.value}
              decimals={1}
              suffix="%"
              replayKey={revealVersion}
              delay={V12_REVEAL_DELAY}
              duration={1.2}
              affixClassName="!text-[var(--v12-text-primary)]"
            />
          }
          visual={<ConversionArc percent={data.conversion.arcPercent} revealVersion={revealVersion} />}
          empty={
            conversionEmpty
              ? {
                  icon: Percent,
                  title: "Konversi belum terukur",
                  description: "Rasio konversi dihitung setelah ada transaksi dan pesanan selesai.",
                  action: { label: "Catat transaksi", onClick: goNewIncome },
                }
              : undefined
          }
        />

        <KpiCard
          label="Rata-Rata Order"
          dotClassName={DOT_PRIMARY}
          badge={formatSignedPercent(data.avgOrder.delta)}
          badgeTone={data.avgOrder.delta < 0 ? "warning" : "positive"}
          searchState={searchStates.avgOrder}
          value={
            <>
              <span className="mr-1 text-[15px] font-semibold text-[var(--v12-text-muted)]">Rp</span>
              <SlotOdometer value={data.avgOrder.value} replayKey={revealVersion} delay={V12_REVEAL_DELAY} duration={1.2} />
            </>
          }
          visual={<AvgOrderSparkline values={data.avgOrder.series} revealVersion={revealVersion} />}
          empty={
            avgOrderEmpty
              ? {
                  icon: ReceiptText,
                  title: "Belum ada nilai order",
                  description: "Nilai rata-rata order muncul setelah transaksi pertama tercatat.",
                  action: { label: "Catat pemasukan", onClick: goNewIncome },
                }
              : undefined
          }
        />
      </div>

      {anyEmpty ? (
        <V12EmptyCompact
          layout="row"
          icon={Activity}
          title="Sebagian indikator masih kosong"
          description="Kartu bertanda kosong akan terisi otomatis begitu transaksi, pesanan, atau pelanggan pertama tercatat di data live."
          action={{ label: "Catat transaksi pertama", onClick: goNewIncome, solid: true }}
        />
      ) : null}
    </>
  );
}

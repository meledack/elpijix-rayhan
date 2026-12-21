import gsap from "gsap";
import { TrendingUp } from "lucide-react";
import {
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useNavigate } from "react-router-dom";
import { SlotOdometer } from "../../../components/v12/V12Counters";
import { prefersReducedMotion } from "../../../hooks/useV12Transition";
import { cn } from "../../../lib/format";
import { formatNumberId, formatRupiah, formatSignedPercent, type NovaOverviewData } from "../../v12Data";
import { V12EmptyCompact } from "../EmptyCompact";
import {
  buildAreaLine,
  buildSmoothLine,
  clampNumber,
  sanitizeSvgId,
  useMeasuredChart,
  V12_EASE_FALL,
  V12_EASE_SPRING,
  V12_REVEAL_DELAY,
} from "./chartUtils";
import { searchStateClass, type OverviewSearchState } from "./types";

const PAD = { top: 16, right: 12, bottom: 8, left: 8 } as const;
const TIP_MARGIN = 6;
const TIP_GAP = 14;
const DEFAULT_TIP_SIZE = { width: 164, height: 76 } as const;

export interface MonthlyRevenueCardProps {
  revenue: NovaOverviewData["revenue"];
  revealVersion: number;
  searchState: OverviewSearchState;
  className?: string;
}

interface RevenueGeometry {
  coords: Array<{ x: number; y: number }>;
  line: string;
  area: string;
  baselineY: number;
  gridYs: number[];
}

/**
 * Hero 1 — Pendapatan Bulanan.
 * Spline area 12 minggu (Catmull-Rom → cubic Bezier), 4 gridline dashed, gradient stroke
 * secondary→primary→tertiary, glow filter, draw pathLength 1.15s + fade fill, endpoint dot
 * dengan halo pulse spring, serta hover/drag snap ke titik terdekat + tooltip kaca auto-flip.
 */
export function MonthlyRevenueCard({ revenue, revealVersion, searchState, className }: MonthlyRevenueCardProps) {
  const navigate = useNavigate();
  const points = revenue.points;
  const uid = sanitizeSvgId(useId());
  const strokeId = `v12-rev-stroke-${uid}`;
  const fillId = `v12-rev-fill-${uid}`;
  const glowId = `v12-rev-glow-${uid}`;

  const { ref: chartRef, width, height } = useMeasuredChart<HTMLDivElement>();
  const lineRef = useRef<SVGPathElement>(null);
  const glowRef = useRef<SVGPathElement>(null);
  const fillRef = useRef<SVGPathElement>(null);
  const endpointRef = useRef<SVGGElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [tipSize, setTipSize] = useState<{ width: number; height: number }>({ ...DEFAULT_TIP_SIZE });
  const draggingRef = useRef(false);

  const ready = width > 0 && height > 0 && points.length >= 2;

  const geometry = useMemo<RevenueGeometry | null>(() => {
    if (width <= 0 || height <= 0 || points.length < 2) return null;
    const innerW = Math.max(1, width - PAD.left - PAD.right);
    const innerH = Math.max(1, height - PAD.top - PAD.bottom);
    const count = points.length;
    const coords = points.map((point, index) => {
      const level = clampNumber(Number.isFinite(point.level) ? point.level : 50, 0, 100) / 100;
      return {
        x: PAD.left + (index / (count - 1)) * innerW,
        y: PAD.top + (1 - level) * innerH,
      };
    });
    const line = buildSmoothLine(coords);
    const baselineY = height - PAD.bottom;
    const area = buildAreaLine(line, coords, baselineY);
    const gridYs = [0, 1, 2, 3].map((index) => PAD.top + (innerH * index) / 3);
    return { coords, line, area, baselineY, gridYs };
  }, [width, height, points]);

  const pointsKey = useMemo(
    () => points.map((point) => `${point.label}:${point.value}:${point.level}:${point.cylinders}`).join("|"),
    [points],
  );

  useLayoutEffect(() => {
    const line = lineRef.current;
    const glow = glowRef.current;
    const fill = fillRef.current;
    const dot = endpointRef.current;
    if (!ready || !line) return;

    setActiveIndex(null);

    const strokes: SVGPathElement[] = [line];
    if (glow) strokes.push(glow);
    const reduce = prefersReducedMotion();

    const applyFinal = (): void => {
      gsap.set(strokes, { clearProps: "strokeDasharray,strokeDashoffset" });
      if (fill) gsap.set(fill, { opacity: 1, clearProps: "opacity" });
      if (dot) gsap.set(dot, { scale: 1, opacity: 1, clearProps: "transform,opacity" });
    };

    if (reduce) {
      applyFinal();
      return;
    }

    const length = typeof line.getTotalLength === "function" ? line.getTotalLength() : 0;
    if (!(length > 0)) {
      applyFinal();
      return;
    }

    gsap.set(strokes, { strokeDasharray: length, strokeDashoffset: length });
    if (fill) gsap.set(fill, { opacity: 0 });
    if (dot) gsap.set(dot, { scale: 0, opacity: 0, transformOrigin: "50% 50%" });

    const timeline = gsap.timeline({ delay: V12_REVEAL_DELAY });
    timeline.to(strokes, { strokeDashoffset: 0, duration: 1.15, ease: V12_EASE_FALL, clearProps: "strokeDasharray,strokeDashoffset" }, 0);
    if (fill) timeline.to(fill, { opacity: 1, duration: 0.9, ease: "power2.out", clearProps: "opacity" }, 0.12);
    if (dot) timeline.to(dot, { scale: 1, opacity: 1, duration: 0.55, ease: V12_EASE_SPRING, clearProps: "transform,opacity" }, 1.1);

    return () => {
      timeline.kill();
      gsap.set(strokes, { clearProps: "strokeDasharray,strokeDashoffset" });
      if (fill) gsap.set(fill, { clearProps: "opacity" });
      if (dot) gsap.set(dot, { clearProps: "transform,opacity" });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, revealVersion, pointsKey]);

  const updateFromClientX = useCallback(
    (clientX: number): void => {
      const el = chartRef.current;
      if (!el || !geometry) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const x = clampNumber(clientX - rect.left, 0, rect.width);
      let nearest = 0;
      let best = Number.POSITIVE_INFINITY;
      for (let index = 0; index < geometry.coords.length; index += 1) {
        const point = geometry.coords[index];
        if (!point) continue;
        const distance = Math.abs(point.x - x);
        if (distance < best) {
          best = distance;
          nearest = index;
        }
      }
      setActiveIndex(nearest);
    },
    [chartRef, geometry],
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!geometry) return;
    draggingRef.current = true;
    if (typeof event.currentTarget.setPointerCapture === "function") {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
      }
    }
    updateFromClientX(event.clientX);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!geometry) return;
    if (event.pointerType === "mouse" || draggingRef.current) updateFromClientX(event.clientX);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>): void => {
    draggingRef.current = false;
    if (typeof event.currentTarget.hasPointerCapture === "function" && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handlePointerLeave = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (draggingRef.current) return;
    if (event.pointerType === "touch") return;
    setActiveIndex(null);
  };

  const handlePointerCancel = (): void => {
    draggingRef.current = false;
    setActiveIndex(null);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const count = points.length;
    if (count === 0) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((prev) => {
        if (prev === null) return event.key === "ArrowRight" ? 0 : count - 1;
        const delta = event.key === "ArrowRight" ? 1 : -1;
        return (prev + delta + count) % count;
      });
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(count - 1);
    } else if (event.key === "Escape") {
      setActiveIndex(null);
    }
  };

  const activePoint = activeIndex !== null ? points[activeIndex] ?? null : null;
  const activeCoord = activeIndex !== null && geometry ? geometry.coords[activeIndex] ?? null : null;
  const lastCoord = geometry ? geometry.coords[geometry.coords.length - 1] ?? null : null;
  const showTip = Boolean(activePoint && activeCoord && geometry);

  useLayoutEffect(() => {
    if (!showTip) return;
    const el = tipRef.current;
    if (!el) return;
    const nextWidth = el.offsetWidth;
    const nextHeight = el.offsetHeight;
    if (nextWidth <= 0 || nextHeight <= 0) return;
    setTipSize((prev) =>
      Math.abs(prev.width - nextWidth) < 0.5 && Math.abs(prev.height - nextHeight) < 0.5
        ? prev
        : { width: nextWidth, height: nextHeight },
    );
  }, [showTip, activeIndex, activePoint?.value, activePoint?.label, activePoint?.cylinders]);

  const tipPosition = useMemo(() => {
    if (!showTip || !activeCoord || !geometry) return null;
    const tipWidth = tipSize.width;
    const tipHeight = tipSize.height;
    const maxLeft = Math.max(TIP_MARGIN, width - tipWidth - TIP_MARGIN);
    const left = clampNumber(activeCoord.x - tipWidth / 2, TIP_MARGIN, maxLeft);
    const aboveTop = activeCoord.y - tipHeight - TIP_GAP;
    const belowTop = activeCoord.y + TIP_GAP;
    let top = aboveTop;
    let placement: "above" | "below" = "above";
    if (aboveTop < TIP_MARGIN) {
      top = belowTop;
      placement = "below";
    }
    if (top + tipHeight > height - TIP_MARGIN) {
      top = Math.max(TIP_MARGIN, height - tipHeight - TIP_MARGIN);
      if (placement === "below" && top < belowTop) placement = "above";
    }
    return { left, top, placement };
  }, [showTip, activeCoord, geometry, tipSize, width, height]);

  if (points.length === 0) {
    return (
      <article
        className={cn(
          "v12-glass-card v12-carte v12-card-3d p-5 sm:p-6 flex flex-col gap-3 relative overflow-hidden v12-card-compact",
          searchStateClass(searchState),
          className,
        )}
        aria-label="Kartu Pendapatan Bulanan"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-[var(--v12-accent-primary)] shadow-[0_0_8px_var(--v12-accent-primary-glow)]"
              aria-hidden="true"
            />
            <h2 className="text-[13px] font-medium text-[var(--v12-text-muted)]">Pendapatan Bulanan</h2>
          </div>
          <span className="v12-chip shrink-0">Belum ada data</span>
        </div>
        <V12EmptyCompact
          icon={TrendingUp}
          title="Belum ada pendapatan tercatat"
          description="Grafik tren 12 minggu muncul setelah pemasukan pertama dicatat lewat kasir atau transaksi agen."
          action={{
            label: "Catat pemasukan",
            onClick: () => navigate("/app/transactions?action=new&type=income"),
          }}
        />
      </article>
    );
  }

  const trendPillClass = cn(
    "shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold v12-tabular",
    revenue.delta < 0
      ? "border-[var(--v12-border-subtle)] bg-[var(--v12-accent-warning-soft)] text-[var(--v12-accent-warning)]"
      : "border-[var(--v12-border-strong)] bg-[var(--v12-accent-primary-soft)] text-[var(--v12-accent-positive)]",
  );

  return (
    <article
      className={cn(
        "v12-glass-card v12-carte v12-card-3d p-6 flex flex-col justify-between relative overflow-hidden",
        searchStateClass(searchState),
        className,
      )}
      aria-label="Kartu Pendapatan Bulanan"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-[var(--v12-accent-primary)] shadow-[0_0_8px_var(--v12-accent-primary-glow)]"
            aria-hidden="true"
          />
          <h2 className="text-[13px] font-medium text-[var(--v12-text-muted)]">Pendapatan Bulanan</h2>
        </div>
        <span className={trendPillClass}>{formatSignedPercent(revenue.delta)}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-baseline gap-y-1">
        <SlotOdometer
          value={revenue.total}
          replayKey={revealVersion}
          delay={V12_REVEAL_DELAY}
          duration={1.45}
          className="text-[36px] sm:text-[44px] font-extrabold tracking-tight text-[var(--v12-text-primary)] leading-[1.18]"
          ariaLabel={`Rp ${formatNumberId(revenue.total)}`}
        />
        <span className="ml-2 text-[15px] sm:text-[17px] font-semibold text-[var(--v12-text-muted)]">Rp</span>
      </div>

      <div
        ref={chartRef}
        className="relative mt-2 min-h-[155px] w-full flex-1 touch-pan-y select-none"
        role="group"
        tabIndex={0}
        aria-label={`Grafik spline pendapatan bulanan 12 minggu, total ${formatRupiah(revenue.total)}. Tekan panah kiri atau kanan untuk menjelajah titik mingguan.`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerLeave}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          if (!draggingRef.current) setActiveIndex(null);
        }}
      >
        {geometry && lastCoord ? (
          <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            className="pointer-events-none block h-full w-full overflow-visible"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id={strokeId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="var(--v12-accent-secondary)" />
                <stop offset="52%" stopColor="var(--v12-accent-primary)" />
                <stop offset="100%" stopColor="var(--v12-accent-tertiary)" />
              </linearGradient>
              <linearGradient id={fillId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="var(--v12-accent-primary)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--v12-accent-primary)" stopOpacity="0" />
              </linearGradient>
              <filter id={glowId} x="-20%" y="-40%" width="140%" height="180%">
                <feGaussianBlur stdDeviation="5" />
              </filter>
            </defs>

            {geometry.gridYs.map((y, index) => (
              <line
                key={`grid-${index}`}
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y}
                y2={y}
                stroke="var(--v12-border-subtle)"
                strokeDasharray="4 6"
                strokeWidth="1"
              />
            ))}

            <path ref={fillRef} d={geometry.area} fill={`url(#${fillId})`} />
            <path
              ref={glowRef}
              d={geometry.line}
              fill="none"
              stroke={`url(#${strokeId})`}
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.4"
              filter={`url(#${glowId})`}
            />
            <path
              ref={lineRef}
              d={geometry.line}
              fill="none"
              stroke={`url(#${strokeId})`}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            <g ref={endpointRef}>
              <circle
                className="v12-chart-dot-pulse"
                cx={lastCoord.x}
                cy={lastCoord.y}
                r="9"
                fill="var(--v12-accent-primary)"
                opacity="0.3"
              />
              <circle
                cx={lastCoord.x}
                cy={lastCoord.y}
                r="5"
                fill="var(--v12-accent-primary)"
                stroke="var(--v12-surface-card-strong)"
                strokeWidth="2.4"
              />
            </g>

            {activeCoord ? (
              <g>
                <line
                  x1={activeCoord.x}
                  x2={activeCoord.x}
                  y1={PAD.top}
                  y2={geometry.baselineY}
                  stroke="var(--v12-border-strong)"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
                <circle cx={activeCoord.x} cy={activeCoord.y} r="11" fill="var(--v12-accent-primary)" opacity="0.16" />
                <circle
                  cx={activeCoord.x}
                  cy={activeCoord.y}
                  r="6.5"
                  fill="var(--v12-accent-primary)"
                  stroke="var(--v12-surface-card-strong)"
                  strokeWidth="2.5"
                />
              </g>
            ) : null}
          </svg>
        ) : null}

        {width > 0 && height > 0 && points.length < 2 ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <p className="rounded-full border border-dashed border-[var(--v12-border-subtle)] px-3 py-1.5 text-[11px] font-medium text-[var(--v12-text-muted)]">
              {points.length === 0 ? "Belum ada data pendapatan bulanan" : "Tren bulanan muncul setelah minimal 2 bulan pemasukan"}
            </p>
          </div>
        ) : null}

        {showTip && activePoint && tipPosition ? (
          <div
            ref={tipRef}
            role="status"
            aria-live="polite"
            data-placement={tipPosition.placement}
            className="pointer-events-none absolute z-20 min-w-[152px] whitespace-nowrap rounded-xl border border-[var(--v12-border-subtle)] bg-[var(--v12-surface-card-strong)] px-3 py-2 shadow-[var(--v12-shadow-popover)] backdrop-blur-md"
            style={{ left: `${tipPosition.left}px`, top: `${tipPosition.top}px` }}
          >
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--v12-text-muted)]">
              <span
                className="h-1.5 w-1.5 rounded-full bg-[var(--v12-accent-primary)] shadow-[0_0_6px_var(--v12-accent-primary-glow)]"
                aria-hidden="true"
              />
              {activePoint.label}
            </div>
            <div className="mt-1 text-[13px] font-extrabold leading-tight text-[var(--v12-text-primary)] v12-tabular">
              {formatRupiah(activePoint.value)}
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-[var(--v12-text-secondary)] v12-tabular">
              {formatNumberId(activePoint.cylinders)} tabung
            </div>
          </div>
        ) : null}
      </div>
    </article>
  );
}

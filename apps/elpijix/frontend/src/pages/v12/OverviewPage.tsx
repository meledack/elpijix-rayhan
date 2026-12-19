import gsap from "gsap";
import { ArrowDownRight, ArrowUpRight, MousePointerClick, ReceiptText, ShoppingBag, Target, Users } from "lucide-react";
import { useEffect, useId, useMemo, useRef } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { SlotOdometer, SmoothCounter } from "../../components/v12/V12Counters";
import { useV12Dashboard } from "../../hooks/useV12Dashboard";
import { prefersReducedMotion } from "../../hooks/useV12Transition";
import { cn } from "../../lib/format";
import { buildV12Overview, formatNumberId, formatRupiah, formatSignedPercent, type V12OverviewData } from "../../lib/v12Data";
import type { V12PageProps } from "./pageProps";

/* -------------------------------------------------------------------------- */
/* Sparkline & mini visuals                                                    */
/* -------------------------------------------------------------------------- */

interface SparkPath {
  line: string;
  area: string;
  lastX: number;
  lastY: number;
}

function buildSmoothPath(values: number[], width: number, height: number, padding: number): SparkPath {
  const safe = values.length >= 2 ? values : [0, 0];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const points = safe.map((value, index) => ({
    x: padding + (index / Math.max(1, safe.length - 1)) * (width - padding * 2),
    y: padding + (1 - (value - min) / span) * (height - padding * 2),
  }));
  const first = points[0] ?? { x: padding, y: height - padding };
  const last = points[points.length - 1] ?? first;
  let line = `M ${first.x.toFixed(2)} ${first.y.toFixed(2)}`;
  for (let index = 1; index < points.length; index += 1) {
    const prev = points[index - 1] ?? first;
    const cur = points[index] ?? prev;
    const midX = (prev.x + cur.x) / 2;
    line += ` C ${midX.toFixed(2)} ${prev.y.toFixed(2)}, ${midX.toFixed(2)} ${cur.y.toFixed(2)}, ${cur.x.toFixed(2)} ${cur.y.toFixed(2)}`;
  }
  const area = `${line} L ${last.x.toFixed(2)} ${height} L ${first.x.toFixed(2)} ${height} Z`;
  return { line, area, lastX: last.x, lastY: last.y };
}

function Sparkline({ values, tone, revealVersion }: { values: number[]; tone: "primary" | "secondary"; revealVersion: number }) {
  const gradientId = `v12-spark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const width = 180;
  const height = 48;
  const padding = 5;
  const spark = useMemo(() => buildSmoothPath(values, width, height, padding), [values]);
  const lineRef = useRef<SVGPathElement>(null);
  const fillRef = useRef<SVGPathElement>(null);
  const color = tone === "secondary" ? "var(--v12-accent-secondary)" : "var(--v12-accent-primary)";

  useEffect(() => {
    const line = lineRef.current;
    const fill = fillRef.current;
    if (!line || !fill) return;
    if (prefersReducedMotion()) {
      gsap.set([line, fill], { clearProps: "opacity,strokeDasharray,strokeDashoffset" });
      return;
    }
    const length = typeof line.getTotalLength === "function" ? line.getTotalLength() : 0;
    const tl = gsap.timeline();
    gsap.set(fill, { opacity: 0 });
    tl.to(fill, { opacity: 1, duration: 0.7, ease: "power2.out", clearProps: "opacity" }, 0.1);
    if (length > 0) {
      gsap.set(line, { strokeDasharray: length, strokeDashoffset: length });
      tl.to(line, { strokeDashoffset: 0, duration: 1.15, ease: "power2.out", clearProps: "strokeDasharray,strokeDashoffset" }, 0.15);
    }
    return () => {
      tl.kill();
      gsap.set([line, fill], { clearProps: "opacity,strokeDasharray,strokeDashoffset" });
    };
  }, [revealVersion, spark.line]);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-12 w-full overflow-visible" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path ref={fillRef} d={spark.area} fill={`url(#${gradientId})`} />
      <path ref={lineRef} d={spark.line} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={spark.lastX} cy={spark.lastY} r="3.4" fill={color} stroke="var(--v12-surface-card-strong)" strokeWidth="2" />
    </svg>
  );
}

function MicroBars({ values, revealVersion }: { values: number[]; revealVersion: number }) {
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    const bars = barRefs.current.filter((bar): bar is HTMLSpanElement => Boolean(bar));
    if (!bars.length) return;
    if (prefersReducedMotion()) {
      gsap.set(bars, { clearProps: "transform,opacity" });
      return;
    }
    const tween = gsap.fromTo(
      bars,
      { scaleY: 0.12, opacity: 0.35 },
      { scaleY: 1, opacity: 1, duration: 0.7, ease: "back.out(1.8)", stagger: 0.035, delay: 0.15, clearProps: "transform,opacity" },
    );
    return () => {
      tween.kill();
      gsap.set(bars, { clearProps: "transform,opacity" });
    };
  }, [revealVersion, values]);

  return (
    <div className="flex h-12 items-end gap-[5px]" aria-hidden="true">
      {values.map((value, index) => {
        const isFinal = index === values.length - 1;
        return (
          <span
            key={index}
            ref={(node) => {
              barRefs.current[index] = node;
            }}
            className="block min-w-0 flex-1 rounded-full"
            style={{
              height: `${Math.max(10, Math.min(100, value))}%`,
              background: isFinal ? "var(--v12-cta-grad)" : "linear-gradient(180deg, var(--v12-accent-secondary) 0%, var(--v12-accent-secondary-soft) 100%)",
              transformOrigin: "bottom",
            }}
          />
        );
      })}
    </div>
  );
}

function MiniArcGauge({ percent, revealVersion }: { percent: number; revealVersion: number }) {
  const gradientId = `v12-arc-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const pathRef = useRef<SVGPathElement>(null);
  const dotRef = useRef<SVGCircleElement>(null);
  const fraction = Math.min(1, Math.max(0, percent / 10));
  const centerX = 60;
  const centerY = 48;
  const radius = 38;

  useEffect(() => {
    const path = pathRef.current;
    const dot = dotRef.current;
    if (!path || !dot) return;
    const apply = (value: number): void => {
      const clamped = Math.min(1, Math.max(0, value));
      path.style.strokeDashoffset = `${100 - clamped * 100}`;
      const angle = Math.PI * (1 + clamped);
      dot.setAttribute("cx", (centerX + radius * Math.cos(angle)).toFixed(2));
      dot.setAttribute("cy", (centerY + radius * Math.sin(angle)).toFixed(2));
    };
    if (prefersReducedMotion()) {
      apply(fraction);
      return;
    }
    apply(0);
    const proxy = { f: 0 };
    const tween = gsap.to(proxy, {
      f: fraction,
      duration: 1.3,
      delay: 0.2,
      ease: "power3.out",
      onUpdate: () => apply(proxy.f),
    });
    return () => {
      tween.kill();
    };
  }, [fraction, revealVersion]);

  return (
    <svg viewBox="0 0 120 56" className="h-12 w-full max-w-[156px]" role="img" aria-label={`Rasio konversi ${formatNumberId(percent, 1)}%`}>
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--v12-cta-start)" />
          <stop offset="100%" stopColor="var(--v12-cta-end)" />
        </linearGradient>
      </defs>
      <path d="M 22 48 A 38 38 0 0 1 98 48" fill="none" stroke="var(--v12-surface-track)" strokeWidth="9" strokeLinecap="round" />
      <path
        ref={pathRef}
        d="M 22 48 A 38 38 0 0 1 98 48"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="9"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={100}
        strokeDashoffset={100}
      />
      <circle ref={dotRef} cx="22" cy="48" r="4.6" fill="var(--v12-accent-primary)" stroke="var(--v12-surface-card-strong)" strokeWidth="2.5" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Revenue AreaChart (Recharts) + GSAP path draw                               */
/* -------------------------------------------------------------------------- */

interface RevenueDatum {
  label: string;
  fullLabel: string;
  value: number;
}

function RevenueTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload?: RevenueDatum }> }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  return (
    <div className="v12-chart-tip">
      <p className="v12-chart-tip-label">{point.fullLabel}</p>
      <p className="v12-chart-tip-value">{formatRupiah(point.value)}</p>
    </div>
  );
}

function RevenueChart({ data, revealVersion }: { data: RevenueDatum[]; revealVersion: number }) {
  const gradientId = `v12-revenue-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = wrapRef.current;
    if (!root || prefersReducedMotion()) return;
    let cancelled = false;
    let timeline: gsap.core.Timeline | null = null;
    let rafId = 0;
    let attempts = 0;

    const cleanupProps = (): void => {
      const curve = root.querySelector<SVGPathElement>(".recharts-area-curve");
      const area = root.querySelector<SVGPathElement>(".recharts-area-area");
      const dots = root.querySelectorAll<SVGGElement>(".recharts-area-dots .recharts-layer");
      if (curve) gsap.set(curve, { clearProps: "strokeDasharray,strokeDashoffset" });
      if (area) gsap.set(area, { clearProps: "opacity" });
      if (dots.length) gsap.set(dots, { clearProps: "opacity,transform" });
    };

    const start = (): void => {
      if (cancelled) return;
      const curve = root.querySelector<SVGPathElement>(".recharts-area-curve");
      const area = root.querySelector<SVGPathElement>(".recharts-area-area");
      const dots = root.querySelectorAll<SVGGElement>(".recharts-area-dots .recharts-layer, .recharts-area-dots .recharts-dot");
      const length = curve && typeof curve.getTotalLength === "function" ? curve.getTotalLength() : 0;
      if (!curve || length <= 0) {
        attempts += 1;
        if (attempts < 30) rafId = window.requestAnimationFrame(start);
        return;
      }
      timeline = gsap.timeline();
      gsap.set(curve, { strokeDasharray: length, strokeDashoffset: length });
      timeline.to(curve, { strokeDashoffset: 0, duration: 1.5, ease: "power2.inOut", clearProps: "strokeDasharray,strokeDashoffset" }, 0.3);
      if (area) {
        gsap.set(area, { opacity: 0 });
        timeline.to(area, { opacity: 1, duration: 0.9, ease: "power1.out", clearProps: "opacity" }, 0.45);
      }
      if (dots.length) {
        gsap.set(dots, { opacity: 0, scale: 0.4, transformOrigin: "center center" });
        timeline.to(dots, { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(2)", clearProps: "opacity,transform" }, 1.35);
      }
    };

    rafId = window.requestAnimationFrame(() => {
      rafId = window.requestAnimationFrame(start);
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      timeline?.kill();
      cleanupProps();
    };
  }, [revealVersion, data]);

  const lastIndex = data.length - 1;
  const renderDot = (props: { cx?: number; cy?: number; index?: number }): JSX.Element => {
    if (props.index !== lastIndex || typeof props.cx !== "number" || typeof props.cy !== "number") {
      return <g key={`empty-dot-${props.index ?? 0}`} />;
    }
    return (
      <g key="v12-endpoint-dot">
        <circle className="v12-chart-dot-pulse" cx={props.cx} cy={props.cy} r={10} fill="var(--v12-accent-secondary)" opacity={0.35} />
        <circle cx={props.cx} cy={props.cy} r={5.8} fill="var(--v12-accent-secondary)" stroke="var(--v12-surface-card-strong)" strokeWidth={3} />
      </g>
    );
  };

  return (
    <div ref={wrapRef} className="h-full w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 18, right: 22, left: 2, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--v12-accent-secondary)" stopOpacity={0.34} />
              <stop offset="68%" stopColor="var(--v12-accent-secondary)" stopOpacity={0.08} />
              <stop offset="100%" stopColor="var(--v12-accent-secondary)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--v12-border-subtle)" strokeDasharray="4 6" />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--v12-text-muted)", fontSize: 11, fontWeight: 700 }}
            tickMargin={10}
            interval="preserveStartEnd"
            minTickGap={16}
          />
          <YAxis hide domain={["dataMin - 600000", "dataMax + 600000"]} />
          <Tooltip
            content={<RevenueTooltip />}
            cursor={{ stroke: "var(--v12-accent-secondary)", strokeOpacity: 0.35, strokeWidth: 1.5, strokeDasharray: "4 4" }}
            wrapperStyle={{ outline: "none", zIndex: 30 }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="var(--v12-accent-secondary)"
            strokeWidth={3}
            fill={`url(#${gradientId})`}
            fillOpacity={1}
            isAnimationActive={false}
            dot={renderDot}
            activeDot={{ r: 5.5, fill: "var(--v12-accent-secondary)", stroke: "var(--v12-surface-card-strong)", strokeWidth: 3 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Target Donut + 4 KPI Cards                                                   */
/* -------------------------------------------------------------------------- */

function TargetDonut({ percent, revealVersion }: { percent: number; revealVersion: number }) {
  const gradientId = `v12-donut-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const radius = 82;
  const circumference = 2 * Math.PI * radius;
  const clampedTarget = Math.min(100, Math.max(0, percent));

  return (
    <SmoothCounter value={clampedTarget} replayKey={revealVersion} duration={1.5} delay={0.25}>
      {(animated) => {
        const clamped = Math.min(100, Math.max(0, animated));
        const offset = circumference * (1 - clamped / 100);
        return (
          <div className="v12-donut-wrap">
            <svg viewBox="0 0 220 220" className="h-[196px] w-[196px] sm:h-[216px] sm:w-[216px]" role="img" aria-label={`Capaian target bulanan ${clampedTarget}%`}>
              <defs>
                <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="var(--v12-cta-start)" />
                  <stop offset="100%" stopColor="var(--v12-cta-end)" />
                </linearGradient>
              </defs>
              <circle cx="110" cy="110" r={radius} fill="none" stroke="var(--v12-surface-track)" strokeWidth="22" />
              <circle
                cx="110"
                cy="110"
                r={radius}
                fill="none"
                stroke={`url(#${gradientId})`}
                strokeWidth="22"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
                transform="rotate(-90 110 110)"
                style={{ filter: "drop-shadow(0 8px 16px var(--v12-accent-primary-glow))" }}
              />
              <circle cx="110" cy="110" r="60" fill="var(--v12-surface-card-strong)" opacity="0.55" />
            </svg>
            <div className="v12-donut-center">
              <SlotOdometer
                value={clamped}
                suffix="%"
                animated={false}
                className="text-[38px] font-black leading-none tracking-[-0.04em] sm:text-[44px]"
              />
              <span className="v12-donut-caption mt-1.5">Capaian Target</span>
            </div>
          </div>
        );
      }}
    </SmoothCounter>
  );
}

interface KpiCardProps {
  label: string;
  icon: JSX.Element;
  delta: number;
  value: JSX.Element;
  visual: JSX.Element;
}

function KpiCard({ label, icon, delta, value, visual }: KpiCardProps) {
  return (
    <article className="v12-carte v12-card-3d v12-glass-card flex min-h-[168px] min-w-0 flex-col gap-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="v12-icon-tile">{icon}</span>
          <span className="v12-card-label !tracking-[0.07em]">{label}</span>
        </div>
        <span className={cn("v12-delta", delta < 0 && "is-down")}>
          {delta < 0 ? <ArrowDownRight className="h-3 w-3" aria-hidden="true" /> : <ArrowUpRight className="h-3 w-3" aria-hidden="true" />}
          {formatSignedPercent(delta)}
        </span>
      </div>
      <div className="min-w-0 text-[24px] font-black leading-none tracking-[-0.03em] sm:text-[26px]" style={{ color: "var(--v12-text-primary)" }}>
        {value}
      </div>
      <div className="mt-auto min-w-0">{visual}</div>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* PAGE                                                                         */
/* -------------------------------------------------------------------------- */

export function OverviewPage({ revealVersion }: V12PageProps) {
  const dashboard = useV12Dashboard();
  const overview: V12OverviewData = useMemo(() => buildV12Overview(dashboard.data), [dashboard.data]);

  return (
    <section className="space-y-5" aria-label="Halaman Ringkasan">
      {/* ROW 1 — Pendapatan Bulanan + Target Bulanan */}
      <div className="v12-stage-3d grid grid-cols-1 gap-5 lg:grid-cols-12">
        <article className="v12-carte v12-card-3d v12-glass-card min-w-0 p-5 sm:p-6 lg:col-span-8">
          <div className="v12-card-head">
            <div className="min-w-0">
              <p className="v12-card-label">Arus Kas · 12 Bulan</p>
              <h2 className="v12-card-title">Pendapatan Bulanan</h2>
            </div>
            <span className="v12-chip is-primary">{overview.live ? "Live API" : "Aurora LPG"}</span>
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-x-3 gap-y-2">
            <div className="min-w-0 text-[30px] font-black leading-none tracking-[-0.035em] sm:text-[38px] lg:text-[42px]" style={{ color: "var(--v12-text-primary)" }}>
              <SlotOdometer value={overview.monthlyIncome} prefix="Rp" replayKey={revealVersion} delay={0.12} />
            </div>
            <span className={cn("v12-delta mb-1", overview.incomeDelta < 0 && "is-down")}>
              {overview.incomeDelta < 0 ? <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" /> : <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />}
              {formatSignedPercent(overview.incomeDelta)}
            </span>
            <span className="v12-chip mb-1">vs bulan lalu</span>
          </div>
          <p className="mt-1.5 text-[11px] font-medium" style={{ color: "var(--v12-text-muted)" }}>
            Total pendapatan bulan berjalan dari penjualan LPG 3 kg, Bright Gas 5.5 kg, dan Elpiji 12 kg.
          </p>

          <div className="mt-4 h-[250px] w-full min-w-0 sm:h-[280px]">
            <RevenueChart data={overview.revenueSeries} revealVersion={revealVersion} />
          </div>
        </article>

        <article className="v12-carte v12-card-3d v12-glass-card flex min-w-0 flex-col p-5 sm:p-6 lg:col-span-4">
          <div className="v12-card-head">
            <div className="min-w-0">
              <p className="v12-card-label">Sasaran Omzet</p>
              <h2 className="v12-card-title">Target Bulanan</h2>
            </div>
            <span className="v12-icon-tile is-blue">
              <Target className="h-4 w-4" />
            </span>
          </div>

          <div className="flex flex-1 items-center justify-center py-3">
            <TargetDonut percent={overview.targetPercent} revealVersion={revealVersion} />
          </div>

          <div className="mt-auto rounded-2xl px-4 py-3 text-center" style={{ background: "var(--v12-accent-primary-soft)", border: "1px solid var(--v12-border-strong)" }}>
            <p className="text-xs font-extrabold" style={{ color: "var(--v12-text-primary)" }}>
              Target {formatRupiah(overview.targetAmount)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold" style={{ color: "var(--v12-text-muted)" }}>
              {overview.targetRemaining > 0 ? `Kurang ${formatRupiah(overview.targetRemaining)} untuk capai target` : "Target bulanan telah tercapai"}
            </p>
          </div>
        </article>
      </div>

      {/* ROW 2 — 4 KPI Cards */}
      <div className="v12-stage-3d grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Pelanggan Aktif"
          icon={<Users className="h-4 w-4" />}
          delta={overview.customers.delta}
          value={<SlotOdometer value={overview.customers.value} replayKey={revealVersion} delay={0.18} />}
          visual={<Sparkline values={overview.customers.spark} tone="primary" revealVersion={revealVersion} />}
        />
        <KpiCard
          label="Total Pesanan"
          icon={<ShoppingBag className="h-4 w-4" />}
          delta={overview.orders.delta}
          value={<SlotOdometer value={overview.orders.value} replayKey={revealVersion} delay={0.2} />}
          visual={<MicroBars values={overview.orders.bars} revealVersion={revealVersion} />}
        />
        <KpiCard
          label="Rasio Konversi"
          icon={<MousePointerClick className="h-4 w-4" />}
          delta={overview.conversion.delta}
          value={<SlotOdometer value={overview.conversion.value} decimals={1} suffix="%" replayKey={revealVersion} delay={0.22} />}
          visual={<MiniArcGauge percent={overview.conversion.value} revealVersion={revealVersion} />}
        />
        <KpiCard
          label="Rata-Rata Order"
          icon={<ReceiptText className="h-4 w-4" />}
          delta={overview.avgOrder.delta}
          value={<SlotOdometer value={overview.avgOrder.value} prefix="Rp" replayKey={revealVersion} delay={0.24} />}
          visual={<Sparkline values={overview.avgOrder.spark} tone="secondary" revealVersion={revealVersion} />}
        />
      </div>
    </section>
  );
}

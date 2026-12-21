import gsap from "gsap";
import { Target } from "lucide-react";
import { useId, useLayoutEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { SmoothCounter } from "../../../components/v12/V12Counters";
import { prefersReducedMotion } from "../../../hooks/useV12Transition";
import { cn } from "../../../lib/format";
import { formatRupiahJuta, type NovaOverviewData } from "../../v12Data";
import { V12EmptyCompact } from "../EmptyCompact";
import { clampNumber, sanitizeSvgId, V12_EASE_FALL, V12_REVEAL_DELAY } from "./chartUtils";
import { searchStateClass, type OverviewSearchState } from "./types";

const RADIUS = 72;
const STROKE_WIDTH = 18;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export interface MonthlyGoalDonutCardProps {
  target: NovaOverviewData["target"];
  revealVersion: number;
  searchState: OverviewSearchState;
  className?: string;
}

/**
 * Hero 2 — Target Bulanan.
 * Donut r=72 strokeWidth=18 dengan track `--v12-surface-track`, arc gradient 3-stop
 * secondary→primary→tertiary, glow filter yang menguat saat hover, animasi dashoffset 1.1s
 * sinkron `SmoothCounter`, dan pill kaca `Rp 97,3 Jt / Rp 125 Jt` di bawah ring.
 */
export function MonthlyGoalDonutCard({ target, revealVersion, searchState, className }: MonthlyGoalDonutCardProps) {
  const navigate = useNavigate();
  const uid = sanitizeSvgId(useId());
  const gradientId = `v12-donut-grad-${uid}`;
  const glowId = `v12-donut-glow-${uid}`;

  const clamped = clampNumber(Number.isFinite(target.percent) ? target.percent : 0, 0, 100);
  const targetOffset = CIRCUMFERENCE * (1 - clamped / 100);

  const arcRef = useRef<SVGCircleElement>(null);
  const haloRef = useRef<SVGCircleElement>(null);

  const rangeLabel = useMemo(
    () => `${formatRupiahJuta(target.achieved)} / ${formatRupiahJuta(target.target)}`,
    [target.achieved, target.target],
  );

  useLayoutEffect(() => {
    const nodes: SVGCircleElement[] = [];
    if (haloRef.current) nodes.push(haloRef.current);
    if (arcRef.current) nodes.push(arcRef.current);
    if (!nodes.length) return;

    if (prefersReducedMotion()) {
      gsap.set(nodes, { strokeDashoffset: targetOffset, overwrite: true });
      return;
    }

    const tween = gsap.fromTo(
      nodes,
      { strokeDashoffset: CIRCUMFERENCE },
      {
        strokeDashoffset: targetOffset,
        duration: 1.1,
        delay: V12_REVEAL_DELAY,
        ease: V12_EASE_FALL,
        overwrite: true,
      },
    );
    return () => {
      tween.kill();
    };
  }, [revealVersion, targetOffset]);

  if (target.target <= 0) {
    return (
      <article
        className={cn(
          "v12-glass-card v12-carte v12-card-3d p-5 sm:p-6 flex flex-col gap-3 relative overflow-hidden v12-card-compact",
          searchStateClass(searchState),
          className,
        )}
        aria-label="Kartu Target Bulanan"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-[var(--v12-accent-secondary)] shadow-[0_0_8px_var(--v12-accent-secondary-glow)]"
              aria-hidden="true"
            />
            <h2 className="text-[13px] font-medium text-[var(--v12-text-muted)]">Target Bulanan</h2>
          </div>
          <span className="v12-chip shrink-0">Belum diatur</span>
        </div>
        <V12EmptyCompact
          icon={Target}
          title="Belum ada target bulanan"
          description="Tetapkan target pemasukan bulanan agar capaian dan sisa target bisa dipantau di kartu ini."
          action={{ label: "Atur target", onClick: () => navigate("/app/planning") }}
        />
      </article>
    );
  }

  return (
    <article
      className={cn(
        "v12-glass-card v12-carte v12-card-3d p-6 flex flex-col relative overflow-hidden group",
        searchStateClass(searchState),
        className,
      )}
      aria-label="Kartu Target Bulanan"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-[var(--v12-accent-secondary)] shadow-[0_0_8px_var(--v12-accent-secondary-glow)]"
            aria-hidden="true"
          />
          <h2 className="text-[13px] font-medium text-[var(--v12-text-muted)]">Target Bulanan</h2>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center pb-6 pt-2">
        <div className="v12-donut-group relative">
          <svg
            viewBox="0 0 200 200"
            className="block w-[176px] h-[176px] sm:w-[196px] sm:h-[196px] overflow-visible"
            role="img"
            aria-label={`Capaian target bulanan ${Math.round(clamped)}%, ${rangeLabel}`}
          >
            <defs>
              <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="var(--v12-accent-secondary)" />
                <stop offset="50%" stopColor="var(--v12-accent-primary)" />
                <stop offset="100%" stopColor="var(--v12-accent-tertiary)" />
              </linearGradient>
              <filter id={glowId} x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="4.5" />
              </filter>
            </defs>

            <circle
              cx="100"
              cy="100"
              r={RADIUS}
              fill="none"
              stroke="var(--v12-surface-track)"
              strokeWidth={STROKE_WIDTH}
            />
            <circle
              ref={haloRef}
              className="v12-donut-halo"
              cx="100"
              cy="100"
              r={RADIUS}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={STROKE_WIDTH}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE}
              transform="rotate(-90 100 100)"
              filter={`url(#${glowId})`}
              aria-hidden="true"
            />
            <circle
              ref={arcRef}
              className="v12-donut-arc"
              cx="100"
              cy="100"
              r={RADIUS}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={STROKE_WIDTH}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE}
              transform="rotate(-90 100 100)"
            />
          </svg>

          <div className="v12-donut-center flex flex-col items-center">
            <SmoothCounter value={clamped} duration={1.1} delay={V12_REVEAL_DELAY} replayKey={revealVersion}>
              {(animated) => (
                <span className="text-[40px] sm:text-[44px] font-extrabold v12-tabular leading-none text-[var(--v12-text-primary)]">
                  {Math.round(clampNumber(animated, 0, 100))}%
                </span>
              )}
            </SmoothCounter>
            {target.target <= 0 ? (
              <span className="mt-1 text-[10px] font-semibold text-[var(--v12-text-muted)]">
                Belum ada target
              </span>
            ) : null}
          </div>

          <div className="v12-donut-pill pointer-events-none absolute left-1/2 top-full z-10 mt-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-full border border-[var(--v12-border-subtle)] bg-[var(--v12-surface-card-strong)] px-3 py-1 text-[11px] font-semibold text-[var(--v12-text-secondary)] opacity-0 shadow-[var(--v12-shadow-chip)] backdrop-blur-md transition-all duration-200 v12-tabular group-hover:translate-y-0 group-hover:opacity-100">
            {rangeLabel}
          </div>
        </div>
      </div>
    </article>
  );
}

import gsap from "gsap";
import { TrendingUp } from "lucide-react";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SlotOdometer } from "../../../components/v12/V12Counters";
import { prefersReducedMotion } from "../../../hooks/useV12Transition";
import { cn } from "../../../lib/format";
import { formatNumberId, formatRupiah, formatSignedPercent, type NovaAnalyticsData } from "../../v12Data";
import { V12EmptyCompact } from "../EmptyCompact";
import { V12_EASE_BAR } from "../overview/chartUtils";
import { searchStateClass, V12_ANALYTICS_DELAY, type AnalyticsSearchState } from "./types";

export interface AnnualComparisonCardProps {
  annual: NovaAnalyticsData["annual"];
  revealVersion: number;
  searchState: AnalyticsSearchState;
  className?: string;
}

function formatJuta(valueJuta: number): string {
  const safe = Number.isFinite(valueJuta) ? valueJuta : 0;
  return safe.toLocaleString("id-ID", { minimumFractionDigits: 0, maximumFractionDigits: 1 });
}

/** Posisi pill mengambang: 3 bar kiri menempel kiri, 3 bar kanan menempel kanan, sisanya tengah. */
function pillAlignClass(index: number, count: number): string {
  if (index <= 2) return "left-0";
  if (index >= count - 3) return "right-0";
  return "left-1/2 -translate-x-1/2";
}

/**
 * Kartu Perbandingan Tahunan — 12 batang Jan–Des + ghost tahun lalu.
 * Odometer total tahunan, pill delta YoY, 3 garis bantu dashed, batang stagger
 * scaleY(0→1) dengan ease bounce, pill & tip dot bulan aktif; hover/tap
 * memindahkan highlight + pill ke bulan lain lalu reset ke bulan terakhir.
 */
export function AnnualComparisonCard({ annual, revealVersion, searchState, className }: AnnualComparisonCardProps) {
  const navigate = useNavigate();
  const months = annual.months;
  const currentYear = new Date().getFullYear();
  const comparisonLabel = `Rp · ${currentYear - 1} vs ${currentYear}`;
  const lastIndex = Math.max(0, months.length - 1);
  const chartRef = useRef<HTMLDivElement>(null);

  const [activeState, setActiveState] = useState<{ version: number; index: number }>({
    version: revealVersion,
    index: lastIndex,
  });
  const activeIndex =
    activeState.version === revealVersion ? Math.min(Math.max(activeState.index, 0), lastIndex) : lastIndex;
  const setActive = useCallback(
    (index: number) => setActiveState({ version: revealVersion, index }),
    [revealVersion],
  );

  const activeMonth = months[activeIndex] ?? months[lastIndex];
  const monthsKey = useMemo(
    () => months.map((month) => `${month.label}:${month.value}:${month.percent}:${month.previousPercent}`).join("|"),
    [months],
  );

  useLayoutEffect(() => {
    const root = chartRef.current;
    if (!root) return;

    const bars = Array.from(root.querySelectorAll<HTMLElement>(".v12-an-bar"));
    const ghosts = Array.from(root.querySelectorAll<HTMLElement>(".v12-an-ghost"));
    const popNodes = Array.from(root.querySelectorAll<HTMLElement>(".v12-an-tip-dot, .v12-an-pill"));
    const allNodes = [...bars, ...ghosts, ...popNodes];

    if (prefersReducedMotion()) {
      gsap.set(allNodes, { clearProps: "transform,opacity" });
      return;
    }

    const timeline = gsap.timeline({
      delay: V12_ANALYTICS_DELAY,
      onComplete: () => {
        gsap.set(allNodes, { clearProps: "transform,opacity" });
      },
    });

    if (bars.length) {
      timeline.fromTo(
        bars,
        { scaleY: 0 },
        {
          scaleY: 1,
          duration: 0.65,
          ease: V12_EASE_BAR,
          stagger: 0.045,
          transformOrigin: "50% 100%",
        },
        0,
      );
    }
    if (ghosts.length) {
      timeline.fromTo(
        ghosts,
        { scaleY: 0 },
        {
          scaleY: 1,
          duration: 0.55,
          ease: "power2.out",
          stagger: 0.035,
          transformOrigin: "50% 100%",
        },
        0,
      );
    }
    if (popNodes.length) {
      timeline.fromTo(
        popNodes,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.38, ease: "back.out(2)", stagger: 0.04 },
        0.85,
      );
    }

    return () => {
      timeline.kill();
      gsap.set(allNodes, { clearProps: "transform,opacity" });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealVersion, monthsKey]);

  if (annual.total <= 0) {
    return (
      <article
        className={cn(
          "v12-glass-card v12-carte v12-card-3d p-5 sm:p-6 flex flex-col gap-3 relative overflow-hidden v12-card-compact",
          searchStateClass(searchState),
          className,
        )}
        aria-label="Kartu Perbandingan Tahunan"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-[var(--v12-accent-secondary)] shadow-[0_0_8px_var(--v12-accent-secondary-glow)]"
              aria-hidden="true"
            />
            <h2 className="text-[13px] font-medium text-[var(--v12-text-muted)]">Perbandingan Tahunan</h2>
          </div>
          <span className="v12-chip shrink-0">Belum ada data</span>
        </div>
        <V12EmptyCompact
          icon={TrendingUp}
          title="Belum ada perbandingan tahunan"
          description="Batang 12 bulan dan pembanding tahun lalu muncul setelah pendapatan tahunan tercatat di data live."
          action={{
            label: "Catat pemasukan",
            onClick: () => navigate("/app/transactions?action=new&type=income"),
          }}
        />
      </article>
    );
  }

  return (
    <article
      className={cn(
        "v12-glass-card v12-carte v12-card-3d p-5 sm:p-6 flex flex-col justify-between relative overflow-hidden",
        searchStateClass(searchState),
        className,
      )}
      aria-label="Kartu Perbandingan Tahunan"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-[var(--v12-accent-secondary)] shadow-[0_0_8px_var(--v12-accent-secondary-glow)]"
            aria-hidden="true"
          />
          <h2 className="text-[13px] font-medium text-[var(--v12-text-muted)]">Perbandingan Tahunan</h2>
        </div>
        <span className="shrink-0 whitespace-nowrap rounded-full border border-[var(--v12-border-strong)] bg-[var(--v12-accent-primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--v12-accent-positive)] v12-tabular">
          {formatSignedPercent(annual.delta, 0)}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-baseline">
        <SlotOdometer
          value={annual.total}
          replayKey={revealVersion}
          delay={V12_ANALYTICS_DELAY}
          duration={1.45}
          className="text-[34px] sm:text-[42px] font-extrabold tracking-tight leading-[1.18] text-[var(--v12-text-primary)]"
          ariaLabel={`Rp ${formatNumberId(annual.total)}`}
        />
        <span className="ml-2.5 whitespace-nowrap text-[13px] sm:text-[14px] font-medium text-[var(--v12-text-muted)]">
          {comparisonLabel}
        </span>
      </div>

      <div className="relative flex min-h-[185px] w-full flex-1 flex-col justify-end pt-10">
        {annual.total <= 0 ? (
          <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center">
            <span className="rounded-full border border-[var(--v12-border-subtle)] bg-[var(--v12-surface-card-strong)] px-3 py-1 text-[11px] font-semibold text-[var(--v12-text-muted)] shadow-[var(--v12-shadow-chip)] backdrop-blur-md">
              Belum ada pendapatan tahunan tercatat
            </span>
          </div>
        ) : null}
        <div ref={chartRef}>
          <div className="relative">
            { }
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[140px] sm:h-[155px]" aria-hidden="true">
              <span className="absolute inset-x-0 top-0 border-t border-dashed border-[var(--v12-border-subtle)]" />
              <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-[var(--v12-border-subtle)]" />
              <span className="absolute inset-x-0 bottom-0 border-t border-dashed border-[var(--v12-border-subtle)]" />
            </div>

            <div
              className="relative grid h-[140px] grid-cols-12 items-end gap-1.5 sm:h-[155px] sm:gap-2.5"
              role="group"
              aria-label={`Grafik batang perbandingan penjualan 12 bulan tahun ${currentYear - 1} dan ${currentYear}`}
            >
              {months.map((month, index) => {
                const active = index === activeIndex;
                const barHeight = Math.max(4, month.percent);
                const ghostHeight = Math.max(3, month.previousPercent);
                const hasValue = month.value > 0;
                return (
                  <button
                    key={`${month.label}-${index}`}
                    type="button"
                    className="v12-an-bar-col relative flex h-full min-w-0 translate-x-0 cursor-pointer items-end justify-center"
                    data-active={active ? "true" : undefined}
                    aria-pressed={active}
                    aria-label={`${month.fullLabel}: ${formatRupiah(month.value)}, ${formatSignedPercent(month.deltaYoY)} YoY, ${formatNumberId(month.cylinders)} tabung`}
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "touch") setActive(index);
                    }}
                    onPointerLeave={(event) => {
                      if (event.pointerType !== "touch") setActive(lastIndex);
                    }}
                    onFocus={() => setActive(index)}
                    onBlur={() => setActive(lastIndex)}
                    onClick={() => setActive(index)}
                  >
                    <span
                      className="v12-an-ghost absolute bottom-0 left-1/2 w-[60%] max-w-[30px] -translate-x-1/2 rounded-t-[6px] rounded-b-[3px] bg-[var(--v12-surface-track)]"
                      style={{ height: `${ghostHeight}%` }}
                      aria-hidden="true"
                    />
                    <span
                      className={cn(
                        "v12-an-bar relative z-[1] block w-[60%] max-w-[30px] rounded-t-[8px] rounded-b-[3px]",
                        active ? "v12-an-bar-active" : "v12-an-bar-idle",
                      )}
                      style={{ height: `${barHeight}%` }}
                      aria-hidden="true"
                    />

                    {active && hasValue ? (
                      <>
                        <span
                          className="pointer-events-none absolute left-1/2 z-[3] -translate-x-1/2"
                          style={{ bottom: `calc(${barHeight}% - 6px)` }}
                          aria-hidden="true"
                        >
                          <span className="v12-an-tip-dot block h-3 w-3 rounded-full border-2 border-[var(--v12-text-inverse)] bg-[var(--v12-accent-primary)] shadow-[0_0_0_4px_var(--v12-accent-primary-soft),0_0_18px_2px_var(--v12-accent-primary-glow)]" />
                        </span>
                        <span
                          className={cn(
                            "pointer-events-none absolute z-[4]",
                            pillAlignClass(index, months.length),
                          )}
                          style={{ bottom: `calc(${barHeight}% + 14px)` }}
                          aria-hidden="true"
                        >
                          <span className="v12-an-pill block whitespace-nowrap rounded-full bg-[var(--v12-text-primary)] px-2.5 py-1 text-[11px] font-bold text-[var(--v12-text-inverse)] shadow-md v12-tabular">
                            {month.label} · {formatJuta(month.valueJuta)} jt
                          </span>
                        </span>
                      </>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          { }
          <div className="mt-2 grid grid-cols-12 gap-1.5 sm:gap-2.5" aria-hidden="true">
            {months.map((month, index) => {
              const active = index === activeIndex;
              return (
                <span
                  key={`${month.label}-label-${index}`}
                  className={cn(
                    "text-center text-[10px] leading-none transition-colors",
                    active
                      ? "font-bold text-[var(--v12-accent-primary)]"
                      : "font-medium text-[var(--v12-text-muted)]",
                  )}
                >
                  <span className="hidden min-[420px]:inline">{month.label}</span>
                  <span className="min-[420px]:hidden">{month.label.charAt(0)}</span>
                </span>
              );
            })}
          </div>

          { }
          <div
            className="mt-2 h-[16px] truncate text-[10px] font-medium leading-none text-[var(--v12-text-muted)] v12-tabular sm:text-[11px]"
            aria-live="polite"
          >
            {activeMonth
              ? `${formatRupiah(activeMonth.value)} · ${formatSignedPercent(activeMonth.deltaYoY)} YoY · ${formatNumberId(activeMonth.cylinders)} tabung`
              : ""}
          </div>
        </div>
      </div>
    </article>
  );
}

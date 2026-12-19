import gsap from "gsap";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { prefersReducedMotion } from "../../hooks/useV12Transition";
import { cn } from "../../lib/format";

const DIGITS_20 = Array.from({ length: 20 }, (_, index) => String(index % 10));
const ROLL_HEIGHT_EM = 1.18;

export interface SlotOdometerProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  duration?: number;
  delay?: number;
  replayKey?: string | number;
  /** false = sinkron langsung tanpa tween internal (dipakai SmoothCounter). */
  animated?: boolean;
  className?: string;
  affixClassName?: string;
  ariaLabel?: string;
}

interface OdoColumn {
  place: number;
}

type OdoDisplayItem = { kind: "sep"; char: string } | { kind: "digit"; column: number };

interface OdoLayout {
  columns: OdoColumn[];
  display: OdoDisplayItem[];
  text: string;
  scaled: number;
}

function buildOdoLayout(value: number, decimals: number): OdoLayout {
  const decimalPlaces = Math.max(0, Math.min(4, Math.floor(Number.isFinite(decimals) ? decimals : 0)));
  const factor = 10 ** decimalPlaces;
  const safeValue = Number.isFinite(value) ? Math.abs(value) : 0;
  const scaled = Math.round(safeValue * factor);
  const rawDigits = String(scaled).padStart(decimalPlaces + 1, "0");
  const splitAt = rawDigits.length - decimalPlaces;
  const intDigits = decimalPlaces > 0 ? rawDigits.slice(0, splitAt) : rawDigits;
  const fracDigits = decimalPlaces > 0 ? rawDigits.slice(splitAt) : "";

  const columns: OdoColumn[] = [];
  const display: OdoDisplayItem[] = [];
  let place = rawDigits.length - 1;

  for (let i = 0; i < intDigits.length; i += 1) {
    const remaining = intDigits.length - i;
    if (i > 0 && remaining % 3 === 0) display.push({ kind: "sep", char: "." });
    display.push({ kind: "digit", column: columns.length });
    columns.push({ place });
    place -= 1;
  }
  if (decimalPlaces > 0) {
    display.push({ kind: "sep", char: "," });
    for (let i = 0; i < fracDigits.length; i += 1) {
      display.push({ kind: "digit", column: columns.length });
      columns.push({ place });
      place -= 1;
    }
  }

  const text = display.map((item) => (item.kind === "sep" ? item.char : rawDigits[rawDigits.length - 1 - (columns[item.column]?.place ?? 0)] ?? "0")).join("");
  return { columns, display, text, scaled };
}

/**
 * `<SlotOdometer />` — anti-overlap rolling counter.
 * Tiap digit 0–9 berada di clipping mask tinggi tetap 1.18em; strip 20 digit
 * (0–9 × 2) digeser hanya dengan `translate3d(0, -index * 1.18em, 0)`.
 */
export function SlotOdometer({
  value,
  prefix,
  suffix,
  decimals = 0,
  duration = 1.45,
  delay = 0.05,
  replayKey,
  animated = true,
  className,
  affixClassName,
  ariaLabel,
}: SlotOdometerProps) {
  const layout = useMemo(() => buildOdoLayout(value, decimals), [value, decimals]);
  const stripRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const tweenRef = useRef<gsap.core.Tween | null>(null);
  const hasSettledRef = useRef(false);
  const lastSettledRef = useRef(0);
  const lastReplayRef = useRef<string | number | undefined>(replayKey);

  useLayoutEffect(() => {
    const columns = layout.columns;
    const target = layout.scaled;

    const applyFinal = (): void => {
      for (let p = 0; p < columns.length; p += 1) {
        const column = columns[p];
        const el = stripRefs.current[p];
        if (!column || !el) continue;
        const digit = Math.floor(target / 10 ** column.place) % 10;
        el.style.transform = `translate3d(0, -${digit * ROLL_HEIGHT_EM}em, 0)`;
      }
    };

    if (!animated || prefersReducedMotion()) {
      tweenRef.current?.kill();
      tweenRef.current = null;
      applyFinal();
      hasSettledRef.current = true;
      lastSettledRef.current = target;
      lastReplayRef.current = replayKey;
      return;
    }

    const isReplay = lastReplayRef.current !== replayKey;
    if (isReplay) lastReplayRef.current = replayKey;
    const from = isReplay || !hasSettledRef.current ? 0 : lastSettledRef.current;
    tweenRef.current?.kill();
    tweenRef.current = null;

    const count = columns.length;
    if (count === 0) {
      hasSettledRef.current = true;
      lastSettledRef.current = target;
      return;
    }

    const safeDuration = Math.max(0.2, duration);
    const stagger = Math.min(0.03 * Math.max(0, count - 1), safeDuration * 0.28);
    const span = Math.max(0.12, safeDuration - stagger);

    const renderFrame = (progress: number): void => {
      const elapsed = progress * safeDuration;
      for (let p = 0; p < count; p += 1) {
        const column = columns[p];
        const el = stripRefs.current[p];
        if (!column || !el) continue;
        const columnDelay = count > 1 ? (p / (count - 1)) * stagger : 0;
        const local = Math.min(1, Math.max(0, (elapsed - columnDelay) / span));
        const eased = 1 - Math.pow(1 - local, 4);
        const current = from + (target - from) * eased;
        const index = Math.floor(current / 10 ** column.place) % 20;
        el.style.transform = `translate3d(0, -${index * ROLL_HEIGHT_EM}em, 0)`;
      }
    };

    renderFrame(0);
    const proxy = { t: 0 };
    const tween = gsap.to(proxy, {
      t: 1,
      duration: safeDuration,
      delay: Math.max(0, delay),
      ease: "none",
      onUpdate: () => renderFrame(proxy.t),
      onComplete: () => {
        applyFinal();
        hasSettledRef.current = true;
        lastSettledRef.current = target;
        tweenRef.current = null;
      },
    });
    tweenRef.current = tween;

    return () => {
      tween.kill();
      if (tweenRef.current === tween) tweenRef.current = null;
    };
  }, [layout, animated, duration, delay, replayKey]);

  const label = ariaLabel ?? `${prefix ?? ""}${prefix ? " " : ""}${layout.text}${suffix ?? ""}`;

  return (
    <span className={cn("v12-odo v12-tabular", className)} role="img" aria-label={label}>
      {prefix ? (
        <span className={cn("v12-odo-affix v12-odo-prefix", affixClassName)} aria-hidden="true">
          {prefix}
        </span>
      ) : null}
      {layout.display.map((item, index) =>
        item.kind === "sep" ? (
          <span key={`sep-${index}`} className="v12-odo-sep" aria-hidden="true">
            {item.char}
          </span>
        ) : (
          <span key={`digit-${item.column}`} className="v12-digit-mask" aria-hidden="true">
            <span
              className="v12-digit-strip"
              ref={(node) => {
                stripRefs.current[item.column] = node;
              }}
            >
              {DIGITS_20.map((digit, digitIndex) => (
                <span key={digitIndex} className="v12-digit">
                  {digit}
                </span>
              ))}
            </span>
          </span>
        ),
      )}
      {suffix ? (
        <span className={cn("v12-odo-affix v12-odo-suffix", affixClassName)} aria-hidden="true">
          {suffix}
        </span>
      ) : null}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* SmoothCounter — angka mengalir dengan GSAP, bisa menyetir donut/arc gauge   */
/* -------------------------------------------------------------------------- */

interface SmoothNumberOptions {
  duration?: number;
  delay?: number;
  replayKey?: string | number;
  onUpdate?: (value: number) => void;
}

export function useSmoothNumber(value: number, options: SmoothNumberOptions = {}): number {
  const { duration = 1.5, delay = 0.1, replayKey, onUpdate } = options;
  const [current, setCurrent] = useState(() => (prefersReducedMotion() ? value : 0));
  const currentRef = useRef(prefersReducedMotion() ? value : 0);
  const settledRef = useRef(false);
  const lastReplayRef = useRef<string | number | undefined>(replayKey);
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    if (prefersReducedMotion()) {
      currentRef.current = value;
      settledRef.current = true;
      lastReplayRef.current = replayKey;
      setCurrent(value);
      onUpdateRef.current?.(value);
      return;
    }
    const isReplay = lastReplayRef.current !== replayKey;
    if (isReplay) lastReplayRef.current = replayKey;
    const from = isReplay || !settledRef.current ? 0 : currentRef.current;
    const proxy = { v: from };
    currentRef.current = from;
    setCurrent(from);
    onUpdateRef.current?.(from);
    const tween = gsap.to(proxy, {
      v: value,
      duration: Math.max(0.15, duration),
      delay: Math.max(0, delay),
      ease: "power3.out",
      onUpdate: () => {
        currentRef.current = proxy.v;
        setCurrent(proxy.v);
        onUpdateRef.current?.(proxy.v);
      },
      onComplete: () => {
        currentRef.current = value;
        settledRef.current = true;
        setCurrent(value);
        onUpdateRef.current?.(value);
      },
    });
    return () => {
      tween.kill();
    };
  }, [value, duration, delay, replayKey]);

  return current;
}

export interface SmoothCounterProps extends Omit<SlotOdometerProps, "value" | "animated" | "duration" | "delay" | "replayKey"> {
  value: number;
  duration?: number;
  delay?: number;
  replayKey?: string | number;
  onUpdate?: (value: number) => void;
  children?: (value: number) => ReactNode;
}

/** `<SmoothCounter />` — SlotOdometer yang disetir angka halus (sinkron dengan donut/arc). */
export function SmoothCounter({ value, duration, delay, replayKey, onUpdate, children, ...odometerProps }: SmoothCounterProps) {
  const current = useSmoothNumber(value, { duration, delay, replayKey, onUpdate });
  if (children) return <>{children(current)}</>;
  return <SlotOdometer {...odometerProps} value={current} animated={false} />;
}

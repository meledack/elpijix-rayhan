import { useEffect, useRef, useState } from "react";

export function CountUp({
  value,
  duration = 1100,
  format,
  className,
  startFrom = 0,
}: {
  value: number;
  duration?: number;
  format?: (value: number) => string;
  className?: string;
  startFrom?: number;
}) {
  const [display, setDisplay] = useState(startFrom);
  const previous = useRef(startFrom);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    const from = previous.current;
    const to = Number.isFinite(value) ? value : 0;
    previous.current = to;
    if (typeof window === "undefined") {
      setDisplay(to);
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || duration <= 0) {
      setDisplay(to);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - start) / duration);
      const eased = elapsed === 1 ? 1 : 1 - Math.pow(2, -10 * elapsed);
      setDisplay(from + (to - from) * eased);
      if (elapsed < 1) {
        frame.current = requestAnimationFrame(tick);
      }
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, [value, duration]);

  const text = format ? format(display) : Math.round(display).toLocaleString("id-ID");
  return <span className={className}>{text}</span>;
}

import gsap from "gsap";
import CustomEase from "gsap/CustomEase";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";

gsap.registerPlugin(CustomEase);

/** cubic-bezier(0.22, 1, 0.36, 1) — reveal chart & arc. */
export const V12_EASE_FALL = CustomEase.create("v12Fall", "M0,0 C0.22,1 0.36,1 1,1");
/** cubic-bezier(0.34, 1.56, 0.64, 1) — pop endpoint & scaleY bar. */
export const V12_EASE_SPRING = CustomEase.create("v12Spring", "M0,0 C0.34,1.56 0.64,1 1,1");
/** cubic-bezier(0.34, 1.45, 0.64, 1) — stagger bar Analytics (bounce lembut). */
export const V12_EASE_BAR = CustomEase.create("v12Bar", "M0,0 C0.34,1.45 0.64,1 1,1");

/** Jeda chart/odometer setelah portal mulai (detik). */
export const V12_REVEAL_DELAY = 0.32;

export interface ChartPoint {
  x: number;
  y: number;
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Interpolasi Catmull-Rom → cubic Bezier untuk kurva halus yang melewati semua titik.
 * `tension = 1` memberi lengkung natural tanpa loop berlebih.
 */
export function buildSmoothLine(points: ChartPoint[], tension = 1): string {
  const first = points[0];
  if (!first) return "";
  if (points.length === 1) return `M ${first.x.toFixed(2)} ${first.y.toFixed(2)}`;
  const k = tension / 6;
  let d = `M ${first.x.toFixed(2)} ${first.y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p1 = points[i];
    const p2 = points[i + 1];
    if (!p1 || !p2) continue;
    const p0 = points[i - 1] ?? p1;
    const p3 = points[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) * k;
    const c1y = p1.y + (p2.y - p0.y) * k;
    const c2x = p2.x - (p3.x - p1.x) * k;
    const c2y = p2.y - (p3.y - p1.y) * k;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/** Tutup kurva menjadi area yang jatuh ke garis dasar. */
export function buildAreaLine(line: string, points: ChartPoint[], baselineY: number): string {
  const first = points[0];
  const last = points[points.length - 1];
  if (!line || !first || !last) return "";
  return `${line} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
}

/** Petakan deret angka ke kanvas dengan padding; nilai kecil di bawah, besar di atas. */
export function mapSeriesToPoints(
  values: number[],
  width: number,
  height: number,
  pad: { top: number; right: number; bottom: number; left: number },
): ChartPoint[] {
  const count = values.length;
  if (count < 2 || width <= 0 || height <= 0) return [];
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    const safe = Number.isFinite(value) ? value : 0;
    if (safe < min) min = safe;
    if (safe > max) max = safe;
  }
  const span = max - min > 0 ? max - min : 1;
  const innerW = Math.max(1, width - pad.left - pad.right);
  const innerH = Math.max(1, height - pad.top - pad.bottom);
  const points: ChartPoint[] = [];
  for (let i = 0; i < count; i += 1) {
    const raw = values[i] ?? min;
    const safe = Number.isFinite(raw) ? raw : min;
    const normalized = (safe - min) / span;
    points.push({
      x: pad.left + (i / (count - 1)) * innerW,
      y: pad.top + (1 - normalized) * innerH,
    });
  }
  return points;
}

/**
 * Ukur elemen grafis dengan ResizeObserver.
 * Guard `width <= 0 || height <= 0` mempertahankan ukuran valid terakhir agar SVG tidak pernah
 * menggambar dengan kanvas kosong saat elemen tersembunyi / belum di-layout.
 */
export function useMeasuredChart<T extends HTMLElement>(): {
  ref: RefObject<T>;
  width: number;
  height: number;
} {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const apply = (rawWidth: number, rawHeight: number): void => {
      if (!Number.isFinite(rawWidth) || !Number.isFinite(rawHeight)) return;
      if (rawWidth <= 0 || rawHeight <= 0) return;
      const width = Math.round(rawWidth * 100) / 100;
      const height = Math.round(rawHeight * 100) / 100;
      setSize((prev) =>
        Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5 ? prev : { width, height },
      );
    };

    const measure = (): void => {
      const rect = el.getBoundingClientRect();
      apply(rect.width, rect.height);
    };

    measure();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      apply(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, width: size.width, height: size.height };
}

/** Bersihkan id SVG dari karakter `useId()` yang tidak ramah untuk url(#...). */
export function sanitizeSvgId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "");
}

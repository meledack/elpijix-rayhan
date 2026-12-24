import gsap from "gsap";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { V12PageId } from "../lib/v12Data";

export type { V12PageId };

export interface V12Layer {
  page: V12PageId;
  version: number;
}

export interface V12IncomingLayer extends V12Layer {
  x: number;
  y: number;
  token: number;
}

export interface V12HaloState {
  x: number;
  y: number;
  token: number;
}

export interface OuvrirOrigin {
  x: number;
  y: number;
}

export type OuvrirTarget = HTMLElement | OuvrirOrigin | null | undefined;

export const V12_PAGE_ORDER: V12PageId[] = ["overview", "analytics", "wallet", "live"];

export const V12_PAGE_TITLES: Record<V12PageId, string> = {
  overview: "Ringkasan",
  analytics: "Analitik",
  wallet: "Dompet & Kartu",
  live: "Pantauan Live",
  transactions: "Transaksi & Stok",
  tracking: "Lacak Pengantaran",
  lisa: "LISA AI",
  ml: "Prediksi & Simulasi",
  swot: "Analisis SWOT",
  planning: "Target & Budget",
  audit: "Audit & Pengawasan",
};

export interface V12TransitionOptions {
  /** Pengalih halaman dari keyboard; bila diisi, URL menjadi sumber kebenaran transisi. */
  onRequestPage?: (page: V12PageId) => void;
  /** Batasi halaman yang dapat dituju lewat pintasan keyboard; default semua halaman. */
  canNavigate?: (page: V12PageId) => boolean;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isLightweightViewport(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  const mobile = !window.matchMedia("(min-width: 768px)").matches;
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const webview = /; wv\)|Version\/[\d.]+ Chrome\/[\d.]+ Mobile|Android.*WebView/i.test(ua);
  return mobile || webview;
}

function rectCenter(element: HTMLElement): OuvrirOrigin | null {
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 && rect.height <= 0) return null;
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** Cari pusat ikon yang diklik; untuk shortcut keyboard cari tombol nav yang terlihat. */
function resolveOrigin(page: V12PageId, origin?: OuvrirTarget): OuvrirOrigin {
  if (origin && !(origin instanceof HTMLElement) && typeof origin.x === "number" && typeof origin.y === "number") {
    return { x: origin.x, y: origin.y };
  }
  if (origin instanceof HTMLElement) {
    const center = rectCenter(origin);
    if (center) return center;
  }
  if (typeof document !== "undefined") {
    const candidates = Array.from(document.querySelectorAll<HTMLElement>(`[data-v12-nav="${page}"]`));
    for (const candidate of candidates) {
      const center = rectCenter(candidate);
      if (center) return center;
    }
  }
  if (typeof window !== "undefined") return { x: 47, y: window.innerHeight / 2 };
  return { x: 0, y: 0 };
}

interface UseV12TransitionResult {
  active: V12Layer;
  incoming: V12IncomingLayer | null;
  halo: V12HaloState | null;
  isTransitioning: boolean;
  stageRef: RefObject<HTMLDivElement>;
  haloRef: RefObject<HTMLDivElement>;
  ouvrir: (page: V12PageId, origin?: OuvrirTarget) => boolean;
}

/**
 * ELPIJI-X V12 — `ouvrir(page, icone)` circular portal + 3D card entrance engine.
 * Outgoing: scale 1→0.94 + blur 0→8px (desktop) / opacity 1→0.28 (mobile/WebView), 0.5s.
 * Incoming: clipPath circle(0% → 150%) from exact icon center, 0.9s expo.inOut.
 * Halo: scale 0.8→2.1, opacity 0.9→0, 0.65s.
 * Cards `.v12-carte`: y 60→0, rotateX -25→0, opacity 0→1, stagger 0.06, 0.72s back.out(1.6) at "-=0.4".
 */
export function useV12Transition(
  initialPage: V12PageId = "overview",
  options?: V12TransitionOptions,
): UseV12TransitionResult {
  const [active, setActive] = useState<V12Layer>({ page: initialPage, version: 1 });
  const [incoming, setIncoming] = useState<V12IncomingLayer | null>(null);
  const [halo, setHalo] = useState<V12HaloState | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const requestPageRef = useRef(options?.onRequestPage);
  requestPageRef.current = options?.onRequestPage;
  const canNavigateRef = useRef(options?.canNavigate);
  canNavigateRef.current = options?.canNavigate;
  const busyRef = useRef(false);
  const tokenRef = useRef(0);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);

  const ouvrir = useCallback((page: V12PageId, origin?: OuvrirTarget): boolean => {
    if (busyRef.current) return false;
    const center = resolveOrigin(page, origin);

    if (prefersReducedMotion()) {
      setHalo(null);
      setIncoming(null);
      setActive((current) => ({ page, version: current.version + 1 }));
      return true;
    }

    tokenRef.current += 1;
    const token = tokenRef.current;

    if (page === activeRef.current.page) {
      const layer = stageRef.current?.querySelector<HTMLElement>(".v12-page-active");
      if (layer) layer.scrollTo({ top: 0, behavior: "smooth" });
      setActive((current) => ({ ...current, version: current.version + 1 }));
      return true;
    }

    busyRef.current = true;
    setHalo({ x: center.x, y: center.y, token });
    setIncoming({ page, version: activeRef.current.version + 1, x: center.x, y: center.y, token });
    return true;
  }, []);

  useLayoutEffect(() => {
    if (!incoming) return;
    const stage = stageRef.current;
    if (!stage) return;
    const outgoing = stage.querySelector<HTMLElement>(".v12-page-active");
    const incomingEl = stage.querySelector<HTMLElement>(".v12-page-incoming");
    if (!incomingEl) return;

    const { x, y, page, version } = incoming;
    const lightweight = isLightweightViewport();
    const cards = gsap.utils.toArray<HTMLElement>(".v12-carte", incomingEl);
    const title = incomingEl.querySelector<HTMLElement>(".v12-page-title");
    const haloEl = haloRef.current;

    incomingEl.scrollTop = 0;

    const timeline = gsap.timeline({
      defaults: { overwrite: "auto" },
      onComplete: () => {
        gsap.set(incomingEl, { clearProps: "clipPath,filter,transform" });
        gsap.set(cards, { clearProps: "transform,opacity" });
        if (outgoing) gsap.set(outgoing, { clearProps: "clipPath,filter,transform,opacity" });
        if (title) gsap.set(title, { clearProps: "transform,opacity" });
        timelineRef.current = null;
        busyRef.current = false;
        setActive({ page, version });
        setIncoming(null);
        setHalo(null);
      },
    });
    timelineRef.current = timeline;

    if (outgoing) {
      if (lightweight) {
        timeline.to(outgoing, { opacity: 0.28, scale: 0.94, duration: 0.5, ease: "power2.in" }, 0);
      } else {
        timeline.to(outgoing, { scale: 0.94, filter: "blur(8px)", duration: 0.5, ease: "power2.in" }, 0);
      }
    }

    timeline.fromTo(
      incomingEl,
      { clipPath: `circle(0% at ${x}px ${y}px)` },
      { clipPath: `circle(150% at ${x}px ${y}px)`, duration: 0.9, ease: "expo.inOut" },
      "<",
    );

    if (haloEl) {
      timeline.fromTo(
        haloEl,
        { scale: 0.8, opacity: 0.9 },
        { scale: 2.1, opacity: 0, duration: 0.65, ease: "power2.out" },
        0,
      );
    }

    if (title) {
      timeline.fromTo(title, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: "power3.out" }, 0.35);
    }

    if (cards.length) {
      timeline.fromTo(
        cards,
        { y: 60, rotateX: -25, opacity: 0 },
        { y: 0, rotateX: 0, opacity: 1, stagger: 0.06, duration: 0.72, ease: "back.out(1.6)" },
        "-=0.4",
      );
    }

    return () => {
      timeline.kill();
      if (timelineRef.current === timeline) timelineRef.current = null;
    };
  }, [incoming]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return;
      }
      const canNavigate = canNavigateRef.current;
      const go = (target: V12PageId): void => {
        if (canNavigate && !canNavigate(target)) return;
        const request = requestPageRef.current;
        if (request) request(target);
        else ouvrir(target);
      };
      const map: Record<string, V12PageId> = { "1": "overview", "2": "analytics", "3": "wallet", "4": "live" };
      const direct = map[event.key];
      if (direct) {
        if (canNavigate && !canNavigate(direct)) return;
        event.preventDefault();
        go(direct);
        return;
      }

      const order = V12_PAGE_ORDER.filter((page) => !canNavigate || canNavigate(page));
      if (order.length === 0) return;

      const desktop = typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(min-width: 768px)").matches
        : true;
      const goesBack = desktop ? event.key === "ArrowUp" : event.key === "ArrowLeft";
      const goesForward = desktop ? event.key === "ArrowDown" : event.key === "ArrowRight";
      if (!goesBack && !goesForward) return;

      const currentIndex = order.indexOf(activeRef.current.page);
      const safeIndex = currentIndex >= 0 ? currentIndex : 0;
      const step = goesForward ? 1 : -1;
      const nextIndex = (safeIndex + step + order.length) % order.length;
      const nextPage = order[nextIndex];
      if (!nextPage) return;
      event.preventDefault();
      go(nextPage);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ouvrir]);

  useEffect(() => {
    return () => {
      timelineRef.current?.kill();
      timelineRef.current = null;
      busyRef.current = false;
    };
  }, []);

  return {
    active,
    incoming,
    halo,
    isTransitioning: incoming !== null,
    stageRef,
    haloRef,
    ouvrir,
  };
}

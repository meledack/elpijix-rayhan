import { AnimatePresence, motion, type HTMLMotionProps } from "framer-motion";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { sfx } from "../../lib/audio";
import { hapticPress } from "../../lib/native";

interface Burst { id: number; x: number; y: number }
interface Confirmation { id: number; text: string; badge?: string }

export function emitConfirmation(text: string, badge?: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("elpijix:confirm", { detail: { text, badge } }));
}

function Spark({ index }: { index: number }) {
  const angle = index * (Math.PI * 2 / 6);
  const distance = 26 + (index % 3) * 12;
  return <motion.span
    className="absolute left-0 top-0 h-1.5 w-1.5 rounded-full"
    style={{ background: index % 2 ? "#0284C7" : "#16A34A", boxShadow: "0 0 8px currentColor" }}
    initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
    animate={{ x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, opacity: 0, scale: .3 }}
    transition={{ duration: .45, ease: "easeOut" }}
  />;
}

function BurstView({ burst }: { burst: Burst }) {
  return <div className="absolute" style={{ left: burst.x, top: burst.y }}>
    {[0, 1].map((ring) => <motion.span
      key={ring}
      className="absolute left-0 top-0 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
      style={{ borderColor: ring === 0 ? "#16A34A" : "#0284C7" }}
      initial={{ scale: .2, opacity: .85 }}
      animate={{ scale: 2.4 - ring * .35, opacity: 0 }}
      transition={{ duration: .48, ease: "easeOut" }}
    />)}
    {Array.from({ length: 6 }, (_, index) => <div key={index} className="absolute left-0 top-0"><Spark index={index} /></div>)}
  </div>;
}

function ConfirmationBanner({ item }: { item: Confirmation }) {
  return <motion.div
    className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-emerald-300/70 bg-white/95 px-4 py-3 shadow-lift backdrop-blur"
    initial={{ opacity: 0, y: -18, scale: .96 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    exit={{ opacity: 0, y: -14, scale: .97 }}
    transition={{ type: "spring", stiffness: 380, damping: 28 }}
    role="status"
  >
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-melon-dark" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <motion.path d="M20 6 9 17l-5-5" strokeDasharray={24} initial={{ strokeDashoffset: 24 }} animate={{ strokeDashoffset: 0 }} transition={{ duration: .4, ease: "easeOut" }} />
    </svg>
    <span className="text-xs font-bold text-slate-900">{item.text}</span>
    {item.badge ? <span className="rounded-full bg-gradient-to-r from-emerald-50 to-sky-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">{item.badge}</span> : null}
  </motion.div>;
}

function useConfirmation(): { items: Confirmation[] } {
  const [items, setItems] = useState<Confirmation[]>([]);
  useEffect(() => {
    const onConfirm = (event: Event): void => {
      const detail = (event as CustomEvent<{ text: string; badge?: string }>).detail;
      const item: Confirmation = { id: Date.now() + Math.random(), text: detail.text, badge: detail.badge };
      setItems((current) => [...current.slice(-2), item]);
      document.querySelectorAll<HTMLElement>("[data-kpi-card]").forEach((element) => {
        element.classList.remove("kpi-pulse");
        void element.offsetWidth;
        element.classList.add("kpi-pulse");
        window.setTimeout(() => element.classList.remove("kpi-pulse"), 720);
      });
      window.dispatchEvent(new Event("elpijix:pulse"));
      window.setTimeout(() => setItems((current) => current.filter((entry) => entry.id !== item.id)), 2600);
    };
    window.addEventListener("elpijix:confirm", onConfirm);
    return () => window.removeEventListener("elpijix:confirm", onConfirm);
  }, []);
  return { items };
}

export function GlobalClickFeedbackLayer() {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const { items } = useConfirmation();

  useEffect(() => {
    const onDown = (event: PointerEvent): void => {
      sfx.playNavTick();
      void hapticPress();
      const burst: Burst = { id: Date.now() + Math.random(), x: event.clientX, y: event.clientY };
      setBursts((current) => [...current.slice(-5), burst]);
      window.setTimeout(() => setBursts((current) => current.filter((entry) => entry.id !== burst.id)), 480);
    };
    window.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onDown);
    };
  }, []);

  return <div className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden" aria-hidden="true">
    <AnimatePresence>{bursts.map((burst) => <BurstView key={burst.id} burst={burst} />)}</AnimatePresence>
    <div className="pointer-events-none absolute left-1/2 top-20 flex -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence>{items.map((item) => <ConfirmationBanner key={item.id} item={item} />)}</AnimatePresence>
    </div>
  </div>;
}

export function TactileCard({ children, className, delay = 0, ...rest }: HTMLMotionProps<"div"> & { delay?: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    element.style.setProperty("--spotlight-x", `${event.clientX - rect.left}px`);
    element.style.setProperty("--spotlight-y", `${event.clientY - rect.top}px`);
  };
  return <motion.div
    {...rest}
    ref={ref}
    className={`tactile-card ${typeof className === "string" ? className : ""}`}
    onPointerMove={onPointerMove}
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay }}
    whileHover={{ y: -3, scale: 1.01 }}
    whileTap={{ scale: .985 }}
  >{children}</motion.div>;
}

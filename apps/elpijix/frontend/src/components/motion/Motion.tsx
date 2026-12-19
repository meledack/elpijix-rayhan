import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, type Transition } from "framer-motion";
import { formatCurrency, formatNumber } from "../../lib/format";

function easeOutQuart(t: number): number { return 1 - Math.pow(1 - t, 4); }

export function AnimatedCounter({
  value,
  prefix = "",
  suffix = "",
  format = "number",
  digits = 0,
  className = "",
  duration = 1200,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  format?: "currency" | "number" | "percent" | string;
  digits?: number;
  className?: string;
  duration?: number;
}) {
  const safeValue = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState(0);
  const previous = useRef(0);
  const [pulse, setPulse] = useState(false);
  const [flash, setFlash] = useState<null | "emerald" | "rose">(null);
  const mounted = useRef(false);

  useEffect(() => {
    const from = mounted.current ? previous.current : 0;
    const started = performance.now();
    let frame = 0;
    setPulse(true);
    if (safeValue !== previous.current) {
      setFlash(safeValue > previous.current ? "emerald" : "rose");
    }
    const render = (time: number) => {
      const progress = Math.min(1, (time - started) / duration);
      const eased = easeOutQuart(progress);
      setDisplay(from + (safeValue - from) * eased);
      if (progress < 1) frame = requestAnimationFrame(render);
      else { previous.current = safeValue; setDisplay(safeValue); setFlash(null); }
    };
    frame = requestAnimationFrame(render);
    const pulseTimer = window.setTimeout(() => setPulse(false), 500);
    const flashTimer = window.setTimeout(() => setFlash(null), 600);
    mounted.current = true;
    return () => { cancelAnimationFrame(frame); window.clearTimeout(pulseTimer); window.clearTimeout(flashTimer); };
  }, [safeValue, duration]);

  let rendered = formatNumber(display, digits);
  if (format === "currency") rendered = formatCurrency(display, digits);
  else if (format === "percent") rendered = `${formatNumber(display, digits)}%`;
  return (
    <motion.span
      className={`relative inline-block ${className}`}
      animate={{ scale: pulse ? [1, 1.04, 1] : 1 }}
      transition={{ duration: 0.45 }}
      style={{ display: "inline-block", fontVariantNumeric: "tabular-nums" }}
      aria-label={`${prefix}${rendered}${suffix}`}
    >
      {prefix}{rendered}{suffix}
      {flash ? <motion.span
        className="pointer-events-none absolute inset-0 rounded-2xl"
        initial={{ opacity: 0.5 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 0.6 }}
        style={{ background: flash === "emerald" ? "rgba(22,163,74,0.18)" : "rgba(219,39,119,0.18)" }}
      /> : null}
    </motion.span>
  );
}

function DigitColumn({ digit }: { digit: string }) {
  const numeric = Number(digit);
  const transition: Transition = { type: "spring", stiffness: 280, damping: 26, mass: 0.8 };
  return (
    <span className="inline-block h-[1.18em] w-[0.62em] overflow-hidden align-bottom" aria-hidden="true">
      <motion.span className="flex flex-col" animate={{ y: `-${numeric * 1.18}em` }} transition={transition} style={{ willChange: "transform" }}>
        {Array.from({ length: 10 }, (_, number) => <span key={number} className="h-[1.18em] leading-[1.18em]">{number}</span>)}
      </motion.span>
    </span>
  );
}

export function OdometerDigits({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  className = "",
}: { value: number; prefix?: string; suffix?: string; decimals?: number; className?: string }) {
  const safe = Math.max(0, Number.isFinite(value) ? value : 0);
  const [integerPart = "0", fractionPart = ""] = safe.toFixed(decimals).split(".");
  const groupedInteger = Number(integerPart).toLocaleString("id-ID").replace(/\u00a0/g, "");
  const characters = `${groupedInteger}${decimals ? `.${fractionPart}` : ""}`.split("");
  return (
    <span className={`inline-flex items-baseline tabular-nums ${className}`} aria-label={`${prefix}${safe.toFixed(decimals)}${suffix}`} role="text">
      {prefix ? <span aria-hidden="true">{prefix}</span> : null}
      {characters.map((character, index) => /\d/.test(character) ? <DigitColumn key={`${index}-${character}`} digit={character} /> : <span key={`${index}-${character}`} aria-hidden="true">{character}</span>)}
      {suffix ? <span aria-hidden="true">{suffix}</span> : null}
    </span>
  );
}

export function SplitRevealHeading({ text, className = "", tag = "h1" }: { text: string; className?: string; tag?: "h1" | "h2" | "h3" | "p" }) {
  const [visible, setVisible] = useState(false);
  const root = useRef<HTMLDivElement | null>(null);
  const words = text.split(" ");

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) setVisible(true); }, { threshold: 0.15 });
    if (root.current) observer.observe(root.current);
    const timer = window.setTimeout(() => setVisible(true), 1500);
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, []);

  const content = words.map((word, index) => (
    <motion.span
      key={`${word}-${index}`}
      className="mr-[0.22em] inline-block overflow-hidden pb-1 align-bottom"
      initial={false}
    >
      <motion.span
        className="inline-block origin-top"
        initial={{ y: "100%", opacity: 0, filter: "blur(8px)" }}
        animate={visible ? { y: "0%", opacity: 1, filter: "blur(0px)" } : { y: "100%", opacity: 0, filter: "blur(8px)" }}
        transition={{ duration: 0.65, delay: index * 0.035, ease: [0.22, 1, 0.36, 1] }}
      >
        {word}
      </motion.span>
    </motion.span>
  ));
  const props = { className };
  return <div ref={root}>{tag === "h1" ? <h1 {...props}>{content}</h1> : tag === "h2" ? <h2 {...props}>{content}</h2> : tag === "h3" ? <h3 {...props}>{content}</h3> : <p {...props}>{content}</p>}</div>;
}

export function AnimatedRoleGreeting({ roleKey, text, className = "" }: { roleKey: string; text: string; className?: string }) {
  return (
    <AnimatePresence mode="wait">
      <motion.div key={`${roleKey}-${text}`} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.25 }} className={className}>
        {text}
      </motion.div>
    </AnimatePresence>
  );
}

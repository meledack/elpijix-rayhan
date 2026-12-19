import { motion, type Transition } from "framer-motion";
import { useEffect, useState } from "react";
import { sfx } from "../../lib/audio";

export function LpgEmblem({ size = 88, layoutId }: { size?: number; layoutId?: string }) {
  return (
    <motion.svg layoutId={layoutId} width={size} height={size} viewBox="0 0 88 88" className="overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id="elpijix-emblem" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#16A34A" /><stop offset="1" stopColor="#0284C7" /></linearGradient>
        <linearGradient id="elpijix-flame" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#0284C7" /><stop offset="1" stopColor="#38BDF8" /></linearGradient>
      </defs>
      <motion.rect x="3" y="3" width="82" height="82" rx="23" fill="url(#elpijix-emblem)" initial={{ scale: .85 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 12 }} />
      <rect x="18" y="35" width="34" height="39" rx="7" fill="white" opacity=".94" />
      <rect x="18" y="35" width="34" height="7" rx="3" fill="#0F172A" opacity=".18" />
      <rect x="24" y="48" width="22" height="3" rx="1.5" fill="#16A34A" />
      <rect x="24" y="55" width="22" height="3" rx="1.5" fill="#0284C7" />
      <rect x="31" y="28" width="8" height="9" rx="2" fill="#CBD5E1" />
      <rect x="33" y="23" width="4" height="8" rx="2" fill="#64748B" />
      <path d="M65 52c4-4 7-8 5-13-1-5-5-4-5-8 0-3 4-5 4-5-1-6-7-7-10-4-2-4-6-4-7 0-5-4-10-1-9 4-4 2-4 6 1 8 4 2 8 1 8-3 0-3-2-5-3-6 4 2 5 4 4 7-1 3-5 2-4-1-3 3-2 7 2 8 4 1 7-1 7-5 0-2-1-3-2-4 4 1 8 5 8 9 0 5-4 9-9 9Z" fill="url(#elpijix-flame)" />
      <circle cx="61" cy="42" r="2.4" fill="#FFFFFF" opacity=".9" />
    </motion.svg>
  );
}

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    setReduceMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    sfx.playElasticSplash();
    const timer = window.setTimeout(() => { setLeaving(true); window.setTimeout(onDone, 380); }, reduceMotion ? 600 : 1750);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  const skip = (): void => { setLeaving(true); window.setTimeout(onDone, 300); };
  const spring: Transition = { type: "spring", stiffness: 260, damping: 12 };
  return (
    <motion.div className="app-grid-texture fixed inset-0 z-[100] grid place-items-center aurora-mint" initial={{ opacity: 0 }} animate={{ opacity: leaving ? 0 : 1, scale: leaving ? 1.04 : 1 }} transition={{ duration: .38 }} onClick={skip} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") skip(); }} aria-label="Lewati splash screen">
      <div className="relative grid place-items-center">
        <div className="splash-ring-melon h-28 w-28" style={{ animationDelay: ".15s" }} />
        <div className="splash-ring-flame h-28 w-28" style={{ animationDelay: ".5s" }} />
        <div className="splash-ring h-28 w-28" style={{ animationDelay: "1s" }} />
        <motion.div initial={{ scale: 0.4, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={spring}>
          <LpgEmblem size={92} layoutId="elpijix-emblem" />
        </motion.div>
        <motion.div className="mt-7 text-center" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduceMotion ? 0 : .35, duration: .45 }}>
          <motion.h1 className="text-3xl font-black tracking-[-.03em] text-slate-950" initial={{ opacity: 0, y: "100%" }} animate={{ opacity: 1, y: "0%" }} transition={{ delay: reduceMotion ? 0 : .42, ...spring }}>E-LPG Rayhan</motion.h1>
          <p className="mt-3 text-[11px] font-bold tracking-[0.32em] text-slate-500" style={{ animationDelay: reduceMotion ? undefined : "0.9s" }}>PANGKALAN GAS PINTAR · SATU DASBOR</p>
          <p className="mt-4 text-xs text-slate-400">Ketuk untuk lanjut</p>
        </motion.div>
      </div>
    </motion.div>
  );
}

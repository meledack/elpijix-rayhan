import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { BRAND } from "@/lib/constants";
import { sfx } from "@/lib/audio";

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [visible, setVisible] = useState(true);
  const [progress, setProgress] = useState(0);
  const reduced = useReducedMotion();

  const finish = useCallback(() => {
    setVisible(false);
    window.setTimeout(onDone, 620);
  }, [onDone]);

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem("elpg-splash-seen") === "1";
    } catch {
      seen = false;
    }
    if (seen) {
      setVisible(false);
      onDone();
      return;
    }
    try {
      sessionStorage.setItem("elpg-splash-seen", "1");
    } catch {
      /* noop */
    }
    sfx.play("boot");
    const started = performance.now();
    const duration = reduced ? 900 : 2350;
    let frame = 0;
    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - started) / duration);
      setProgress(Math.round(elapsed * 100));
      if (elapsed < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        window.setTimeout(finish, 260);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [finish, onDone, reduced]);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          key="splash"
          className="fixed inset-0 z-[200] flex flex-col items-center justify-center overflow-hidden bg-void"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.04, filter: "blur(14px)" }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="pointer-events-none absolute inset-0 bg-mesh-ambient" />
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-teal/10" />
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-[360px] w-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyber/10" />
          <div className="scanlines pointer-events-none absolute inset-0" />

          <div className="relative z-10 flex flex-col items-center px-6">
            <motion.div
              initial={{ scale: 0.4, opacity: 0, rotate: -18 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 220, damping: 14, mass: 0.9 }}
              className="relative mb-8 flex h-24 w-24 items-center justify-center"
            >
              <motion.span
                className="absolute inset-0 rounded-[28px] border border-teal/30"
                animate={{ rotate: 360 }}
                transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
              />
              <motion.span
                className="absolute inset-2 rounded-[22px] border border-violet/25"
                animate={{ rotate: -360 }}
                transition={{ duration: 24, repeat: Infinity, ease: "linear" }}
              />
              <motion.span
                className="absolute inset-0 rounded-[28px] bg-teal/20 blur-xl"
                animate={{ scale: [0.85, 1.15, 0.85], opacity: [0.4, 0.75, 0.4] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
              />
              <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-gradient-to-br from-abyss to-void shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]">
                <span className="neon-text font-display text-2xl font-bold tracking-tighter">E</span>
                <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-teal shadow-[0_0_12px_rgba(0,245,212,0.9)]" />
              </div>
            </motion.div>

            <motion.h1
              initial={{ y: 26, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.18, type: "spring", stiffness: 160, damping: 18 }}
              className="text-center font-display text-3xl font-bold tracking-tight text-white sm:text-4xl"
            >
              E-LPG <span className="neon-text">RAYHAN</span>
            </motion.h1>
            <motion.p
              initial={{ y: 18, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.55 }}
              className="mt-3 text-center font-mono text-[10px] uppercase tracking-[0.34em] text-slate-500"
            >
              {BRAND.tagline}
            </motion.p>

            <div className="mt-10 flex h-10 items-end gap-1.5" aria-hidden>
              {[0, 1, 2, 3, 4, 5, 6].map((bar) => (
                <motion.span
                  key={bar}
                  className="w-2 rounded-full bg-gradient-to-t from-teal/30 via-teal to-cyber"
                  initial={{ height: 8, opacity: 0.4 }}
                  animate={{ height: [10, 26 + (bar % 3) * 8, 14, 34 - (bar % 4) * 5, 10], opacity: 1 }}
                  transition={{
                    duration: 1.5,
                    repeat: Infinity,
                    delay: bar * 0.09,
                    ease: "easeInOut",
                  }}
                />
              ))}
            </div>

            <div className="mt-8 w-64 max-w-[70vw]">
              <div className="h-1 overflow-hidden rounded-full bg-white/5">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-teal via-cyber to-violet shadow-[0_0_16px_rgba(0,245,212,0.65)]"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.18em] text-slate-600">
                <span>Memuat telemetry core</span>
                <span className="text-teal/80">{progress.toString().padStart(3, "0")}%</span>
              </div>
            </div>

            <button
              type="button"
              onClick={finish}
              className="mt-8 font-mono text-[9px] uppercase tracking-[0.24em] text-slate-600 transition-colors hover:text-teal"
            >
              Lewati animasi
            </button>
          </div>

          <div className="absolute bottom-6 left-0 right-0 flex items-center justify-center gap-2 font-mono text-[9px] uppercase tracking-[0.2em] text-slate-700">
            <span className="h-1 w-1 rounded-full bg-emerald" />
            Palembang · Indonesia · v{BRAND.version}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/format";
import { sfx } from "@/lib/audio";
import { useUiStore } from "@/stores/uiStore";
import { hapticTap } from "@/lib/native";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

interface NavEngineProps {
  items: NavItem[];
  className?: string;
  inline?: boolean;
  showLabels?: boolean;
}

export function NavEngine({ items, className, inline = false, showLabels = true }: NavEngineProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const navStyle = useUiStore((state) => state.navStyle);
  const activeIndex = Math.max(
    0,
    items.findIndex((item) =>
      item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to),
    ),
  );
  const count = items.length;

  const handleSelect = (item: NavItem) => {
    sfx.play("navigate");
    void hapticTap();
    navigate(item.to);
  };

  const indicator = (() => {
    const base = {
      left: `${(activeIndex / count) * 100}%`,
      width: `${100 / count}%`,
    };
    switch (navStyle) {
      case "liquid_glass":
        return (
          <motion.div
            layoutId="nav-liquid-glass"
            className="absolute inset-y-1 rounded-2xl border border-white/15 bg-gradient-to-br from-white/[0.18] to-white/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_8px_24px_-8px_rgba(0,245,212,0.35)] backdrop-blur-xl"
            style={{ ...base, width: `calc(${100 / count}% - 6px)`, marginLeft: 3 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
          />
        );
      case "neon_lens":
        return (
          <motion.div
            className="absolute inset-y-1 flex items-center justify-center"
            style={base}
            animate={{ x: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
          >
            <motion.span
              layout
              className="h-9 w-[74%] rounded-full bg-gradient-to-r from-teal/35 via-cyber/30 to-violet/35 shadow-[0_0_28px_rgba(0,245,212,0.45)] ring-1 ring-teal/40"
              animate={{ scaleX: [0.82, 1, 0.92], scaleY: [0.9, 1, 0.94] }}
              transition={{ duration: 1.8, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }}
            />
          </motion.div>
        );
      case "bounce":
        return (
          <motion.div
            layoutId="nav-bounce-medallion"
            className="absolute -top-3 z-0 flex h-12 w-12 items-center justify-center rounded-full border border-teal/40 bg-gradient-to-br from-obsidian to-abyss shadow-[0_0_26px_rgba(0,245,212,0.45)]"
            style={{ left: `calc(${(activeIndex / count) * 100}% + ${50 / count}% - 24px)` }}
            transition={{ type: "spring", stiffness: 500, damping: 22 }}
          >
            <span className="absolute inset-1 rounded-full border border-teal/20" />
          </motion.div>
        );
      case "neon_wave":
        return (
          <>
            <motion.div
              layoutId="nav-wave-glow"
              className="absolute inset-y-1 rounded-2xl bg-gradient-to-b from-teal/15 to-transparent"
              style={base}
              transition={{ type: "spring", stiffness: 300, damping: 28 }}
            />
            <svg
              className="pointer-events-none absolute inset-x-0 bottom-0 h-4 w-full"
              viewBox="0 0 100 10"
              preserveAspectRatio="none"
              aria-hidden
            >
              <motion.path
                d={`M 0 8 L ${(activeIndex / count) * 100 + 2} 8 Q ${(activeIndex / count) * 100 + 50 / count} 0 ${((activeIndex + 1) / count) * 100 - 2} 8 L 100 8`}
                fill="none"
                stroke="url(#nav-wave-gradient)"
                strokeWidth="1.4"
                initial={false}
                animate={{
                  d: `M 0 8 L ${(activeIndex / count) * 100 + 2} 8 Q ${(activeIndex / count) * 100 + 50 / count} 0 ${((activeIndex + 1) / count) * 100 - 2} 8 L 100 8`,
                }}
                transition={{ type: "spring", stiffness: 240, damping: 26 }}
              />
              <defs>
                <linearGradient id="nav-wave-gradient" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#00F5D4" stopOpacity="0" />
                  <stop offset="50%" stopColor="#00F5D4" />
                  <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
                </linearGradient>
              </defs>
            </svg>
          </>
        );
      case "spotlight":
        return (
          <motion.div className="absolute inset-y-0" style={base} transition={{ type: "spring", stiffness: 320, damping: 30 }}>
            <span className="absolute inset-x-0 top-0 mx-auto block h-10 w-16 rounded-full bg-teal/25 blur-2xl" />
            <span className="absolute bottom-full left-1/2 h-16 w-24 -translate-x-1/2 rounded-[100%] bg-gradient-to-t from-teal/25 via-cyber/10 to-transparent blur-md" />
            <span className="absolute inset-x-3 bottom-0 h-px bg-gradient-to-r from-transparent via-teal to-transparent" />
          </motion.div>
        );
      case "floating_button":
      default:
        return (
          <motion.div
            layoutId="nav-floating-button"
            className="absolute -top-4 z-0 mx-1 flex h-12 items-center justify-center rounded-2xl border border-teal/35 bg-gradient-to-br from-obsidian via-abyss to-obsidian shadow-[0_10px_36px_-8px_rgba(0,245,212,0.55)]"
            style={{ ...base, width: `calc(${100 / count}% - 10px)`, marginLeft: 5 }}
            transition={{ type: "spring", stiffness: 380, damping: 26 }}
          >
            <span className="absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-teal/80 to-transparent" />
          </motion.div>
        );
    }
  })();

  return (
    <nav
      aria-label="Navigasi utama"
      className={cn(
        inline ? "relative w-full" : "fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] lg:hidden",
        className,
      )}
    >
      <div
        className={cn(
          "relative mx-auto flex items-center",
          inline ? "max-w-xl" : "max-w-md",
          navStyle === "liquid_glass" && "rounded-2xl border border-white/12 bg-obsidian/75 shadow-[0_18px_60px_-18px_rgba(0,0,0,0.85)] backdrop-blur-2xl",
          navStyle === "neon_lens" && "rounded-full border border-teal/20 bg-gradient-to-b from-abyss/90 to-void/95 shadow-[0_0_44px_-10px_rgba(0,245,212,0.35)] backdrop-blur-xl",
          navStyle === "bounce" && "mt-3 rounded-2xl border border-white/10 bg-obsidian/85 shadow-2xl backdrop-blur-xl",
          navStyle === "neon_wave" && "rounded-2xl border border-cyber/20 bg-abyss/80 shadow-[0_0_38px_-12px_rgba(59,130,246,0.4)] backdrop-blur-xl",
          navStyle === "spotlight" && "overflow-visible rounded-2xl border border-white/8 bg-void/90 shadow-2xl backdrop-blur-2xl",
          navStyle === "floating_button" && "mt-4 rounded-2xl border border-white/10 bg-obsidian/80 shadow-2xl backdrop-blur-xl",
        )}
      >
        <div className="relative flex w-full items-center px-1.5 py-1.5">
          {indicator}
          {items.map((item, index) => {
            const active = index === activeIndex;
            const Icon = item.icon;
            const isFloating = navStyle === "floating_button" && active;
            const isBounce = navStyle === "bounce" && active;
            return (
              <button
                key={item.to}
                type="button"
                onClick={() => handleSelect(item)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "touch-target relative z-10 flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-2 transition-colors duration-200",
                  active ? "text-teal" : "text-slate-500 hover:text-slate-300",
                  navStyle === "spotlight" && active && "text-white",
                )}
              >
                <motion.span
                  animate={
                    isBounce
                      ? { y: [-16, -22, -16], scale: 1.08 }
                      : isFloating
                        ? { y: -28, scale: 1.12 }
                        : { y: 0, scale: 1 }
                  }
                  transition={
                    isBounce
                      ? { duration: 2.4, repeat: Infinity, ease: "easeInOut" }
                      : { type: "spring", stiffness: 380, damping: 22 }
                  }
                  className={cn("relative flex items-center justify-center", isFloating && "text-teal")}
                >
                  <Icon className={cn("h-[19px] w-[19px]", active && navStyle !== "bounce" && "drop-shadow-[0_0_8px_rgba(0,245,212,0.7)]")} strokeWidth={active ? 2.2 : 1.7} />
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-crimson px-1 font-mono text-[9px] font-bold text-white shadow-[0_0_10px_rgba(255,59,107,0.7)]">
                      {item.badge > 9 ? "9+" : item.badge}
                    </span>
                  ) : null}
                </motion.span>
                {showLabels ? (
                  <span
                    className={cn(
                      "text-[9px] font-semibold tracking-[0.06em] transition-all duration-200",
                      isFloating || isBounce ? "translate-y-0 opacity-100" : "opacity-80",
                    )}
                  >
                    {item.label}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

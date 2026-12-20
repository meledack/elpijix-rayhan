import { motion, type Transition } from "framer-motion";
import { BrainCircuit, CalendarClock, Home, ListChecks, Navigation, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { cn } from "../../lib/format";
import { sfx } from "../../lib/audio";
import { hapticPress } from "../../lib/native";
import { ROLE_META } from "../../lib/roles";
import { useAuthStore } from "../../stores/authStore";
import type { Role } from "../../types";
import { LisaFace } from "../lisa/LisaAvatar";

export interface NavItem { to: string; label: string; short: string; icon: typeof Home }

const LISA_ITEM: NavItem = { to: "/app/lisa", label: "LISA AI", short: "LISA", icon: BrainCircuit };

/** Navigasi bawah mengikuti peran sesi; tidak ada menu peran lain yang ditampilkan. */
const ROLE_NAV: Record<Role, Array<NavItem | "lisa">> = {
  admin: [
    { to: "/app", label: "Beranda", short: "Home", icon: Home },
    { to: "/app/transactions", label: "Transaksi & Stok", short: "Transaksi", icon: ListChecks },
    { to: "/app/tracking", label: "Lacak Pengantaran", short: "Lacak", icon: Navigation },
    "lisa",
    { to: "/app/ml", label: "Prediksi ML", short: "Prediksi", icon: BrainCircuit },
    { to: "/app/planning", label: "Target & Budget", short: "Target", icon: CalendarClock },
    { to: "/app/audit", label: "Audit & Pengawasan", short: "Audit", icon: ShieldCheck },
  ],
  petugas: [
    { to: "/app", label: "Beranda", short: "Home", icon: Home },
    { to: "/app/transactions", label: "Kasir & Stok", short: "Kasir", icon: ListChecks },
    { to: "/app/tracking", label: "Lacak Pengantaran", short: "Lacak", icon: Navigation },
    "lisa",
    { to: "/app/ml", label: "Prediksi Operasional", short: "Prediksi", icon: BrainCircuit },
    { to: "/app/planning", label: "Target Pangkalan", short: "Target", icon: CalendarClock },
  ],
  warga: [
    { to: "/app", label: "Beranda", short: "Home", icon: Home },
    { to: "/app/transactions", label: "Belanja & Pesanan", short: "Belanja", icon: ListChecks },
    { to: "/app/tracking", label: "Lacak Pengantaran", short: "Lacak", icon: Navigation },
    "lisa",
    { to: "/app/ml", label: "Simulasi Hemat", short: "Simulasi", icon: BrainCircuit },
    { to: "/app/planning", label: "Target Keluarga", short: "Target", icon: CalendarClock },
  ],
};

export function navForRole(role: Role): NavItem[] {
  return ROLE_NAV[role].map((entry) => (entry === "lisa" ? LISA_ITEM : entry));
}

const spring: Transition = { type: "spring", stiffness: 380, damping: 28, mass: 0.9 };

function activeFor(item: NavItem, pathname: string): boolean {
  if (item.to === "/app") return pathname === "/app";
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export function UnifiedNavDock() {
  const location = useLocation();
  const navigate = useNavigate();
  const role = useAuthStore((state) => state.user?.role) ?? "warga";
  const meta = ROLE_META[role];
  const ordered = navForRole(role);
  const lisaActive = activeFor(LISA_ITEM, location.pathname);
  const activeIndex = Math.max(0, ordered.findIndex((item) => activeFor(item, location.pathname)));
  const many = ordered.length > 5;

  const select = (to: string): void => {
    sfx.playNavTick();
    void hapticPress();
    navigate(to);
  };

  const renderTab = (item: NavItem, index: number): ReactNode => {
    const active = index === activeIndex;
    const Icon = item.icon;
    const isLisa = item.to === LISA_ITEM.to;
    if (isLisa) {
      return (
        <button
          key={item.to}
          type="button"
          onClick={() => select(item.to)}
          aria-label="Buka LISA AI"
          aria-current={lisaActive ? "page" : undefined}
          className="group relative z-20 flex h-full min-w-0 flex-col items-center justify-center gap-0.5"
        >
          <span className={cn("relative grid h-11 w-11 place-items-center overflow-hidden rounded-full border transition", lisaActive ? "border-emerald-300/80 shadow-[0_0_22px_rgba(22,163,74,0.55)]" : "border-emerald-400/50 shadow-[0_0_16px_rgba(22,163,74,0.35)] group-hover:shadow-[0_0_24px_rgba(22,163,74,0.55)]")}>
            {lisaActive ? <span className="lisa-float-ring" /> : null}
            <LisaFace emotion={lisaActive ? "happy" : "neutral"} size={40} className="relative z-10 border-0" />
          </span>
          <span className={cn("relative z-10 text-[8px] font-bold", lisaActive ? "text-white" : "text-emerald-200")}>{item.short}</span>
        </button>
      );
    }
    return (
      <button
        key={item.to}
        type="button"
        onClick={() => select(item.to)}
        title={item.label}
        className={cn(
          "relative flex min-w-0 flex-col items-center justify-center gap-1 rounded-[18px] px-1 py-2.5 text-[10px] font-semibold transition",
          active ? "text-white" : "text-slate-400 hover:text-slate-200",
        )}
        aria-current={active ? "page" : undefined}
      >
        {active ? (
          <motion.span
            layoutId="elpijix-dock-pill"
            className="absolute inset-1 rounded-full border border-emerald-300/50 bg-gradient-to-r from-emerald-400/25 to-sky-400/25 backdrop-blur-xl shadow-[0_0_18px_rgba(16,185,129,0.35)]"
            transition={spring}
          />
        ) : null}
        <span className="relative z-10 grid h-5 w-5 place-items-center">
          <Icon className={cn("h-4 w-4", active && "h-5 w-5")} />
        </span>
        <span className="relative z-10 truncate">{item.short}</span>
      </button>
    );
  };

  return (
    <nav
      className={cn(
        "fixed bottom-4 left-1/2 z-50 h-[70px] -translate-x-1/2 rounded-full border border-emerald-400/30 bg-[#0F172A] p-2 shadow-[0_14px_34px_rgba(15,23,42,0.35)]",
        many ? "w-[min(94vw,660px)]" : "w-[min(92vw,560px)]",
      )}
      aria-label={`Navigasi utama ${meta.portalLabel}`}
    >
      <svg className="pointer-events-none absolute inset-x-5 top-0 h-6 w-[calc(100%-2.5rem)] overflow-visible" viewBox="0 0 520 24" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="dock-neon-wave" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#0284C7" stopOpacity="0.15" />
            <stop offset="50%" stopColor="#22D3EE" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#16A34A" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        <motion.path
          d="M0 18 Q130 2 260 12 T520 8"
          fill="none"
          stroke="url(#dock-neon-wave)"
          strokeWidth="2"
          strokeLinecap="round"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.1, ease: "easeOut" }}
        />
        <motion.path
          d="M0 18 Q130 2 260 12 T520 8"
          fill="none"
          stroke="#22D3EE"
          strokeWidth="1"
          strokeLinecap="round"
          strokeDasharray="14 26"
          animate={{ strokeDashoffset: [-40, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "linear" }}
          opacity={0.75}
        />
      </svg>
      <div className="relative grid h-full items-stretch" style={{ gridTemplateColumns: `repeat(${ordered.length}, minmax(0, 1fr))` }}>
        {ordered.map((item, index) => renderTab(item, index))}
      </div>
    </nav>
  );
}

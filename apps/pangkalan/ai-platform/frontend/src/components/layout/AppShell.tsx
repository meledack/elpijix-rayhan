import { motion } from "framer-motion";
import {
  Activity,
  ArrowLeftRight,
  Bell,
  BrainCircuit,
  Command,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Map,
  NotebookPen,
  Radio,
  Repeat,
  Settings,
  Sparkles,
  Target,
  Volume2,
  VolumeX,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { cn, initials } from "@/lib/format";
import { BRAND } from "@/lib/constants";
import { configureAudio, sfx } from "@/lib/audio";
import { useAuthStore } from "@/stores/authStore";
import { useUiStore } from "@/stores/uiStore";
import { useDashboard } from "@/hooks/queries";
import { hapticTap } from "@/lib/native";
import { NavEngine, type NavItem } from "./NavEngine";
import { CommandPalette } from "./CommandPalette";

const PRIMARY = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/app/transactions", label: "Transaksi", icon: ArrowLeftRight },
  { to: "/app/budgets", label: "Budget", icon: Wallet },
  { to: "/app/goals", label: "Target", icon: Target },
  { to: "/app/recurring", label: "Recurring", icon: Repeat },
];

const INTELLIGENCE = [
  { to: "/app/lisa", label: "LISA AI", icon: Sparkles, special: true },
  { to: "/app/ml", label: "ML Studio", icon: BrainCircuit },
];

const SYSTEM = [
  { to: "/app/reports", label: "Reports", icon: Activity },
  { to: "/app/pangkalan", label: "Pangkalan", icon: Map },
  { to: "/app/payments", label: "Payments", icon: CreditCard },
  { to: "/app/notes", label: "Notes", icon: NotebookPen },
  { to: "/app/settings", label: "Settings", icon: Settings },
];

const MOBILE_ITEMS: NavItem[] = [
  { to: "/app", label: "Home", icon: LayoutDashboard },
  { to: "/app/transactions", label: "Transaksi", icon: ArrowLeftRight },
  { to: "/app/lisa", label: "LISA", icon: Sparkles },
  { to: "/app/budgets", label: "Budget", icon: Wallet },
  { to: "/app/ml", label: "ML", icon: BrainCircuit },
];

const PAGE_TITLES: Record<string, { title: string; eyebrow: string }> = {
  "/app": { title: "Telemetry Dashboard", eyebrow: "Command Center" },
  "/app/transactions": { title: "Transaction Ledger", eyebrow: "Cashflow Records" },
  "/app/budgets": { title: "Budget Matrix", eyebrow: "Guardrails" },
  "/app/goals": { title: "Savings Targets", eyebrow: "Goal Engine" },
  "/app/recurring": { title: "Recurring Rules", eyebrow: "Automation" },
  "/app/lisa": { title: "LISA Conversation Studio", eyebrow: "Two-Way AI" },
  "/app/ml": { title: "ML Analytics Studio", eyebrow: "Four Pillars" },
  "/app/reports": { title: "Reports & Audit", eyebrow: "Traceability" },
  "/app/pangkalan": { title: "Pangkalan Network", eyebrow: "Leaflet + Three.js" },
  "/app/payments": { title: "Payment Hub", eyebrow: "Midtrans + Xendit" },
  "/app/notes": { title: "Journal & Notes", eyebrow: "Tiptap Rich Text" },
  "/app/settings": { title: "System Preferences", eyebrow: "Control Surface" },
};

function SidebarLink({
  to,
  label,
  icon: Icon,
  end,
  special,
  active,
}: {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  special?: boolean;
  active: boolean;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={() => {
        sfx.play("navigate");
        void hapticTap();
      }}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors duration-200",
        active ? "text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200",
      )}
    >
      {active ? (
        <motion.span
          layoutId="sidebar-active"
          className={cn(
            "absolute inset-0 rounded-xl border",
            special
              ? "border-violet/30 bg-gradient-to-r from-violet/15 via-cyber/10 to-transparent"
              : "border-teal/25 bg-gradient-to-r from-teal/12 via-teal/5 to-transparent",
          )}
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
        />
      ) : null}
      <span
        className={cn(
          "relative z-10 flex h-8 w-8 items-center justify-center rounded-lg border transition-colors",
          active
            ? special
              ? "border-violet/30 bg-violet/15 text-violet-300"
              : "border-teal/30 bg-teal/10 text-teal"
            : "border-white/5 bg-white/[0.03] text-slate-500 group-hover:text-slate-300",
        )}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="relative z-10 flex-1 font-medium">{label}</span>
      {special ? (
        <span className="relative z-10 h-1.5 w-1.5 rounded-full bg-teal shadow-[0_0_10px_rgba(0,245,212,0.9)]" />
      ) : null}
    </NavLink>
  );
}

function NavSection({
  label,
  items,
  pathname,
}: {
  label?: string;
  items: { to: string; label: string; icon: typeof LayoutDashboard; end?: boolean; special?: boolean }[];
  pathname: string;
}) {
  return (
    <div className="space-y-1">
      {label ? <p className="label-eyebrow mb-2 px-3">{label}</p> : null}
      {items.map((item) => (
        <SidebarLink
          key={item.to}
          {...item}
          active={item.end ? pathname === item.to : pathname.startsWith(item.to)}
        />
      ))}
    </div>
  );
}

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const audioEnabled = useUiStore((state) => state.audioEnabled);
  const toggleAudio = useUiStore((state) => state.toggleAudio);
  const setCommandOpen = useUiStore((state) => state.setCommandOpen);
  const navStyle = useUiStore((state) => state.navStyle);
  const setNavStyle = useUiStore((state) => state.setNavStyle);
  const toast = useUiStore((state) => state.pushToast);
  const [clock, setClock] = useState(() => new Date());
  const { data: dashboard } = useDashboard(30);
  const page = PAGE_TITLES[location.pathname] ?? { title: "E-LPG Rayhan", eyebrow: "Workspace" };
  const alerts = dashboard?.anomalies.length ?? 0;

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    configureAudio(audioEnabled);
  }, [audioEnabled]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setCommandOpen]);

  const handleAudio = () => {
    toggleAudio();
    const next = !audioEnabled;
    configureAudio(next);
    if (next) {
      sfx.startAmbient();
      sfx.play("toggle");
    }
    toast({
      tone: "info",
      title: next ? "Audio synth aktif" : "Audio dibisukan",
      description: next ? "Web Audio SFX akan berbunyi pada interaksi." : "Semua nada procedural dimatikan.",
    });
  };

  const cycleNavStyle = () => {
    const styles = ["liquid_glass", "neon_lens", "bounce", "neon_wave", "spotlight", "floating_button"] as const;
    const next = styles[(styles.indexOf(navStyle) + 1) % styles.length];
    setNavStyle(next);
    sfx.play("morph");
    void hapticTap();
    toast({ tone: "success", title: `Nav style: ${next.replace("_", " ")}`, description: "Gaya navigasi tersimpan otomatis." });
  };

  const handleLogout = () => {
    sfx.play("whoosh");
    logout();
    navigate("/auth", { replace: true });
  };

  return (
    <div className="app-mesh relative min-h-[100dvh] bg-void">
      <div className="noise-overlay" />

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/[0.06] bg-obsidian/60 backdrop-blur-2xl lg:flex">
        <div className="flex h-20 items-center gap-3 px-5">
          <NavLink to="/app" className="group flex items-center gap-3">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-abyss to-void shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
              <span className="neon-text font-display text-lg font-bold">E</span>
              <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-teal shadow-[0_0_8px_rgba(0,245,212,0.9)]" />
            </div>
            <div>
              <p className="font-display text-sm font-bold tracking-tight text-white">
                E-LPG <span className="neon-text">RAYHAN</span>
              </p>
              <p className="font-mono text-[8px] uppercase tracking-[0.26em] text-slate-500">AI Finance OS</p>
            </div>
          </NavLink>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4 scrollbar-none">
          <NavSection items={PRIMARY} pathname={location.pathname} />
          <NavSection label="Intelligence" items={INTELLIGENCE} pathname={location.pathname} />
          <NavSection label="System" items={SYSTEM} pathname={location.pathname} />
        </nav>

        <div className="space-y-3 border-t border-white/5 p-3">
          <button
            type="button"
            onClick={cycleNavStyle}
            className="flex w-full items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5 text-left transition-colors hover:border-teal/20 hover:bg-teal/5"
          >
            <span>
              <span className="block font-mono text-[8px] uppercase tracking-[0.2em] text-slate-500">Nav Engine</span>
              <span className="mt-0.5 block text-xs font-medium text-slate-300">{navStyle.replace(/_/g, " ")}</span>
            </span>
            <Radio className="h-3.5 w-3.5 text-teal/70" />
          </button>

          <div className="flex items-center gap-2.5 rounded-xl border border-white/5 bg-white/[0.02] p-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-teal/25 to-violet/25 font-display text-xs font-bold text-teal">
              {initials(user?.name ?? "EL")}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-200">{user?.name ?? "Demo User"}</p>
              <p className="truncate font-mono text-[9px] text-slate-500">{user?.email ?? "demo@elpgrayhan.test"}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="touch-target flex items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-crimson/10 hover:text-crimson"
              aria-label="Keluar"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          <p className="px-1 font-mono text-[8px] uppercase tracking-[0.18em] text-slate-700">
            {BRAND.name} v{BRAND.version} · {dashboard ? "SYNCED" : "OFFLINE CACHE"}
          </p>
        </div>
      </aside>

      <div className="relative z-10 lg:pl-64">
        <header className="safe-top sticky top-0 z-20 border-b border-white/[0.06] bg-void/70 px-4 pb-3 backdrop-blur-2xl sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-3">
              <NavLink to="/app" className="flex items-center gap-2 lg:hidden">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-abyss">
                  <span className="neon-text font-display text-base font-bold">E</span>
                </div>
              </NavLink>
              <div>
                <p className="label-eyebrow hidden sm:block">{page.eyebrow}</p>
                <h1 className="font-display text-lg font-semibold tracking-tight text-white sm:text-xl">{page.title}</h1>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="mr-1 hidden items-center gap-2 rounded-full border border-white/8 bg-white/[0.03] px-3 py-1.5 md:flex">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald opacity-60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald" />
                </span>
                <span className="font-mono text-[10px] tabular-nums tracking-wider text-slate-400">
                  {clock.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" })} WIB
                </span>
              </div>

              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                className="touch-target hidden items-center gap-2 rounded-xl border border-white/8 bg-white/[0.03] px-3 text-slate-400 transition-colors hover:border-teal/20 hover:text-teal sm:flex"
                aria-label="Buka command palette"
              >
                <Command className="h-3.5 w-3.5" />
                <span className="font-mono text-[10px]">⌘K</span>
              </button>

              <button
                type="button"
                onClick={handleAudio}
                className="touch-target flex items-center justify-center rounded-xl border border-white/8 bg-white/[0.03] text-slate-400 transition-colors hover:text-teal"
                aria-label={audioEnabled ? "Matikan audio" : "Nyalakan audio"}
              >
                {audioEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => navigate("/app/ml?view=anomalies")}
                className="touch-target relative flex items-center justify-center rounded-xl border border-white/8 bg-white/[0.03] text-slate-400 transition-colors hover:text-crimson"
                aria-label="Lihat critical alerts"
              >
                <Bell className="h-4 w-4" />
                {alerts > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-crimson px-1 font-mono text-[9px] font-bold text-white shadow-[0_0_12px_rgba(255,59,107,0.8)]">
                    {alerts}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => navigate("/app/settings")}
                className="ml-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal/25 to-violet/25 font-display text-xs font-bold text-teal ring-1 ring-white/10"
                aria-label="Pengaturan profil"
              >
                {initials(user?.name ?? "EL")}
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1480px] px-4 pb-36 pt-5 sm:px-6 lg:px-8 lg:pb-14">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      <NavEngine items={MOBILE_ITEMS} />
      <CommandPalette />
    </div>
  );
}

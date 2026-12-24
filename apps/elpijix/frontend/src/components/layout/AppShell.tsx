import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Box,
  ChevronDown,
  ChevronRight,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Music2,
  Music4,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ErrorBoundary } from "../ErrorBoundary";
import { AnimatedRoleGreeting } from "../motion/Motion";
import { LpgEmblem } from "../splash/SplashScreen";
import { sfx } from "../../lib/audio";
import { pingServer } from "../../lib/api";
import { cn, formatTime } from "../../lib/format";
import { pageTitle, ROLE_META } from "../../lib/roles";
import { useAuthStore } from "../../stores/authStore";
import { useUiStore } from "../../stores/uiStore";
import { UnifiedNavDock } from "./NavEngine";
import { RoleBadge } from "./RoleBadge";
import { ServerSettings } from "./ServerSettings";
import { WORKSPACE_LINKS } from "./workspaceLinks";

const TOOL_BTN = "v12-tool-btn grid h-9 w-9 shrink-0 place-items-center";

export function AppShell() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const location = useLocation();
  const navigate = useNavigate();
  const audioMuted = useUiStore((state) => state.audioMuted);
  const setAudioMuted = useUiStore((state) => state.setAudioMuted);
  const [time, setTime] = useState(() => formatTime());
  const [server, setServer] = useState<{ ok: boolean; latencyMs: number | null }>({ ok: true, latencyMs: null });
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const timer = window.setInterval(() => setTime(formatTime()), 1000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    let cancelled = false;
    const check = async (): Promise<void> => { const result = await pingServer(); if (!cancelled) setServer({ ok: result.ok, latencyMs: result.latencyMs }); };
    void check();
    const timer = window.setInterval(() => { void check(); }, 30_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);
  useEffect(() => { sfx.setMuted(audioMuted); }, [audioMuted]);
  useEffect(() => { setWorkspaceOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!workspaceOpen) return;
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      if (target && workspaceRef.current?.contains(target)) return;
      setWorkspaceOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setWorkspaceOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [workspaceOpen]);

  const role = user?.role ?? "warga";
  const meta = ROLE_META[role];
  const workspaceLinks = WORKSPACE_LINKS[role];
  const underPangkalan = typeof window !== "undefined" && window.location.pathname.startsWith("/dasbor");
  const handleLogout = (): void => {
    setWorkspaceOpen(false);
    sfx.playNavTick();
    if (!logout()) navigate("/auth", { replace: true });
  };
  const handleBack = (): void => {
    sfx.playNavTick();
    if (window.history.length > 1) navigate(-1);
    else navigate("/app");
  };
  const goTo = (to: string): void => {
    setWorkspaceOpen(false);
    sfx.playNavTick();
    navigate(to);
  };

  return <div className={cn("app-grid-texture app-washes relative min-h-dvh bg-gradient-to-br", meta.shellGradient)} data-v12-role={role}>
    <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(circle at 12% 8%, rgba(16,185,129,.18), transparent 38%), radial-gradient(circle at 88% 18%, rgba(56,189,248,.16), transparent 42%), radial-gradient(circle at 50% 88%, rgba(13,148,136,.12), transparent 46%)" }} />
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-[var(--v12-role-ink)] to-transparent opacity-70" aria-hidden="true" />
      <div className="mx-auto flex max-w-[1540px] items-center gap-2 px-4 py-2.5 sm:gap-3 sm:px-6 lg:px-8">
        {location.pathname !== "/app" ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            className="v12-cta-inline h-9 min-h-9 shrink-0 px-2.5 sm:px-3.5"
            onClick={handleBack}
            aria-label="Kembali"
            title="Kembali"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Kembali</span>
          </motion.button>
        ) : null}
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <LpgEmblem size={36} layoutId="elpijix-emblem" />
          <div className="min-w-0">
            <h1 className="truncate text-sm font-black tracking-[-.02em] text-slate-950 sm:text-base">E-LPG Rayhan</h1>
            <p className="truncate text-[10px] font-medium text-slate-500">Pangkalan Gas Pintar · {pageTitle(location.pathname)}</p>
          </div>
        </div>
        <div className="hidden shrink-0 sm:block">
          <RoleBadge />
        </div>
        <div className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white/85 px-3 py-1.5 font-mono text-[10px] text-slate-500 lg:flex">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--v12-role-ink)]" aria-hidden="true" />
          {time} WIB
        </div>
        <div
          className={cn(
            "hidden items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] xl:flex",
            server.ok
              ? "border-[var(--v12-role-border)] bg-[var(--v12-role-soft)] text-[var(--v12-role-ink)]"
              : "border-safety/30 bg-safety/10 text-safety-crimson",
          )}
          title={server.ok ? "Latensi server pangkalan" : "Server belum terjangkau"}
        >
          <span className={cn("h-1.5 w-1.5 rounded-full", server.ok ? "bg-[var(--v12-role-ink)]" : "bg-safety")} aria-hidden="true" />
          {server.ok ? `${server.latencyMs ?? "—"} ms` : "Terputus"}
        </div>
        <div className="relative shrink-0" ref={workspaceRef}>
          <button
            type="button"
            className="v12-cta-inline h-9 min-h-9 w-9 px-0 sm:w-auto sm:px-3.5"
            onClick={() => setWorkspaceOpen((open) => !open)}
            aria-label="Menu ruang kerja"
            aria-haspopup="menu"
            aria-expanded={workspaceOpen}
            title={`Ruang Kerja · ${meta.label}`}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Ruang Kerja</span>
            <ChevronDown
              className={cn("hidden h-3.5 w-3.5 transition-transform sm:block", workspaceOpen && "rotate-180")}
              aria-hidden="true"
            />
          </button>
          {workspaceOpen ? (
            <div className="v12-popover v12-popover-app p-2 sm:w-[280px]" role="menu" aria-label={`Ruang kerja ${meta.label}`}>
              <p
                className="px-2.5 pb-1.5 pt-1 text-[10px] font-extrabold uppercase tracking-[0.14em]"
                style={{ color: "var(--v12-role-ink)" }}
              >
                Ruang Kerja · {meta.label}
              </p>
              <button type="button" role="menuitem" className="v12-popover-item translate-x-0" onClick={() => goTo("/app")}>
                <LayoutDashboard className="h-4 w-4" style={{ color: "var(--v12-role-ink)" }} aria-hidden="true" />
                <span className="flex-1">Dasbor V12 · Ringkasan</span>
                <ChevronRight className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
              </button>
              <div className="my-1.5 h-px" style={{ background: "var(--v12-border-subtle)" }} />
              {workspaceLinks.map((link) => (
                <button
                  key={link.to}
                  type="button"
                  role="menuitem"
                  className={cn("v12-popover-item translate-x-0", location.pathname === link.to && "is-active")}
                  onClick={() => goTo(link.to)}
                >
                  <span style={{ color: "var(--v12-role-ink)" }} aria-hidden="true">{link.icon}</span>
                  <span className="flex-1">{link.label}</span>
                  <ChevronRight className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
                </button>
              ))}
              <p className="v12-popover-note mt-1">{meta.tagline}</p>
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className={cn(TOOL_BTN, "hidden md:grid")}
          onClick={() => goTo("/showcase")}
          aria-label="Buka studio timbang 3D"
          title="Studio Timbang 3D"
        >
          <Box className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={TOOL_BTN}
          onClick={() => { const muted = !audioMuted; setAudioMuted(muted); sfx.setMuted(muted); if (!muted) sfx.playNavTick(); }}
          aria-label={audioMuted ? "Nyalakan suara" : "Matikan suara"}
          title={audioMuted ? "Nyalakan suara" : "Matikan suara"}
        >
          {audioMuted ? <Music2 className="h-4 w-4" aria-hidden="true" /> : <Music4 className="h-4 w-4" aria-hidden="true" />}
        </button>
        <ServerSettings compact />
        {underPangkalan ? (
          <button
            type="button"
            className={cn(TOOL_BTN, "hidden sm:grid")}
            onClick={() => window.location.assign("/dashboard")}
            aria-label="Kembali ke dasbor pangkalan"
            title="Kembali ke dasbor pangkalan"
          >
            <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          className={cn(TOOL_BTN, "is-danger")}
          onClick={handleLogout}
          aria-label="Keluar dari akun"
          title="Keluar dari akun"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mx-auto flex max-w-[1540px] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 pb-2 sm:px-6 lg:px-8">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="sm:hidden">
            <RoleBadge />
          </div>
          <AnimatedRoleGreeting roleKey={role} text={user?.full_name ?? "Bapak/Ibu"} className="text-xs text-slate-600" />
        </div>
        <p
          className="hidden min-w-0 truncate text-[10px] font-bold uppercase tracking-[.14em] sm:block"
          style={{ color: "var(--v12-role-ink)" }}
        >
          {meta.workspace}
        </p>
      </div>
    </header>
    <main className="page-shell relative"><AnimatePresence mode="wait"><motion.div key={location.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .28, ease: "easeOut" }}><ErrorBoundary resetKey={location.pathname}><motion.div initial="hidden" animate="show" variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: .04 } } }}><Outlet /></motion.div></ErrorBoundary></motion.div></AnimatePresence></main>
    <UnifiedNavDock />
  </div>;
}

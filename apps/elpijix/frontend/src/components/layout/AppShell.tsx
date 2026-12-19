import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Box, LayoutDashboard, LogOut, Music2, Music4 } from "lucide-react";
import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { ErrorBoundary } from "../ErrorBoundary";
import { AnimatedRoleGreeting } from "../motion/Motion";
import { LpgEmblem } from "../splash/SplashScreen";
import { sfx } from "../../lib/audio";
import { pingServer } from "../../lib/api";
import { cn, formatTime } from "../../lib/format";
import { loginPath, pageTitle, ROLE_META } from "../../lib/roles";
import { useAuthStore } from "../../stores/authStore";
import { useUiStore } from "../../stores/uiStore";
import { UnifiedNavDock } from "./NavEngine";
import { RoleBadge } from "./RoleBadge";
import { ServerSettings } from "./ServerSettings";

export function AppShell() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const location = useLocation();
  const navigate = useNavigate();
  const audioMuted = useUiStore((state) => state.audioMuted);
  const setAudioMuted = useUiStore((state) => state.setAudioMuted);
  const [time, setTime] = useState(() => formatTime());
  const [server, setServer] = useState<{ ok: boolean; latencyMs: number | null }>({ ok: true, latencyMs: null });
  useEffect(() => { const timer = window.setInterval(() => setTime(formatTime()), 1000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    let cancelled = false;
    const check = async (): Promise<void> => { const result = await pingServer(); if (!cancelled) setServer({ ok: result.ok, latencyMs: result.latencyMs }); };
    void check();
    const timer = window.setInterval(() => { void check(); }, 30_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);
  useEffect(() => { sfx.setMuted(audioMuted); }, [audioMuted]);
  const role = user?.role ?? "warga";
  const meta = ROLE_META[role];
  const underPangkalan = typeof window !== "undefined" && window.location.pathname.startsWith("/dasbor");
  const handleLogout = (): void => {
    sfx.playNavTick();
    logout();
    navigate(loginPath(role), { replace: true });
  };

  return <div className={cn("app-grid-texture app-washes relative min-h-dvh bg-gradient-to-br", meta.shellGradient)}>
    <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(circle at 12% 8%, rgba(16,185,129,.18), transparent 38%), radial-gradient(circle at 88% 18%, rgba(56,189,248,.16), transparent 42%), radial-gradient(circle at 50% 88%, rgba(13,148,136,.12), transparent 46%)" }} />
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <div className="mx-auto flex max-w-[1540px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex min-w-[190px] flex-1 items-center gap-3">
          {location.pathname !== "/app" ? <motion.button type="button" whileHover={{ x: -2 }} whileTap={{ scale: .96 }} className="flex shrink-0 items-center gap-1 rounded-full border border-emerald-300/70 bg-gradient-to-r from-emerald-50 to-teal-50 px-3 py-2 text-xs font-bold text-emerald-800 shadow-glass" onClick={() => { sfx.playNavTick(); if (window.history.length > 1) navigate(-1); else navigate("/app"); }} aria-label="Kembali"><ArrowLeft className="h-4 w-4" />Kembali</motion.button> : null}
          <LpgEmblem size={38} layoutId="elpijix-emblem" /><div className="min-w-0"><h1 className="truncate text-sm font-black tracking-[-.02em] text-slate-950 sm:text-base">E-LPG Rayhan</h1><p className="truncate text-[10px] font-medium text-slate-500">Pangkalan Gas Pintar · {pageTitle(location.pathname)}</p></div></div>
        <RoleBadge />
        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white/85 px-3 py-1.5 font-mono text-[10px] text-slate-500"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-melon" />{time} WIB</div>
        <div className={cn("hidden items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] sm:flex", server.ok ? "border-emerald-200 bg-emerald-50/80 text-emerald-700" : "border-safety/30 bg-safety/10 text-safety-crimson")} title={server.ok ? "Latensi server pangkalan" : "Server belum terjangkau"}><span className={cn("h-1.5 w-1.5 rounded-full", server.ok ? "bg-emerald-500" : "bg-safety")} />{server.ok ? `${server.latencyMs ?? "—"} ms` : "Terputus"}</div>
        <button type="button" className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:text-slate-900" onClick={() => { sfx.playNavTick(); navigate("/showcase"); }} aria-label="Buka studio timbang 3D" title="Studio Timbang 3D"><Box className="h-4 w-4" /></button>
        <button type="button" className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:text-slate-900" onClick={() => { const muted = !audioMuted; setAudioMuted(muted); sfx.setMuted(muted); if (!muted) sfx.playNavTick(); }} aria-label={audioMuted ? "Nyalakan suara" : "Matikan suara"} title={audioMuted ? "Nyalakan suara" : "Matikan suara"}>{audioMuted ? <Music2 className="h-4 w-4" /> : <Music4 className="h-4 w-4" />}</button>
        <ServerSettings />
        {underPangkalan ? <button type="button" className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:text-slate-900" onClick={() => window.location.assign("/dashboard")} aria-label="Kembali ke dasbor pangkalan" title="Kembali ke dasbor pangkalan"><LayoutDashboard className="h-4 w-4" /></button> : null}
        <button type="button" className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:text-safety" onClick={handleLogout} aria-label={`Keluar dari ${meta.portalLabel}`} title={`Keluar dari ${meta.portalLabel}`}><LogOut className="h-4 w-4" /></button>
      </div>
      <div className="mx-auto flex max-w-[1540px] items-center gap-3 px-4 pb-2 sm:px-6 lg:px-8"><div className={cn("text-[10px] font-bold uppercase tracking-[.14em]", meta.accentText)}>{meta.label} · {meta.workspace}</div><AnimatedRoleGreeting roleKey={role} text={user?.full_name ?? "Bapak/Ibu"} className="text-xs text-slate-500" /></div>
    </header>
    <main className="page-shell relative"><AnimatePresence mode="wait"><motion.div key={location.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .28, ease: "easeOut" }}><ErrorBoundary resetKey={location.pathname}><motion.div initial="hidden" animate="show" variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: .04 } } }}><Outlet /></motion.div></ErrorBoundary></motion.div></AnimatePresence></main>
    <UnifiedNavDock />
  </div>;
}

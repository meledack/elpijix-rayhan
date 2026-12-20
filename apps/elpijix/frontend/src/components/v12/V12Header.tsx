import {
  Bell,
  BellRing,
  Box,
  BrainCircuit,
  CalendarClock,
  ChevronRight,
  CircleAlert,
  LayoutDashboard,
  ListChecks,
  LogIn,
  LogOut,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { V12_PAGE_TITLES, type V12PageId } from "../../hooks/useV12Transition";
import { cn, initials } from "../../lib/format";
import { loginPath, ROLE_META } from "../../lib/roles";
import type { V12Alert } from "../../lib/v12Data";
import { useAuthStore } from "../../stores/authStore";
import type { Role } from "../../types";

interface V12HeaderProps {
  page: V12PageId;
  search: string;
  onSearchChange: (value: string) => void;
  alerts: V12Alert[];
  demoActive: boolean;
  onToggleDemo: () => void;
}

const ALERT_TONE_TILE: Record<V12Alert["tone"], string> = {
  primary: "v12-icon-tile",
  secondary: "v12-icon-tile is-blue",
  tertiary: "v12-icon-tile is-pink",
  warning: "v12-icon-tile is-amber",
};

const ALERT_TONE_ICON: Record<V12Alert["tone"], ReactNode> = {
  primary: <BellRing className="h-4 w-4" />,
  secondary: <BellRing className="h-4 w-4" />,
  tertiary: <Sparkles className="h-4 w-4" />,
  warning: <CircleAlert className="h-4 w-4" />,
};

const WORKSPACE_LINKS: Record<Role, Array<{ to: string; label: string; icon: ReactNode }>> = {
  admin: [
    { to: "/app/transactions", label: "Transaksi & Stok", icon: <ListChecks className="h-4 w-4" /> },
    { to: "/app/lisa", label: "LISA AI", icon: <Sparkles className="h-4 w-4" /> },
    { to: "/app/ml", label: "Prediksi ML", icon: <BrainCircuit className="h-4 w-4" /> },
    { to: "/app/planning", label: "Target & Budget", icon: <CalendarClock className="h-4 w-4" /> },
    { to: "/app/audit", label: "Audit & Pengawasan", icon: <ShieldCheck className="h-4 w-4" /> },
    { to: "/showcase", label: "Studio Timbang 3D", icon: <Box className="h-4 w-4" /> },
    { to: "/auth", label: "Portal Masuk & Peran", icon: <LogIn className="h-4 w-4" /> },
  ],
  petugas: [
    { to: "/app/transactions", label: "Transaksi & Stok", icon: <ListChecks className="h-4 w-4" /> },
    { to: "/app/lisa", label: "LISA AI", icon: <Sparkles className="h-4 w-4" /> },
    { to: "/app/ml", label: "Prediksi Operasional", icon: <BrainCircuit className="h-4 w-4" /> },
    { to: "/app/planning", label: "Target Pangkalan", icon: <CalendarClock className="h-4 w-4" /> },
    { to: "/showcase", label: "Studio Timbang 3D", icon: <Box className="h-4 w-4" /> },
    { to: "/auth", label: "Portal Masuk & Peran", icon: <LogIn className="h-4 w-4" /> },
  ],
  warga: [
    { to: "/app/transactions", label: "Belanja & Pesanan", icon: <ListChecks className="h-4 w-4" /> },
    { to: "/app/lisa", label: "LISA AI", icon: <Sparkles className="h-4 w-4" /> },
    { to: "/app/ml", label: "Simulasi Hemat", icon: <BrainCircuit className="h-4 w-4" /> },
    { to: "/app/planning", label: "Target Keluarga", icon: <CalendarClock className="h-4 w-4" /> },
    { to: "/showcase", label: "Studio Timbang 3D", icon: <Box className="h-4 w-4" /> },
    { to: "/auth", label: "Portal Masuk & Peran", icon: <LogIn className="h-4 w-4" /> },
  ],
};

export function V12Header({ page, search, onSearchChange, alerts, demoActive, onToggleDemo }: V12HeaderProps) {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const [bellOpen, setBellOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const role: Role = user?.role ?? "warga";
  const meta = ROLE_META[role];
  const avatarText = useMemo(() => (user?.full_name?.trim() ? initials(user.full_name) : "?"), [user?.full_name]);
  const displayName = user?.full_name?.trim() || "Pengguna";
  const displayEmail = user?.email?.trim() || "—";
  const workspaceLinks = WORKSPACE_LINKS[role];

  useEffect(() => {
    if (!bellOpen && !menuOpen) return;
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      if (!target) return;
      if (bellRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setBellOpen(false);
      setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setBellOpen(false);
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [bellOpen, menuOpen]);

  const closePopovers = (): void => {
    setBellOpen(false);
    setMenuOpen(false);
  };

  const handleLogout = (): void => {
    closePopovers();
    logout();
    navigate(loginPath(role), { replace: true });
  };

  const goTo = (to: string): void => {
    closePopovers();
    navigate(to);
  };

  return (
    <header className="v12-header">
      <div className="v12-container v12-header-inner">
        <div className="order-1 min-w-0 flex-1">
          <p className="v12-eyebrow">ELPIJI-X · Dashboard V12</p>
          <h1 className="v12-page-title">{V12_PAGE_TITLES[page]}</h1>
        </div>

        <div className="order-3 w-full md:order-2 md:w-[260px] lg:w-[300px]">
          <label className="v12-search">
            <Search className="h-4 w-4 shrink-0" style={{ color: "var(--v12-text-muted)" }} aria-hidden="true" />
            <input
              className="v12-search-input"
              type="search"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Cari data..."
              aria-label="Cari data di dasbor V12"
              autoComplete="off"
              spellCheck={false}
            />
            {search ? (
              <button
                type="button"
                className="v12-search-clear translate-x-0"
                onClick={() => onSearchChange("")}
                aria-label="Hapus pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </label>
        </div>

        <div className="order-2 flex items-center gap-2 md:order-3">
          <button
            type="button"
            className={cn("v12-icon-btn translate-x-0", demoActive && "is-active")}
            onClick={onToggleDemo}
            aria-label="Putar Tur Demo 4 Halaman"
            aria-pressed={demoActive}
            title="Putar Tur Demo 4 Halaman"
          >
            {demoActive ? (
              <Square className="h-[16px] w-[16px]" fill="currentColor" aria-hidden="true" />
            ) : (
              <Play className="h-[17px] w-[17px]" aria-hidden="true" />
            )}
          </button>

          <div className="relative" ref={bellRef}>
            <button
              type="button"
              className="v12-icon-btn translate-x-0"
              onClick={() => {
                setBellOpen((open) => !open);
                setMenuOpen(false);
              }}
              aria-label="Notifikasi operasional"
              aria-haspopup="dialog"
              aria-expanded={bellOpen}
            >
              <Bell className="h-[18px] w-[18px]" />
              {alerts.length > 0 ? <span className="v12-pulse-dot" aria-hidden="true" /> : null}
            </button>
            {bellOpen ? (
              <div className="v12-popover w-[min(86vw,330px)] p-3" role="dialog" aria-label="Notifikasi operasional">
                <div className="flex items-center justify-between gap-2 px-1 pb-2.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.12em]" style={{ color: "var(--v12-text-muted)" }}>
                    Notifikasi Operasional
                  </p>
                  <span className="v12-chip is-primary">
                    {alerts.length > 0 ? `${alerts.length} terbaru` : "Belum ada notifikasi"}
                  </span>
                </div>
                {alerts.length === 0 ? (
                  <p
                    className="rounded-2xl px-3 py-4 text-center text-[11px] font-medium leading-relaxed"
                    style={{ color: "var(--v12-text-muted)", border: "1px dashed var(--v12-border-subtle)" }}
                    role="status"
                  >
                    Belum ada notifikasi operasional.
                  </p>
                ) : (
                <div className="space-y-1.5">
                  {alerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="flex items-start gap-2.5 rounded-2xl p-2.5"
                      style={{ background: "var(--v12-surface-chip)", border: "1px solid var(--v12-border-subtle)" }}
                    >
                      <span className={cn(ALERT_TONE_TILE[alert.tone], "!h-9 !w-9 !rounded-xl")}>{ALERT_TONE_ICON[alert.tone]}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold leading-snug" style={{ color: "var(--v12-text-primary)" }}>
                          {alert.title}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug" style={{ color: "var(--v12-text-muted)" }}>
                          {alert.detail}
                        </p>
                        <p className="mt-1 text-[10px] font-extrabold" style={{ color: "var(--v12-accent-primary)" }}>
                          {alert.time}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                )}
              </div>
            ) : null}
          </div>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              className="v12-avatar translate-x-0"
              onClick={() => {
                setMenuOpen((open) => !open);
                setBellOpen(false);
              }}
              aria-label="Menu profil dan ruang kerja"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              {avatarText}
            </button>
            {menuOpen ? (
              <div className="v12-popover max-h-[72vh] w-[262px] overflow-y-auto p-2" role="menu" aria-label="Menu profil dan ruang kerja">
                <div className="px-2.5 pb-2 pt-1.5">
                  <p className="text-sm font-extrabold" style={{ color: "var(--v12-text-primary)" }}>
                    {displayName}
                  </p>
                  <p className="text-[11px]" style={{ color: "var(--v12-text-muted)" }}>
                    {displayEmail}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className="v12-chip is-primary">{meta.label}</span>
                    <span className="v12-chip">{meta.workspace}</span>
                  </div>
                </div>
                <div className="my-1.5 h-px" style={{ background: "var(--v12-border-subtle)" }} />
                <p className="px-2.5 pb-1 pt-1 text-[10px] font-extrabold uppercase tracking-[0.14em]" style={{ color: "var(--v12-text-muted)" }}>
                  Ruang Kerja
                </p>
                {workspaceLinks.map((link) => (
                  <button key={link.to} type="button" role="menuitem" className="v12-popover-item translate-x-0" onClick={() => goTo(link.to)}>
                    <span style={{ color: "var(--v12-accent-primary)" }}>{link.icon}</span>
                    <span className="flex-1">{link.label}</span>
                    <ChevronRight className="h-3.5 w-3.5 opacity-50" />
                  </button>
                ))}
                <div className="my-1.5 h-px" style={{ background: "var(--v12-border-subtle)" }} />
                <button type="button" role="menuitem" className="v12-popover-item translate-x-0" onClick={() => goTo("/")}>
                  <LayoutDashboard className="h-4 w-4" style={{ color: "var(--v12-accent-secondary)" }} />
                  <span className="flex-1">Beranda E-LPG Rayhan</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="v12-popover-item translate-x-0"
                  style={{ color: "var(--v12-accent-warning)" }}
                  onClick={handleLogout}
                >
                  <LogOut className="h-4 w-4" />
                  <span className="flex-1">Keluar dari {meta.portalLabel}</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}

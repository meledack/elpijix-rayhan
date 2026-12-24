import {
  Bell,
  BellRing,
  ChevronRight,
  CircleAlert,
  LayoutDashboard,
  LogOut,
  Play,
  Search,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { V12_PAGE_TITLES, type V12PageId } from "../../hooks/useV12Transition";
import { cn, initials } from "../../lib/format";
import { ROLE_META } from "../../lib/roles";
import type { V12Alert } from "../../lib/v12Data";
import { useAuthStore } from "../../stores/authStore";
import type { Role } from "../../types";
import { RoleBadge } from "../layout/RoleBadge";
import { WORKSPACE_LINKS } from "../layout/workspaceLinks";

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

export function V12Header({ page, search, onSearchChange, alerts, demoActive, onToggleDemo }: V12HeaderProps) {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const [bellOpen, setBellOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const role: Role = user?.role ?? "warga";
  const meta = ROLE_META[role];
  const avatarText = useMemo(() => (user?.full_name?.trim() ? initials(user.full_name) : "?"), [user?.full_name]);
  const displayName = user?.full_name?.trim() || "Pengguna";
  const displayEmail = user?.email?.trim() || "—";
  const workspaceLinks = WORKSPACE_LINKS[role];

  useEffect(() => {
    if (!searchOpen) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [searchOpen]);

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
        setSearchOpen(false);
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
    if (!logout()) navigate("/auth", { replace: true });
  };

  const goTo = (to: string): void => {
    closePopovers();
    navigate(to);
  };

  return (
    <header className="v12-header">
      <div className="v12-container v12-header-inner">
        <div className="order-1 min-w-0 flex-1">
          <div className="v12-header-identity">
            <p className="v12-eyebrow">ELPIJI-X · Dashboard V12</p>
            <RoleBadge />
          </div>
          <h1 className="v12-page-title">{V12_PAGE_TITLES[page]}</h1>
        </div>

        <div
          className={cn(
            "v12-header-search-row order-3 md:order-2",
            searchOpen ? "block" : "hidden md:block",
          )}
        >
          <label className="v12-search">
            <Search className="h-4 w-4 shrink-0" style={{ color: "var(--v12-text-muted)" }} aria-hidden="true" />
            <input
              ref={searchInputRef}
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
          <div className="md:hidden">
            <button
              type="button"
              className={cn(
                "v12-icon-btn translate-x-0",
                (searchOpen || search.trim().length > 0) && "is-active",
              )}
              onClick={() => setSearchOpen((open) => !open)}
              aria-label={searchOpen ? "Tutup pencarian" : "Buka pencarian"}
              aria-expanded={searchOpen}
              title={searchOpen ? "Tutup pencarian" : "Cari data"}
            >
              {searchOpen ? <X className="h-[18px] w-[18px]" /> : <Search className="h-[18px] w-[18px]" />}
            </button>
          </div>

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
              <div className="v12-popover max-h-[76vh] w-[268px] overflow-y-auto p-2" role="menu" aria-label="Menu profil dan ruang kerja">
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
                  <p className="mt-2 text-[10px] font-medium leading-snug" style={{ color: "var(--v12-text-muted)" }}>
                    {meta.tagline}
                  </p>
                </div>
                <div className="my-1.5 h-px" style={{ background: "var(--v12-border-subtle)" }} />
                <p className="px-2.5 pb-1 pt-1 text-[10px] font-extrabold uppercase tracking-[0.14em]" style={{ color: "var(--v12-text-muted)" }}>
                  Ruang Kerja · {meta.label}
                </p>
                {workspaceLinks.map((link) => (
                  <button key={link.to} type="button" role="menuitem" className="v12-popover-item translate-x-0" onClick={() => goTo(link.to)}>
                    <span style={{ color: "var(--v12-accent-primary)" }}>{link.icon}</span>
                    <span className="flex-1">{link.label}</span>
                    <ChevronRight className="h-3.5 w-3.5 opacity-50" />
                  </button>
                ))}
                <div className="my-1.5 h-px" style={{ background: "var(--v12-border-subtle)" }} />
                <p className="px-2.5 pb-1 pt-1 text-[10px] font-extrabold uppercase tracking-[0.14em]" style={{ color: "var(--v12-text-muted)" }}>
                  Dasbor V12
                </p>
                <button
                  type="button"
                  role="menuitem"
                  className={cn("v12-popover-item translate-x-0", demoActive && "is-active")}
                  aria-pressed={demoActive}
                  onClick={() => {
                    closePopovers();
                    onToggleDemo();
                  }}
                >
                  {demoActive ? (
                    <Square className="h-4 w-4" fill="currentColor" style={{ color: "var(--v12-accent-primary)" }} aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4" style={{ color: "var(--v12-accent-primary)" }} aria-hidden="true" />
                  )}
                  <span className="flex-1">{demoActive ? "Hentikan Tur Demo" : "Putar Tur Demo 4 Halaman"}</span>
                  {demoActive ? <span className="v12-demo-indicator">Aktif</span> : null}
                </button>
                <p className="v12-popover-note">
                  Tur berpindah otomatis: Ringkasan → Analitik → Dompet &amp; Kartu → Pantauan Live.
                </p>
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
                  <span className="flex-1">Keluar dari akun</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}

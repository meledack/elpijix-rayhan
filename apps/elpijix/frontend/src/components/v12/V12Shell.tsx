import { Activity, BarChart3, ChevronRight, LayoutGrid, ShieldCheck, Wallet, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useV12Dashboard } from "../../hooks/useV12Dashboard";
import {
  useV12Transition,
  V12_PAGE_ORDER,
  V12_PAGE_TITLES,
  type OuvrirTarget,
  type V12Layer,
  type V12PageId,
} from "../../hooks/useV12Transition";
import { buildV12Live } from "../../lib/v12Data";
import { cn } from "../../lib/format";
import { canAccessV12Page, ROLE_META, V12_PAGE_ACCESS } from "../../lib/roles";
import type { Role } from "../../types";
import type { V12PageProps } from "../../pages/v12/pageProps";
import { AuditPage } from "../../pages/AuditPage";
import { LisaPage } from "../../pages/LisaPage";
import { MlStudioPage } from "../../pages/MlStudioPage";
import { PlanningPage } from "../../pages/PlanningPage";
import { SwotPage } from "../../pages/SwotPage";
import { TrackingPage } from "../../pages/TrackingPage";
import { TransactionsPage } from "../../pages/TransactionsPage";
import { useAuthStore } from "../../stores/authStore";
import { AnalyticsPage } from "../../v12/pages/AnalyticsPage";
import { LivePage } from "../../v12/pages/LivePage";
import { OverviewPage } from "../../v12/pages/OverviewPage";
import { WalletPage } from "../../v12/pages/WalletPage";
import { ErrorBoundary } from "../ErrorBoundary";
import { WORKSPACE_LINKS } from "../layout/workspaceLinks";
import { V12Header } from "./V12Header";

interface V12NavItem {
  id: V12PageId;
  label: string;
  short: string;
  keyLabel: string;
  icon: typeof LayoutGrid;
}

const NAV_ITEMS: V12NavItem[] = [
  { id: "overview", label: "Ringkasan", short: "Ringkasan", keyLabel: "1", icon: LayoutGrid },
  { id: "analytics", label: "Analitik", short: "Analitik", keyLabel: "2", icon: BarChart3 },
  { id: "wallet", label: "Dompet & Kartu", short: "Dompet", keyLabel: "3", icon: Wallet },
  { id: "live", label: "Pantauan Live", short: "Live", keyLabel: "4", icon: Activity },
];

function V12Ambient() {
  return (
    <div className="v12-ambient" aria-hidden="true">
      <span className="v12-orb v12-orb-1" />
      <span className="v12-orb v12-orb-2" />
      <span className="v12-orb v12-orb-3" />
    </div>
  );
}

function V12PageView({ page, search, revealVersion, onSearchChange }: V12PageProps & { page: V12PageId }) {
  if (page === "analytics") return <AnalyticsPage search={search} revealVersion={revealVersion} />;
  if (page === "wallet") {
    return (
      <WalletPage
        search={search}
        revealVersion={revealVersion}
        onSearchChange={onSearchChange}
      />
    );
  }
  if (page === "live") return <LivePage search={search} revealVersion={revealVersion} />;
  if (page === "transactions") return <div className="v12-legacy"><TransactionsPage /></div>;
  if (page === "tracking") return <div className="v12-legacy"><TrackingPage /></div>;
  if (page === "lisa") return <div className="v12-legacy"><LisaPage /></div>;
  if (page === "ml") return <div className="v12-legacy"><MlStudioPage /></div>;
  if (page === "swot") return <div className="v12-legacy"><SwotPage /></div>;
  if (page === "planning") return <div className="v12-legacy"><PlanningPage /></div>;
  if (page === "audit") return <div className="v12-legacy"><AuditPage /></div>;
  return <OverviewPage search={search} revealVersion={revealVersion} />;
}

function ForbiddenPanel({ page, role, onBack }: { page: V12PageId; role: Role; onBack: () => void }) {
  const allowed = (V12_PAGE_ACCESS[page] ?? []).map((item) => ROLE_META[item].label).join(" / ");
  return (
    <section className="v12-glass-card v12-carte v12-forbidden mx-auto my-8 flex max-w-xl flex-col items-center gap-3 p-8 text-center" role="alert">
      <span className="v12-icon-tile is-amber">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="v12-eyebrow">403 · Akses ditolak</p>
      <h2 className="text-xl font-black tracking-[-0.03em] text-[var(--v12-text-primary)]">
        Halaman {V12_PAGE_TITLES[page]} tidak tersedia untuk peran Anda.
      </h2>
      <p className="text-xs leading-relaxed text-[var(--v12-text-muted)]">
        Anda masuk sebagai <b className="font-bold text-[var(--v12-text-secondary)]">{ROLE_META[role].label}</b>. Halaman ini hanya untuk peran {allowed}.
      </p>
      <button type="button" className="v12-cta-inline is-solid translate-x-0 mt-2 min-h-10 px-5" onClick={onBack}>
        Kembali ke ringkasan
      </button>
    </section>
  );
}

interface PageLayerProps {
  layer: V12Layer;
  role: "active" | "incoming";
  userRole: Role;
  search: string;
  onSearchChange: (value: string) => void;
  alerts: ReturnType<typeof buildV12Live>["alerts"];
  interactive: boolean;
  demoActive: boolean;
  onToggleDemo: () => void;
  onBackToOverview: () => void;
}

function PageLayer({
  layer,
  role,
  userRole,
  search,
  onSearchChange,
  alerts,
  interactive,
  demoActive,
  onToggleDemo,
  onBackToOverview,
}: PageLayerProps) {
  const allowed = canAccessV12Page(layer.page, userRole);
  return (
    <div
      className={cn("v12-page-layer", role === "active" ? "v12-page-active" : "v12-page-incoming")}
      style={{ pointerEvents: interactive ? "auto" : "none" }}
      aria-hidden={role === "incoming" ? true : undefined}
      aria-label={`Halaman ${V12_PAGE_TITLES[layer.page]}`}
      data-v12-page={layer.page}
    >
      <V12Ambient />
      <div className="v12-page-content">
        <V12Header
          page={layer.page}
          search={search}
          onSearchChange={onSearchChange}
          alerts={alerts}
          demoActive={demoActive}
          onToggleDemo={onToggleDemo}
        />
        <main className="v12-container pb-24 pt-5 md:pb-8 md:pt-6">
          {allowed ? (
            <ErrorBoundary
              resetKey={`${layer.page}-${layer.version}`}
              fallback={
                <section
                  className="v12-glass-card v12-carte mx-auto my-8 flex max-w-xl flex-col items-center gap-3 p-8 text-center"
                  role="alert"
                >
                  <p className="text-sm font-extrabold text-[var(--v12-text-primary)]">
                    Halaman {V12_PAGE_TITLES[layer.page]} perlu dimuat ulang
                  </p>
                  <p className="text-xs font-medium text-[var(--v12-text-muted)]">
                    Data tetap aman. Muat ulang untuk memulihkan tampilan.
                  </p>
                  <button
                    type="button"
                    className="translate-x-0 rounded-full bg-[var(--v12-cta-grad)] px-5 py-2.5 text-xs font-extrabold text-[var(--v12-text-inverse)] shadow-[var(--v12-shadow-glow-primary)]"
                    onClick={() => window.location.reload()}
                  >
                    Muat ulang
                  </button>
                </section>
              }
            >
              <V12PageView
                page={layer.page}
                search={search}
                revealVersion={layer.version}
                onSearchChange={onSearchChange}
              />
            </ErrorBoundary>
          ) : (
            <ForbiddenPanel page={layer.page} role={userRole} onBack={onBackToOverview} />
          )}
        </main>
      </div>
    </div>
  );
}

const ROUTER_BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function normalizePath(pathname: string): string {
  const relative = ROUTER_BASE && pathname.startsWith(ROUTER_BASE) ? pathname.slice(ROUTER_BASE.length) : pathname;
  const clean = relative.replace(/\/+$/, "");
  return clean || "/";
}

/** Petakan pathname (tanpa basename) ke halaman V12; default overview. */
function pageFromPathname(pathname: string): V12PageId {
  const clean = normalizePath(pathname.split("?")[0] ?? pathname);
  const match = /^\/app\/([a-z]+)$/.exec(clean);
  if (match?.[1] && V12_PAGE_TITLES[match[1] as V12PageId]) return match[1] as V12PageId;
  return "overview";
}

function pagePath(page: V12PageId): string {
  return page === "overview" ? "/app" : `/app/${page}`;
}

/**
 * V12Shell — satu-satunya shell Dasbor V12: ambient Aurora Daylight LPG, floating left rail /
 * bottom pill dock, header pencarian + notifikasi + profil, halaman inti V12 dan halaman legacy
 * di dalam Ruang Kerja. URL `/app/...` menjadi sumber kebenaran halaman aktif.
 */
export function V12Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const routePath = normalizePath(location.pathname);
  const routePage = pageFromPathname(location.pathname);
  const canonicalPath = pagePath(routePage);

  const [search, setSearch] = useState("");
  const user = useAuthStore((state) => state.user);
  const role: Role = user?.role ?? "warga";
  const meta = ROLE_META[role];
  const roleRef = useRef(role);
  roleRef.current = role;

  const requestPageRef = useRef<(page: V12PageId) => void>(() => undefined);
  const initialPageRef = useRef<V12PageId>(routePage);
  const { active, incoming, halo, stageRef, haloRef, ouvrir } = useV12Transition(initialPageRef.current, {
    onRequestPage: (page) => requestPageRef.current(page),
    canNavigate: (page) => canAccessV12Page(page, roleRef.current),
  });

  const workspaceLinks = WORKSPACE_LINKS[role];
  const navItems = useMemo(() => NAV_ITEMS.filter((item) => canAccessV12Page(item.id, role)), [role]);
  const demoPages = useMemo(() => V12_PAGE_ORDER.filter((page) => canAccessV12Page(page, role)), [role]);
  const dashboard = useV12Dashboard();
  const alerts = useMemo(() => buildV12Live(dashboard.data).alerts, [dashboard.data]);
  const highlightedPage = incoming ? incoming.page : active.page;

  const activePage = active.page;
  const activePageRef = useRef(activePage);
  activePageRef.current = activePage;
  const incomingRef = useRef(incoming);
  incomingRef.current = incoming;
  const routePageRef = useRef(routePage);
  routePageRef.current = routePage;
  const currentPathRef = useRef(routePath);
  currentPathRef.current = routePath;
  const ouvrirRef = useRef(ouvrir);
  ouvrirRef.current = ouvrir;
  const originRef = useRef<OuvrirTarget>(null);
  const queuedRef = useRef<{ page: V12PageId; origin?: OuvrirTarget } | null>(null);

  const [demoActive, setDemoActive] = useState(false);
  const [demoStep, setDemoStep] = useState(0);
  const demoIndexRef = useRef(0);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);

  const requestPage = useCallback(
    (page: V12PageId, origin?: OuvrirTarget) => {
      if (!canAccessV12Page(page, roleRef.current)) return;
      const targetPath = pagePath(page);
      if (currentPathRef.current === targetPath) {
        if (!ouvrirRef.current(page, origin)) queuedRef.current = { page, origin };
        return;
      }
      originRef.current = origin ?? null;
      currentPathRef.current = targetPath;
      navigate(targetPath);
    },
    [navigate],
  );
  requestPageRef.current = (page) => requestPage(page);

  const handleManualOpen = useCallback(
    (page: V12PageId, origin?: HTMLElement) => {
      setDemoActive(false);
      requestPage(page, origin);
    },
    [requestPage],
  );

  const handleToggleDemo = useCallback((): void => {
    if (demoActive) {
      setDemoActive(false);
      return;
    }
    demoIndexRef.current = 0;
    setDemoActive(true);
    if (activePageRef.current !== "overview") requestPage("overview");
  }, [demoActive, requestPage]);

  useEffect(() => {
    if (routePath !== canonicalPath) navigate(canonicalPath, { replace: true });
  }, [canonicalPath, navigate, routePath]);

  useEffect(() => {
    if (routePage === activePage) {
      queuedRef.current = null;
      originRef.current = null;
      return;
    }
    if (incoming && incoming.page === routePage) return;
    const queued = queuedRef.current;
    const origin = queued && queued.page === routePage ? queued.origin : originRef.current;
    if (queued?.page === routePage) queuedRef.current = null;
    originRef.current = null;
    if (ouvrirRef.current(routePage, origin)) {
      queuedRef.current = null;
    } else {
      queuedRef.current = { page: routePage, origin: origin ?? undefined };
    }
  }, [activePage, incoming, routePage]);

  useEffect(() => {
    if (!demoActive || incoming !== null || demoPages.length === 0) return;
    let timer = 0;
    const tick = (): void => {
      if (document.hidden) {
        timer = window.setTimeout(tick, 1500);
        return;
      }
      const nextIndex = (demoIndexRef.current + 1) % demoPages.length;
      const next = demoPages[nextIndex];
      if (next) {
        demoIndexRef.current = nextIndex;
        setDemoStep((step) => step + 1);
        requestPage(next);
      } else {
        timer = window.setTimeout(tick, 250);
      }
    };
    timer = window.setTimeout(tick, 3500);
    return () => window.clearTimeout(timer);
  }, [demoActive, demoPages, demoStep, incoming, requestPage]);

  useEffect(() => {
    const onDemoKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setWorkspaceOpen(false);
        setDemoActive(false);
        return;
      }
      if (["1", "2", "3", "4", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
        setDemoActive(false);
      }
    };
    window.addEventListener("keydown", onDemoKey);
    return () => window.removeEventListener("keydown", onDemoKey);
  }, []);

  useEffect(() => {
    setWorkspaceOpen(false);
  }, [location.pathname, location.search]);

  const layers = useMemo(() => {
    const list: Array<{ layer: V12Layer; role: "active" | "incoming" }> = [{ layer: active, role: "active" }];
    if (incoming) list.push({ layer: { page: incoming.page, version: incoming.version }, role: "incoming" });
    return list;
  }, [active, incoming]);

  const openWorkspaceLink = (to: string): void => {
    setWorkspaceOpen(false);
    setDemoActive(false);
    navigate(to);
  };

  return (
    <div className="v12-root" data-v12-role={role}>
      <V12Ambient />

      <nav
        className="v12-rail fixed left-4 top-1/2 z-40 hidden w-[62px] -translate-y-1/2 flex-col items-center gap-3 rounded-[26px] px-2 py-3 md:flex"
        aria-label="Navigasi utama Dashboard V12"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = highlightedPage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-v12-nav={item.id}
              onClick={(event) => handleManualOpen(item.id, event.currentTarget)}
              className={cn("v12-rail-btn translate-x-0", isActive && "is-active")}
              aria-label={`${item.label} — tekan ${item.keyLabel}`}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon className="h-5 w-5" strokeWidth={2.2} />
              <span className="v12-rail-tip" aria-hidden="true">
                {item.label}
                <kbd className="v12-kbd">{item.keyLabel}</kbd>
              </span>
            </button>
          );
        })}
        <button
          type="button"
          className={cn("v12-rail-btn translate-x-0", workspaceOpen && "is-active")}
          onClick={() => setWorkspaceOpen((open) => !open)}
          aria-label="Ruang Kerja"
          aria-haspopup="dialog"
          aria-expanded={workspaceOpen}
        >
          <LayoutGrid className="h-5 w-5" strokeWidth={2.2} />
          <span className="v12-rail-tip" aria-hidden="true">Ruang Kerja</span>
        </button>
      </nav>

      <nav className="v12-dock" aria-label="Navigasi utama Dashboard V12 (mobile)">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = highlightedPage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-v12-nav={item.id}
              onClick={(event) => handleManualOpen(item.id, event.currentTarget)}
              className={cn("v12-dock-btn translate-x-0", isActive && "is-active")}
              aria-label={`${item.label} — tekan ${item.keyLabel}`}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={2.3} />
              <span>{item.short}</span>
            </button>
          );
        })}
        <button
          type="button"
          className={cn("v12-dock-btn translate-x-0", workspaceOpen && "is-active")}
          onClick={() => setWorkspaceOpen((open) => !open)}
          aria-label="Ruang Kerja"
          aria-haspopup="dialog"
          aria-expanded={workspaceOpen}
        >
          <LayoutGrid className="h-[18px] w-[18px]" strokeWidth={2.3} />
          <span>Ruang Kerja</span>
        </button>
      </nav>

      {workspaceOpen ? (
        <>
          <div className="v12-workspace-backdrop" aria-hidden="true" onClick={() => setWorkspaceOpen(false)} />
          <div className="v12-workspace-panel" role="dialog" aria-modal="false" aria-label={`Ruang kerja ${meta.label}`}>
            <div className="v12-workspace-head">
              <div className="min-w-0">
                <p className="v12-eyebrow">Ruang Kerja</p>
                <p className="v12-workspace-title">{meta.label}</p>
                <p className="v12-workspace-sub">{meta.workspace}</p>
              </div>
              <button
                type="button"
                className="v12-icon-btn translate-x-0"
                onClick={() => setWorkspaceOpen(false)}
                aria-label="Tutup ruang kerja"
              >
                <X className="h-[18px] w-[18px]" />
              </button>
            </div>
            <div className="v12-workspace-list">
              {workspaceLinks.map((link) => {
                const [linkPath = link.to] = link.to.split("?");
                const isActive = normalizePath(linkPath) === routePath;
                return (
                  <button
                    key={link.to}
                    type="button"
                    className={cn("v12-workspace-item translate-x-0", isActive && "is-active")}
                    onClick={() => openWorkspaceLink(link.to)}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <span className="v12-workspace-icon">{link.icon}</span>
                    <span className="v12-workspace-label">{link.label}</span>
                    <ChevronRight className="v12-workspace-chevron h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
            <p className="v12-workspace-note">{meta.tagline}</p>
          </div>
        </>
      ) : null}

      <div ref={stageRef}>
        {layers.map(({ layer, role: layerRole }) => (
          <PageLayer
            key={layer.page}
            layer={layer}
            role={layerRole}
            userRole={role}
            search={search}
            onSearchChange={setSearch}
            alerts={alerts}
            interactive={layerRole === "active" && !incoming}
            demoActive={demoActive}
            onToggleDemo={handleToggleDemo}
            onBackToOverview={() => handleManualOpen("overview")}
          />
        ))}
      </div>

      {halo ? (
        <div
          key={halo.token}
          ref={haloRef}
          className="v12-halo"
          style={{ left: `${halo.x}px`, top: `${halo.y}px` }}
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
}

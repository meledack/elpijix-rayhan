import { Activity, BarChart3, LayoutGrid, Wallet } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useV12Dashboard } from "../../hooks/useV12Dashboard";
import {
  useV12Transition,
  V12_PAGE_ORDER,
  V12_PAGE_TITLES,
  type V12Layer,
  type V12PageId,
} from "../../hooks/useV12Transition";
import { buildV12Live } from "../../lib/v12Data";
import { cn } from "../../lib/format";
import type { V12PageProps } from "../../pages/v12/pageProps";
import { AnalyticsPage } from "../../v12/pages/AnalyticsPage";
import { LivePage } from "../../v12/pages/LivePage";
import { OverviewPage } from "../../v12/pages/OverviewPage";
import { WalletPage } from "../../v12/pages/WalletPage";
import { ErrorBoundary } from "../ErrorBoundary";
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
  return <OverviewPage search={search} revealVersion={revealVersion} />;
}

interface PageLayerProps {
  layer: V12Layer;
  role: "active" | "incoming";
  search: string;
  onSearchChange: (value: string) => void;
  alerts: ReturnType<typeof buildV12Live>["alerts"];
  interactive: boolean;
  demoActive: boolean;
  onToggleDemo: () => void;
}

function PageLayer({
  layer,
  role,
  search,
  onSearchChange,
  alerts,
  interactive,
  demoActive,
  onToggleDemo,
}: PageLayerProps) {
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
        </main>
      </div>
    </div>
  );
}

const ROUTER_BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/** Petakan pathname (tanpa basename) ke halaman V12; default overview. */
function pageFromPathname(pathname: string): V12PageId {
  const relative = ROUTER_BASE && pathname.startsWith(ROUTER_BASE) ? pathname.slice(ROUTER_BASE.length) : pathname;
  const clean = relative.replace(/\/+$/, "") || "/";
  if (clean === "/app/analytics") return "analytics";
  if (clean === "/app/wallet") return "wallet";
  if (clean === "/app/live") return "live";
  return "overview";
}

function pagePath(page: V12PageId): string {
  return page === "overview" ? "/app" : `/app/${page}`;
}

/**
 * V12Shell — ambient Aurora Daylight LPG, floating left rail (desktop) / bottom pill dock (mobile),
 * top header dengan search + notifikasi + avatar, dan empat halaman portal-transition.
 * URL `/app`, `/app/analytics`, `/app/wallet`, `/app/live` disinkronkan dengan halaman aktif.
 */
export function V12Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const initialPageRef = useRef<V12PageId>(pageFromPathname(location.pathname));
  const { active, incoming, halo, stageRef, haloRef, ouvrir } = useV12Transition(initialPageRef.current);
  const [search, setSearch] = useState("");
  const dashboard = useV12Dashboard();
  const alerts = useMemo(() => buildV12Live(dashboard.data).alerts, [dashboard.data]);
  const highlightedPage = incoming ? incoming.page : active.page;

  const activePageRef = useRef(active.page);
  activePageRef.current = active.page;
  const ouvrirRef = useRef(ouvrir);
  ouvrirRef.current = ouvrir;

  const [demoActive, setDemoActive] = useState(false);
  const [demoStep, setDemoStep] = useState(0);
  const demoIndexRef = useRef(0);

  /* Klik navigasi manual atau Escape menghentikan tur demo otomatis. */
  const handleManualOpen = useCallback(
    (page: V12PageId, origin?: HTMLElement) => {
      setDemoActive(false);
      ouvrir(page, origin);
    },
    [ouvrir],
  );

  const handleToggleDemo = useCallback((): void => {
    if (demoActive) {
      setDemoActive(false);
      return;
    }
    demoIndexRef.current = 0;
    setDemoActive(true);
    if (activePageRef.current !== "overview") ouvrirRef.current("overview");
  }, [demoActive]);

  /* Auto-demo: Overview → Analytics → Wallet → Live → Overview.
     Tiap halaman tampil 3,5 dtk setelah transisi sebelumnya selesai; tick yang jatuh
     saat transisi masih berjalan diulang agar tidak ada halaman yang terlewat. */
  useEffect(() => {
    if (!demoActive || incoming !== null) return;
    let timer = 0;
    const tick = (): void => {
      if (document.hidden) {
        timer = window.setTimeout(tick, 1500);
        return;
      }
      const nextIndex = (demoIndexRef.current + 1) % V12_PAGE_ORDER.length;
      const next = V12_PAGE_ORDER[nextIndex];
      if (next && ouvrirRef.current(next)) {
        demoIndexRef.current = nextIndex;
        setDemoStep((step) => step + 1);
      } else {
        timer = window.setTimeout(tick, 250);
      }
    };
    timer = window.setTimeout(tick, 3500);
    return () => window.clearTimeout(timer);
  }, [demoActive, incoming, demoStep]);

  useEffect(() => {
    const onDemoKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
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

  /* State → URL: setelah transisi selesai, dorong path halaman aktif (mendukung tombol back). */
  useEffect(() => {
    const target = pagePath(active.page);
    if (location.pathname !== target) navigate(target);
  }, [active.page, location.pathname, navigate]);

  /* URL → state: tombol back/forward browser memicu transisi portal ke halaman tujuan. */
  useEffect(() => {
    const onPopState = (): void => {
      setDemoActive(false);
      const next = pageFromPathname(window.location.pathname);
      if (next !== activePageRef.current) ouvrirRef.current(next);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const layers = useMemo(() => {
    const list: Array<{ layer: V12Layer; role: "active" | "incoming" }> = [{ layer: active, role: "active" }];
    if (incoming) list.push({ layer: { page: incoming.page, version: incoming.version }, role: "incoming" });
    return list;
  }, [active, incoming]);

  return (
    <div className="v12-root">
      <V12Ambient />

      {/* Floating vertical rail — desktop & tablet (>= 768px) */}
      <nav
        className="v12-rail fixed left-4 top-1/2 z-40 hidden w-[62px] -translate-y-1/2 flex-col items-center gap-3 rounded-[26px] px-2 py-3 md:flex"
        aria-label="Navigasi utama Dashboard V12"
      >
        {NAV_ITEMS.map((item) => {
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
      </nav>

      {/* Floating bottom pill dock — mobile (< 768px) */}
      <nav className="v12-dock" aria-label="Navigasi utama Dashboard V12 (mobile)">
        {NAV_ITEMS.map((item) => {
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
      </nav>

      {/* Stage: outgoing (.v12-page-active) + incoming portal layer */}
      <div ref={stageRef}>
        {layers.map(({ layer, role }) => (
          <PageLayer
            key={layer.page}
            layer={layer}
            role={role}
            search={search}
            onSearchChange={setSearch}
            alerts={alerts}
            interactive={role === "active" && !incoming}
            demoActive={demoActive}
            onToggleDemo={handleToggleDemo}
          />
        ))}
      </div>

      {/* Expanding click-origin halo ring */}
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

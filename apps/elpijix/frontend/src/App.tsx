import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { V12Shell } from "./components/v12/V12Shell";
import { GlobalClickFeedbackLayer } from "./components/interaction/GlobalClickFeedbackLayer";
import { NekoChatMount } from "./components/NekoChatMount";
import { SplashScreen } from "./components/splash/SplashScreen";
import { AuditPage } from "./pages/AuditPage";
import { AuthPage } from "./pages/AuthPage";
import { LandingPage } from "./pages/LandingPage";
import { LisaPage } from "./pages/LisaPage";
import { MlStudioPage } from "./pages/MlStudioPage";
import { PlanningPage } from "./pages/PlanningPage";
import { ShowcasePage } from "./pages/ShowcasePage";
import { SwotPage } from "./pages/SwotPage";
import { TrackingPage } from "./pages/TrackingPage";
import { TransactionsPage } from "./pages/TransactionsPage";
import { checkSchemaVersion } from "./lib/api";
import { initNativeBridge } from "./lib/native";
import { ROLE_META } from "./lib/roles";
import { useAuthStore } from "./stores/authStore";
import type { Role } from "./types";

checkSchemaVersion();
const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false }, mutations: { retry: 0 } } });
const ROUTER_BASENAME = import.meta.env.BASE_URL.replace(/\/$/, "") || "/";
const ALL_ROLES: Role[] = ["admin", "petugas", "warga"];

function SessionLoading() {
  return <div className="grid min-h-dvh place-items-center bg-canvas text-sm text-slate-500">Memuat workspace...</div>;
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);
  const location = useLocation();
  if (!token) return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  if (!user || status === "idle" || status === "loading") return <SessionLoading />;
  return <>{children}</>;
}

function ForbiddenPage({ allow }: { allow: Role[] }) {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const allowed = allow.map((role) => ROLE_META[role].label).join(" / ");
  return (
    <section className="card mx-auto max-w-lg p-8 text-center" role="alert">
      <p className="text-[10px] font-bold uppercase tracking-[.18em] text-safety-crimson">403 · Akses ditolak</p>
      <h1 className="mt-2 text-2xl font-black tracking-[-.03em]">Halaman ini tidak tersedia untuk peran Anda.</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">
        Anda masuk sebagai <b>{user ? ROLE_META[user.role].label : "—"}</b>. Halaman ini hanya untuk peran {allowed}.
      </p>
      <button type="button" className="btn-primary mx-auto mt-6 px-5 py-3" onClick={() => navigate("/app", { replace: true })}>
        Kembali ke ruang kerja
      </button>
    </section>
  );
}

function RoleRoute({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const user = useAuthStore((state) => state.user);
  if (!user) return <SessionLoading />;
  if (!allow.includes(user.role)) return <ForbiddenPage allow={allow} />;
  return <>{children}</>;
}

/** Penanda rute anak V12 — V12Shell merender 4 halaman sendiri via portal transition. */
function V12RouteMarker() {
  return null;
}

function AppRoutes() {
  const hydrate = useAuthStore((state) => state.hydrate);
  useEffect(() => { void hydrate(); void initNativeBridge().catch(() => undefined); }, [hydrate]);
  return <Routes>
    <Route path="/" element={<ErrorBoundary resetKey="landing"><LandingPage /></ErrorBoundary>} />
    <Route path="/auth" element={<ErrorBoundary resetKey="auth"><AuthPage /></ErrorBoundary>} />
    <Route path="/showcase" element={<ErrorBoundary resetKey="showcase"><ShowcasePage /></ErrorBoundary>} />
    <Route path="/app" element={<ProtectedRoute><ErrorBoundary resetKey="v12-shell"><V12Shell /></ErrorBoundary></ProtectedRoute>}>
      <Route index element={<V12RouteMarker />} />
      <Route path="analytics" element={<V12RouteMarker />} />
      <Route path="wallet" element={<V12RouteMarker />} />
      <Route path="live" element={<V12RouteMarker />} />
    </Route>
    <Route path="/app" element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
      <Route path="transactions" element={<RoleRoute allow={ALL_ROLES}><ErrorBoundary resetKey="transactions"><TransactionsPage /></ErrorBoundary></RoleRoute>} />
      <Route path="tracking" element={<RoleRoute allow={ALL_ROLES}><ErrorBoundary resetKey="tracking"><TrackingPage /></ErrorBoundary></RoleRoute>} />
      <Route path="lisa" element={<RoleRoute allow={ALL_ROLES}><ErrorBoundary resetKey="lisa"><LisaPage /></ErrorBoundary></RoleRoute>} />
      <Route path="ml" element={<RoleRoute allow={ALL_ROLES}><ErrorBoundary resetKey="ml"><MlStudioPage /></ErrorBoundary></RoleRoute>} />
      <Route path="planning" element={<RoleRoute allow={ALL_ROLES}><ErrorBoundary resetKey="planning"><PlanningPage /></ErrorBoundary></RoleRoute>} />
      <Route path="swot" element={<RoleRoute allow={["admin", "petugas"]}><ErrorBoundary resetKey="swot"><SwotPage /></ErrorBoundary></RoleRoute>} />
      <Route path="audit" element={<RoleRoute allow={["admin"]}><ErrorBoundary resetKey="audit"><AuditPage /></ErrorBoundary></RoleRoute>} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}

export function App() {
  const [splashDone, setSplashDone] = useState(false);
  const finishSplash = useCallback(() => setSplashDone(true), []);
  return <QueryClientProvider client={queryClient}><BrowserRouter basename={ROUTER_BASENAME}><AnimatePresence>{!splashDone ? <SplashScreen key="splash" onDone={finishSplash} /> : null}</AnimatePresence><AppRoutes /><NekoChatMount /><GlobalClickFeedbackLayer /></BrowserRouter></QueryClientProvider>;
}

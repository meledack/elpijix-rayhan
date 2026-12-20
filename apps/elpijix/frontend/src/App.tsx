import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { V12Shell } from "./components/v12/V12Shell";
import { GlobalClickFeedbackLayer } from "./components/interaction/GlobalClickFeedbackLayer";
import { NekoChatMount } from "./components/NekoChatMount";
import { SplashScreen } from "./components/splash/SplashScreen";
import { AuditPage } from "./pages/AuditPage";
import { AuthPortalPage, RoleLoginPage } from "./pages/AuthPage";
import { LandingPage } from "./pages/LandingPage";
import { LisaPage } from "./pages/LisaPage";
import { MlStudioPage } from "./pages/MlStudioPage";
import { PlanningPage } from "./pages/PlanningPage";
import { ShowcasePage } from "./pages/ShowcasePage";
import { TrackingPage } from "./pages/TrackingPage";
import { TransactionsPage } from "./pages/TransactionsPage";
import { checkSchemaVersion } from "./lib/api";
import { initNativeBridge } from "./lib/native";
import { loginPath } from "./lib/roles";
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
  const lastPortal = useAuthStore((state) => state.lastPortal);
  const location = useLocation();
  if (!token) return <Navigate to={lastPortal ? loginPath(lastPortal) : "/auth"} replace state={{ from: location.pathname }} />;
  if (!user || status === "idle" || status === "loading") return <SessionLoading />;
  return <>{children}</>;
}

function RoleRoute({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const user = useAuthStore((state) => state.user);
  if (!user) return <SessionLoading />;
  if (!allow.includes(user.role)) return <Navigate to="/app" replace />;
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
    <Route path="/auth" element={<ErrorBoundary resetKey="auth-portal"><AuthPortalPage /></ErrorBoundary>} />
    <Route path="/auth/:role" element={<ErrorBoundary resetKey="auth-role"><RoleLoginPage /></ErrorBoundary>} />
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

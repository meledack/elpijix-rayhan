import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { V12Shell } from "./components/v12/V12Shell";
import { GlobalClickFeedbackLayer } from "./components/interaction/GlobalClickFeedbackLayer";
import { NekoChatMount } from "./components/NekoChatMount";
import { SplashScreen } from "./components/splash/SplashScreen";
import { AuthPage } from "./pages/AuthPage";
import { LandingPage } from "./pages/LandingPage";
import { ShowcasePage } from "./pages/ShowcasePage";
import { checkSchemaVersion } from "./lib/api";
import { initNativeBridge } from "./lib/native";
import { useAuthStore } from "./stores/authStore";

checkSchemaVersion();
const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false }, mutations: { retry: 0 } } });
const ROUTER_BASENAME = import.meta.env.BASE_URL.replace(/\/$/, "") || "/";

function SessionLoading() {
  return <div className="grid min-h-dvh place-items-center bg-canvas text-sm text-slate-500">Memuat workspace...</div>;
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);
  const location = useLocation();
  if (!token) return <Navigate to="/auth" replace state={{ from: `${location.pathname}${location.search}` }} />;
  if (!user || status === "idle" || status === "loading") return <SessionLoading />;
  return <>{children}</>;
}

function AppRoutes() {
  const hydrate = useAuthStore((state) => state.hydrate);
  useEffect(() => { void hydrate(); void initNativeBridge().catch(() => undefined); }, [hydrate]);
  return <Routes>
    <Route path="/" element={<ErrorBoundary resetKey="landing"><LandingPage /></ErrorBoundary>} />
    <Route path="/auth" element={<ErrorBoundary resetKey="auth"><AuthPage /></ErrorBoundary>} />
    <Route path="/showcase" element={<ErrorBoundary resetKey="showcase"><ShowcasePage /></ErrorBoundary>} />
    <Route path="/app/*" element={<ProtectedRoute><ErrorBoundary resetKey="v12-shell"><V12Shell /></ErrorBoundary></ProtectedRoute>} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}

export function App() {
  const [splashDone, setSplashDone] = useState(false);
  const finishSplash = useCallback(() => setSplashDone(true), []);
  return <QueryClientProvider client={queryClient}><BrowserRouter basename={ROUTER_BASENAME}><AnimatePresence>{!splashDone ? <SplashScreen key="splash" onDone={finishSplash} /> : null}</AnimatePresence><AppRoutes /><NekoChatMount /><GlobalClickFeedbackLayer /></BrowserRouter></QueryClientProvider>;
}

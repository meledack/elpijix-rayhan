import { Suspense, lazy, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { ToastViewport } from "@/components/ui/ToastViewport";
import { PageLoader } from "@/components/ui/Feedback";
import { SplashScreen } from "@/components/splash/SplashScreen";
import { initializeNativeShell, registerBackButton } from "@/lib/native";
import { hydrateNativePreferences } from "@/lib/nativePreferences";
import { setApiBaseUrl } from "@/lib/client";
import { configureAudio } from "@/lib/audio";
import { useAuthStore } from "@/stores/authStore";
import { useUiStore } from "@/stores/uiStore";
import type { NavStyleMode } from "@/lib/types";
import { AuthPage } from "@/pages/AuthPage";
import { LandingPage } from "@/pages/LandingPage";

const DashboardPage = lazy(() => import("@/pages/DashboardPage").then((module) => ({ default: module.DashboardPage })));
const TransactionsPage = lazy(() => import("@/pages/TransactionsPage").then((module) => ({ default: module.TransactionsPage })));
const BudgetsPage = lazy(() => import("@/pages/BudgetsPage").then((module) => ({ default: module.BudgetsPage })));
const GoalsPage = lazy(() => import("@/pages/GoalsPage").then((module) => ({ default: module.GoalsPage })));
const RecurringPage = lazy(() => import("@/pages/RecurringPage").then((module) => ({ default: module.RecurringPage })));
const LisaPage = lazy(() => import("@/pages/LisaPage").then((module) => ({ default: module.LisaPage })));
const MlStudioPage = lazy(() => import("@/pages/MlStudioPage").then((module) => ({ default: module.MlStudioPage })));
const ReportsPage = lazy(() => import("@/pages/ReportsPage").then((module) => ({ default: module.ReportsPage })));
const SettingsPage = lazy(() => import("@/pages/SettingsPage").then((module) => ({ default: module.SettingsPage })));
const PangkalanPage = lazy(() => import("@/pages/PangkalanPage").then((module) => ({ default: module.PangkalanPage })));
const PaymentsPage = lazy(() => import("@/pages/PaymentsPage").then((module) => ({ default: module.PaymentsPage })));
const NotesPage = lazy(() => import("@/pages/NotesPage").then((module) => ({ default: module.NotesPage })));

function SplashGate() {
  const [done, setDone] = useState(false);
  if (done) return null;
  return <SplashScreen onDone={() => setDone(true)} />;
}

function Protected({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((state) => state.status);
  const initialized = useAuthStore((state) => state.initialized);
  const location = useLocation();

  if (status === "loading" || !initialized) {
    return <PageLoader label="Memverifikasi sesi aman..." />;
  }
  if (status !== "authenticated") {
    return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}

export function App() {
  const initialize = useAuthStore((state) => state.initialize);
  const status = useAuthStore((state) => state.status);
  const audioEnabled = useUiStore((state) => state.audioEnabled);
  const navStyle = useUiStore((state) => state.navStyle);
  const setNavStyle = useUiStore((state) => state.setNavStyle);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      const restored = await hydrateNativePreferences();
      if (cancelled) return;
      if (restored.baseUrl) setApiBaseUrl(restored.baseUrl);
      if (restored.navStyle) {
        setNavStyle(restored.navStyle as NavStyleMode);
      }
      await initialize();
    };
    void boot();
    void initializeNativeShell();
    return () => {
      cancelled = true;
    };
  }, [initialize, setNavStyle]);

  useEffect(() => {
    configureAudio(audioEnabled);
  }, [audioEnabled]);

  useEffect(() => {
    if (status !== "authenticated") return;
    const user = useAuthStore.getState().user;
    if (user?.preferred_nav_style && user.preferred_nav_style !== navStyle) {
      setNavStyle(user.preferred_nav_style);
    }
  }, [navStyle, setNavStyle, status]);

  useEffect(() => {
    if (!location.hash) return;
    const target = document.querySelector(location.hash);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [location.hash]);

  useEffect(() => {
    return registerBackButton(() => {
      if (window.location.pathname.startsWith("/app")) {
        if (window.location.pathname === "/app") return false;
        navigate(-1);
        return true;
      }
      return false;
    });
  }, [navigate]);

  return (
    <>
      <SplashGate />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route
            path="/app"
            element={
              <Protected>
                <AppShell />
              </Protected>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="transactions" element={<TransactionsPage />} />
            <Route path="budgets" element={<BudgetsPage />} />
            <Route path="goals" element={<GoalsPage />} />
            <Route path="recurring" element={<RecurringPage />} />
            <Route path="lisa" element={<LisaPage />} />
            <Route path="ml" element={<MlStudioPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="pangkalan" element={<PangkalanPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="notes" element={<NotesPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <ToastViewport />
    </>
  );
}

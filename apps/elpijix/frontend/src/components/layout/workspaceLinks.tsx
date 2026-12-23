import { Box, BrainCircuit, CalendarClock, Lightbulb, ListChecks, Navigation, ShieldCheck, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import type { Role } from "../../types";

export interface WorkspaceLink {
  to: string;
  label: string;
  icon: ReactNode;
}

/**
 * Satu sumber menu "Ruang Kerja" per peran untuk header V12 dan subhalaman AppShell.
 * Tidak ada tautan khusus admin yang ditampilkan ke peran lain.
 */
export const WORKSPACE_LINKS: Record<Role, WorkspaceLink[]> = {
  admin: [
    { to: "/app/transactions", label: "Transaksi & Stok", icon: <ListChecks className="h-4 w-4" /> },
    { to: "/app/tracking", label: "Lacak Pengantaran", icon: <Navigation className="h-4 w-4" /> },
    { to: "/app/lisa", label: "LISA AI", icon: <Sparkles className="h-4 w-4" /> },
    { to: "/app/ml", label: "Prediksi ML", icon: <BrainCircuit className="h-4 w-4" /> },
    { to: "/app/swot", label: "Analisis SWOT", icon: <Lightbulb className="h-4 w-4" /> },
    { to: "/app/planning", label: "Target & Budget", icon: <CalendarClock className="h-4 w-4" /> },
    { to: "/app/audit", label: "Audit & Pengawasan", icon: <ShieldCheck className="h-4 w-4" /> },
    { to: "/showcase", label: "Studio Timbang 3D", icon: <Box className="h-4 w-4" /> },
  ],
  petugas: [
    { to: "/app/transactions", label: "Transaksi & Stok", icon: <ListChecks className="h-4 w-4" /> },
    { to: "/app/tracking", label: "Lacak Pengantaran", icon: <Navigation className="h-4 w-4" /> },
    { to: "/app/lisa", label: "LISA AI", icon: <Sparkles className="h-4 w-4" /> },
    { to: "/app/ml", label: "Prediksi Operasional", icon: <BrainCircuit className="h-4 w-4" /> },
    { to: "/app/swot", label: "Analisis SWOT", icon: <Lightbulb className="h-4 w-4" /> },
    { to: "/app/planning", label: "Target Pangkalan", icon: <CalendarClock className="h-4 w-4" /> },
    { to: "/showcase", label: "Studio Timbang 3D", icon: <Box className="h-4 w-4" /> },
  ],
  warga: [
    { to: "/app/transactions", label: "Belanja & Pesanan", icon: <ListChecks className="h-4 w-4" /> },
    { to: "/app/tracking", label: "Lacak Pengantaran", icon: <Navigation className="h-4 w-4" /> },
    { to: "/app/lisa", label: "LISA AI", icon: <Sparkles className="h-4 w-4" /> },
    { to: "/app/ml", label: "Simulasi Hemat", icon: <BrainCircuit className="h-4 w-4" /> },
    { to: "/app/planning", label: "Target Keluarga", icon: <CalendarClock className="h-4 w-4" /> },
    { to: "/showcase", label: "Studio Timbang 3D", icon: <Box className="h-4 w-4" /> },
  ],
};

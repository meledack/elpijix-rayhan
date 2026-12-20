import type { Role } from "../types";

export interface RoleMeta {
  label: string;
  portalLabel: string;
  workspace: string;
  eyebrow: string;
  tagline: string;
  description: string;
  loginDescription: string;
  demoEmail: string;
  features: string[];
  accentText: string;
  chipClass: string;
  iconTileClass: string;
  loginPanelGradient: string;
  heroGradient: string;
  shellGradient: string;
  barGradient: string;
}

export const ROLE_ORDER: Role[] = ["admin", "petugas", "warga"];

export const ROLE_META: Record<Role, RoleMeta> = {
  admin: {
    label: "Admin",
    portalLabel: "Portal Admin",
    workspace: "Command Center Agen",
    eyebrow: "Command center agen · audit & konsolidasi",
    tagline: "Konsolidasi agen, audit, dan keputusan distribusi.",
    description: "Pantau seluruh kas, stok multi-pangkalan, pesanan, prediksi, dan jejak audit agen.",
    loginDescription: "Khusus akun admin agen. Akses penuh ke konsolidasi, audit trail, dan pengawasan operasional.",
    demoEmail: "admin@elpijix.id",
    features: [
      "Konsolidasi kas & stok multi-pangkalan",
      "Audit trail seluruh aktivitas agen",
      "ML insight & prediksi distribusi",
      "Kontrol penuh transaksi, stok, dan pesanan",
    ],
    accentText: "text-indigo-700",
    chipClass: "border-indigo-200 bg-indigo-50 text-indigo-700",
    iconTileClass: "border-indigo-400/25 bg-indigo-400/15 text-indigo-100",
    loginPanelGradient: "from-slate-950 via-indigo-950 to-emerald-900",
    heroGradient: "from-slate-950 via-indigo-950 to-emerald-950",
    shellGradient: "from-indigo-100/70 via-sky-50 to-emerald-100/60",
    barGradient: "from-indigo-500 via-emerald-400 to-sky-400",
  },
  petugas: {
    label: "Petugas",
    portalLabel: "Portal Petugas",
    workspace: "Operasional Pangkalan",
    eyebrow: "Operasional pangkalan · kasir & stok",
    tagline: "Layani warga, kelola stok, dan catat operasi harian.",
    description: "Fokus pada penjualan harian, stok tabung, restock, pesanan warga, dan LISA operasional.",
    loginDescription: "Khusus akun petugas pangkalan. Kelola penjualan, stok tabung isi/kosong, dan pengantaran pesanan.",
    demoEmail: "petugas@elpijix.id",
    features: [
      "Kasir penjualan & pengeluaran harian",
      "Stok tabung isi/kosong & restock",
      "Verifikasi dan pengantaran pesanan warga",
      "LISA untuk perintah operasional pangkalan",
    ],
    accentText: "text-sky-700",
    chipClass: "border-sky-200 bg-sky-50 text-sky-700",
    iconTileClass: "border-sky-400/25 bg-sky-400/15 text-sky-100",
    loginPanelGradient: "from-slate-950 via-emerald-950 to-sky-900",
    heroGradient: "from-slate-950 via-emerald-950 to-sky-950",
    shellGradient: "from-sky-100/70 via-white to-emerald-100/60",
    barGradient: "from-emerald-400 via-teal-400 to-sky-500",
  },
  warga: {
    label: "Warga",
    portalLabel: "Portal Warga",
    workspace: "Rumah Tangga",
    eyebrow: "Rumah tangga · kuota & belanja",
    tagline: "Pantau kuota, belanja LPG, dan pesan tabung.",
    description: "Lihat sisa kuota subsidi, riwayat belanja, pesanan tabung, dan simulasi penghematan keluarga.",
    loginDescription: "Khusus akun warga. Pantau kuota subsidi, belanja LPG, pesanan tabung, dan target dana keluarga.",
    demoEmail: "warga@elpijix.id",
    features: [
      "Sisa kuota subsidi & riwayat belanja",
      "Pesan tabung dari pangkalan terdekat",
      "Simulasi penghematan rumah tangga",
      "Target dana & jadwal pembelian rutin",
    ],
    accentText: "text-melon-dark",
    chipClass: "border-emerald-200 bg-emerald-50 text-melon-dark",
    iconTileClass: "border-emerald-400/25 bg-emerald-400/15 text-emerald-100",
    loginPanelGradient: "from-slate-950 via-emerald-950 to-teal-900",
    heroGradient: "from-slate-950 via-emerald-950 to-teal-900",
    shellGradient: "from-emerald-100/70 via-white to-amber-50/70",
    barGradient: "from-emerald-400 via-lime-300 to-amber-300",
  },
};

export const ADMIN_ONLY_PATHS = ["/app/audit"];

export const PAGE_TITLES: Record<string, string> = {
  "/app": "Beranda",
  "/app/transactions": "Transaksi & Stok",
  "/app/tracking": "Lacak Pengantaran",
  "/app/lisa": "LISA AI",
  "/app/ml": "Prediksi ML",
  "/app/planning": "Target & Budget",
  "/app/audit": "Audit & Pengawasan",
  "/showcase": "Studio Timbang 3D",
};

export function isRole(value: unknown): value is Role {
  return value === "admin" || value === "petugas" || value === "warga";
}

export function loginPath(role: Role): string {
  return `/auth/${role}`;
}

export function canAccessPath(role: Role, pathname: string): boolean {
  return ADMIN_ONLY_PATHS.every((path) => pathname !== path && !pathname.startsWith(`${path}/`)) || role === "admin";
}

export function pageTitle(pathname: string): string {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  const match = Object.entries(PAGE_TITLES).find(([path]) => path !== "/app" && pathname.startsWith(`${path}/`));
  return match?.[1] ?? "Halaman";
}

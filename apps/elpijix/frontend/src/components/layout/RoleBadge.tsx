import { ClipboardList, Home, LockKeyhole, ShieldCheck } from "lucide-react";
import { cn } from "../../lib/format";
import { ROLE_META } from "../../lib/roles";
import { useAuthStore } from "../../stores/authStore";
import type { Role } from "../../types";

const ROLE_ICONS: Record<Role, typeof Home> = {
  admin: ShieldCheck,
  petugas: ClipboardList,
  warga: Home,
};

interface RoleBadgeProps {
  className?: string;
}

/**
 * Indikator peran read-only yang sama untuk header V12 dan subhalaman AppShell:
 * label peran + nama ruang kerja, memakai aksen warna peran (`data-v12-role`).
 */
export function RoleBadge({ className }: RoleBadgeProps) {
  const user = useAuthStore((state) => state.user);
  const role = user?.role ?? "warga";
  const meta = ROLE_META[role];
  const Icon = ROLE_ICONS[role];
  return (
    <div
      className={cn("v12-role-badge", className)}
      data-role={role}
      aria-label={`Masuk sebagai ${meta.label} · ${meta.workspace}`}
      title={`Anda masuk sebagai ${meta.label} (${meta.workspace}). Keluar terlebih dahulu untuk berganti akun.`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
      <span className="v12-role-badge-workspace hidden min-[420px]:inline">· {meta.workspace}</span>
      <LockKeyhole className="hidden h-2.5 w-2.5 shrink-0 opacity-60 sm:block" aria-hidden="true" />
    </div>
  );
}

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

/** Indikator peran read-only: sesi tidak bisa diganti tanpa keluar dan login ulang. */
export function RoleBadge() {
  const user = useAuthStore((state) => state.user);
  const role = user?.role ?? "warga";
  const meta = ROLE_META[role];
  const Icon = ROLE_ICONS[role];
  return (
    <div
      className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold shadow-glass", meta.chipClass)}
      aria-label={`Sesi terkunci pada ${meta.portalLabel}`}
      title={`Anda masuk melalui ${meta.portalLabel}. Keluar terlebih dahulu untuk berganti akun.`}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{meta.label}</span>
      <span className="hidden items-center gap-1 border-l border-current/20 pl-1.5 text-[9px] font-semibold opacity-70 sm:inline-flex">
        <LockKeyhole className="h-2.5 w-2.5" />Sesi terkunci
      </span>
    </div>
  );
}

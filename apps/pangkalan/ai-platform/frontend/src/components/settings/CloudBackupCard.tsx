import { useCallback, useEffect, useState } from "react";
import { Cloud, CloudOff, Database, Download, HardDriveUpload, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useAuthStore } from "@/stores/authStore";
import { useUiStore } from "@/stores/uiStore";
import { sfx } from "@/lib/audio";
import { extractErrorMessage } from "@/lib/client";
import { cn, relativeTime } from "@/lib/format";
import { hapticSuccess } from "@/lib/native";
import {
  buildCloudSnapshot,
  deleteCloudSnapshot,
  listCloudSnapshots,
  pushCloudSnapshot,
  snapshotSize,
  supabaseConfigured,
  supabaseProjectUrl,
} from "@/lib/supabase";
import type { CloudSnapshot } from "@/lib/types";

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CloudBackupCard() {
  const user = useAuthStore((state) => state.user);
  const toast = useUiStore((state) => state.pushToast);
  const configured = supabaseConfigured();

  const [snapshots, setSnapshots] = useState<CloudSnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user || !configured) return;
    setLoading(true);
    setError(null);
    try {
      setSnapshots(await listCloudSnapshots(user.id));
    } catch (failure) {
      setError(extractErrorMessage(failure));
    } finally {
      setLoading(false);
    }
  }, [configured, user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const backup = async () => {
    if (!user) return;
    setSyncing(true);
    setError(null);
    try {
      const payload = await buildCloudSnapshot({ id: user.id, name: user.name });
      const snapshot = await pushCloudSnapshot(user.id, payload as unknown as Record<string, unknown>);
      setSnapshots((current) => [snapshot, ...current].slice(0, 6));
      sfx.play("success");
      void hapticSuccess();
      toast({
        tone: "success",
        title: "Backup Supabase selesai",
        description: `${formatBytes(snapshotSize(snapshot))} · ${relativeTime(snapshot.created_at)}`,
      });
    } catch (failure) {
      const message = extractErrorMessage(failure);
      setError(message);
      toast({ tone: "error", title: "Backup gagal", description: message });
    } finally {
      setSyncing(false);
    }
  };

  const download = (snapshot: CloudSnapshot) => {
    const blob = new Blob([JSON.stringify(snapshot.payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `elpg-rayhan-backup-${snapshot.created_at.slice(0, 19).replace(/[:T]/g, "-")}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    sfx.play("coin");
    toast({ tone: "success", title: "Backup diunduh", description: "Snapshot JSON tersimpan di perangkat." });
  };

  const removeSnapshot = async (snapshot: CloudSnapshot) => {
    try {
      await deleteCloudSnapshot(snapshot.id);
      setSnapshots((current) => current.filter((item) => item.id !== snapshot.id));
      toast({ tone: "success", title: "Snapshot dihapus" });
    } catch (failure) {
      toast({ tone: "error", title: "Gagal menghapus", description: extractErrorMessage(failure) });
    }
  };

  return (
    <Card padded={false} className={cn("p-4 sm:p-5", configured ? "accent-teal" : "")} accent={configured ? "violet" : "none"}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          {configured ? <Cloud className="h-4 w-4 text-violet-300" /> : <CloudOff className="h-4 w-4 text-slate-500" />}
          <div>
            <p className="label-eyebrow">Supabase cloud backup</p>
            <h3 className="text-sm font-semibold text-slate-100">Snapshot finansial terenkripsi HTTPS</h3>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Badge tone={configured ? "teal" : "slate"}>{configured ? "terhubung" : "belum dikonfigurasi"}</Badge>
          {configured ? (
            <Button variant="ghost" size="sm" icon={<RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />} onClick={() => void refresh()} loading={loading}>
              Muat ulang
            </Button>
          ) : null}
        </div>
      </div>

      {!configured ? (
        <div className="mt-3 space-y-3">
          <p className="text-[10px] leading-relaxed text-slate-400">
            Tambahkan dua variabel ke <code className="rounded bg-white/8 px-1 py-0.5 font-mono text-[9px] text-teal">frontend/.env.local</code>{" "}
            lalu jalankan ulang Vite. Snapshot akan disimpan ke tabel <code className="rounded bg-white/8 px-1 py-0.5 font-mono text-[9px] text-teal">elpg_snapshots</code>.
          </p>
          <pre className="overflow-x-auto rounded-xl border border-white/8 bg-void/60 p-3 font-mono text-[10px] leading-relaxed text-slate-300">{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...`}</pre>
          <p className="text-[9px] leading-relaxed text-slate-600">
            Jalankan SQL pada <span className="font-mono text-slate-400">supabase/schema.sql</span> di SQL Editor Supabase.
            Tanpa kunci, seluruh fitur lain tetap berjalan normal.
          </p>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5">
            <div className="min-w-0">
              <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">Project URL</p>
              <p className="mt-0.5 truncate font-mono text-[10px] text-slate-300">{supabaseProjectUrl()}</p>
            </div>
            <Button
              size="sm"
              loading={syncing}
              icon={<HardDriveUpload className="h-3.5 w-3.5" />}
              onClick={() => void backup()}
            >
              Backup sekarang
            </Button>
          </div>

          {error ? <p className="rounded-lg border border-crimson/25 bg-crimson/[0.06] px-3 py-2 text-[10px] text-crimson">{error}</p> : null}

          <div className="space-y-1.5">
            {snapshots.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/8 px-3 py-5 text-center text-[10px] text-slate-500">
                Belum ada snapshot. Klik backup untuk mengirim dashboard, transaksi, target, budget, catatan, dan pembayaran.
              </p>
            ) : (
              snapshots.map((snapshot) => (
                <div key={snapshot.id} className="flex items-center gap-2 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2">
                  <Database className="h-3.5 w-3.5 shrink-0 text-teal" />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[10px] text-slate-300">{relativeTime(snapshot.created_at)}</p>
                    <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">
                      {formatBytes(snapshotSize(snapshot))} · v{snapshot.version} · {snapshot.id.slice(0, 8)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => download(snapshot)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white/5 hover:text-teal"
                    aria-label="Unduh snapshot"
                    title="Unduh snapshot"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeSnapshot(snapshot)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-crimson/10 hover:text-crimson"
                    aria-label="Hapus snapshot"
                    title="Hapus snapshot"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
          <p className="text-[9px] leading-relaxed text-slate-600">
            RLS demo mengizinkan anon key untuk tabel snapshot. Untuk produksi, ganti policy dengan auth.uid() atau gunakan service role di backend.
          </p>
        </div>
      )}
    </Card>
  );
}

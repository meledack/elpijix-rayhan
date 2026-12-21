import { CheckCircle2, RefreshCw, Server, XCircle } from "lucide-react";
import { useState } from "react";
import { apiError, getServerUrl, pingServer, sanitizeServerUrl, setServerUrl } from "../../lib/api";
import { hapticSuccess, hapticWarning, saveServerUrlNative } from "../../lib/native";
import { sfx } from "../../lib/audio";
import { Modal } from "../Modal";

export function ServerSettings({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [server, setServer] = useState(() => getServerUrl());
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const check = async (value = server): Promise<void> => { setChecking(true); const result = await pingServer(value); setChecking(false); setMessage({ ok: result.ok, text: result.message }); };
  const save = async (): Promise<void> => {
    try {
      const url = sanitizeServerUrl(server);
      setServerUrl(url);
      await saveServerUrlNative(url);
      setMessage({ ok: true, text: "Alamat server disimpan." });
      await check(url);
      sfx.playSuccessChime();
      await hapticSuccess();
    } catch (error) { setMessage({ ok: false, text: apiError(error) }); await hapticWarning(); }
  };

  return <>
    <button
      type="button"
      className={compact ? "v12-tool-btn grid h-9 w-9 shrink-0 place-items-center" : "btn-secondary px-3 py-2 text-xs"}
      onClick={() => { setServer(getServerUrl()); setOpen(true); }}
      title="Koneksi Server LAN"
      aria-label="Koneksi Server LAN"
    >
      <Server className="h-4 w-4" aria-hidden="true" />
      <span className={compact ? "sr-only" : "hidden xl:inline"}>Koneksi Server LAN</span>
    </button>
    <Modal open={open} title="Koneksi Server LAN" onClose={() => setOpen(false)}>
      <p className="mb-4 text-sm leading-relaxed text-slate-500">Masukkan alamat laptop di Wi-Fi/hotspot. Contoh Android: <span className="font-mono">http://192.168.1.15:8000</span>. Android Emulator: <span className="font-mono">http://10.0.2.2:8000</span>.</p>
      <label className="label" htmlFor="server-url">Alamat server E-LPG Rayhan</label>
      <input id="server-url" className="field font-mono" value={server} onChange={(event) => setServer(event.target.value)} placeholder="http://192.168.1.15:8000" inputMode="url" autoCapitalize="none" autoCorrect="off" />
      <div className="mt-3 grid grid-cols-2 gap-2"><button type="button" className="btn-secondary" onClick={() => void check()} disabled={checking}><RefreshCw className={checking ? "h-4 w-4 animate-spin" : "h-4 w-4"} />Tes koneksi</button><button type="button" className="btn-primary" onClick={() => void save()} disabled={checking}>Simpan & tes</button></div>
      {message ? <div className={`mt-4 flex gap-2 rounded-xl p-3 text-xs ${message.ok ? "bg-melon/10 text-melon-dark" : "bg-safety/10 text-safety-crimson"}`}>{message.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}<span>{message.text}</span></div> : null}
    </Modal>
  </>;
}

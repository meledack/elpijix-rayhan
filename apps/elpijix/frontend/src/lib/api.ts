import axios, { type AxiosError } from "axios";
import { Capacitor } from "@capacitor/core";
import type { SseEvent } from "./sse";

export const SCHEMA_VERSION = "elpijix_schema_v5";
export const SCHEMA_STORAGE_KEY = SCHEMA_VERSION;
export const TOKEN_STORAGE_KEY = "elpijix_token";
export const USER_STORAGE_KEY = "elpijix_user";
export const SERVER_STORAGE_KEY = "elpijix_server_url";
export const AUDIO_STORAGE_KEY = "elpijix_audio_muted";
export const NAV_STORAGE_KEY = "elpijix_nav_style";

const LEGACY_KEYS = [
  "token",
  "access_token",
  "authToken",
  "elpijixToken",
  "elpiji_x_token",
  "e_lpg_rayhan_token",
  "elpjx_token",
];

function storage(): Storage | null { return typeof window === "undefined" ? null : window.localStorage; }

/** Purge stale session keys from older builds, preserving current E-LPG Rayhan settings. */
export function checkSchemaVersion(): void {
  const store = storage();
  if (!store) return;
  const existing = store.getItem(SCHEMA_STORAGE_KEY);
  if (existing === SCHEMA_VERSION) return;
  for (const key of [TOKEN_STORAGE_KEY, USER_STORAGE_KEY, ...LEGACY_KEYS]) store.removeItem(key);
  store.setItem(SCHEMA_STORAGE_KEY, SCHEMA_VERSION);
}

checkSchemaVersion();

function nativePlatform(): boolean {
  try { return Capacitor.isNativePlatform(); } catch { return false; }
}

function androidPlatform(): boolean {
  try { return Capacitor.getPlatform() === "android"; } catch { return false; }
}

function emulatorAndroid(): boolean {
  if (!androidPlatform()) return false;
  const host = typeof window !== "undefined" ? window.location.hostname : "";
  return host === "10.0.2.2" || host === "" || navigator.userAgent.includes("sdk_gphone") || navigator.userAgent.includes("Android SDK");
}

export function getServerUrl(): string {
  const configured = storage()?.getItem(SERVER_STORAGE_KEY);
  if (configured) return sanitizeServerUrl(configured);
  const env = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL) as string | undefined;
  if (env) return sanitizeServerUrl(env);
  if (nativePlatform()) {
    if (androidPlatform()) return "http://10.0.2.2:8000";
    return "http://localhost:8000";
  }
  const host = typeof window !== "undefined" ? window.location.hostname : "";
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return `http://${host}:8000`;
  return "http://localhost:8000";
}

export function sanitizeServerUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(trimmed)) throw new Error("Alamat server harus diawali http:// atau https://.");
  return trimmed;
}

export function setServerUrl(value: string): string {
  const sanitized = sanitizeServerUrl(value);
  storage()?.setItem(SERVER_STORAGE_KEY, sanitized);
  api.defaults.baseURL = sanitized;
  return sanitized;
}

export function getAuthToken(): string { return storage()?.getItem(TOKEN_STORAGE_KEY) ?? ""; }
export function setAuthToken(token: string): void { if (token) storage()?.setItem(TOKEN_STORAGE_KEY, token); else storage()?.removeItem(TOKEN_STORAGE_KEY); }
export function clearAuthToken(): void { setAuthToken(""); }

export const api = axios.create({
  baseURL: typeof window === "undefined" ? undefined : getServerUrl(),
  timeout: 30_000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  config.baseURL = getServerUrl();
  const token = getAuthToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function apiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<{ detail?: string | Array<{ msg: string }>; message?: string }>;
    if (!axiosError.response) return "Server tidak terjangkau. Periksa alamat server dan koneksi jaringan.";
    const detail = axiosError.response.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) return detail.map((item) => item.msg).join(" · ");
    return axiosError.response.data?.message || `Terjadi kesalahan (${axiosError.response.status}).`;
  }
  return error instanceof Error ? error.message : "Terjadi kesalahan.";
}

export async function pingServer(serverUrl = getServerUrl()): Promise<{ ok: boolean; message: string; latencyMs: number | null }> {
  try {
    const url = sanitizeServerUrl(serverUrl);
    const started = typeof performance !== "undefined" ? performance.now() : Date.now();
    const response = await axios.get<{ status: string; app: string; database?: string }>(`${url}/api/health`, { timeout: 8000 });
    const elapsed = typeof performance !== "undefined" ? performance.now() : Date.now();
    return {
      ok: response.data.status !== "degraded",
      message: `${response.data.app} · server siap · ${response.data.database ?? "database ok"}`,
      latencyMs: Math.max(0, Math.round(elapsed - started)),
    };
  } catch (error) {
    return { ok: false, message: apiError(error), latencyMs: null };
  }
}

export async function downloadBookkeepingXlsx(
  params: Record<string, string | number | boolean | undefined> = {},
): Promise<string> {
  let response;
  try {
    response = await api.get<Blob>("/api/bookkeeping/export.xlsx", { params, responseType: "blob" });
  } catch (error) {
    // Respons error dengan responseType blob tetap membawa detail JSON dari API.
    if (axios.isAxiosError(error) && error.response?.data instanceof Blob) {
      let detail: string | null = null;
      try {
        const parsed = JSON.parse(await error.response.data.text()) as { detail?: string; message?: string };
        detail = typeof parsed.detail === "string" ? parsed.detail : parsed.message || null;
      } catch { /* bukan JSON */ }
      if (detail) throw new Error(detail);
    }
    throw new Error(apiError(error));
  }
  const disposition = String(response.headers?.["content-disposition"] ?? "");
  const matched = disposition.match(/filename="?([^";]+)"?/i);
  const fallbackName = `elpijix-pembukuan-${new Date().toISOString().slice(0, 10)}.xlsx`;
  const filename = matched?.[1] || fallbackName;
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return filename;
}

export async function downloadCsv(filename: string, params: Record<string, string | number | boolean | undefined> = {}): Promise<void> {
  const response = await api.get<Blob>("/api/transactions/export.csv", { params, responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function parseSseBlock(block: string): SseEvent | null {
  let eventName = "message";
  const dataLines: string[] = [];
  for (const rawLine of block.split("\n")) {
    const line = rawLine.trimEnd();
    if (line.startsWith("event:")) eventName = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
  }
  if (!dataLines.length) return null;
  try { return { event: eventName, data: JSON.parse(dataLines.join("\n")) as Record<string, unknown> }; }
  catch { return { event: eventName, data: { text: dataLines.join("\n") } }; }
}

export async function streamChatSse(
  message: string,
  sessionId: string,
  onEvent: (event: SseEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(`${getServerUrl()}/api/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}) },
    body: JSON.stringify({ message, session_id: sessionId }),
    signal,
  });
  if (!response.ok) {
    let detail = `LISA belum bisa memproses perintah (${response.status}).`;
    try { const body = await response.json() as { detail?: string }; detail = body.detail || detail; } catch { /* non-JSON error */ }
    throw new Error(detail);
  }
  if (!response.body) throw new Error("Streaming LISA tidak tersedia di perangkat ini.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    let boundary = buffer.indexOf("\n\n");
    while (boundary >= 0) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const parsed = parseSseBlock(block);
      if (parsed) onEvent(parsed);
      boundary = buffer.indexOf("\n\n");
    }
  }
  const remaining = decoder.decode();
  if (remaining) buffer += remaining;
  if (buffer.trim()) { const parsed = parseSseBlock(buffer); if (parsed) onEvent(parsed); }
}

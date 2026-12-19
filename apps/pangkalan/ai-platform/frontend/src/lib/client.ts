import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import { NATIVE_KEYS, mirrorNativePreference } from "./nativePreferences";

const AUTH_TOKEN_KEY = "elpg-rayhan-auth-token";
const BASE_URL_KEY = "elpg-rayhan-api-base";

function inferDefaultBaseUrl(): string {
  const envValue = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (envValue) return envValue.replace(/\/+$/, "");
  if (typeof window === "undefined") return "http://localhost:8100";
  const isCapacitor =
    window.location.protocol === "capacitor:" ||
    window.location.hostname === "localhost" &&
      Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
  if (isCapacitor) {
    return "http://10.0.2.2:8100";
  }
  return `http://${window.location.hostname || "localhost"}:8100`;
}

export function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return trimmed;
}

let activeBaseUrl = inferDefaultBaseUrl();
let authToken: string | null = null;

try {
  const storedBase = localStorage.getItem(BASE_URL_KEY);
  if (storedBase) activeBaseUrl = normalizeBaseUrl(storedBase);
} catch {
  activeBaseUrl = inferDefaultBaseUrl();
}

export function getApiBaseUrl(): string {
  return activeBaseUrl;
}

export function setApiBaseUrl(value: string): string {
  const normalized = normalizeBaseUrl(value);
  activeBaseUrl = normalized;
  try {
    localStorage.setItem(BASE_URL_KEY, normalized);
  } catch {
    /* storage unavailable in private mode */
  }
  void mirrorNativePreference(NATIVE_KEYS.baseUrl, normalized);
  return normalized;
}

export function getAuthToken(): string | null {
  if (authToken) return authToken;
  try {
    authToken = localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    authToken = null;
  }
  return authToken;
}

export function setAuthToken(token: string | null): void {
  authToken = token;
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
  void mirrorNativePreference(NATIVE_KEYS.token, token);
}

export const api = axios.create({
  timeout: 60_000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  config.baseURL = activeBaseUrl;
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401 && getAuthToken()) {
      window.dispatchEvent(new CustomEvent("elpg:unauthorized"));
    }
    return Promise.reject(error);
  },
);

export function extractErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data as { detail?: unknown; message?: string } | undefined;
    if (detail) {
      if (typeof detail.detail === "string") return detail.detail;
      if (Array.isArray(detail.detail)) {
        return detail.detail
          .map((item) => {
            if (typeof item === "object" && item && "msg" in item) {
              return String((item as { msg: unknown }).msg);
            }
            return String(item);
          })
          .join(", ");
      }
      if (detail.message) return detail.message;
    }
    if (error.code === "ECONNABORTED") return "Server terlalu lama merespons. Coba lagi.";
    if (error.message === "Network Error") {
      return `Tidak dapat terhubung ke ${activeBaseUrl}. Periksa server dan LAN IP.`;
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return "Terjadi kesalahan tak terduga.";
}

export function requestConfig(extra?: AxiosRequestConfig): AxiosRequestConfig {
  return { baseURL: activeBaseUrl, ...extra };
}

import { create } from "zustand";
import type { NavStyleMode, Role, UserProfile } from "../types";
import { api, apiError } from "../lib/api";
import { clearSession, persistNavStyle, persistRole, persistSession, restoreNativeSession } from "../lib/native";
import { USER_STORAGE_KEY, TOKEN_STORAGE_KEY } from "../lib/api";

interface AuthState {
  token: string;
  user: UserProfile | null;
  status: "idle" | "loading" | "authenticated" | "anonymous" | "error";
  error: string | null;
  hydrate: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (full_name: string, email: string, password: string, organization_name: string) => Promise<void>;
  bridgeLogin: (token: string, expectedRole?: Role, expectedEmail?: string) => Promise<void>;
  /** True bila sesi ditutup lewat form Laravel (halaman dialihkan server). */
  logout: () => boolean;
  refreshUser: () => Promise<void>;
  setNavStyle: (style: NavStyleMode) => Promise<void>;
  updateProfile: (updates: Partial<Pick<UserProfile, "monthly_income_target" | "monthly_expense_limit" | "monthly_subsidy_quota" | "organization_name" | "full_name">>) => Promise<void>;
}

interface TokenResponse { access_token: string; user: UserProfile }

function readStoredUser(): UserProfile | null {
  if (typeof localStorage === "undefined") return null;
  try { const raw = localStorage.getItem(USER_STORAGE_KEY); return raw ? JSON.parse(raw) as UserProfile : null; } catch { return null; }
}

function persist(token: string, user: UserProfile | null): void {
  if (typeof localStorage === "undefined") return;
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token); else localStorage.removeItem(TOKEN_STORAGE_KEY);
  if (user) localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user)); else localStorage.removeItem(USER_STORAGE_KEY);
}

function metaContent(name: string): string {
  if (typeof document === "undefined") return "";
  return document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content?.trim() ?? "";
}

function submitBridgeLogout(): boolean {
  const action = metaContent("elpijix-bridge-logout");
  if (!action || typeof document === "undefined") return false;
  const form = document.createElement("form");
  form.method = "POST";
  form.action = action;
  form.style.display = "none";
  const csrf = metaContent("csrf-token");
  if (csrf) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = "_token";
    input.value = csrf;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
  form.remove();
  return true;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: typeof localStorage !== "undefined" ? localStorage.getItem(TOKEN_STORAGE_KEY) ?? "" : "",
  user: readStoredUser(),
  status: typeof localStorage !== "undefined" && localStorage.getItem(TOKEN_STORAGE_KEY) ? "idle" : "anonymous",
  error: null,

  async hydrate() {
    const nativeRestored = await restoreNativeSession();
    if (nativeRestored) {
      try {
        const user = JSON.parse(nativeRestored.user) as UserProfile;
        persist(nativeRestored.token, user);
        set({ token: nativeRestored.token, user, status: "authenticated" });
      } catch {  }
    }
    if (!get().token) { set({ status: "anonymous" }); return; }
    set({ status: "loading", error: null });
    try { await get().refreshUser(); } catch { persist("", null); set({ token: "", user: null, status: "anonymous" }); }
  },

  async login(email, password) {
    const hadSession = Boolean(get().token && get().user);
    set({ status: "loading", error: null });
    try {
      const response = await api.post<TokenResponse>("/api/auth/login", { email, password });
      persist(response.data.access_token, response.data.user);
      set({ token: response.data.access_token, user: response.data.user, status: "authenticated" });
      await persistSession(response.data.access_token, JSON.stringify(response.data.user));
      await persistRole(response.data.user.role);
      await persistNavStyle(response.data.user.preferred_nav_style);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Masuk belum berhasil.";
      set({ status: hadSession ? "authenticated" : "error", error: message });
      throw error;
    }
  },

  async register(full_name, email, password, organization_name) {
    const hadSession = Boolean(get().token && get().user);
    set({ status: "loading", error: null });
    try {
      const response = await api.post<TokenResponse>("/api/auth/register", { full_name, email, password, organization_name });
      persist(response.data.access_token, response.data.user);
      set({ token: response.data.access_token, user: response.data.user, status: "authenticated" });
      await persistSession(response.data.access_token, JSON.stringify(response.data.user));
      await persistRole(response.data.user.role);
      await persistNavStyle(response.data.user.preferred_nav_style);
    } catch (error) {
      set({ status: hadSession ? "authenticated" : "error", error: error instanceof Error ? error.message : "Pendaftaran belum berhasil." });
      throw error;
    }
  },

  async bridgeLogin(token, expectedRole, expectedEmail) {
    const hadSession = Boolean(get().token && get().user);
    set({ status: "loading", error: null });
    try {
      const response = await api.post<TokenResponse>("/api/auth/bridge", { token });
      const user = response.data.user;
      if (expectedRole && user.role !== expectedRole) {
        throw new Error(`Sesi portal ini untuk peran ${expectedRole}, bukan ${user.role}.`);
      }
      if (expectedEmail && user.email.trim().toLowerCase() !== expectedEmail.trim().toLowerCase()) {
        throw new Error("Sesi portal tidak cocok dengan akun yang masuk.");
      }
      persist(response.data.access_token, user);
      set({ token: response.data.access_token, user, status: "authenticated" });
      await persistSession(response.data.access_token, JSON.stringify(user));
      await persistRole(user.role);
      await persistNavStyle(user.preferred_nav_style);
    } catch (error) {
      const message = apiError(error);
      set({ status: hadSession ? "authenticated" : "error", error: message });
      throw new Error(message);
    }
  },

  logout() {
    const bridgeSubmitted = submitBridgeLogout();
    persist("", null);
    void clearSession();
    set({ token: "", user: null, status: "anonymous", error: null });
    return bridgeSubmitted;
  },

  async refreshUser() {
    const response = await api.get<UserProfile>("/api/auth/me");
    persist(get().token, response.data);
    set({ user: response.data, status: "authenticated" });
  },

  async setNavStyle(style) {
    const response = await api.patch<UserProfile>("/api/auth/preferences", { preferred_nav_style: style });
    persist(get().token, response.data);
    set({ user: response.data });
    await persistNavStyle(style);
  },

  async updateProfile(updates) {
    const response = await api.patch<UserProfile>("/api/auth/profile", updates);
    persist(get().token, response.data);
    set({ user: response.data });
  },
}));

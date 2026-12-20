import { create } from "zustand";
import type { NavStyleMode, Role, UserProfile } from "../types";
import { api, apiError } from "../lib/api";
import { clearSession, persistNavStyle, persistRole, persistSession, restoreNativeSession } from "../lib/native";
import { USER_STORAGE_KEY, TOKEN_STORAGE_KEY } from "../lib/api";

/** Akun demo hasil seed awal (hanya ada bila DB pernah di-seed). */
const DEMO_EMAILS: Record<Role, string> = {
  admin: "admin@elpijix.id",
  petugas: "petugas@elpijix.id",
  warga: "warga@elpijix.id",
};
const DEMO_PASSWORD = "demo1234";

interface AuthState {
  token: string;
  user: UserProfile | null;
  status: "idle" | "loading" | "authenticated" | "anonymous" | "error";
  error: string | null;
  /** Portal terakhir yang dipakai sebelum keluar; dipakai guard agar logout kembali ke portal peran. */
  lastPortal: Role | null;
  hydrate: () => Promise<void>;
  login: (email: string, password: string, role: Role) => Promise<void>;
  register: (full_name: string, email: string, password: string, organization_name: string) => Promise<void>;
  demoLogin: (role: Role) => Promise<void>;
  logout: () => void;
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

export const useAuthStore = create<AuthState>((set, get) => ({
  token: typeof localStorage !== "undefined" ? localStorage.getItem(TOKEN_STORAGE_KEY) ?? "" : "",
  user: readStoredUser(),
  status: typeof localStorage !== "undefined" && localStorage.getItem(TOKEN_STORAGE_KEY) ? "idle" : "anonymous",
  error: null,
  lastPortal: null,

  async hydrate() {
    const nativeRestored = await restoreNativeSession();
    if (nativeRestored) {
      try {
        const user = JSON.parse(nativeRestored.user) as UserProfile;
        persist(nativeRestored.token, user);
        set({ token: nativeRestored.token, user, status: "authenticated" });
      } catch { /* ignore invalid native session */ }
    }
    if (!get().token) { set({ status: "anonymous" }); return; }
    const previousRole = get().user?.role ?? get().lastPortal;
    set({ status: "loading", error: null });
    try { await get().refreshUser(); } catch { persist("", null); set({ token: "", user: null, status: "anonymous", lastPortal: previousRole }); }
  },

  async login(email, password, role) {
    const hadSession = Boolean(get().token && get().user);
    set({ status: "loading", error: null });
    try {
      const response = await api.post<TokenResponse>("/api/auth/login", { email, password, role });
      if (response.data.user.role !== role) {
        throw new Error(`Akun ini terdaftar sebagai ${response.data.user.role}, bukan ${role}.`);
      }
      persist(response.data.access_token, response.data.user);
      set({ token: response.data.access_token, user: response.data.user, status: "authenticated" });
      await persistSession(response.data.access_token, JSON.stringify(response.data.user));
      await persistRole(response.data.user.role);
      await persistNavStyle(response.data.user.preferred_nav_style);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Masuk belum berhasil.";
      // Upaya login yang gagal tidak boleh menghapus atau menandai rusak sesi yang masih aktif.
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

  async demoLogin(role) {
    set({ status: "loading", error: null });
    try {
      // Endpoint /api/auth/demo/{role} nonaktif secara default (403). Jembatan
      // demo login memakai kredensial akun terdaftar lewat /api/auth/login.
      const response = await api.post<TokenResponse>("/api/auth/login", {
        email: DEMO_EMAILS[role],
        password: DEMO_PASSWORD,
        role,
      });
      if (response.data.user.role !== role) {
        throw new Error(`Akun ini terdaftar sebagai ${response.data.user.role}, bukan ${role}.`);
      }
      persist(response.data.access_token, response.data.user);
      set({ token: response.data.access_token, user: response.data.user, status: "authenticated" });
      await persistSession(response.data.access_token, JSON.stringify(response.data.user));
      await persistRole(role);
      await persistNavStyle(response.data.user.preferred_nav_style);
    } catch (error) {
      const message = apiError(error);
      set({ status: "error", error: message });
      throw new Error(message);
    }
  },

  logout() {
    const lastPortal = get().user?.role ?? get().lastPortal;
    persist("", null);
    void clearSession();
    set({ token: "", user: null, status: "anonymous", error: null, lastPortal });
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

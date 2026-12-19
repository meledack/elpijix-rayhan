import { create } from "zustand";
import { authApi } from "@/lib/api";
import { extractErrorMessage, getAuthToken, setAuthToken } from "@/lib/client";
import type { UserProfile } from "@/lib/types";

const USER_KEY = "elpg-rayhan-user";

type AuthStatus = "idle" | "loading" | "authenticated" | "guest";

interface AuthState {
  user: UserProfile | null;
  status: AuthStatus;
  error: string | null;
  initialized: boolean;
  initialize: () => Promise<void>;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
  }) => Promise<UserProfile>;
  demoLogin: () => Promise<UserProfile>;
  logout: () => void;
  refresh: () => Promise<void>;
  updateUser: (user: UserProfile) => void;
  clearError: () => void;
}

function readCachedUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

function persistUser(user: UserProfile | null): void {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    /* storage unavailable */
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: readCachedUser(),
  status: getAuthToken() ? "loading" : "guest",
  error: null,
  initialized: false,

  initialize: async () => {
    const token = getAuthToken();
    if (!token) {
      set({ status: "guest", initialized: true, user: null });
      return;
    }
    set({ status: "loading", error: null });
    try {
      const user = await authApi.me();
      persistUser(user);
      set({ user, status: "authenticated", initialized: true });
    } catch {
      setAuthToken(null);
      persistUser(null);
      set({ user: null, status: "guest", initialized: true });
    }
  },

  login: async (email, password) => {
    set({ status: "loading", error: null });
    try {
      const data = await authApi.login(email, password);
      setAuthToken(data.access_token);
      persistUser(data.user);
      set({ user: data.user, status: "authenticated", error: null, initialized: true });
      return data.user;
    } catch (error) {
      const message = extractErrorMessage(error);
      set({ status: "guest", error: message });
      throw new Error(message);
    }
  },

  register: async (payload) => {
    set({ status: "loading", error: null });
    try {
      const data = await authApi.register({
        ...payload,
        currency: "IDR",
      });
      setAuthToken(data.access_token);
      persistUser(data.user);
      set({ user: data.user, status: "authenticated", error: null, initialized: true });
      return data.user;
    } catch (error) {
      const message = extractErrorMessage(error);
      set({ status: "guest", error: message });
      throw new Error(message);
    }
  },

  demoLogin: async () => {
    set({ status: "loading", error: null });
    try {
      const data = await authApi.demoLogin();
      setAuthToken(data.access_token);
      persistUser(data.user);
      set({ user: data.user, status: "authenticated", error: null, initialized: true });
      return data.user;
    } catch (error) {
      const message = extractErrorMessage(error);
      set({ status: "guest", error: message });
      throw new Error(message);
    }
  },

  logout: () => {
    setAuthToken(null);
    persistUser(null);
    set({ user: null, status: "guest", error: null });
  },

  refresh: async () => {
    if (!getAuthToken()) return;
    try {
      const user = await authApi.me();
      persistUser(user);
      set({ user, status: "authenticated" });
    } catch {
      get().logout();
    }
  },

  updateUser: (user) => {
    persistUser(user);
    set({ user });
  },

  clearError: () => set({ error: null }),
}));

if (typeof window !== "undefined") {
  window.addEventListener("elpg:unauthorized", () => {
    useAuthStore.getState().logout();
  });
}

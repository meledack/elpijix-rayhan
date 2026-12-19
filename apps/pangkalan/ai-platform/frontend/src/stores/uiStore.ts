import { create } from "zustand";
import type { NavStyleMode } from "@/lib/types";
import { NATIVE_KEYS, mirrorNativePreference } from "@/lib/nativePreferences";

export type ToastTone = "info" | "success" | "error" | "warning";

export interface Toast {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
  duration: number;
}

interface UiState {
  navStyle: NavStyleMode;
  sidebarOpen: boolean;
  mobileMenuOpen: boolean;
  commandOpen: boolean;
  burstMode: boolean;
  audioEnabled: boolean;
  toasts: Toast[];
  setNavStyle: (style: NavStyleMode) => void;
  setSidebarOpen: (open: boolean) => void;
  setMobileMenuOpen: (open: boolean) => void;
  setCommandOpen: (open: boolean) => void;
  toggleBurst: () => void;
  toggleAudio: () => void;
  pushToast: (toast: Omit<Toast, "id" | "duration"> & { duration?: number }) => string;
  dismissToast: (id: string) => void;
}

const NAV_KEY = "elpg-rayhan-nav-style";
const AUDIO_KEY = "elpg-rayhan-audio";

function readNavStyle(): NavStyleMode {
  try {
    const stored = localStorage.getItem(NAV_KEY);
    if (
      stored === "liquid_glass" ||
      stored === "neon_lens" ||
      stored === "bounce" ||
      stored === "neon_wave" ||
      stored === "spotlight" ||
      stored === "floating_button"
    ) {
      return stored;
    }
  } catch {
    /* noop */
  }
  return "liquid_glass";
}

function readAudio(): boolean {
  try {
    return localStorage.getItem(AUDIO_KEY) !== "off";
  } catch {
    return true;
  }
}

let toastCounter = 0;

export const useUiStore = create<UiState>((set, get) => ({
  navStyle: readNavStyle(),
  sidebarOpen: false,
  mobileMenuOpen: false,
  commandOpen: false,
  burstMode: false,
  audioEnabled: readAudio(),
  toasts: [],

  setNavStyle: (navStyle) => {
    try {
      localStorage.setItem(NAV_KEY, navStyle);
    } catch {
      /* noop */
    }
    void mirrorNativePreference(NATIVE_KEYS.navStyle, navStyle);
    set({ navStyle });
  },
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  toggleBurst: () => set((state) => ({ burstMode: !state.burstMode })),
  toggleAudio: () => {
    const audioEnabled = !get().audioEnabled;
    try {
      localStorage.setItem(AUDIO_KEY, audioEnabled ? "on" : "off");
    } catch {
      /* noop */
    }
    set({ audioEnabled });
  },
  pushToast: (toast) => {
    toastCounter += 1;
    const id = `toast-${Date.now()}-${toastCounter}`;
    const entry: Toast = {
      id,
      tone: toast.tone,
      title: toast.title,
      description: toast.description,
      duration: toast.duration ?? 4200,
    };
    set((state) => ({ toasts: [...state.toasts.slice(-3), entry] }));
    window.setTimeout(() => {
      get().dismissToast(id);
    }, entry.duration);
    return id;
  },
  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}));

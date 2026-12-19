import { create } from "zustand";
import type { NavStyleMode } from "../types";
import { NAV_STORAGE_KEY } from "../lib/api";

interface UiState {
  audioMuted: boolean;
  navStyle: NavStyleMode;
  showcaseVisible: boolean;
  setAudioMuted: (value: boolean) => void;
  setNavStyleLocal: (value: NavStyleMode) => void;
  setShowcaseVisible: (value: boolean) => void;
}
const initialNav = (): NavStyleMode => {
  if (typeof localStorage === "undefined") return "floating_button";
  const value = localStorage.getItem(NAV_STORAGE_KEY);
  return value === "liquid_glass" || value === "neon_lens" || value === "bounce" || value === "neon_wave" || value === "spotlight" || value === "floating_button" ? value : "floating_button";
};

export const useUiStore = create<UiState>((set) => ({
  audioMuted: typeof localStorage !== "undefined" && localStorage.getItem("elpijix_audio_muted") === "1",
  navStyle: initialNav(),
  showcaseVisible: typeof localStorage !== "undefined" && localStorage.getItem("elpijix_showcase_visible") === "1",
  setAudioMuted(value) { if (typeof localStorage !== "undefined") localStorage.setItem("elpijix_audio_muted", value ? "1" : "0"); set({ audioMuted: value }); },
  setNavStyleLocal(value) { if (typeof localStorage !== "undefined") localStorage.setItem(NAV_STORAGE_KEY, value); set({ navStyle: value }); },
  setShowcaseVisible(value) { if (typeof localStorage !== "undefined") localStorage.setItem("elpijix_showcase_visible", value ? "1" : "0"); set({ showcaseVisible: value }); },
}));

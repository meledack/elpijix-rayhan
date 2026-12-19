import { Preferences } from "@capacitor/preferences";
import { isNativePlatform } from "./native";

/**
 * Mirror the three pieces of configuration that matter across app restarts
 * (JWT, API base URL, nav style) into native SharedPreferences. On web this
 * module is a no-op and localStorage remains the single source of truth.
 */
export const NATIVE_KEYS = {
  token: "elpg-rayhan-auth-token",
  baseUrl: "elpg-rayhan-api-base",
  navStyle: "elpg-rayhan-nav-style",
} as const;

type NativeKey = (typeof NATIVE_KEYS)[keyof typeof NATIVE_KEYS];

export async function mirrorNativePreference(
  key: NativeKey,
  value: string | null,
): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    if (value === null) {
      await Preferences.remove({ key });
    } else {
      await Preferences.set({ key, value });
    }
  } catch {
    /* native preference bridge unavailable */
  }
}

/**
 * Restore native preferences into localStorage so synchronous stores pick them
 * up, and backfill native storage from localStorage on first native launch.
 */
export async function hydrateNativePreferences(): Promise<{
  baseUrl: string | null;
  navStyle: string | null;
}> {
  if (!isNativePlatform()) return { baseUrl: null, navStyle: null };
  try {
    const entries = await Promise.all([
      Preferences.get({ key: NATIVE_KEYS.baseUrl }),
      Preferences.get({ key: NATIVE_KEYS.navStyle }),
      Preferences.get({ key: NATIVE_KEYS.token }),
    ]);

    const localValue = (key: string): string | null => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    };

    const restore = (nativeValue: string | null, key: string): string | null => {
      if (nativeValue) {
        try {
          localStorage.setItem(key, nativeValue);
        } catch {
          /* noop */
        }
        return nativeValue;
      }
      const fallback = localValue(key);
      if (fallback) void mirrorNativePreference(key as NativeKey, fallback);
      return fallback;
    };

    const baseUrl = restore(entries[0].value, NATIVE_KEYS.baseUrl);
    const navStyle = restore(entries[1].value, NATIVE_KEYS.navStyle);
    restore(entries[2].value, NATIVE_KEYS.token);
    return { baseUrl, navStyle };
  } catch {
    return { baseUrl: null, navStyle: null };
  }
}

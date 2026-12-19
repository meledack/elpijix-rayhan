import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { Preferences } from "@capacitor/preferences";
import { StatusBar, Style } from "@capacitor/status-bar";
import { Capacitor } from "@capacitor/core";
import { getServerUrl, SERVER_STORAGE_KEY, setServerUrl } from "./api";

function isNative(): boolean { try { return Capacitor.isNativePlatform(); } catch { return false; } }

async function safe(operation: () => Promise<unknown>): Promise<void> { try { await operation(); } catch { /* web/no hardware */ } }

export async function hapticPress(): Promise<void> { if (isNative()) await safe(() => Haptics.impact({ style: ImpactStyle.Light })); }
export async function hapticSuccess(): Promise<void> { if (isNative()) await safe(() => Haptics.notification({ type: NotificationType.Success })); }
export async function hapticWarning(): Promise<void> { if (isNative()) await safe(() => Haptics.notification({ type: NotificationType.Warning })); }
export async function hapticCylinder(): Promise<void> { if (isNative()) await safe(() => Haptics.impact({ style: ImpactStyle.Medium })); }
export async function hapticTap(): Promise<void> { await hapticPress(); }

export async function nativeSetPreference(key: string, value: string): Promise<void> {
  if (!isNative()) return;
  await safe(() => Preferences.set({ key, value }));
}
export async function nativeGetPreference(key: string): Promise<string | null> {
  if (!isNative()) return null;
  try { return (await Preferences.get({ key })).value; } catch { return null; }
}
export async function nativeRemovePreference(key: string): Promise<void> { if (isNative()) await safe(() => Preferences.remove({ key })); }

export async function persistSession(token: string, serializedUser: string): Promise<void> {
  await nativeSetPreference("elpijix_token", token);
  await nativeSetPreference("elpijix_user", serializedUser);
}
export async function clearSession(): Promise<void> { await nativeRemovePreference("elpijix_token"); await nativeRemovePreference("elpijix_user"); }
export async function persistRole(role: string): Promise<void> { await nativeSetPreference("elpijix_role", role); }
export async function persistNavStyle(style: string): Promise<void> { await nativeSetPreference("elpijix_nav_style", style); }

export async function restoreNativeSession(): Promise<{ token: string; user: string } | null> {
  if (!isNative() || typeof localStorage === "undefined" || localStorage.getItem("elpijix_token")) return null;
  const token = await nativeGetPreference("elpijix_token");
  const user = await nativeGetPreference("elpijix_user");
  if (!token || !user) return null;
  return { token, user };
}

export async function restoreNativeServer(): Promise<void> {
  if (typeof localStorage === "undefined" || localStorage.getItem(SERVER_STORAGE_KEY)) return;
  const server = await nativeGetPreference(SERVER_STORAGE_KEY);
  if (server) setServerUrl(server);
}

export async function initNativeBridge(): Promise<void> {
  if (!isNative()) return;
  await safe(() => StatusBar.setStyle({ style: Style.Light }));
  await safe(() => StatusBar.setBackgroundColor({ color: "#F8FAFC" }));
  await restoreNativeServer();
  await nativeSetPreference(SERVER_STORAGE_KEY, getServerUrl());
}

export async function saveServerUrlNative(value: string): Promise<void> { await nativeSetPreference(SERVER_STORAGE_KEY, value); }

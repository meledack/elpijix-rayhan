import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { StatusBar, Style } from "@capacitor/status-bar";
import { App as CapacitorApp } from "@capacitor/app";

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function nativePlatform(): string {
  try {
    return Capacitor.getPlatform();
  } catch {
    return "web";
  }
}

export async function hapticTap(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    /* haptics unavailable */
  }
}

export async function hapticPress(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Medium });
  } catch {
    /* haptics unavailable */
  }
}

export async function hapticSuccess(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await Haptics.notification({ type: NotificationType.Success });
  } catch {
    try {
      await Haptics.impact({ style: ImpactStyle.Medium });
    } catch {
      /* noop */
    }
  }
}

export async function hapticWarning(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await Haptics.notification({ type: NotificationType.Warning });
  } catch {
    try {
      await Haptics.impact({ style: ImpactStyle.Heavy });
    } catch {
      /* noop */
    }
  }
}

export async function initializeNativeShell(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: "#050811" });
    await StatusBar.setOverlaysWebView({ overlay: false });
  } catch {
    /* status bar plugin unavailable */
  }
}

export function registerBackButton(handler: () => boolean): () => void {
  if (!isNativePlatform()) return () => undefined;
  let removed = false;
  let listener: { remove: () => void } | null = null;
  void CapacitorApp.addListener("backButton", () => {
    if (!handler()) {
      void CapacitorApp.exitApp();
    }
  }).then((handle) => {
    listener = handle;
    if (removed) handle.remove();
  });
  return () => {
    removed = true;
    listener?.remove();
  };
}

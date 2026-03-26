/**
 * Cross-platform utilities for handling Tauri-specific features
 * These utilities ensure the app works on both desktop and phone/browser
 */

/**
 * Check if running in Tauri desktop app
 */
export function isTauriApp(): boolean {
  if (typeof window === "undefined") return false;
  return "__TAURI_INTERNALS__" in window;
}

/**
 * Safe notification sender (desktop only)
 */
export async function sendNotification(title: string, body: string): Promise<void> {
  if (!isTauriApp()) return;

  try {
    const { sendNotification: send, isPermissionGranted, requestPermission } = 
      await import("@tauri-apps/plugin-notification");
    
    const permitted = await isPermissionGranted();
    if (permitted) {
      send({ title, body });
    } else {
      const permission = await requestPermission();
      if (permission === "granted") {
        send({ title, body });
      }
    }
  } catch (error) {
    console.error("Notification error:", error);
  }
}

/**
 * Safe file dialog opener (desktop only)
 */
export async function openFileDialog(options: {
  multiple?: boolean;
  directory?: boolean;
  filters?: Array<{ name: string; extensions: string[] }>;
}): Promise<string | string[] | null> {
  if (!isTauriApp()) {
    console.log("File dialog not available on phone");
    return null;
  }

  try {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const selected = await open(options);
    return selected;
  } catch (error) {
    console.error("File dialog error:", error);
    return null;
  }
}

/**
 * Safe Tauri invoke wrapper
 */
export async function safeTauriInvoke<T>(
  command: string,
  args?: Record<string, unknown>
): Promise<T | null> {
  if (!isTauriApp()) {
    console.log(`Command "${command}" not available on phone`);
    return null;
  }

  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<T>(command, args);
  } catch (error) {
    console.error(`Tauri invoke error for "${command}":`, error);
    throw error;
  }
}

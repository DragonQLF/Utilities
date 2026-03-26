/**
 * Helper functions for Tauri APIs that gracefully handle browser/phone environments
 */

import { isTauriApp } from "./api";

/**
 * Send a notification (desktop only)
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
 * Open file dialog (desktop only)
 */
export async function openFileDialog(options: {
  multiple?: boolean;
  directory?: boolean;
  filters?: Array<{ name: string; extensions: string[] }>;
}): Promise<string | string[] | null> {
  if (!isTauriApp()) {
    console.log("File dialog not available on phone - use FileSelector component");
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

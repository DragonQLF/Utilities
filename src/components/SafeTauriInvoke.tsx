"use client";

import { useEffect, useState } from "react";

/**
 * Hook that safely invokes Tauri commands with automatic fallback for browser/phone
 */
export function useSafeTauriInvoke<T>(
  command: string,
  args?: Record<string, unknown>,
  options?: {
    enabled?: boolean;
    refetchInterval?: number;
  }
) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

  useEffect(() => {
    if (!isTauri || options?.enabled === false) {
      setLoading(false);
      return;
    }

    let interval: NodeJS.Timeout | null = null;

    async function fetchData() {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const result = await invoke<T>(command, args);
        setData(result);
        setError(null);
      } catch (err) {
        setError(err as string);
      } finally {
        setLoading(false);
      }
    }

    fetchData();

    if (options?.refetchInterval) {
      interval = setInterval(fetchData, options.refetchInterval);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [command, isTauri, options?.enabled, options?.refetchInterval]);

  return { data, loading, error, isTauri };
}

/**
 * Safe notification sender that only works on desktop
 */
export async function safeSendNotification(title: string, body: string): Promise<void> {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) {
    return;
  }

  try {
    const { sendNotification, isPermissionGranted, requestPermission } = 
      await import("@tauri-apps/plugin-notification");
    
    const permitted = await isPermissionGranted();
    if (permitted) {
      sendNotification({ title, body });
    } else {
      const permission = await requestPermission();
      if (permission === "granted") {
        sendNotification({ title, body });
      }
    }
  } catch (error) {
    console.error("Notification error:", error);
  }
}

/**
 * Safe file dialog that only works on desktop
 */
export async function safeOpenDialog(options: {
  multiple?: boolean;
  directory?: boolean;
  filters?: Array<{ name: string; extensions: string[] }>;
}): Promise<string | string[] | null> {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) {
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

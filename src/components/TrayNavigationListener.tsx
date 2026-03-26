"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Component that listens for navigation events from the system tray
 * and navigates to the requested page using Next.js router
 */
export function TrayNavigationListener() {
  const router = useRouter();

  useEffect(() => {
    // Only set up listener in Tauri app
    if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) {
      return;
    }

    let unlisten: (() => void) | undefined;

    // Listen for navigation events from Tauri backend
    const setupListener = async () => {
      const { listen } = await import("@tauri-apps/api/event");
      unlisten = await listen<string>("navigate", (event) => {
        const path = event.payload;

        // Navigate to the requested path
        router.push(path);
      });
    };

    setupListener();

    // Cleanup listener on unmount
    return () => {
      if (unlisten) {
        unlisten();
      }
    };
  }, [router]);

  // This component doesn't render anything
  return null;
}

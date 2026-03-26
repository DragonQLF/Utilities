"use client";

import React, { ReactNode } from "react";

interface DesktopOnlyProps {
  children: ReactNode;
  fallback?: ReactNode;
  showMessage?: boolean;
}

/**
 * Wrapper component that only renders children on desktop (Tauri app).
 * On phone/browser, shows a fallback message or custom fallback component.
 */
export function DesktopOnly({ 
  children, 
  fallback,
  showMessage = true 
}: DesktopOnlyProps) {
  // Check if running in Tauri
  const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

  if (!isTauri) {
    if (fallback) {
      return <>{fallback}</>;
    }
    
    if (showMessage) {
      return (
        <div className="rounded-xl border-0 bg-white p-6 dark:bg-gray-800">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            This feature is only available on desktop.
          </p>
        </div>
      );
    }
    
    return null;
  }

  return <>{children}</>;
}

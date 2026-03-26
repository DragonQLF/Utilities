import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export interface SystemVitals {
  cpu: {
    usage: number;
    cores: number;
    speed: number;
    perCoreUsage: number[];
  };
  memory: {
    used: number;
    total: number;
    percentage: number;
  };
  disk: {
    used: number;
    total: number;
    percentage: number;
    readBytesPerSec: number;
    writeBytesPerSec: number;
  };
  network: {
    download: number;
    upload: number;
    downloadSpeed: number;
    uploadSpeed: number;
  };
}

export function useSystemVitals(refreshInterval = 2000) {
  const [vitals, setVitals] = useState<SystemVitals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;

    async function fetchVitals() {
      try {
        const vitals = await invoke<SystemVitals>("get_system_vitals");
        setVitals(vitals);
        setError(null);
      } catch (err) {
        setError(err as string);
      } finally {
        setLoading(false);
      }
    }

    // Initial fetch
    fetchVitals();

    // Function to start polling
    const startPolling = () => {
      if (interval) clearInterval(interval);
      interval = setInterval(fetchVitals, refreshInterval);
    };

    // Function to stop polling
    const stopPolling = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    // Start polling initially
    startPolling();

    // Handle visibility change (app minimized/hidden)
    const handleVisibilityChange = () => {
      if (document.hidden) {
        // App is minimized or hidden - stop polling
        stopPolling();
      } else {
        // App is visible again - resume polling
        fetchVitals(); // Fetch immediately
        startPolling();
      }
    };

    // Listen for visibility changes
    document.addEventListener("visibilitychange", handleVisibilityChange);

    // Cleanup
    return () => {
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshInterval]);

  return { vitals, loading, error };
}

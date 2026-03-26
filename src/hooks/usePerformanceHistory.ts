import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export interface PerformanceHistory {
  timestamps: number[];
  cpu: number[];
  memory: number[];
  gpuUsage: Record<string, number[]>;
  gpuTemps: Record<string, number[]>;
}

export function usePerformanceHistory(refreshInterval = 1000) {
  const [history, setHistory] = useState<PerformanceHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchHistory() {
      try {
        const history = await invoke<PerformanceHistory>("get_performance_history");
        setHistory(history);
        setError(null);
      } catch (err) {
        setError(err as string);
      } finally {
        setLoading(false);
      }
    }

    // Initial fetch
    fetchHistory();

    // Set up interval for auto-refresh
    const interval = setInterval(fetchHistory, refreshInterval);

    return () => clearInterval(interval);
  }, [refreshInterval]);

  return { history, loading, error };
}

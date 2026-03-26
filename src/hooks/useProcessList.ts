import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export interface ProcessInfo {
  pid: number;
  name: string;
  cpu: number;
  memory: number;
  status: string;
  user?: string;
  virtual_memory?: number;
  disk_read?: number;
  disk_write?: number;
  run_time?: string;
  priority?: string;
  command?: string;
}

export function useProcessList(refreshInterval = 2000) {
  const [processes, setProcesses] = useState<ProcessInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchProcesses() {
      try {
        const processes = await invoke<ProcessInfo[]>("get_process_list");
        setProcesses(processes);
        setError(null);
      } catch (err) {
        setError(err as string);
      } finally {
        setLoading(false);
      }
    }

    // Initial fetch
    fetchProcesses();

    // Set up interval for auto-refresh
    const interval = setInterval(fetchProcesses, refreshInterval);

    return () => clearInterval(interval);
  }, [refreshInterval]);

  const killProcess = async (pid: number) => {
    try {
      await invoke("kill_process", { pid });
      // Refresh process list after killing
      const data = await invoke<ProcessInfo[]>("get_process_list");
      setProcesses(data);
    } catch (err) {
      throw new Error(err as string);
    }
  };

  return { processes, loading, error, killProcess };
}

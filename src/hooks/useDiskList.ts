import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export interface DiskInfo {
  name: string;
  mountPoint: string;
  totalGb: number;
  usedGb: number;
  freeGb: number;
  percentage: number;
  diskType: string;
  fileSystem: string;
}

export function useDiskList(refreshInterval = 5000) {
  const [disks, setDisks] = useState<DiskInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchDisks() {
      try {
        const disks = await invoke<DiskInfo[]>("get_disk_list");
        setDisks(disks);
        setError(null);
      } catch (err) {
        setError(err as string);
      } finally {
        setLoading(false);
      }
    }

    // Initial fetch
    fetchDisks();

    // Set up interval for auto-refresh
    const interval = setInterval(fetchDisks, refreshInterval);

    return () => clearInterval(interval);
  }, [refreshInterval]);

  return { disks, loading, error };
}

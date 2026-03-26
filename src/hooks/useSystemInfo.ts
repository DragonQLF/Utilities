import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export interface SystemInfo {
  hostname: string;
  cpu: {
    model: string;
    speed: string;
    cores: number;
    vendor: string;
  };
  memory: {
    total: string;
    totalBytes: number;
    speed?: string | null;
    slots?: string | null;
  };
  gpu: {
    name: string;
    vendor: string;
    memory: string | null;
  } | null;
  wallpaper?: string | null;
}

export function useSystemInfo() {
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchSystemInfo() {
      try {
        console.log('Fetching system info...');
        const info = await invoke<SystemInfo>("get_system_info");
        console.log('System info received:', info);
        
        // Set system info without wallpaper first for faster initial load
        setSystemInfo({
          ...info,
          wallpaper: null
        });
        setError(null);
        setLoading(false);
        
        // Lazy load wallpaper after initial render
        if (info.wallpaper) {
          // Small delay to ensure page is rendered first
          setTimeout(() => {
            setSystemInfo(info);
            console.log('Wallpaper loaded');
          }, 100);
        }
      } catch (err) {
        console.error('Error fetching system info:', err);
        setError(err as string);
        setLoading(false);
      }
    }

    fetchSystemInfo();
  }, []);

  return { systemInfo, loading, error };
}

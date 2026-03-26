"use client";
import React, { useEffect, useState } from "react";

interface SystemInfo {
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
    speed: string | null;
    slots: string | null;
  };
  gpu: {
    name: string;
    vendor: string;
    memory: string | null;
  } | null;
}


interface MotherboardInfo {
  manufacturer: string | null;
  model: string | null;
  chipset: string | null;
  bios: string | null;
}

interface NetworkAdapter {
  name: string;
  adapter_type: string;
  mac_address: string | null;
  received: number;
  transmitted: number;
}

export default function DetailedSystemInfo() {
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [osVersion, setOsVersion] = useState<string>("Loading...");
  const [kernelVersion, setKernelVersion] = useState<string>("Loading...");
  const [uptime, setUptime] = useState<number>(0);
  const [cpuTemp, setCpuTemp] = useState<number | null>(null);
  const [motherboard, setMotherboard] = useState<MotherboardInfo | null>(null);
  const [networkAdapters, setNetworkAdapters] = useState<NetworkAdapter[]>([]);

  // Desktop-only component - don't render on phone
  if (typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window)) {
    return (
      <div className="col-span-12 rounded-xl border-0 bg-white p-6 dark:bg-gray-800">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Detailed system information is only available on desktop.
        </p>
      </div>
    );
  }

  useEffect(() => {
    async function fetchData() {
      const { invoke } = await import("@tauri-apps/api/core");
      try {
        const info = await invoke<SystemInfo>("get_system_info");
        setSystemInfo(info);

        // Get OS version
        try {
          const os = await invoke<string>("get_os_version");
          setOsVersion(os);
        } catch {
          setOsVersion("Unknown");
        }

        // Get kernel version
        try {
          const kernel = await invoke<string>("get_kernel_version");
          setKernelVersion(kernel);
        } catch {
          setKernelVersion("Unknown");
        }

        // Get uptime
        try {
          const uptimeSeconds = await invoke<number>("get_system_uptime");
          setUptime(uptimeSeconds);
        } catch {
          setUptime(0);
        }

        // Get CPU temperature
        try {
          const temp = await invoke<number>("get_cpu_temperature");
          setCpuTemp(temp);
        } catch {
          setCpuTemp(null);
        }


        // Get motherboard info
        try {
          const mb = await invoke<MotherboardInfo>("get_motherboard_info");
          setMotherboard(mb);
        } catch (error) {
          console.error("Failed to fetch motherboard info:", error);
        }

        // Get network adapters
        try {
          const adapters = await invoke<NetworkAdapter[]>("get_network_adapters");
          // Filter out loopback adapters and sort by type (Ethernet/WiFi first)
          const filtered = adapters.filter(a => a.adapter_type !== "Loopback");
          setNetworkAdapters(filtered);
        } catch (error) {
          console.error("Failed to fetch network adapters:", error);
        }
      } catch (err) {
        console.error("Failed to fetch system info:", err);
      }
    }

    fetchData();
    const interval = setInterval(() => {
      // Update uptime every 10 seconds
      setUptime((prev) => prev + 10);

    }, 10000);

    return () => clearInterval(interval);
  }, []);

  const formatUptime = (seconds: number) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (days > 0) {
      return `${days}d ${hours}h ${minutes}m`;
    } else if (hours > 0) {
      return `${hours}h ${minutes}m`;
    } else {
      return `${minutes}m`;
    }
  };

  if (!systemInfo) {
    return (
      <div className="col-span-12 p-6">
        <div className="mb-6">
          <div className="h-8 w-64 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
          <div className="mt-2 h-4 w-96 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
            <div key={i} className="rounded-lg bg-transparent p-4 border-0">
              <div className="mb-2 flex items-center gap-2">
                <div className="h-5 w-5 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
                <div className="h-3 w-24 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
              </div>
              <div className="h-6 w-32 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="col-span-12 p-6">
      <div className="mb-6">
        <h3 className="text-2xl font-bold text-gray-800 dark:text-white/90">
          Detailed System Information
        </h3>
        <span className="text-sm text-gray-500 dark:text-gray-400">
          Complete hardware specifications and system details (CPU-Z style)
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* Computer Name */}
        <div className="rounded-lg bg-transparent p-4 border-0">
          <div className="mb-2 flex items-center gap-2">
            <svg className="h-5 w-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Computer Name
            </span>
          </div>
          <p className="break-words text-lg font-semibold text-gray-900 dark:text-white">
            {systemInfo.hostname}
          </p>
        </div>

        {/* Processor */}
        <div className="rounded-lg bg-transparent p-4 border-0">
          <div className="mb-2 flex items-center gap-2">
            <svg className="h-5 w-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
            </svg>
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Processor
            </span>
          </div>
          <p className="mb-1 break-words text-sm font-semibold text-gray-900 dark:text-white">
            {systemInfo.cpu.model}
          </p>
          <div className="mt-2 space-y-1 text-xs text-gray-600 dark:text-gray-400">
            <p>Vendor: {systemInfo.cpu.vendor}</p>
            <p>Cores: {systemInfo.cpu.cores} (Logical)</p>
            <p>Base Speed: {systemInfo.cpu.speed}</p>
            {cpuTemp !== null && <p>Temperature: {cpuTemp.toFixed(1)}°C</p>}
          </div>
        </div>

        {/* Memory */}
        <div className="rounded-lg bg-transparent p-4 border-0">
          <div className="mb-2 flex items-center gap-2">
            <svg className="h-5 w-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Installed RAM
            </span>
          </div>
          <p className="text-lg font-semibold text-gray-900 dark:text-white">
            {systemInfo.memory.total}
          </p>
          <div className="mt-2 space-y-1 text-xs text-gray-600 dark:text-gray-400">
            <p>Speed: {systemInfo.memory.speed || "Unknown"}</p>
            <p>Slots: {systemInfo.memory.slots || "Unknown"}</p>
            <p>Form Factor: DIMM</p>
          </div>
        </div>

        {/* Operating System */}
        <div className="rounded-lg bg-transparent p-4 border-0">
          <div className="mb-2 flex items-center gap-2">
            <svg className="h-5 w-5 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Operating System
            </span>
          </div>
          <p className="mb-1 text-sm font-semibold text-gray-900 dark:text-white">
            {osVersion}
          </p>
          <div className="mt-2 space-y-1 text-xs text-gray-600 dark:text-gray-400">
            <p>Build: {kernelVersion}</p>
            <p>Architecture: x64</p>
          </div>
        </div>

        {/* System Uptime */}
        <div className="rounded-lg bg-transparent p-4 border-0">
          <div className="mb-2 flex items-center gap-2">
            <svg className="h-5 w-5 text-cyan-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              System Uptime
            </span>
          </div>
          <p className="text-lg font-semibold text-gray-900 dark:text-white">
            {formatUptime(uptime)}
          </p>
        </div>

        {/* Graphics */}
        {systemInfo.gpu && (
          <div className="rounded-lg bg-transparent p-4 border-0">
            <div className="mb-2 flex items-center gap-2">
              <svg className="h-5 w-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Graphics
              </span>
            </div>
            <p className="mb-1 break-words text-sm font-semibold text-gray-900 dark:text-white">
              {systemInfo.gpu.name}
            </p>
            <div className="mt-2 space-y-1 text-xs text-gray-600 dark:text-gray-400">
              <p>Vendor: {systemInfo.gpu.vendor}</p>
              <p>Memory: {systemInfo.gpu.memory || "Unknown"}</p>
            </div>
          </div>
        )}

        {/* Display Information */}
        <div className="rounded-lg bg-transparent p-4 border-0">
          <div className="mb-2 flex items-center gap-2">
            <svg className="h-5 w-5 text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Primary Display
            </span>
          </div>
          <p className="mb-1 text-sm font-semibold text-gray-900 dark:text-white">
            {typeof window !== 'undefined' ? `${window.screen.width} × ${window.screen.height}` : 'N/A'}
          </p>
          <div className="mt-2 space-y-1 text-xs text-gray-600 dark:text-gray-400">
            <p>Color Depth: {typeof window !== 'undefined' ? `${window.screen.colorDepth}-bit` : 'N/A'}</p>
            <p>Pixel Ratio: {typeof window !== 'undefined' ? `${window.devicePixelRatio}x` : 'N/A'}</p>
            <p>Available: {typeof window !== 'undefined' ? `${window.screen.availWidth} × ${window.screen.availHeight}` : 'N/A'}</p>
          </div>
        </div>

        {/* Motherboard */}
        <div className="rounded-lg bg-transparent p-4 border-0">
          <div className="mb-2 flex items-center gap-2">
            <svg className="h-5 w-5 text-yellow-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
            </svg>
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Motherboard
            </span>
          </div>
          <p className="mb-1 text-sm font-semibold text-gray-900 dark:text-white">
            {motherboard?.manufacturer || "Unknown"}
          </p>
          <div className="mt-2 space-y-1 text-xs text-gray-600 dark:text-gray-400">
            <p>Model: {motherboard?.model || "Unknown"}</p>
            <p>Chipset: {motherboard?.chipset || "N/A"}</p>
            <p>BIOS: {motherboard?.bios || "Unknown"}</p>
          </div>
        </div>

        {/* Network Adapter - Primary */}
        {networkAdapters.length > 0 ? (
          <div className="rounded-lg bg-transparent p-4 border-0">
            <div className="mb-2 flex items-center gap-2">
              <svg className="h-5 w-5 text-pink-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
              </svg>
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Network Adapter
              </span>
            </div>
            <p className="mb-1 text-sm font-semibold text-gray-900 dark:text-white">
              {networkAdapters[0].name}
            </p>
            <div className="mt-2 space-y-1 text-xs text-gray-600 dark:text-gray-400">
              <p>Type: {networkAdapters[0].adapter_type}</p>
              <p>MAC: {networkAdapters[0].mac_address || "Unknown"}</p>
              <p>RX: {(networkAdapters[0].received / (1024 * 1024 * 1024)).toFixed(2)} GB</p>
              <p>TX: {(networkAdapters[0].transmitted / (1024 * 1024 * 1024)).toFixed(2)} GB</p>
            </div>
          </div>
        ) : (
          <div className="rounded-lg bg-transparent p-4 border-0">
            <div className="mb-2 flex items-center gap-2">
              <svg className="h-5 w-5 text-pink-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
              </svg>
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Network Adapter
              </span>
            </div>
            <p className="mb-1 text-sm font-semibold text-gray-900 dark:text-white">
              No adapter found
            </p>
          </div>
        )}
      </div>

    </div>
  );
}

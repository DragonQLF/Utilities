"use client";
import React, { useEffect, useState } from "react";

interface NameValue {
  name: string;
  value: number;
}

interface GpuInfo {
  name: string;
  vendor: string;
  memory: string | null;
}

export default function GpuMonitoring() {
  // Desktop-only component
  if (typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window)) {
    return null;
  }
  const [gpuTemps, setGpuTemps] = useState<NameValue[]>([]);
  const [gpuUsages, setGpuUsages] = useState<NameValue[]>([]);
  const [gpus, setGpus] = useState<GpuInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      const { invoke } = await import("@tauri-apps/api/core");
      try {
        // Fetch GPU temperatures
        try {
          const temps = await invoke<NameValue[]>("get_gpu_temperature");
          setGpuTemps(temps);
        } catch (err) {
          console.log("GPU temperature not available:", err);
        }

        // Fetch per-GPU usage
        try {
          const usages = await invoke<NameValue[]>("get_all_gpu_usage");
          setGpuUsages(usages);
        } catch (err) {
          console.log("GPU usage not available:", err);
        }

        // Fetch GPU info
        try {
          const gpuInfo = await invoke<GpuInfo[]>("get_gpu_info");
          setGpus(gpuInfo);
        } catch (err) {
          console.log("GPU info not available:", err);
        }
      } finally {
        setLoading(false);
      }
    }

    fetchData();
    const interval = setInterval(fetchData, 2000); // Update every 2 seconds

    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="col-span-12">
        <h3 className="mb-4 text-lg font-semibold text-gray-800 dark:text-white/90">
          GPU Monitoring
        </h3>
        <p className="text-sm text-gray-500 dark:text-gray-400">Loading...</p>
      </div>
    );
  }

  // If no GPU data available
  if (gpus.length === 0 && gpuTemps.length === 0 && gpuUsages.length === 0) {
    return null;
  }

  return (
    <div className="col-span-12">
      <div className="mb-6">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          GPU Monitoring
        </h3>
        <span className="text-sm text-gray-500 dark:text-gray-400">
          Real-time GPU usage and temperatures
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {/* Per-GPU Usage */}
        {gpuUsages.map((gpu, index) => (
          <div key={`usage-${index}`} className="flex flex-col rounded-2xl border-0 bg-transparent p-5 md:p-6">
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-100 dark:bg-purple-900/20">
                <svg
                  className="h-6 w-6 text-purple-600 dark:text-purple-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                  />
                </svg>
              </div>
            </div>
            <div className="mt-5 flex flex-1 flex-col">
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {gpu.name.length > 25 ? `GPU ${index + 1} Usage` : `${gpu.name} Usage`}
              </span>
              <div className="mb-3 mt-2 flex items-baseline justify-between">
                <h4 className="text-title-lg font-bold text-gray-800 dark:text-white/90">
                  {gpu.value}%
                </h4>
              </div>
              <div className="mt-auto h-2 w-full rounded-full bg-gray-200 dark:bg-gray-700">
                <div
                  className="h-2 rounded-full bg-purple-600 transition-all duration-300"
                  style={{ width: `${gpu.value}%` }}
                />
              </div>
            </div>
          </div>
        ))}

        {/* GPU Temperatures */}
        {gpuTemps.map((gpu, index) => (
          <div
            key={index}
            className="flex flex-col rounded-2xl border-0 bg-transparent p-5 md:p-6"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-100 dark:bg-orange-900/20">
                <svg
                  className="h-6 w-6 text-orange-600 dark:text-orange-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z"
                  />
                </svg>
              </div>
            </div>
            <div className="mt-5 flex flex-1 flex-col">
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {gpu.name.length > 25 ? `GPU ${index + 1} Temp` : `${gpu.name} Temp`}
              </span>
              <div className="mb-3 mt-2 flex items-baseline justify-between">
                <h4 className="text-title-lg font-bold text-gray-800 dark:text-white/90">
                  {gpu.value}°C
                </h4>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {gpu.value > 85
                    ? "High"
                    : gpu.value > 70
                    ? "Normal"
                    : "Cool"}
                </span>
              </div>
              <div className="mt-auto h-2 w-full rounded-full bg-gray-200 dark:bg-gray-700">
                <div
                  className={`h-2 rounded-full transition-all duration-300 ${
                    gpu.value > 85
                      ? "bg-red-600"
                      : gpu.value > 70
                      ? "bg-orange-500"
                      : "bg-green-500"
                  }`}
                  style={{
                    width: `${Math.min((gpu.value / 100) * 100, 100)}%`,
                  }}
                />
              </div>
            </div>
          </div>
        ))}

        {/* GPU Info Cards */}
        {gpus.map((gpu, index) => (
          <div
            key={index}
            className="flex flex-col rounded-2xl border-0 bg-transparent p-5 md:p-6"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 dark:bg-blue-900/20">
                <svg
                  className="h-6 w-6 text-blue-600 dark:text-blue-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                  />
                </svg>
              </div>
            </div>
            <div className="mt-5 flex flex-1 flex-col">
              <span className="text-sm text-gray-500 dark:text-gray-400">
                GPU {index + 1} - {gpu.vendor}
              </span>
              <div className="mb-1 mt-2">
                <h4 className="text-sm font-bold text-gray-800 dark:text-white/90">
                  {gpu.name}
                </h4>
              </div>
              <div className="mt-auto text-xs text-gray-500 dark:text-gray-400">
                {gpu.memory || "Memory unknown"}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

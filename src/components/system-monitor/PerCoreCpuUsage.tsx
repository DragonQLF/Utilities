"use client";
import React, { useEffect, useState } from "react";
import { DesktopOnly } from "@/components/DesktopOnly";

interface CPUCore {
  usage: number;
}

export default function PerCoreCpuUsage() {
  return (
    <DesktopOnly>
      <PerCoreCpuContent />
    </DesktopOnly>
  );
}

function PerCoreCpuContent() {
  const [perCoreUsage, setPerCoreUsage] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const cores = await invoke<CPUCore[]>("get_per_core_usage");
        setPerCoreUsage(cores.map((c: CPUCore) => c.usage));
        setLoading(false);
      } catch {
        setPerCoreUsage([]);
        setLoading(false);
      }
    }

    fetchData();
    const interval = setInterval(async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const cores = await invoke<CPUCore[]>("get_per_core_usage");
        setPerCoreUsage(cores.map((c: CPUCore) => c.usage));
      } catch {}
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="col-span-12 p-6">
        <div className="mb-6">
          <div className="h-8 w-64 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
          <div className="mt-2 h-4 w-48 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
        </div>
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="rounded-lg bg-transparent p-3 border-0">
              <div className="h-4 w-16 animate-pulse rounded bg-gray-200 dark:bg-gray-700 mb-2"></div>
              <div className="h-6 w-12 animate-pulse rounded bg-gray-200 dark:bg-gray-700 mb-2"></div>
              <div className="h-2 w-full animate-pulse rounded-full bg-gray-200 dark:bg-gray-700"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (perCoreUsage.length === 0) {
    return null;
  }

  return (
    <div className="col-span-12 p-6">
      <div className="mb-6">
        <h3 className="text-2xl font-bold text-gray-800 dark:text-white/90">
          Real-Time Per-Core CPU Usage
        </h3>
        <span className="text-sm text-gray-500 dark:text-gray-400">
          Individual CPU core utilization monitoring
        </span>
      </div>
      
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {perCoreUsage.map((usage, idx) => (
          <div key={idx} className="rounded-lg bg-transparent p-3 border-0">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-gray-600 dark:text-gray-400">Core {idx}</span>
              <span className="font-bold text-gray-900 dark:text-white">
                {usage.toFixed(1)}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-gray-200 dark:bg-gray-700">
              <div
                className="h-2 rounded-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all duration-300"
                style={{ width: `${usage}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

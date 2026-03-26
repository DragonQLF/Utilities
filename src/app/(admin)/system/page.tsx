"use client";

import React, { useEffect, useState } from "react";
import { universalInvoke } from "@/lib/api";

interface SystemInfo {
  hostname: string;
  os_name: string;
  os_version: string;
  kernel_version: string;
  uptime_seconds: number;
  cpu_usage: number;
  cpu_count: number;
  total_memory: number;
  used_memory: number;
  memory_usage_percent: number;
}

interface DiskInfo {
  name: string;
  mount_point: string;
  total_bytes: number;
  available_bytes: number;
  used_bytes: number;
  usage_percent: number;
  file_system: string;
  removable: boolean;
}

export default function SystemPage() {
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [disks, setDisks] = useState<DiskInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadSystemInfo();
    const interval = setInterval(loadSystemInfo, 2000); // Refresh every 2 seconds
    return () => clearInterval(interval);
  }, []);

  const loadSystemInfo = async () => {
    try {
      const baseUrl = typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window)
        ? window.location.origin
        : "";

      // Fetch system info and disks in parallel
      const [sysInfo, disksData] = await Promise.all([
        fetch(`${baseUrl}/api/system/info`).then(r => r.json()),
        fetch(`${baseUrl}/api/system/disks`).then(r => r.json()),
      ]);

      setSystemInfo(sysInfo);
      setDisks(disksData.disks || []);
      setLoading(false);
    } catch (err) {
      console.error("Failed to load system info:", err);
      setError(String(err));
      setLoading(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
  };

  const formatUptime = (seconds: number) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${days}d ${hours}h ${minutes}m`;
  };

  if (loading) {
    return (
      <div className="p-6">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          Loading system information...
        </h3>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="rounded-lg bg-red-50 p-4 dark:bg-red-900/20">
          <p className="text-sm text-red-800 dark:text-red-300">Error: {error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1170px]">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          System Monitor
        </h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Real-time desktop system information
        </p>
      </div>

      {/* System Overview Card */}
      <div className="mb-6 rounded-xl border border-stroke bg-white p-6 shadow-default dark:border-strokedark dark:bg-boxdark">
        <h2 className="mb-4 text-xl font-semibold text-black dark:text-white">
          System Overview
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-sm text-gray-600 dark:text-gray-400">Hostname</p>
            <p className="text-lg font-semibold text-black dark:text-white">
              {systemInfo?.hostname}
            </p>
          </div>
          <div>
            <p className="text-sm text-gray-600 dark:text-gray-400">OS</p>
            <p className="text-lg font-semibold text-black dark:text-white">
              {systemInfo?.os_name} {systemInfo?.os_version}
            </p>
          </div>
          <div>
            <p className="text-sm text-gray-600 dark:text-gray-400">Uptime</p>
            <p className="text-lg font-semibold text-black dark:text-white">
              {systemInfo?.uptime_seconds
                ? formatUptime(systemInfo.uptime_seconds)
                : "N/A"}
            </p>
          </div>
          <div>
            <p className="text-sm text-gray-600 dark:text-gray-400">Kernel</p>
            <p className="text-lg font-semibold text-black dark:text-white">
              {systemInfo?.kernel_version}
            </p>
          </div>
        </div>
      </div>

      {/* CPU Usage Card */}
      <div className="mb-6 rounded-xl border border-stroke bg-white p-6 shadow-default dark:border-strokedark dark:bg-boxdark">
        <h2 className="mb-4 text-xl font-semibold text-black dark:text-white">
          CPU Usage
        </h2>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm text-gray-600 dark:text-gray-400">
            {systemInfo?.cpu_count} Cores
          </span>
          <span className="text-2xl font-bold text-primary">
            {systemInfo?.cpu_usage.toFixed(1)}%
          </span>
        </div>
        <div className="h-4 w-full rounded-full bg-gray-200 dark:bg-gray-700">
          <div
            className="h-4 rounded-full bg-primary transition-all duration-300"
            style={{ width: `${systemInfo?.cpu_usage}%` }}
          />
        </div>
      </div>

      {/* Memory Usage Card */}
      <div className="mb-6 rounded-xl border border-stroke bg-white p-6 shadow-default dark:border-strokedark dark:bg-boxdark">
        <h2 className="mb-4 text-xl font-semibold text-black dark:text-white">
          Memory Usage
        </h2>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm text-gray-600 dark:text-gray-400">
            {formatBytes(systemInfo?.used_memory || 0)} /{" "}
            {formatBytes(systemInfo?.total_memory || 0)}
          </span>
          <span className="text-2xl font-bold text-blue-600 dark:text-blue-400">
            {systemInfo?.memory_usage_percent.toFixed(1)}%
          </span>
        </div>
        <div className="h-4 w-full rounded-full bg-gray-200 dark:bg-gray-700">
          <div
            className="h-4 rounded-full bg-blue-600 transition-all duration-300"
            style={{ width: `${systemInfo?.memory_usage_percent}%` }}
          />
        </div>
      </div>

      {/* Disks Card */}
      <div className="rounded-xl border border-stroke bg-white p-6 shadow-default dark:border-strokedark dark:bg-boxdark">
        <h2 className="mb-4 text-xl font-semibold text-black dark:text-white">
          Storage Devices
        </h2>
        <div className="space-y-4">
          {disks.map((disk, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-stroke p-4 dark:border-strokedark"
            >
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-black dark:text-white">
                    {disk.mount_point}
                  </p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    {disk.file_system} {disk.removable && "(Removable)"}
                  </p>
                </div>
                <span className="text-xl font-bold text-green-600 dark:text-green-400">
                  {disk.usage_percent.toFixed(1)}%
                </span>
              </div>
              <div className="mb-1 text-sm text-gray-600 dark:text-gray-400">
                {formatBytes(disk.used_bytes)} / {formatBytes(disk.total_bytes)}
              </div>
              <div className="h-3 w-full rounded-full bg-gray-200 dark:bg-gray-700">
                <div
                  className="h-3 rounded-full bg-green-600 transition-all duration-300 dark:bg-green-500"
                  style={{ width: `${disk.usage_percent}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import React from "react";
import { DesktopOnly } from "@/components/DesktopOnly";
import { SystemVitalsCards } from "@/components/system-monitor/SystemVitalsCards";
import PerformanceChart from "@/components/system-monitor/PerformanceChart";
import ProcessManager from "@/components/system-monitor/ProcessManager";
import SystemInfo from "@/components/system-monitor/SystemInfo";
import DiskList from "@/components/system-monitor/DiskList";
import DiskIoChart from "@/components/system-monitor/DiskIoChart";
import DetailedSystemInfo from "@/components/system-monitor/DetailedSystemInfo";
import PerCoreCpuUsage from "@/components/system-monitor/PerCoreCpuUsage";
import GpuMonitoring from "@/components/system-monitor/GpuMonitoring";
import GpuTemperatureChart from "@/components/system-monitor/GpuTemperatureChart";

export const metadata: Metadata = {
  title: "System Dashboard | Windows Utility Dashboard",
  description:
    "Real-time system monitoring with CPU, memory, disk, and network metrics",
};

export default function Dashboard() {
  return (
    <div className="grid grid-cols-12 gap-4 md:gap-6">
      <DesktopOnly fallback={
        <div className="col-span-12 rounded-xl border-0 bg-white p-8 dark:bg-gray-800 text-center">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
            📱 Mobile View
          </h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">
            System monitoring features are only available on desktop. 
            Use the navigation menu to access other features like:
          </p>
          <div className="grid gap-3 max-w-md mx-auto text-left">
            <a href="/clipboard" className="block p-4 rounded-lg bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors">
              <div className="font-semibold text-blue-900 dark:text-blue-400">📋 Clipboard Manager</div>
              <div className="text-sm text-blue-700 dark:text-blue-500">View and manage clipboard history</div>
            </a>
            <a href="/media/video" className="block p-4 rounded-lg bg-purple-50 dark:bg-purple-900/20 hover:bg-purple-100 dark:hover:bg-purple-900/30 transition-colors">
              <div className="font-semibold text-purple-900 dark:text-purple-400">🎥 Video Converter</div>
              <div className="text-sm text-purple-700 dark:text-purple-500">Convert video and audio files</div>
            </a>
            <a href="/downloader/youtube" className="block p-4 rounded-lg bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors">
              <div className="font-semibold text-red-900 dark:text-red-400">▶️ YouTube Downloader</div>
              <div className="text-sm text-red-700 dark:text-red-500">Download videos from YouTube</div>
            </a>
            <a href="/settings/phone" className="block p-4 rounded-lg bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/30 transition-colors">
              <div className="font-semibold text-green-900 dark:text-green-400">📱 Phone Settings</div>
              <div className="text-sm text-green-700 dark:text-green-500">Manage phone pairing and sync</div>
            </a>
          </div>
        </div>
      }>
        {/* System Information */}
        <div className="col-span-12">
          <SystemInfo />
        </div>

        {/* System Vitals Cards */}
        <div className="col-span-12">
          <SystemVitalsCards />
        </div>

        {/* Performance Chart */}
        <div className="col-span-12">
          <PerformanceChart />
        </div>

        {/* Per-Core CPU Usage */}
        <PerCoreCpuUsage />

        {/* GPU Analysis Section */}
        {/* GPU Monitoring Cards */}
        <GpuMonitoring />

        {/* GPU Temperature Chart */}
        <div className="col-span-12">
          <GpuTemperatureChart />
        </div>

        {/* Process Manager */}
        <div className="col-span-12">
          <ProcessManager />
        </div>

        {/* Disk List - Storage Devices */}
        <div className="col-span-12">
          <DiskList />
        </div>

        {/* Disk I/O Chart */}
        <div className="col-span-12">
          <DiskIoChart />
        </div>

        {/* Detailed System Information */}
        <DetailedSystemInfo />
      </DesktopOnly>
    </div>
  );
}

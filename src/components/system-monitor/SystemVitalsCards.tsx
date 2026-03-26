"use client";
import React, { useState, useEffect } from "react";
import { DesktopOnly } from "@/components/DesktopOnly";
import { useSystemVitals } from "@/hooks/useSystemVitals";

export function SystemVitalsCards() {
  return (
    <DesktopOnly>
      <SystemVitalsCardsContent />
    </DesktopOnly>
  );
}

function SystemVitalsCardsContent() {
  // Detect if running on mobile/touch device
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
             ('ontouchstart' in window) ||
             (navigator.maxTouchPoints > 0);
    };
    setIsMobile(checkMobile());
  }, []);

  // Use slower polling on mobile (10s) vs desktop (2s)
  const { vitals, loading } = useSystemVitals(isMobile ? 10000 : 2000);

  if (loading || !vitals) {
    return (
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="flex flex-col rounded-2xl border-0 bg-transparent p-5 md:p-6">
            <div className="flex items-center justify-between">
              <div className="h-12 w-12 animate-pulse rounded-xl bg-gray-200 dark:bg-gray-700"></div>
            </div>
            <div className="mt-5 flex-1 flex flex-col">
              <div className="h-4 w-20 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
              <div className="flex items-baseline justify-between mt-2 mb-3">
                <div className="h-8 w-16 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
                <div className="h-3 w-12 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
              </div>
              <div className="mt-auto w-full bg-gray-200 rounded-full h-2 dark:bg-gray-700">
                <div className="h-2 w-1/2 animate-pulse rounded-full bg-gray-300 dark:bg-gray-600"></div>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {/* CPU Card */}
      <div className="flex flex-col rounded-2xl border-0 bg-transparent p-5 md:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center justify-center w-12 h-12 bg-blue-100 rounded-xl dark:bg-blue-900/20">
            <svg
              className="w-6 h-6 text-blue-600 dark:text-blue-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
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

        <div className="mt-5 flex-1 flex flex-col">
          <span className="text-sm text-gray-500 dark:text-gray-400">
            CPU Usage
          </span>
          <div className="flex items-baseline justify-between mt-2 mb-3">
            <h4 className="font-bold text-gray-800 text-title-lg dark:text-white/90">
              {vitals.cpu.usage}%
            </h4>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {vitals.cpu.cores} cores
            </span>
          </div>
          <div className="mt-auto w-full bg-gray-200 rounded-full h-2 dark:bg-gray-700">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${vitals.cpu.usage}%` }}
            ></div>
          </div>
        </div>
      </div>

      {/* Memory Card */}
      <div className="flex flex-col rounded-2xl border-0 bg-transparent p-5 md:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center justify-center w-12 h-12 bg-green-100 rounded-xl dark:bg-green-900/20">
            <svg
              className="w-6 h-6 text-green-600 dark:text-green-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2z"
              />
            </svg>
          </div>
        </div>

        <div className="mt-5 flex-1 flex flex-col">
          <span className="text-sm text-gray-500 dark:text-gray-400">
            Memory
          </span>
          <div className="flex items-baseline justify-between mt-2 mb-3">
            <h4 className="font-bold text-gray-800 text-title-lg dark:text-white/90">
              {vitals.memory.percentage}%
            </h4>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {vitals.memory.used.toFixed(1)} / {vitals.memory.total.toFixed(1)}GB
            </span>
          </div>
          <div className="mt-auto w-full bg-gray-200 rounded-full h-2 dark:bg-gray-700">
            <div
              className="bg-green-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${vitals.memory.percentage}%` }}
            ></div>
          </div>
        </div>
      </div>

      {/* Disk Card */}
      <div className="flex flex-col rounded-2xl border-0 bg-transparent p-5 md:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center justify-center w-12 h-12 bg-purple-100 rounded-xl dark:bg-purple-900/20">
            <svg
              className="w-6 h-6 text-purple-600 dark:text-purple-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4"
              />
            </svg>
          </div>
        </div>

        <div className="mt-5 flex-1 flex flex-col">
          <span className="text-sm text-gray-500 dark:text-gray-400">
            Disk
          </span>
          <div className="flex items-baseline justify-between mt-2 mb-3">
            <h4 className="font-bold text-gray-800 text-title-lg dark:text-white/90">
              {vitals.disk.percentage}%
            </h4>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {vitals.disk.used.toFixed(0)} / {vitals.disk.total.toFixed(0)}GB
            </span>
          </div>
          <div className="mt-auto w-full bg-gray-200 rounded-full h-2 dark:bg-gray-700">
            <div
              className="bg-purple-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${vitals.disk.percentage}%` }}
            ></div>
          </div>
        </div>
      </div>

      {/* Network Card */}
      <div className="flex flex-col rounded-2xl border-0 bg-transparent p-5 md:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center justify-center w-12 h-12 bg-orange-100 rounded-xl dark:bg-orange-900/20">
            <svg
              className="w-6 h-6 text-orange-600 dark:text-orange-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 10V3L4 14h7v7l9-11h-7z"
              />
            </svg>
          </div>
        </div>

        <div className="mt-5 flex-1 flex flex-col">
          <span className="text-sm text-gray-500 dark:text-gray-400">
            Network Speed
          </span>
          <div className="mt-2 mb-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-500 dark:text-gray-400">
                ↓ Download
              </span>
              <span className="font-semibold text-sm text-gray-800 dark:text-white/90">
                {(vitals.network.downloadSpeed / (1024 * 1024)).toFixed(2)} MB/s
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-500 dark:text-gray-400">
                ↑ Upload
              </span>
              <span className="font-semibold text-sm text-gray-800 dark:text-white/90">
                {(vitals.network.uploadSpeed / (1024 * 1024)).toFixed(2)} MB/s
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

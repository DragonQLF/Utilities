"use client";
import React from "react";
import { DesktopOnly } from "@/components/DesktopOnly";
import { useSystemInfo } from "@/hooks/useSystemInfo";

export default function SystemInfo() {
  return (
    <DesktopOnly>
      <SystemInfoContent />
    </DesktopOnly>
  );
}

function SystemInfoContent() {
  const { systemInfo, loading } = useSystemInfo();

  if (loading || !systemInfo) {
    return (
      <div className="p-6">
        <div className="mb-3">
          <div className="h-7 w-48 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
        </div>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 auto-rows-fr">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="aspect-video rounded-xl">
              <div className="h-full w-full animate-pulse rounded-xl bg-gray-200 dark:bg-gray-700"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="p-6">
      <div className="mb-3">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          {systemInfo.hostname}
        </h3>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 auto-rows-fr">
        {/* Wallpaper Preview */}
        <div className="aspect-video overflow-hidden rounded-xl border-2 border-black bg-gradient-to-br from-blue-500 to-purple-600 dark:border-white">
          {systemInfo.wallpaper ? (
            <img 
              src={systemInfo.wallpaper} 
              alt="Wallpaper"
              className="w-full h-full object-cover"
              onError={(e) => {
                console.error('Failed to load wallpaper:', systemInfo.wallpaper?.substring(0, 100) + '...');
                // Fallback to placeholder if image fails to load
                e.currentTarget.style.display = 'none';
                e.currentTarget.nextElementSibling?.classList.remove('hidden');
              }}
              onLoad={() => {
                console.log('Wallpaper loaded successfully');
              }}
            />
          ) : null}
          {/* Fallback placeholder - shown when no wallpaper or image fails to load */}
          <div className={`flex h-full items-center justify-center ${systemInfo.wallpaper ? 'hidden' : ''}`}>
            <svg
              className="h-12 w-12 text-white/30"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
          </div>
        </div>

        {/* Processor */}
        <div className="aspect-video rounded-xl border-0 p-4">
          <div className="flex h-full flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-900/20">
                <svg
                  className="h-4 w-4 text-blue-600 dark:text-blue-400"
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
              <h4 className="text-xs font-medium text-gray-700 dark:text-gray-300">
                Processor
              </h4>
            </div>
            <div className="flex-1 flex items-center">
              <div>
                <p className="text-sm font-semibold text-gray-900 dark:text-white break-words">
                  {systemInfo.cpu.model}
                </p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  {systemInfo.cpu.speed}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Memory */}
        <div className="aspect-video rounded-xl border-0 p-4">
          <div className="flex h-full flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-green-100 dark:bg-green-900/20">
                <svg
                  className="h-4 w-4 text-green-600 dark:text-green-400"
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
              <h4 className="text-xs font-medium text-gray-700 dark:text-gray-300">
                Memory
              </h4>
            </div>
            <div className="flex-1 flex flex-col justify-center gap-1">
              <p className="text-sm font-semibold text-gray-900 dark:text-white">
                {systemInfo.memory.total}
              </p>
              {systemInfo.memory.speed && (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {systemInfo.memory.speed}
                </p>
              )}
              {systemInfo.memory.slots && (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {systemInfo.memory.slots}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Graphics */}
        <div className="aspect-video rounded-xl border-0 p-4">
          <div className="flex h-full flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-900/20">
                <svg
                  className="h-4 w-4 text-purple-600 dark:text-purple-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z"
                  />
                </svg>
              </div>
              <h4 className="text-xs font-medium text-gray-700 dark:text-gray-300">
                Graphics
              </h4>
            </div>
            <div className="flex-1 flex items-center">
              <p className="text-sm font-semibold text-gray-900 dark:text-white break-words">
                {systemInfo.gpu?.name || "Unknown"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


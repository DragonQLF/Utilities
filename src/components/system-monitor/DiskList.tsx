"use client";
import React from "react";
import { DesktopOnly } from "@/components/DesktopOnly";
import { useDiskList } from "@/hooks/useDiskList";

export default function DiskList() {
  return (
    <DesktopOnly>
      <DiskListContent />
    </DesktopOnly>
  );
}

function DiskListContent() {
  const { disks, loading } = useDiskList(5000);

  if (loading || !disks) {
    return (
      <div className="p-6">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          Loading disks...
        </h3>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          Storage Devices
        </h3>
        <span className="text-sm text-gray-500 dark:text-gray-400">
          Individual disk usage and details
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {disks.map((disk, index) => (
          <div
            key={index}
            className="rounded-xl bg-transparent p-5"
          >
            {/* Disk Header */}
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h4 className="font-semibold text-gray-900 dark:text-white">
                  {disk.mountPoint}
                </h4>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {disk.name}
                </p>
              </div>
              <div className="rounded-lg bg-gray-100 px-2.5 py-1 dark:bg-gray-800">
                <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                  {disk.diskType.replace(/["']/g, "")}
                </span>
              </div>
            </div>

            {/* Usage Stats */}
            <div className="mb-3 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-gray-900 dark:text-white">
                {disk.percentage}%
              </span>
              <span className="text-sm text-gray-600 dark:text-gray-400">
                {disk.usedGb.toFixed(1)} / {disk.totalGb.toFixed(1)} GB
              </span>
            </div>

            {/* Progress Bar */}
            <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  disk.percentage > 90
                    ? "bg-red-600"
                    : disk.percentage > 75
                    ? "bg-yellow-600"
                    : "bg-blue-600"
                }`}
                style={{ width: `${disk.percentage}%` }}
              />
            </div>

            {/* Additional Info */}
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              <span>{disk.freeGb.toFixed(1)} GB free</span>
              <span>{disk.fileSystem}</span>
            </div>
          </div>
        ))}
      </div>

    </div>
  );
}

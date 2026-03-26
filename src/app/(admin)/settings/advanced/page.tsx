"use client";
import React, { useState } from "react";
import { universalInvoke } from "@/lib/api";

export default function AdvancedSettingsPage() {
  const [clearing, setClearing] = useState(false);

  const clearAllCompletedJobs = async () => {
    setClearing(true);
    try {
      await universalInvoke("clear_completed_jobs");
      await universalInvoke("clear_completed_downloads");
      console.log("All completed jobs cleared successfully!");
    } catch (error) {
      console.error("Failed to clear jobs:", error);
    } finally {
      setClearing(false);
    }
  };

  const resetAllSettings = () => {
    // Clear all localStorage settings
    const keysToRemove = [
      "youtube_default_path",
      "youtube_use_default",
      "tiktok_default_path",
      "tiktok_use_default",
      "instagram_default_path",
      "instagram_use_default",
      "image_default_path",
      "image_use_default",
      "video_default_path",
      "video_use_default",
      "default_quality",
      "auto_start_conversions",
      "auto_start_downloads",
      "max_concurrent_downloads",
      "show_notifications",
    ];

    keysToRemove.forEach(key => localStorage.removeItem(key));

    console.log("All settings have been reset to defaults! Refreshing page...");

    // Reload the page
    setTimeout(() => window.location.reload(), 1000);
  };

  return (
    <div className="mx-auto w-full max-w-[1170px]">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          Advanced Settings
        </h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Advanced configuration and data management
        </p>
      </div>

      <div className="rounded-xl border-0 bg-gray-50 dark:bg-gray-800/50 p-8">
        <div className="space-y-8">
          {/* Download Settings */}
          <div className="pb-6">
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
              Download Configuration
            </h3>
            <p className="mt-1 mb-6 text-sm text-gray-600 dark:text-gray-400">
              Advanced download behavior settings
            </p>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Auto-Resume Failed Downloads
                  </label>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Enabled - Downloads will automatically resume from where they stopped
                  </p>
                </div>
                <div className="rounded-lg bg-green-100 dark:bg-green-900/30 px-3 py-1 text-xs font-medium text-green-800 dark:text-green-300">
                  Active
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Maximum Retries
                  </label>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    10 retries for failed downloads and fragments
                  </p>
                </div>
                <div className="rounded-lg bg-blue-100 dark:bg-blue-900/30 px-3 py-1 text-xs font-medium text-blue-800 dark:text-blue-300">
                  10 attempts
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Retry Sleep Interval
                  </label>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Wait 3 seconds between retry attempts
                  </p>
                </div>
                <div className="rounded-lg bg-blue-100 dark:bg-blue-900/30 px-3 py-1 text-xs font-medium text-blue-800 dark:text-blue-300">
                  3 seconds
                </div>
              </div>
            </div>
          </div>

          {/* Data Management */}
          <div className="pb-6">
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
              Data Management
            </h3>
            <p className="mt-1 mb-6 text-sm text-gray-600 dark:text-gray-400">
              Clear completed jobs and manage storage
            </p>
            <div className="space-y-3">
              <button
                onClick={clearAllCompletedJobs}
                disabled={clearing}
                className="w-full rounded-lg bg-orange-500 px-6 py-3 text-sm font-medium text-white hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {clearing ? "Clearing..." : "Clear All Completed Jobs"}
              </button>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Remove all completed conversion and download jobs from the queue
              </p>
            </div>
          </div>

          {/* Danger Zone */}
          <div>
            <h3 className="text-lg font-medium text-red-600 dark:text-red-400 mb-4">
              Danger Zone
            </h3>
            <p className="mt-1 mb-6 text-sm text-gray-600 dark:text-gray-400">
              Irreversible actions - use with caution
            </p>
            <div className="rounded-lg border-2 border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-6">
              <div className="space-y-4">
                <div>
                  <h4 className="text-sm font-medium text-red-800 dark:text-red-300 mb-2">
                    Reset All Settings
                  </h4>
                  <p className="text-xs text-red-700 dark:text-red-400 mb-3">
                    This will clear all default paths, quality preferences, and custom settings. You'll need to reconfigure everything.
                  </p>
                  <button
                    onClick={resetAllSettings}
                    className="rounded-lg bg-red-600 px-6 py-2 text-sm font-medium text-white hover:bg-red-700"
                  >
                    Reset to Defaults
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

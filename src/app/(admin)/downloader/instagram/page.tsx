"use client";
import React, { useState, useEffect, useRef } from "react";
import { universalInvoke, isTauriApp } from "@/lib/api";
import { sendNotification, openFileDialog } from "@/lib/cross-platform";

interface DownloadJob {
  id: string;
  url: string;
  platform: "YouTube" | "TikTok" | "Instagram" | "Spotify";
  title: string;
  status: "Queued" | "FetchingInfo" | "Downloading" | "Completed" | "Failed" | "Cancelled";
  progress: number;
  output_path: string;
  quality: string;
  format: string;
  file_size: number | null;
  error_message: string | null;
  created_at: number;
  completed_at: number | null;
  is_playlist: boolean;
  playlist_count: number | null;
}

export default function InstagramDownloaderPage() {
  const [jobs, setJobs] = useState<DownloadJob[]>([]);
  const [url, setUrl] = useState("");
  const [outputPath, setOutputPath] = useState("");
  const [useDefaultPath, setUseDefaultPath] = useState(false);
  const previousJobsRef = useRef<Map<string, string>>(new Map()); // Track job statuses

  useEffect(() => {
    const savedPath = localStorage.getItem("instagram_default_path");
    const savedUseDefault = localStorage.getItem("instagram_use_default");
    if (savedPath && savedUseDefault === "true") {
      setOutputPath(savedPath);
      setUseDefaultPath(true);
    }
    loadJobs();
    const interval = setInterval(loadJobs, 1000);
    return () => clearInterval(interval);
  }, []);

  const loadJobs = async () => {
    try {
      const jobList = await universalInvoke<DownloadJob[]>("get_download_jobs");
      const instagramJobs = jobList.filter(job => job.platform === "Instagram");

      // Check for newly completed jobs and send notifications
      const showNotifs = localStorage.getItem("show_notifications") !== "false";
      if (showNotifs) {
        for (const job of instagramJobs) {
          const prevStatus = previousJobsRef.current.get(job.id);
          if (prevStatus && prevStatus !== "Completed" && job.status === "Completed") {
            // Job just completed, send notification
            await sendNotification("Download Complete", `${job.title || "Media"} has finished downloading`);
          }
          previousJobsRef.current.set(job.id, job.status);
        }
      }

      // Auto-start queued downloads if under the limit
      const autoStart = localStorage.getItem("auto_start_downloads") !== "false";
      if (autoStart) {
        const maxConcurrent = parseInt(localStorage.getItem("max_concurrent_downloads") || "3");
        const activeCount = instagramJobs.filter(j => j.status === "Downloading" || j.status === "FetchingInfo").length;
        const queuedJobs = instagramJobs.filter(j => j.status === "Queued").sort((a, b) => a.created_at - b.created_at);

        // Start queued jobs if we have available slots
        for (const job of queuedJobs) {
          if (activeCount >= maxConcurrent) break;
          try {
            await universalInvoke("start_download", { jobId: job.id, maxConcurrent });
          } catch (error) {
            // Ignore errors - job will be tried again on next loadJobs call
            console.error("Failed to auto-start queued download:", error);
          }
        }
      }

      setJobs(instagramJobs);
    } catch (error) {
      console.error("Failed to load jobs:", error);
    }
  };

  const selectOutputFolder = async () => {
    const selected = await openFileDialog({
      directory: true,
      multiple: false,
    });

    if (selected && typeof selected === "string") {
      setOutputPath(selected);
      if (useDefaultPath) {
        localStorage.setItem("instagram_default_path", selected);
      }
    }
  };

  const toggleDefaultPath = () => {
    const newValue = !useDefaultPath;
    setUseDefaultPath(newValue);
    localStorage.setItem("instagram_use_default", newValue.toString());
    if (newValue && outputPath) {
      localStorage.setItem("instagram_default_path", outputPath);
    } else {
      localStorage.removeItem("instagram_default_path");
    }
  };

  const addDownload = async () => {
    if (!url) {
      console.log("Please enter an Instagram URL");
      return;
    }

    if (!outputPath) {
      console.log("Please select an output folder");
      return;
    }

    try {
      const job = await universalInvoke<DownloadJob>("add_download_job", {
        url,
        quality: "best",
        outputPath: `${outputPath}/%(title)s.%(ext)s`,
      });

      await loadJobs();

      // Check if auto-start is enabled
      const autoStart = localStorage.getItem("auto_start_downloads") !== "false";
      if (autoStart) {
        const maxConcurrent = parseInt(localStorage.getItem("max_concurrent_downloads") || "3");
        try {
          await universalInvoke("start_download", { jobId: job.id, maxConcurrent });
        } catch (error) {
          console.error("Failed to start download:", error);
          // If at limit, log the error
          if (error && typeof error === "string" && error.includes("Maximum concurrent")) {
            console.log("Maximum concurrent downloads reached:", error);
          }
        }
      }

      setUrl("");
    } catch (error) {
      console.error("Failed to add download:", error);
    }
  };

  const removeJob = async (jobId: string) => {
    try {
      await universalInvoke("remove_download_job", { jobId });
      await loadJobs();
    } catch (error) {
      console.error("Failed to remove job:", error);
    }
  };

  const clearCompleted = async () => {
    try {
      await universalInvoke("clear_completed_downloads");
      await loadJobs();
    } catch (error) {
      console.error("Failed to clear completed:", error);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Completed": return "text-green-600 dark:text-green-400";
      case "Failed": return "text-red-600 dark:text-red-400";
      case "Downloading": return "text-blue-600 dark:text-blue-400";
      case "FetchingInfo": return "text-yellow-600 dark:text-yellow-400";
      default: return "text-gray-600 dark:text-gray-400";
    }
  };

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          📸 Instagram Downloader
        </h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Download Instagram posts, reels, and stories
        </p>
      </div>

      {/* Step 1: Enter URL */}
      <div className="mb-6 rounded-xl border-0 bg-gray-50 p-6 dark:bg-gray-800/50">
        <h3 className="mb-4 text-sm font-semibold text-gray-900 dark:text-white">
          Step 1: Enter Instagram URL
        </h3>
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://instagram.com/p/... or https://instagram.com/reel/..."
          className="w-full rounded-lg border-0 bg-white px-4 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white mb-4"
        />
      </div>

      {/* Step 2: Output Path */}
      <div className="mb-6 rounded-xl border-0 bg-purple-50 p-6 dark:bg-purple-900/20">
        <h3 className="mb-4 text-sm font-semibold text-purple-900 dark:text-purple-400">
          Step 2: Choose Output Folder
        </h3>
        <button
          onClick={selectOutputFolder}
          className="w-full rounded-lg bg-gray-200 px-4 py-2.5 text-sm font-medium text-gray-900 hover:bg-gray-300 dark:bg-gray-600 dark:text-white dark:hover:bg-gray-500 text-left truncate mb-3"
        >
          {outputPath || "Click to select output folder..."}
        </button>
        <label className="flex items-center gap-2 text-sm text-purple-800 dark:text-purple-300 cursor-pointer">
          <input
            type="checkbox"
            checked={useDefaultPath}
            onChange={toggleDefaultPath}
            className="rounded"
          />
          <span>Set as default and don't ask again</span>
        </label>
      </div>

      {/* Step 3: Download Button */}
      {url && outputPath && (
        <button
          onClick={addDownload}
          className="w-full mb-6 rounded-lg bg-green-500 px-6 py-3 text-base font-medium text-white hover:bg-green-600 focus:outline-none focus:ring-2 focus:ring-green-500"
        >
          Download Now
        </button>
      )}

      {/* Download Queue */}
      {jobs.length > 0 && (
        <>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Download Queue ({jobs.length})
            </h2>
            <button
              onClick={clearCompleted}
              className="rounded-lg bg-gray-500 px-4 py-2 text-sm font-medium text-white hover:bg-gray-600"
            >
              Clear Completed
            </button>
          </div>

          <div className="space-y-3">
            {jobs.map((job) => (
              <div key={job.id} className="rounded-xl border-0 bg-gray-50 p-4 dark:bg-gray-800/50">
                <div className="flex items-center justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">📸</span>
                      <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
                        {job.title}
                      </p>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                      <span className={getStatusColor(job.status)}>{job.status}</span>
                    </div>
                    {(job.status === "Downloading" || job.status === "FetchingInfo") && (
                      <div className="mt-2">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                          <div
                            className="h-full bg-blue-500 transition-all duration-300"
                            style={{ width: `${job.progress}%` }}
                          />
                        </div>
                      </div>
                    )}
                    {job.error_message && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                        {job.error_message}
                      </p>
                    )}
                  </div>
                  <div className="ml-4">
                    <button
                      onClick={() => removeJob(job.id)}
                      className="rounded-lg bg-red-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-600"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

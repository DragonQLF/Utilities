"use client";
import React, { useState, useEffect, useRef } from "react";
import { universalInvoke, isTauriApp } from "@/lib/api";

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
  downloaded_bytes: number | null;
  download_speed: number | null;
  eta_seconds: number | null;
  error_message: string | null;
  created_at: number;
  completed_at: number | null;
  is_playlist: boolean;
  playlist_count: number | null;
}

interface VideoFormat {
  format_id: string;
  resolution: string;
  ext: string;
  filesize: number | null;
  quality_note: string;
}

interface PlaylistInfo {
  id: string;
  title: string;
  url: string;
  entry_count: number;
  entries: Array<{
    id: string;
    title: string;
    url: string;
    duration: number | null;
  }>;
}

export default function YouTubeDownloaderPage() {
  const [jobs, setJobs] = useState<DownloadJob[]>([]);
  const [url, setUrl] = useState("");
  const [quality, setQuality] = useState("1080p");
  const [outputPath, setOutputPath] = useState("");
  const [videoTitle, setVideoTitle] = useState("");
  const [availableFormats, setAvailableFormats] = useState<VideoFormat[]>([]);
  const [fetchingInfo, setFetchingInfo] = useState(false);
  const [videoInfoFetched, setVideoInfoFetched] = useState(false);
  const [useDefaultPath, setUseDefaultPath] = useState(false);
  const [isPlaylist, setIsPlaylist] = useState(false);
  const [playlistInfo, setPlaylistInfo] = useState<PlaylistInfo | null>(null);
  const previousJobsRef = useRef<Map<string, string>>(new Map()); // Track job statuses
  const startingJobsRef = useRef<Set<string>>(new Set()); // Track jobs being started to prevent duplicates

  useEffect(() => {
    // Load default path and quality from localStorage
    const savedPath = localStorage.getItem("youtube_default_path");
    const savedQuality = localStorage.getItem("default_quality");
    const savedUseDefault = localStorage.getItem("youtube_use_default");
    if (savedPath && savedUseDefault === "true") {
      setOutputPath(savedPath);
      setUseDefaultPath(true);
    }
    if (savedQuality) {
      setQuality(savedQuality);
    }
    loadJobs();
    const interval = setInterval(loadJobs, 1000);
    return () => clearInterval(interval);
  }, []);

  const loadJobs = async () => {
    try {
      const jobList = await universalInvoke<DownloadJob[]>("get_download_jobs");
      const youtubeJobs = jobList.filter(job => job.platform === "YouTube");

      // Check for newly completed jobs and send notifications
      const showNotifs = localStorage.getItem("show_notifications") !== "false";
      if (showNotifs && isTauriApp()) {
        const { sendNotification, isPermissionGranted, requestPermission } = await import("@tauri-apps/plugin-notification");
        for (const job of youtubeJobs) {
          const prevStatus = previousJobsRef.current.get(job.id);
          if (prevStatus && prevStatus !== "Completed" && job.status === "Completed") {
            // Job just completed, send notification
            const permitted = await isPermissionGranted();
            if (permitted) {
              sendNotification({
                title: "Download Complete",
                body: `${job.title || "Video"} has finished downloading`,
              });
            } else {
              const permission = await requestPermission();
              if (permission === "granted") {
                sendNotification({
                  title: "Download Complete",
                  body: `${job.title || "Video"} has finished downloading`,
                });
              }
            }
          }
          previousJobsRef.current.set(job.id, job.status);
        }
      }

      // Auto-start queued downloads if under the limit
      const autoStart = localStorage.getItem("auto_start_downloads") !== "false";
      if (autoStart) {
        const maxConcurrent = parseInt(localStorage.getItem("max_concurrent_downloads") || "3");
        let activeCount = youtubeJobs.filter(j => j.status === "Downloading" || j.status === "FetchingInfo").length;
        const queuedJobs = youtubeJobs.filter(j => j.status === "Queued").sort((a, b) => a.created_at - b.created_at);

        // Start queued jobs if we have available slots
        for (const job of queuedJobs) {
          // Skip if already starting or at limit
          if (startingJobsRef.current.has(job.id) || activeCount >= maxConcurrent) continue;

          startingJobsRef.current.add(job.id);
          try {
            await universalInvoke("start_download", { jobId: job.id, maxConcurrent });
            activeCount++; // Increment count after successful start
          } catch (error) {
            console.error("Failed to auto-start queued download:", error);
          } finally {
            // Remove from starting set after a delay to prevent immediate retry
            setTimeout(() => startingJobsRef.current.delete(job.id), 2000);
          }
        }
      }

      setJobs(youtubeJobs);
    } catch (error) {
      console.error("Failed to load jobs:", error);
    }
  };

  const fetchVideoInfo = async () => {
    if (!url) {
      console.log("Please enter a YouTube URL");
      return;
    }

    setFetchingInfo(true);
    setVideoInfoFetched(false);
    setIsPlaylist(false);
    setPlaylistInfo(null);

    try {
      // Check if it's a playlist
      const urlIsPlaylist = url.includes("playlist") || url.includes("&list=");

      if (urlIsPlaylist) {
        // Fetch playlist info
        const playlist = await universalInvoke<PlaylistInfo>("fetch_playlist_info", { url });
        setPlaylistInfo(playlist);
        setVideoTitle(playlist.title);
        setIsPlaylist(true);
        setVideoInfoFetched(true);
      } else {
        // Fetch video info
        const [title, formats] = await universalInvoke<[string, VideoFormat[]]>("fetch_video_info", { url });
        setVideoTitle(title);
        setAvailableFormats(formats);
        setIsPlaylist(false);
        setVideoInfoFetched(true);
      }
    } catch (error) {
      console.error("Failed to fetch info:", error);
    } finally {
      setFetchingInfo(false);
    }
  };

  const selectOutputFolder = async () => {
    if (!isTauriApp()) {
      console.log("Folder selection not available on phone");
      return;
    }
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const selected = await open({
        directory: true,
        multiple: false,
      });

      if (selected && typeof selected === "string") {
        setOutputPath(selected);
        if (useDefaultPath) {
          localStorage.setItem("youtube_default_path", selected);
        }
      }
    } catch (error) {
      console.error("Failed to select folder:", error);
    }
  };

  const toggleDefaultPath = () => {
    const newValue = !useDefaultPath;
    setUseDefaultPath(newValue);
    localStorage.setItem("youtube_use_default", newValue.toString());
    if (newValue && outputPath) {
      localStorage.setItem("youtube_default_path", outputPath);
    } else {
      localStorage.removeItem("youtube_default_path");
    }
  };

  const addDownload = async () => {
    if (!url) {
      console.log("Please enter a URL");
      return;
    }

    if (!outputPath) {
      console.log("Please select an output folder");
      return;
    }

    try {
      const job = await universalInvoke<DownloadJob>("add_download_job", {
        url,
        quality,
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

      // Reset form
      setUrl("");
      setVideoTitle("");
      setAvailableFormats([]);
      setVideoInfoFetched(false);
      setIsPlaylist(false);
      setPlaylistInfo(null);
    } catch (error) {
      console.error("Failed to add download:", error);
    }
  };

  const startJob = async (jobId: string) => {
    const maxConcurrent = parseInt(localStorage.getItem("max_concurrent_downloads") || "3");
    try {
      await universalInvoke("start_download", { jobId, maxConcurrent });
    } catch (error) {
      console.error("Failed to start download:", error);
    }
  };

  const cancelJob = async (jobId: string) => {
    try {
      await universalInvoke("remove_download_job", { jobId });
      await loadJobs();
    } catch (error) {
      console.error("Failed to cancel job:", error);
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
          🎥 YouTube Downloader
        </h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Download YouTube videos with quality selection and playlist support
        </p>
      </div>

      {/* Step 1: Enter URL */}
      <div className="mb-6 rounded-xl border-0 bg-gray-50 p-6 dark:bg-gray-800/50">
        <h3 className="mb-4 text-sm font-semibold text-gray-900 dark:text-white">
          Step 1: Enter YouTube URL
        </h3>
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://youtube.com/watch?v=... or https://youtube.com/playlist?list=..."
          className="w-full rounded-lg border-0 bg-white px-4 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white mb-4"
        />
        <button
          onClick={fetchVideoInfo}
          disabled={!url || fetchingInfo}
          className="w-full rounded-lg bg-blue-500 px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {fetchingInfo ? "Fetching Info..." : "Fetch Video Info"}
        </button>
      </div>

      {/* Step 2: Video Info & Quality Selection */}
      {videoInfoFetched && !isPlaylist && (
        <div className="mb-6 rounded-xl border-0 bg-green-50 p-6 dark:bg-green-900/20">
          <h3 className="mb-4 text-sm font-semibold text-green-900 dark:text-green-400">
            Step 2: Select Quality
          </h3>
          <p className="mb-4 text-sm text-green-800 dark:text-green-300">
            <strong>Title:</strong> {videoTitle}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 mb-4">
            {["2160p", "1440p", "1080p", "720p", "480p", "360p", "best"].map((q) => (
              <button
                key={q}
                onClick={() => setQuality(q)}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                  quality === q
                    ? "bg-blue-500 text-white"
                    : "bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
                }`}
              >
                {q === "best" ? "Best" : q}
              </button>
            ))}
          </div>
          <p className="text-xs text-green-700 dark:text-green-400">
            Available formats: {availableFormats.length > 0 ? availableFormats.map(f => f.resolution).join(", ") : "Checking..."}
          </p>
        </div>
      )}

      {/* Step 2: Playlist Info */}
      {videoInfoFetched && isPlaylist && playlistInfo && (
        <div className="mb-6 rounded-xl border-0 bg-green-50 p-6 dark:bg-green-900/20">
          <h3 className="mb-4 text-sm font-semibold text-green-900 dark:text-green-400">
            Step 2: Playlist Info
          </h3>
          <p className="mb-2 text-sm text-green-800 dark:text-green-300">
            <strong>Playlist:</strong> {playlistInfo.title}
          </p>
          <p className="mb-4 text-sm text-green-800 dark:text-green-300">
            <strong>Videos:</strong> {playlistInfo.entry_count} videos
          </p>
          <div className="mb-4">
            <p className="mb-2 text-xs text-green-700 dark:text-green-400 font-semibold">Select Quality for All Videos:</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
              {["2160p", "1440p", "1080p", "720p", "480p", "360p", "best"].map((q) => (
                <button
                  key={q}
                  onClick={() => setQuality(q)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                    quality === q
                      ? "bg-blue-500 text-white"
                      : "bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
                  }`}
                >
                  {q === "best" ? "Best" : q}
                </button>
              ))}
            </div>
          </div>
          {playlistInfo.entries.length > 0 && (
            <div className="max-h-40 overflow-y-auto bg-white dark:bg-gray-700 rounded-lg p-3">
              <p className="text-xs text-gray-600 dark:text-gray-400 mb-2 font-semibold">Preview (first {Math.min(5, playlistInfo.entries.length)} videos):</p>
              {playlistInfo.entries.slice(0, 5).map((entry, idx) => (
                <p key={idx} className="text-xs text-gray-700 dark:text-gray-300 truncate">
                  {idx + 1}. {entry.title}
                </p>
              ))}
              {playlistInfo.entries.length > 5 && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  ... and {playlistInfo.entries.length - 5} more
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Step 3: Output Path Selection */}
      {videoInfoFetched && (
        <div className="mb-6 rounded-xl border-0 bg-purple-50 p-6 dark:bg-purple-900/20">
          <h3 className="mb-4 text-sm font-semibold text-purple-900 dark:text-purple-400">
            Step 3: Choose Output Folder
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
      )}

      {/* Step 4: Download Button */}
      {videoInfoFetched && outputPath && (
        <button
          onClick={addDownload}
          className="w-full mb-6 rounded-lg bg-green-500 px-6 py-3 text-base font-medium text-white hover:bg-green-600 focus:outline-none focus:ring-2 focus:ring-green-500"
        >
          {isPlaylist && playlistInfo
            ? `Download Playlist (${playlistInfo.entry_count} videos)`
            : "Download Now"}
        </button>
      )}

      {/* Download Queue */}
      {jobs.length > 0 && (
        <>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Download Queue ({jobs.length})
              </h2>
              <p className="text-xs text-gray-600 dark:text-gray-400">
                Active: {jobs.filter(j => j.status === "Downloading" || j.status === "FetchingInfo").length} •
                Queued: {jobs.filter(j => j.status === "Queued").length} •
                Completed: {jobs.filter(j => j.status === "Completed").length}
              </p>
            </div>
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
                      <span className="text-xl">🎥</span>
                      <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
                        {job.title}
                      </p>
                      {job.is_playlist && (
                        <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-800 dark:bg-purple-900/30 dark:text-purple-300">
                          Playlist
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                      <span>{job.quality}</span>
                      <span>•</span>
                      <span className={getStatusColor(job.status)}>{job.status}</span>
                    </div>
                    {(job.status === "Downloading" || job.status === "FetchingInfo") && (
                      <div className="mt-2 space-y-1">
                        <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-400">
                          <span>{job.progress.toFixed(1)}%</span>
                          <div className="flex items-center gap-2">
                            {job.download_speed && job.download_speed > 0 && (
                              <span>
                                {(job.download_speed / (1024 * 1024)).toFixed(2)} MB/s
                              </span>
                            )}
                            {job.eta_seconds && job.eta_seconds > 0 && (
                              <span>
                                • ETA: {job.eta_seconds < 60 ? `${job.eta_seconds}s` : `${Math.floor(job.eta_seconds / 60)}m ${job.eta_seconds % 60}s`}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                          <div
                            className="h-full bg-blue-500 transition-all duration-300"
                            style={{ width: `${job.progress}%` }}
                          />
                        </div>
                        {job.file_size && job.downloaded_bytes && (
                          <div className="text-xs text-gray-500 dark:text-gray-400">
                            {(job.downloaded_bytes / (1024 * 1024)).toFixed(1)} MB / {(job.file_size / (1024 * 1024)).toFixed(1)} MB
                          </div>
                        )}
                      </div>
                    )}
                    {job.error_message && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                        {job.error_message}
                      </p>
                    )}
                  </div>
                  <div className="ml-4 flex gap-2">
                    {job.status === "Queued" && (
                      <button
                        onClick={() => startJob(job.id)}
                        className="rounded-lg bg-green-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-600"
                      >
                        Start
                      </button>
                    )}
                    {(job.status === "Downloading" || job.status === "FetchingInfo") && (
                      <button
                        onClick={() => cancelJob(job.id)}
                        className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-orange-600"
                      >
                        Cancel
                      </button>
                    )}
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

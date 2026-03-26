"use client";
import React, { useState, useEffect } from "react";
import { universalInvoke, isTauriApp } from "@/lib/api";
import { openFileDialog } from "@/lib/cross-platform";
import { useTheme } from "@/context/ThemeContext";

export default function GeneralSettingsPage() {
  const { theme, setTheme } = useTheme();

  // Default paths
  const [youtubeDefaultPath, setYoutubeDefaultPath] = useState("");
  const [tiktokDefaultPath, setTiktokDefaultPath] = useState("");
  const [instagramDefaultPath, setInstagramDefaultPath] = useState("");
  const [imageDefaultPath, setImageDefaultPath] = useState("");
  const [videoDefaultPath, setVideoDefaultPath] = useState("");

  // Preferences
  const [defaultQuality, setDefaultQuality] = useState("1080p");
  const [autoStartConversions, setAutoStartConversions] = useState(true);
  const [autoStartDownloads, setAutoStartDownloads] = useState(true);
  const [maxConcurrentDownloads, setMaxConcurrentDownloads] = useState(3);
  const [showNotifications, setShowNotifications] = useState(true);
  const [startOnWindows, setStartOnWindows] = useState(false);

  // FFmpeg/yt-dlp info
  const [ffmpegVersion, setFfmpegVersion] = useState("Checking...");
  const [ffmpegBundled, setFfmpegBundled] = useState(false);

  useEffect(() => {
    // Load saved settings
    setYoutubeDefaultPath(localStorage.getItem("youtube_default_path") || "");
    setTiktokDefaultPath(localStorage.getItem("tiktok_default_path") || "");
    setInstagramDefaultPath(localStorage.getItem("instagram_default_path") || "");
    setImageDefaultPath(localStorage.getItem("image_default_path") || "");
    setVideoDefaultPath(localStorage.getItem("video_default_path") || "");
    setDefaultQuality(localStorage.getItem("default_quality") || "1080p");
    setAutoStartConversions(localStorage.getItem("auto_start_conversions") !== "false");
    setAutoStartDownloads(localStorage.getItem("auto_start_downloads") !== "false");
    setMaxConcurrentDownloads(parseInt(localStorage.getItem("max_concurrent_downloads") || "3"));
    setShowNotifications(localStorage.getItem("show_notifications") !== "false");

    // Check FFmpeg
    checkFFmpeg();
  }, []);

  const checkFFmpeg = async () => {
    if (!isTauriApp()) {
      setFfmpegVersion("Desktop only");
      return;
    }
    try {
      const version = await universalInvoke<string>("check_ffmpeg_installed");
      setFfmpegVersion(version);
      const bundled = await universalInvoke<boolean>("is_ffmpeg_bundled");
      setFfmpegBundled(bundled);
    } catch (error) {
      setFfmpegVersion("Not installed");
    }
  };

  const downloadFFmpeg = async () => {
    if (!isTauriApp()) return;
    try {
      setFfmpegVersion("Downloading...");
      await universalInvoke("download_ffmpeg");
      await checkFFmpeg();
    } catch (error) {
      setFfmpegVersion("Download failed");
      console.error("Failed to download FFmpeg:", error);
    }
  };

  const toggleStartOnWindows = async () => {
    if (!isTauriApp()) {
      console.log("This feature is only available on desktop");
      return;
    }
    try {
      const newValue = !startOnWindows;
      await universalInvoke("set_autostart", { enabled: newValue });
      setStartOnWindows(newValue);
      localStorage.setItem("start_on_windows", newValue.toString());
    } catch (error) {
      console.error("Failed to update startup settings:", error);
    }
  };

  const selectPath = async (type: string) => {
    const selected = await openFileDialog({
      directory: true,
      multiple: false,
    });

    if (selected && typeof selected === "string") {
      switch (type) {
        case "youtube":
          setYoutubeDefaultPath(selected);
          localStorage.setItem("youtube_default_path", selected);
          localStorage.setItem("youtube_use_default", "true");
          break;
        case "tiktok":
          setTiktokDefaultPath(selected);
          localStorage.setItem("tiktok_default_path", selected);
          localStorage.setItem("tiktok_use_default", "true");
          break;
        case "instagram":
          setInstagramDefaultPath(selected);
          localStorage.setItem("instagram_default_path", selected);
          localStorage.setItem("instagram_use_default", "true");
          break;
        case "image":
          setImageDefaultPath(selected);
          localStorage.setItem("image_default_path", selected);
          localStorage.setItem("image_use_default", "true");
          break;
        case "video":
          setVideoDefaultPath(selected);
          localStorage.setItem("video_default_path", selected);
          localStorage.setItem("video_use_default", "true");
          break;
      }
    }
  };

  const clearPath = (type: string) => {
    switch (type) {
      case "youtube":
        setYoutubeDefaultPath("");
        localStorage.removeItem("youtube_default_path");
        localStorage.removeItem("youtube_use_default");
        break;
      case "tiktok":
        setTiktokDefaultPath("");
        localStorage.removeItem("tiktok_default_path");
        localStorage.removeItem("tiktok_use_default");
        break;
      case "instagram":
        setInstagramDefaultPath("");
        localStorage.removeItem("instagram_default_path");
        localStorage.removeItem("instagram_use_default");
        break;
      case "image":
        setImageDefaultPath("");
        localStorage.removeItem("image_default_path");
        localStorage.removeItem("image_use_default");
        break;
      case "video":
        setVideoDefaultPath("");
        localStorage.removeItem("video_default_path");
        localStorage.removeItem("video_use_default");
        break;
    }
  };

  const saveQuality = (quality: string) => {
    setDefaultQuality(quality);
    localStorage.setItem("default_quality", quality);
  };

  const toggleAutoStartConversions = () => {
    const newValue = !autoStartConversions;
    setAutoStartConversions(newValue);
    localStorage.setItem("auto_start_conversions", newValue.toString());
  };

  const toggleAutoStartDownloads = () => {
    const newValue = !autoStartDownloads;
    setAutoStartDownloads(newValue);
    localStorage.setItem("auto_start_downloads", newValue.toString());
  };

  const updateConcurrentDownloads = (value: number) => {
    // Validate range: 1-10
    const validatedValue = Math.max(1, Math.min(10, value));
    setMaxConcurrentDownloads(validatedValue);
    localStorage.setItem("max_concurrent_downloads", validatedValue.toString());
  };

  const handleConcurrentInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value);
    if (!isNaN(value) && value >= 1 && value <= 10) {
      updateConcurrentDownloads(value);
    } else if (e.target.value === "") {
      // Allow empty input temporarily
      setMaxConcurrentDownloads(1);
    }
  };

  const toggleNotifications = () => {
    const newValue = !showNotifications;
    setShowNotifications(newValue);
    localStorage.setItem("show_notifications", newValue.toString());
  };

  const PathSetting = ({ label, path, type }: { label: string; path: string; type: string }) => (
    <div className="flex items-center gap-3">
      <div className="flex-1">
        <label className="text-sm font-medium text-gray-700 dark:text-gray-300 block mb-2">
          {label}
        </label>
        <input
          type="text"
          value={path}
          readOnly
          placeholder="Not set - will prompt each time"
          className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-4 py-2 text-sm text-gray-900 dark:text-white"
        />
      </div>
      <div className="flex gap-2 mt-7">
        <button
          onClick={() => selectPath(type)}
          className="rounded-lg bg-blue-500 px-4 py-2 text-sm font-medium text-white hover:bg-blue-600"
        >
          Browse
        </button>
        {path && (
          <button
            onClick={() => clearPath(type)}
            className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-600"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1170px]">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          General Settings
        </h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Configure default paths and application preferences
        </p>
      </div>

      <div className="space-y-6">
        {/* Appearance Settings */}
        <div className="rounded-xl border-0 bg-gray-50 dark:bg-gray-800/50 p-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">
            Appearance
          </h2>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Theme
                </label>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Choose your preferred color scheme
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setTheme("light")}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                    theme === "light"
                      ? "bg-blue-500 text-white"
                      : "bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
                  }`}
                >
                  ☀️ Light
                </button>
                <button
                  onClick={() => setTheme("dark")}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                    theme === "dark"
                      ? "bg-blue-500 text-white"
                      : "bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
                  }`}
                >
                  🌙 Dark
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Application Settings */}
        <div className="rounded-xl border-0 bg-gray-50 dark:bg-gray-800/50 p-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">
            Application Settings
          </h2>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Start on Windows Startup
                </label>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Launch the application automatically when Windows starts
                  {!isTauriApp() && " (Desktop only)"}
                </p>
              </div>
              <button
                onClick={toggleStartOnWindows}
                disabled={!isTauriApp()}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  startOnWindows ? "bg-blue-600 dark:bg-blue-500" : "bg-gray-300 dark:bg-gray-600"
                } ${!isTauriApp() ? "opacity-50 cursor-not-allowed" : ""}`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full transition-transform shadow-sm ${
                    startOnWindows ? "translate-x-6 bg-white" : "translate-x-1 bg-white dark:bg-gray-200"
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Default Paths */}
        <div className="rounded-xl border-0 bg-gray-50 dark:bg-gray-800/50 p-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">
            Default Output Paths
          </h2>

          <div className="space-y-8">
            {/* Downloader Paths */}
            <div className="pb-6">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                Downloader Default Paths
              </h3>
              <p className="mt-1 mb-6 text-sm text-gray-600 dark:text-gray-400">
                Set default output directories for downloads. Leave empty to be prompted each time.
              </p>
              <div className="space-y-4">
                <PathSetting label="YouTube Downloads" path={youtubeDefaultPath} type="youtube" />
                <PathSetting label="TikTok Downloads" path={tiktokDefaultPath} type="tiktok" />
                <PathSetting label="Instagram Downloads" path={instagramDefaultPath} type="instagram" />
              </div>
            </div>

            {/* Converter Paths */}
            <div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                Media Converter Default Paths
              </h3>
              <p className="mt-1 mb-6 text-sm text-gray-600 dark:text-gray-400">
                Set default output directories for conversions. Leave empty to be prompted each time.
              </p>
              <div className="space-y-4">
                <PathSetting label="Image Conversions" path={imageDefaultPath} type="image" />
                <PathSetting label="Video/Audio Conversions" path={videoDefaultPath} type="video" />
              </div>
            </div>
          </div>
        </div>

        {/* Download & Conversion Preferences */}
        <div className="rounded-xl border-0 bg-gray-50 dark:bg-gray-800/50 p-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">
            Download & Conversion Preferences
          </h2>

          <div className="space-y-6">
            {/* Default Quality */}
            <div className="pb-6">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                Default Download Quality
              </h3>
              <p className="mt-1 mb-6 text-sm text-gray-600 dark:text-gray-400">
                Choose the default quality for YouTube downloads
              </p>
              <div className="grid grid-cols-4 gap-3">
                {["2160p", "1440p", "1080p", "720p", "480p", "360p", "best"].map((quality) => (
                  <button
                    key={quality}
                    onClick={() => saveQuality(quality)}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                      defaultQuality === quality
                        ? "bg-blue-500 text-white"
                        : "bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
                    }`}
                  >
                    {quality.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            {/* Auto-start Options */}
            <div className="pb-6">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                Automatic Operations
              </h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Auto-start Conversions
                    </label>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Automatically start conversions after adding files
                    </p>
                  </div>
                  <button
                    onClick={toggleAutoStartConversions}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      autoStartConversions ? "bg-blue-600 dark:bg-blue-500" : "bg-gray-300 dark:bg-gray-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform shadow-sm ${
                        autoStartConversions ? "translate-x-6 bg-white" : "translate-x-1 bg-white dark:bg-gray-200"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Auto-start Downloads
                    </label>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Automatically start downloads after adding URLs
                    </p>
                  </div>
                  <button
                    onClick={toggleAutoStartDownloads}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      autoStartDownloads ? "bg-blue-600 dark:bg-blue-500" : "bg-gray-300 dark:bg-gray-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform shadow-sm ${
                        autoStartDownloads ? "translate-x-6 bg-white" : "translate-x-1 bg-white dark:bg-gray-200"
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Concurrent Downloads */}
            <div className="pb-6">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                Concurrent Operations
              </h3>
              <div className="flex items-center justify-between">
                <div>
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Maximum Concurrent Downloads
                  </label>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Number of downloads that can run simultaneously (1-10)
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => updateConcurrentDownloads(maxConcurrentDownloads - 1)}
                    className="rounded-lg bg-gray-200 dark:bg-gray-700 px-3 py-1 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={maxConcurrentDownloads}
                    onChange={handleConcurrentInputChange}
                    className="w-16 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-1 text-center text-lg font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={() => updateConcurrentDownloads(maxConcurrentDownloads + 1)}
                    className="rounded-lg bg-gray-200 dark:bg-gray-700 px-3 py-1 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Notifications */}
            <div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                Notifications
              </h3>
              <div className="flex items-center justify-between">
                <div>
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Show Completion Notifications
                  </label>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Get notified when downloads and conversions complete
                  </p>
                </div>
                <button
                  onClick={toggleNotifications}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    showNotifications ? "bg-blue-600 dark:bg-blue-500" : "bg-gray-300 dark:bg-gray-600"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full transition-transform shadow-sm ${
                      showNotifications ? "translate-x-6 bg-white" : "translate-x-1 bg-white dark:bg-gray-200"
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* System Tools */}
        <div className="rounded-xl border-0 bg-gray-50 dark:bg-gray-800/50 p-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">
            System Tools
          </h2>

          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-lg bg-gray-50 dark:bg-gray-800">
              <div>
                <h3 className="text-sm font-medium text-gray-900 dark:text-white">
                  FFmpeg
                </h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {ffmpegVersion}
                  {ffmpegBundled && " (Bundled)"}
                </p>
              </div>
              {!ffmpegBundled && ffmpegVersion === "Not installed" && (
                <button
                  onClick={downloadFFmpeg}
                  className="rounded-lg bg-green-500 px-4 py-2 text-sm font-medium text-white hover:bg-green-600"
                >
                  Download FFmpeg
                </button>
              )}
              {ffmpegBundled && (
                <div className="rounded-lg bg-green-100 dark:bg-green-900/30 px-3 py-1 text-xs font-medium text-green-800 dark:text-green-300">
                  Ready
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

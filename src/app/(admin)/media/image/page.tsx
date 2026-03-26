"use client";
import React, { useState, useEffect, useRef } from "react";
import { universalInvoke, isTauriApp } from "@/lib/api";
import { sendNotification, openFileDialog } from "@/lib/cross-platform";

interface ConversionJob {
  id: string;
  input_path: string;
  output_path: string;
  input_format: string;
  output_format: string;
  status: "Queued" | "Converting" | "Completed" | "Failed" | "Cancelled";
  progress: number;
  error_message: string | null;
  file_size: number;
  created_at: number;
  completed_at: number | null;
}

export default function ImageConverterPage() {
  const [jobs, setJobs] = useState<ConversionJob[]>([]);
  const [selectedFormat, setSelectedFormat] = useState("png");
  const [outputPath, setOutputPath] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [useDefaultPath, setUseDefaultPath] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [scanningFolder, setScanningFolder] = useState(false);
  const previousJobsRef = useRef<Map<string, string>>(new Map()); // Track job statuses

  const imageFormats = ["jpg", "jpeg", "png", "webp", "gif", "bmp", "tiff", "svg"];

  useEffect(() => {
    const savedPath = localStorage.getItem("image_default_path");
    const savedUseDefault = localStorage.getItem("image_use_default");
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
      const jobList = await universalInvoke<ConversionJob[]>("get_conversion_jobs");
      const imageJobs = jobList.filter(job =>
        imageFormats.includes(job.input_format.toLowerCase()) ||
        imageFormats.includes(job.output_format.toLowerCase())
      );

      // Check for newly completed jobs and send notifications
      const showNotifs = localStorage.getItem("show_notifications") !== "false";
      if (showNotifs) {
        for (const job of imageJobs) {
          const prevStatus = previousJobsRef.current.get(job.id);
          if (prevStatus && prevStatus !== "Completed" && job.status === "Completed") {
            // Job just completed, send notification
            await sendNotification("Conversion Complete", `${job.input_path.split("/").pop() || job.input_path.split("\\").pop()} has finished converting`);
          }
          previousJobsRef.current.set(job.id, job.status);
        }
      }

      setJobs(imageJobs);
    } catch (error) {
      console.error("Failed to load jobs:", error);
    }
  };

  const handleFileSelect = async () => {
    const selected = await openFileDialog({
      multiple: true,
      filters: [{
        name: "Image Files",
        extensions: imageFormats
      }]
    });

    if (selected && Array.isArray(selected)) {
      setSelectedFiles(selected);
    } else if (selected) {
      setSelectedFiles([selected]);
    }
  };

  const handleFolderSelect = async () => {
    const selected = await openFileDialog({
      directory: true,
      multiple: false,
    });

    if (selected && typeof selected === "string") {
      setScanningFolder(true);
      try {
        // Find all image files in the selected folder
        const files = await universalInvoke<string[]>("get_files_in_directory", {
          dirPath: selected,
          extensions: imageFormats
        });
        if (files.length > 0) {
          setSelectedFiles(files);
        } else {
          console.log(`No image files found in the selected folder.`);
        }
      } finally {
        setScanningFolder(false);
      }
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
        localStorage.setItem("image_default_path", selected);
      }
    }
  };

  const toggleDefaultPath = () => {
    const newValue = !useDefaultPath;
    setUseDefaultPath(newValue);
    localStorage.setItem("image_use_default", newValue.toString());
    if (newValue && outputPath) {
      localStorage.setItem("image_default_path", outputPath);
    } else {
      localStorage.removeItem("image_default_path");
    }
  };

  const startConversions = async () => {
    if (selectedFiles.length === 0) {
      console.log("Please select files first");
      return;
    }
    if (!outputPath) {
      console.log("Please select output folder");
      return;
    }

    for (const filePath of selectedFiles) {
      try {
        await universalInvoke("add_conversion_job", {
          inputPath: filePath,
          outputFormat: selectedFormat,
          outputDir: outputPath,
          settings: {
            quality: "high",
            resolution: null,
            bitrate: null,
            codec: null,
          },
        });
      } catch (error) {
        console.error("Failed to add job:", error);
      }
    }

    await loadJobs();

    // Check if auto-start is enabled
    const autoStart = localStorage.getItem("auto_start_conversions") !== "false";
    if (autoStart) {
      // Auto-start all jobs
      const updatedJobs = await universalInvoke<ConversionJob[]>("get_conversion_jobs");
      for (const job of updatedJobs) {
        if (job.status === "Queued") {
          try {
            await universalInvoke("start_conversion", {
              jobId: job.id,
              settings: {
                quality: "high",
                resolution: null,
                bitrate: null,
                codec: null,
              },
            });
          } catch (error) {
            console.error("Failed to start conversion:", error);
          }
        }
      }
    }

    // Reset
    setSelectedFiles([]);
  };

  const removeJob = async (jobId: string) => {
    try {
      await universalInvoke("remove_conversion_job", { jobId });
      await loadJobs();
    } catch (error) {
      console.error("Failed to remove job:", error);
    }
  };

  const clearCompleted = async () => {
    try {
      await universalInvoke("clear_completed_jobs");
      await loadJobs();
    } catch (error) {
      console.error("Failed to clear completed:", error);
    }
  };

  const openFile = async (filePath: string) => {
    try {
      await universalInvoke("open_file", { filePath });
    } catch (error) {
      console.error("Failed to open file:", error);
    }
  };

  const showInExplorer = async (filePath: string) => {
    try {
      await universalInvoke("show_in_explorer", { filePath });
    } catch (error) {
      console.error("Failed to show in explorer:", error);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const filePaths: string[] = [];
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        const file = e.dataTransfer.files[i];
        const path = (file as any).path || file.name;
        filePaths.push(path);
      }
      if (filePaths.length > 0) {
        setSelectedFiles(filePaths);
      }
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Completed": return "text-green-600 dark:text-green-400";
      case "Failed": return "text-red-600 dark:text-red-400";
      case "Converting": return "text-blue-600 dark:text-blue-400";
      default: return "text-gray-600 dark:text-gray-400";
    }
  };

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          📸 Image Converter
        </h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Convert images between formats (JPG, PNG, WebP, GIF, etc.)
        </p>
      </div>

      {/* Step 1: Select Images */}
      <div className="mb-6 rounded-xl border-0 bg-gray-50 p-6 dark:bg-gray-800/50">
        <h3 className="mb-4 text-sm font-semibold text-gray-900 dark:text-white">
          Step 1: Select Images
        </h3>

        <div
          className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors mb-4 ${
            dragActive
              ? "border-blue-500 bg-blue-50 dark:border-blue-400 dark:bg-blue-900/20"
              : "border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-700"
          }`}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          <svg
            className="mx-auto h-10 w-10 text-gray-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
            />
          </svg>
          <h3 className="mt-3 text-base font-medium text-gray-900 dark:text-white">
            Drop images here to convert
          </h3>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            or click the button below to select images
          </p>
        </div>

        <div className="flex gap-2 mb-3">
          <button
            onClick={handleFileSelect}
            className="flex-1 rounded-lg bg-blue-500 px-6 py-3 text-sm font-medium text-white hover:bg-blue-600"
          >
            {selectedFiles.length > 0 ? `${selectedFiles.length} file(s) selected` : "Select Images"}
          </button>
          <button
            onClick={handleFolderSelect}
            disabled={scanningFolder}
            className="flex-1 rounded-lg bg-purple-500 px-6 py-3 text-sm font-medium text-white hover:bg-purple-600 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {scanningFolder ? "Scanning..." : "Select Folder"}
          </button>
        </div>

        {selectedFiles.length > 0 && (
          <div className="text-xs text-gray-600 dark:text-gray-400 max-h-20 overflow-y-auto">
            {selectedFiles.map((file, idx) => (
              <div key={idx} className="truncate">• {file.split("/").pop() || file.split("\\").pop()}</div>
            ))}
          </div>
        )}
      </div>

      {/* Step 2: Select Format */}
      {selectedFiles.length > 0 && (
        <div className="mb-6 rounded-xl border-0 bg-green-50 p-6 dark:bg-green-900/20">
          <h3 className="mb-4 text-sm font-semibold text-green-900 dark:text-green-400">
            Step 2: Select Output Format
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
            {imageFormats.map((format) => (
              <button
                key={format}
                onClick={() => setSelectedFormat(format)}
                className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  selectedFormat === format
                    ? "bg-blue-500 text-white"
                    : "bg-white text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
                }`}
              >
                {format.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Step 3: Output Path */}
      {selectedFiles.length > 0 && (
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

      {/* Step 4: Convert Button */}
      {selectedFiles.length > 0 && outputPath && (
        <button
          onClick={startConversions}
          className="w-full mb-6 rounded-lg bg-green-500 px-6 py-3 text-base font-medium text-white hover:bg-green-600 focus:outline-none focus:ring-2 focus:ring-green-500"
        >
          Convert {selectedFiles.length} Image{selectedFiles.length > 1 ? "s" : ""} to {selectedFormat.toUpperCase()}
        </button>
      )}

      {/* Conversion Queue */}
      {jobs.length > 0 && (
        <>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Conversion Queue ({jobs.length})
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
                    <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
                      {job.input_path.split("/").pop() || job.input_path.split("\\").pop()}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                      <span>{job.input_format.toUpperCase()} → {job.output_format.toUpperCase()}</span>
                      <span>•</span>
                      <span className={getStatusColor(job.status)}>{job.status}</span>
                    </div>
                    {job.status === "Converting" && (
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

                  <div className="ml-4 flex gap-2">
                    {job.status === "Completed" && (
                      <>
                        <button
                          onClick={() => openFile(job.output_path)}
                          className="rounded-lg bg-blue-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-600"
                          title="Open file"
                        >
                          Open
                        </button>
                        <button
                          onClick={() => showInExplorer(job.output_path)}
                          className="rounded-lg bg-green-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-600"
                          title="Show in Explorer"
                        >
                          Show
                        </button>
                      </>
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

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

interface LibreOfficeStatus {
  installed: boolean;
  message: string;
  download_url: string;
}

export default function DocumentConverterPage() {
  const [jobs, setJobs] = useState<ConversionJob[]>([]);
  const [selectedFormat, setSelectedFormat] = useState("pdf");
  const [outputPath, setOutputPath] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [useDefaultPath, setUseDefaultPath] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [scanningFolder, setScanningFolder] = useState(false);
  const [libreOfficeStatus, setLibreOfficeStatus] = useState<LibreOfficeStatus | null>(null);
  const previousJobsRef = useRef<Map<string, string>>(new Map());

  const documentFormats = ["pdf", "doc", "docx", "odt", "rtf", "xls", "xlsx", "ods", "ppt", "pptx", "odp"];

  useEffect(() => {
    const savedPath = localStorage.getItem("document_default_path");
    const savedUseDefault = localStorage.getItem("document_use_default");
    if (savedPath && savedUseDefault === "true") {
      setOutputPath(savedPath);
      setUseDefaultPath(true);
    }
    loadJobs();
    checkLibreOffice();
    const interval = setInterval(loadJobs, 1000);
    return () => clearInterval(interval);
  }, []);

  const checkLibreOffice = async () => {
    try {
      const status = await universalInvoke<LibreOfficeStatus>("get_libreoffice_status");
      setLibreOfficeStatus(status);
    } catch (error) {
      console.error("Failed to check LibreOffice status:", error);
    }
  };

  const loadJobs = async () => {
    try {
      const jobList = await universalInvoke<ConversionJob[]>("get_conversion_jobs");
      const documentJobs = jobList.filter(job =>
        documentFormats.includes(job.input_format.toLowerCase()) ||
        documentFormats.includes(job.output_format.toLowerCase())
      );
      
      for (const job of documentJobs) {
        const previousStatus = previousJobsRef.current.get(job.id);
        if (previousStatus === "Converting" && job.status === "Completed") {
          await sendNotification("Conversion Complete", `${job.input_path.split(/[\\/]/).pop()} converted successfully!`);
        } else if (previousStatus !== "Failed" && job.status === "Failed") {
          await sendNotification("Conversion Failed", job.error_message || "Unknown error");
        }
        previousJobsRef.current.set(job.id, job.status);
      }

      setJobs(documentJobs);
    } catch (error) {
      console.error("Failed to load jobs:", error);
    }
  };

  const handleFileSelect = async () => {
    const selected = await openFileDialog({
      multiple: true,
      filters: [{
        name: "Documents",
        extensions: documentFormats
      }]
    });

    if (selected) {
      const files = Array.isArray(selected) ? selected : [selected];
      setSelectedFiles(files);
    }
  };

  const handleFolderSelect = async () => {
    setScanningFolder(true);
    try {
      const selected = await openFileDialog({
        directory: true,
        multiple: false,
      });

      if (selected && typeof selected === "string") {
        const files = await universalInvoke<string[]>("get_files_in_directory", {
          directory: selected,
          extensions: documentFormats,
        });
        setSelectedFiles(files);
      }
    } catch (error) {
      console.error("Failed to select folder:", error);
    }
    setScanningFolder(false);
  };

  const handleOutputPathSelect = async () => {
    const selected = await openFileDialog({
      directory: true,
      multiple: false,
    });

    if (selected && typeof selected === "string") {
      setOutputPath(selected);
      if (useDefaultPath) {
        localStorage.setItem("document_default_path", selected);
      }
    }
  };

  const handleConvert = async () => {
    if (selectedFiles.length === 0) {
      alert("Please select files to convert");
      return;
    }

    if (!outputPath) {
      alert("Please select an output directory");
      return;
    }

    for (const file of selectedFiles) {
      try {
        const fileName = file.split(/[\\/]/).pop() || "output";
        const fileNameWithoutExt = fileName.replace(/\.[^/.]+$/, "");
        const outputFile = `${outputPath}/${fileNameWithoutExt}.${selectedFormat}`;

        await universalInvoke("add_conversion_job", {
          inputPath: file,
          outputPath: outputFile,
          settings: {},
        });
      } catch (error) {
        console.error("Failed to add conversion job:", error);
      }
    }

    setSelectedFiles([]);
  };

  const handleStartConversion = async (jobId: string) => {
    try {
      await universalInvoke("start_conversion", { jobId });
    } catch (error) {
      console.error("Failed to start conversion:", error);
    }
  };

  const handleRemoveJob = async (jobId: string) => {
    try {
      await universalInvoke("remove_conversion_job", { jobId });
      previousJobsRef.current.delete(jobId);
    } catch (error) {
      console.error("Failed to remove job:", error);
    }
  };

  const handleClearCompleted = async () => {
    try {
      await universalInvoke("clear_completed_jobs");
      jobs.forEach(job => {
        if (job.status === "Completed" || job.status === "Failed") {
          previousJobsRef.current.delete(job.id);
        }
      });
    } catch (error) {
      console.error("Failed to clear completed jobs:", error);
    }
  };

  const handleOpenFile = async (path: string) => {
    try {
      await universalInvoke("open_file", { path });
    } catch (error) {
      console.error("Failed to open file:", error);
    }
  };

  const handleShowInExplorer = async (path: string) => {
    try {
      await universalInvoke("show_in_explorer", { path });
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

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
  };

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleString();
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Document Converter</h1>
        <button
          onClick={checkLibreOffice}
          className="px-4 py-2 text-sm bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700"
        >
          Check LibreOffice
        </button>
      </div>

      {libreOfficeStatus && !libreOfficeStatus.installed && (
        <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
          <div className="flex items-start gap-3">
            <svg className="w-5 h-5 text-yellow-600 dark:text-yellow-500 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <div className="flex-1">
              <h3 className="font-semibold text-yellow-800 dark:text-yellow-200">LibreOffice Required</h3>
              <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">{libreOfficeStatus.message}</p>
              <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-2">
                Download from: <span className="font-mono">{libreOfficeStatus.download_url}</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {libreOfficeStatus && libreOfficeStatus.installed && (
        <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
          <div className="flex items-center gap-2">
            <svg className="w-5 h-5 text-green-600 dark:text-green-500" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            <p className="text-sm font-medium text-green-800 dark:text-green-200">LibreOffice is installed and ready</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Add Files</h2>
          
          <div
            className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
              dragActive
                ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20"
                : "border-gray-300 dark:border-gray-600"
            }`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <svg className="mx-auto h-12 w-12 text-gray-400" stroke="currentColor" fill="none" viewBox="0 0 48 48">
              <path d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28m0 0l4 4m4-24h8m-4-4v8m-12 4h.02" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
              Drag and drop files here, or click to select
            </p>
            <div className="mt-4 flex gap-2 justify-center">
              <button
                onClick={handleFileSelect}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Select Files
              </button>
              <button
                onClick={handleFolderSelect}
                disabled={scanningFolder}
                className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 disabled:opacity-50"
              >
                {scanningFolder ? "Scanning..." : "Select Folder"}
              </button>
            </div>
          </div>

          {selectedFiles.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Selected Files ({selectedFiles.length})
              </h3>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {selectedFiles.map((file, index) => (
                  <div key={index} className="text-sm text-gray-600 dark:text-gray-400 truncate">
                    {file.split(/[\\/]/).pop()}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              Output Format
            </label>
            <select
              value={selectedFormat}
              onChange={(e) => setSelectedFormat(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            >
              <optgroup label="PDF">
                <option value="pdf">PDF</option>
              </optgroup>
              <optgroup label="Word">
                <option value="docx">Word (DOCX)</option>
                <option value="doc">Word 97-2003 (DOC)</option>
                <option value="odt">OpenDocument Text (ODT)</option>
                <option value="rtf">Rich Text Format (RTF)</option>
              </optgroup>
              <optgroup label="Excel">
                <option value="xlsx">Excel (XLSX)</option>
                <option value="xls">Excel 97-2003 (XLS)</option>
                <option value="ods">OpenDocument Spreadsheet (ODS)</option>
              </optgroup>
              <optgroup label="PowerPoint">
                <option value="pptx">PowerPoint (PPTX)</option>
                <option value="ppt">PowerPoint 97-2003 (PPT)</option>
                <option value="odp">OpenDocument Presentation (ODP)</option>
              </optgroup>
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              Output Directory
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={outputPath}
                readOnly
                placeholder="Select output directory..."
                className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white"
              />
              <button
                onClick={handleOutputPathSelect}
                className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700"
              >
                Browse
              </button>
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
              <input
                type="checkbox"
                checked={useDefaultPath}
                onChange={(e) => {
                  setUseDefaultPath(e.target.checked);
                  localStorage.setItem("document_use_default", e.target.checked.toString());
                  if (e.target.checked && outputPath) {
                    localStorage.setItem("document_default_path", outputPath);
                  }
                }}
                className="rounded"
              />
              Remember this path
            </label>
          </div>

          <button
            onClick={handleConvert}
            disabled={selectedFiles.length === 0 || !outputPath}
            className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Add to Queue
          </button>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Conversion Queue ({jobs.length})
            </h2>
            {jobs.some(j => j.status === "Completed" || j.status === "Failed") && (
              <button
                onClick={handleClearCompleted}
                className="text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
              >
                Clear Completed
              </button>
            )}
          </div>

          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {jobs.length === 0 ? (
              <p className="text-center text-gray-500 dark:text-gray-400 py-8">
                No conversion jobs yet
              </p>
            ) : (
              jobs.map((job) => (
                <div
                  key={job.id}
                  className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg space-y-2"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                        {job.input_path.split(/[\\/]/).pop()}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {job.input_format.toUpperCase()} → {job.output_format.toUpperCase()} • {formatFileSize(job.file_size)}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-1 text-xs font-medium rounded ${
                        job.status === "Completed"
                          ? "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400"
                          : job.status === "Failed"
                          ? "bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400"
                          : job.status === "Converting"
                          ? "bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400"
                          : "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-400"
                      }`}
                    >
                      {job.status}
                    </span>
                  </div>

                  {job.status === "Converting" && (
                    <div className="space-y-1">
                      <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                        <div
                          className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {Math.round(job.progress)}%
                      </p>
                    </div>
                  )}

                  {job.error_message && (
                    <p className="text-xs text-red-600 dark:text-red-400">
                      {job.error_message}
                    </p>
                  )}

                  <div className="flex gap-2">
                    {job.status === "Queued" && (
                      <button
                        onClick={() => handleStartConversion(job.id)}
                        className="text-xs px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700"
                      >
                        Start
                      </button>
                    )}
                    {job.status === "Completed" && (
                      <>
                        <button
                          onClick={() => handleOpenFile(job.output_path)}
                          className="text-xs px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700"
                        >
                          Open
                        </button>
                        <button
                          onClick={() => handleShowInExplorer(job.output_path)}
                          className="text-xs px-3 py-1 bg-gray-600 text-white rounded hover:bg-gray-700"
                        >
                          Show in Folder
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => handleRemoveJob(job.id)}
                      className="text-xs px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 ml-auto"
                    >
                      Remove
                    </button>
                  </div>

                  {job.completed_at && (
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Completed: {formatTime(job.completed_at)}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

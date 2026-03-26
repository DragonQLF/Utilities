"use client";
import React, { useState, useEffect } from "react";
import { universalInvoke } from "@/lib/api";

type ClipboardContent =
  | { type: "Text"; content: string }
  | { type: "Image"; base64_data: string; width: number; height: number }
  | { type: "Video"; base64_data: string; thumbnail: string | null; mime_type: string }
  | { type: "Gif"; base64_data: string; width: number; height: number }
  | { type: "Files"; paths: string[] };

interface ClipboardItem {
  id: string;
  content: ClipboardContent;
  timestamp: number;
  application: string | null;
}

export default function ClipboardPage() {
  const [history, setHistory] = useState<ClipboardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    loadHistory();
    const interval = setInterval(loadHistory, 1000); // Refresh every second
    return () => clearInterval(interval);
  }, []);

  const loadHistory = async () => {
    try {
      const items = await universalInvoke<ClipboardItem[]>("get_clipboard_history", { limit: 100 });
      setHistory(items);
      setLoading(false);
    } catch (error) {
      console.error("Failed to load clipboard history:", error);
      setLoading(false);
    }
  };

  const copyToClipboard = async (item: ClipboardItem) => {
    try {
      if (item.content.type === "Text") {
        // Try Web Clipboard API first (works on modern browsers)
        if (navigator.clipboard && navigator.clipboard.writeText) {
          try {
            await navigator.clipboard.writeText(item.content.content);
            console.log("✅ Copied to clipboard");
            return;
          } catch (clipboardError) {
            console.warn("Clipboard API failed, trying fallback:", clipboardError);
          }
        }
        
        // iOS Safari fallback using execCommand
        const textarea = document.createElement("textarea");
        textarea.value = item.content.content;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        
        try {
          const successful = document.execCommand("copy");
          if (successful) {
            console.log("✅ Copied to clipboard (fallback)");
          } else {
            // Last resort: Tauri invoke (desktop only)
            await universalInvoke("copy_to_clipboard", { content: item.content.content });
          }
        } finally {
          document.body.removeChild(textarea);
        }
      }
    } catch (error) {
      console.error("❌ Failed to copy to clipboard:", error);
    }
  };

  const clearHistory = async () => {
    try {
      await universalInvoke("clear_clipboard_history");
      setHistory([]);
    } catch (error) {
      console.error("Failed to clear history:", error);
    }
  };

  const filteredHistory = history.filter(item => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();

    if (item.content.type === "Text") {
      return item.content.content.toLowerCase().includes(query);
    }
    if (item.content.type === "Files") {
      return item.content.paths.some(path => path.toLowerCase().includes(query));
    }
    return false;
  });

  const formatTimestamp = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();

    if (diff < 60000) return "Just now";
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return date.toLocaleDateString();
  };

  if (loading) {
    return (
      <div className="p-6">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          Loading clipboard history...
        </h3>
      </div>
    );
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Clipboard History
        </h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          {history.length} items in history
        </p>
      </div>

      {/* Controls */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            placeholder="Search clipboard..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border-0 bg-gray-100 px-4 py-2.5 text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:text-white dark:placeholder-gray-400"
          />
          <svg
            className="absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>

        {/* Clear Button */}
        <button
          onClick={clearHistory}
          className="rounded-xl bg-red-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-600 focus:outline-none focus:ring-2 focus:ring-red-500 dark:bg-red-600 dark:hover:bg-red-700"
        >
          Clear History
        </button>
      </div>

      {/* Clipboard Items */}
      <div className="space-y-3">
        {filteredHistory.length === 0 ? (
          <div className="rounded-xl border-0 bg-gray-100 p-12 text-center dark:bg-gray-800">
            <svg
              className="mx-auto h-12 w-12 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <p className="mt-4 text-gray-600 dark:text-gray-400">
              {searchQuery ? "No matching items found" : "No clipboard history yet"}
            </p>
          </div>
        ) : (
          filteredHistory.map((item) => (
            <div
              key={item.id}
              className="group rounded-xl border-0 bg-gray-50 p-4 transition-all hover:bg-gray-100 dark:bg-gray-800/50 dark:hover:bg-gray-800"
            >
              <div className="flex items-start gap-4">
                {/* Icon */}
                <div className="flex-shrink-0">
                  {item.content.type === "Text" && (
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-900/20">
                      <svg
                        className="h-5 w-5 text-blue-600 dark:text-blue-400"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                        />
                      </svg>
                    </div>
                  )}
                  {item.content.type === "Image" && (
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-900/20">
                      <svg
                        className="h-5 w-5 text-purple-600 dark:text-purple-400"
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
                  )}
                  {item.content.type === "Video" && (
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-100 dark:bg-red-900/20">
                      <svg
                        className="h-5 w-5 text-red-600 dark:text-red-400"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                        />
                      </svg>
                    </div>
                  )}
                  {item.content.type === "Gif" && (
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-yellow-100 dark:bg-yellow-900/20">
                      <svg
                        className="h-5 w-5 text-yellow-600 dark:text-yellow-400"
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
                  )}
                  {item.content.type === "Files" && (
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-green-100 dark:bg-green-900/20">
                      <svg
                        className="h-5 w-5 text-green-600 dark:text-green-400"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                        />
                      </svg>
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="min-w-0 flex-1">
                  {item.content.type === "Text" && (
                    <div className="space-y-1">
                      <p className="text-sm text-gray-900 dark:text-white whitespace-pre-wrap break-words">
                        {item.content.content.length > 500
                          ? item.content.content.substring(0, 500) + "..."
                          : item.content.content}
                      </p>
                      {item.content.content.length > 500 && (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {item.content.content.length} characters total
                        </p>
                      )}
                    </div>
                  )}
                  {item.content.type === "Image" && (
                    <div className="space-y-2">
                      <p className="text-sm text-gray-900 dark:text-white">
                        Image ({item.content.width} × {item.content.height})
                      </p>
                      <img
                        src={`data:image/png;base64,${item.content.base64_data}`}
                        alt="Clipboard image"
                        className="max-h-48 rounded-lg border-2 border-black dark:border-white"
                      />
                    </div>
                  )}
                  {item.content.type === "Video" && (
                    <div className="space-y-2">
                      <p className="text-sm text-gray-900 dark:text-white">
                        Video ({item.content.mime_type})
                      </p>
                      {item.content.thumbnail ? (
                        <img
                          src={`data:image/png;base64,${item.content.thumbnail}`}
                          alt="Video thumbnail"
                          className="max-h-48 rounded-lg border-2 border-black dark:border-white"
                        />
                      ) : (
                        <video
                          src={`data:${item.content.mime_type};base64,${item.content.base64_data}`}
                          controls
                          className="max-h-48 rounded-lg border-2 border-black dark:border-white"
                        />
                      )}
                    </div>
                  )}
                  {item.content.type === "Gif" && (
                    <div className="space-y-2">
                      <p className="text-sm text-gray-900 dark:text-white">
                        GIF ({item.content.width} × {item.content.height})
                      </p>
                      <img
                        src={`data:image/gif;base64,${item.content.base64_data}`}
                        alt="Animated GIF"
                        className="max-h-48 rounded-lg border-2 border-black dark:border-white"
                      />
                    </div>
                  )}
                  {item.content.type === "Files" && (
                    <div className="space-y-1">
                      {item.content.paths.slice(0, 3).map((path, idx) => (
                        <p key={idx} className="truncate text-sm text-gray-900 dark:text-white">
                          {path}
                        </p>
                      ))}
                      {item.content.paths.length > 3 && (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          +{item.content.paths.length - 3} more files
                        </p>
                      )}
                    </div>
                  )}

                  {/* Metadata */}
                  <div className="mt-2 flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                    <span>{formatTimestamp(item.timestamp)}</span>
                    {item.application && <span>• {item.application}</span>}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex-shrink-0">
                  <button
                    onClick={() => copyToClipboard(item)}
                    className="rounded-lg bg-blue-500 p-2 text-white transition-opacity hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
                    title="Copy to clipboard"
                  >
                    <svg
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

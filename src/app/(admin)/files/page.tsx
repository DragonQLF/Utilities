"use client";

import React, { useState, useEffect } from "react";
import { universalInvoke, isTauriApp } from "@/lib/api";
import { FaFolder, FaFolderOpen } from "react-icons/fa";
import { FileIcon } from "@/components/file-explorer/FileIcon";

interface FileEntry {
  id: number;
  path: string;
  name: string;
  extension: string;
  size: number;
  modified: number;
  file_type: string;
}

interface SearchResult {
  file: FileEntry;
  score: number;
  highlights: string[];
}

interface DirectoryInfo {
  path: string;
  name: string;
  modified: number;
  size: number;
  file_count: number;
}

interface DirectoryListing {
  path: string;
  parent: string | null;
  directories: DirectoryInfo[];
  files: FileEntry[];
  total_size: number;
  file_count: number;
  dir_count: number;
}

interface FolderTreeNode {
  path: string;
  name: string;
  expanded: boolean;
  children?: FolderTreeNode[];
}

// Helper function to get file icon based on extension
const getFileIcon = (fileName: string, isFolder?: boolean) => {
  if (isFolder) return <FaFolder className="text-blue-500" size={20} />;
  return <FileIcon fileName={fileName} size={20} />;
};

export default function FilesPage() {
  // State
  const [currentPath, setCurrentPath] = useState("");
  const [listing, setListing] = useState<DirectoryListing | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [systemDirs, setSystemDirs] = useState<DirectoryInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [indexing, setIndexing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [folderTree, setFolderTree] = useState<FolderTreeNode[]>([]);
  const [selectedFile, setSelectedFile] = useState<FileEntry | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  useEffect(() => {
    loadSystemDirs();
  }, []);

  const loadSystemDirs = async () => {
    try {
      const dirs = await universalInvoke<DirectoryInfo[]>("get_system_directories");
      setSystemDirs(dirs);

      // Initialize folder tree with system directories
      const tree: FolderTreeNode[] = dirs.map((dir) => ({
        path: dir.path,
        name: dir.name,
        expanded: false,
      }));
      setFolderTree(tree);

      if (dirs.length > 0) {
        loadDirectory(dirs[0].path);
      }
    } catch (error) {
      console.error("Failed to load system directories:", error);
    }
  };

  const loadDirectory = async (path: string) => {
    setLoading(true);
    setSearchResults([]);
    try {
      const result = await universalInvoke<DirectoryListing>("list_directory", { path });
      setListing(result);
      setCurrentPath(path);
    } catch (error) {
      console.error("Failed to load directory:", error);
    } finally {
      setLoading(false);
    }
  };

  const toggleFolderExpand = async (node: FolderTreeNode) => {
    if (!node.expanded && !node.children) {
      // Load subdirectories
      try {
        const result = await universalInvoke<DirectoryListing>("list_directory", { path: node.path });
        node.children = result.directories.map((dir) => ({
          path: dir.path,
          name: dir.name,
          expanded: false,
        }));
      } catch (error) {
        console.error("Failed to load subdirectories:", error);
        return;
      }
    }

    node.expanded = !node.expanded;
    setFolderTree([...folderTree]);
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    setSearching(true);
    try {
      const query = {
        query: searchQuery,
        limit: 100,
      };

      const results = await universalInvoke<SearchResult[]>("search_files", { query });
      setSearchResults(results);
      setListing(null);
    } catch (error) {
      console.error("Search failed:", error);
    } finally {
      setSearching(false);
    }
  };

  const handleIndex = async (path: string) => {
    setIndexing(true);
    try {
      const count = await universalInvoke<number>("index_directory", { path });
      console.log(`✅ Successfully indexed ${count} files`);
    } catch (error) {
      console.error("Indexing failed:", error);
    } finally {
      setIndexing(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const openFile = async (path: string) => {
    if (isTauriApp()) {
      try {
        await universalInvoke("open_file", { filePath: path });
      } catch (error) {
        console.error("Failed to open file:", error);
      }
    }
  };

  const renderFolderTree = (nodes: FolderTreeNode[], level: number = 0) => {
    return nodes.map((node) => (
      <div key={node.path}>
        <div
          className={`flex items-center gap-2 px-2 py-1.5 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 rounded ${
            currentPath === node.path ? "bg-primary/10 text-primary" : ""
          }`}
          style={{ paddingLeft: `${level * 12 + 8}px` }}
          onClick={() => loadDirectory(node.path)}
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              toggleFolderExpand(node);
            }}
            className="flex-shrink-0"
          >
            <svg
              className={`h-4 w-4 transition-transform ${node.expanded ? "rotate-90" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <svg className="h-5 w-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
          </svg>
          <span className="text-sm truncate">{node.name}</span>
        </div>
        {node.expanded && node.children && renderFolderTree(node.children, level + 1)}
      </div>
    ));
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] gap-4">
      {/* Left Sidebar - Folder Tree */}
      <div className="w-64 flex-shrink-0 overflow-y-auto rounded-xl border border-stroke bg-white p-3 dark:border-strokedark dark:bg-boxdark">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-black dark:text-white">Folders</h3>
          <button
            onClick={() => currentPath && handleIndex(currentPath)}
            disabled={indexing}
            className="rounded p-1 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
            title="Index current directory"
          >
            {indexing ? (
              <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            ) : (
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            )}
          </button>
        </div>
        <div className="space-y-0.5">{renderFolderTree(folderTree)}</div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-hidden rounded-xl border border-stroke bg-white dark:border-strokedark dark:bg-boxdark">
        {/* Toolbar */}
        <div className="border-b border-stroke p-4 dark:border-strokedark">
          <div className="mb-3 flex items-center gap-2">
            {/* Breadcrumb */}
            <div className="flex-1 flex items-center gap-2 text-sm">
              {listing?.parent && (
                <button
                  onClick={() => loadDirectory(listing.parent!)}
                  className="rounded p-1 hover:bg-gray-100 dark:hover:bg-gray-800"
                  title="Go up"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                </button>
              )}
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
              </svg>
              <span className="font-mono text-xs text-gray-600 dark:text-gray-400 truncate">{currentPath}</span>
            </div>

            {/* View Toggle */}
            <div className="flex gap-1 rounded-lg border border-stroke p-1 dark:border-strokedark">
              <button
                onClick={() => setViewMode("list")}
                className={`rounded p-1 ${viewMode === "list" ? "bg-primary text-white" : "hover:bg-gray-100 dark:hover:bg-gray-800"}`}
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              <button
                onClick={() => setViewMode("grid")}
                className={`rounded p-1 ${viewMode === "grid" ? "bg-primary text-white" : "hover:bg-gray-100 dark:hover:bg-gray-800"}`}
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                </svg>
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              placeholder="Search files..."
              className="flex-1 rounded-lg border border-stroke bg-transparent px-3 py-2 text-sm outline-none focus:border-primary dark:border-strokedark"
            />
            <button
              onClick={handleSearch}
              disabled={searching}
              className="rounded-lg bg-primary px-4 py-2 text-sm text-white hover:bg-primary/90 disabled:opacity-50"
            >
              {searching ? "Searching..." : "Search"}
            </button>
            {searchResults.length > 0 && (
              <button
                onClick={() => {
                  setSearchResults([]);
                  setSearchQuery("");
                  if (currentPath) loadDirectory(currentPath);
                }}
                className="rounded-lg border border-stroke px-4 py-2 text-sm hover:bg-gray-100 dark:border-strokedark dark:hover:bg-gray-800"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* File List/Grid */}
        <div className="h-[calc(100%-140px)] overflow-y-auto p-4">
          {loading || searching ? (
            <div className="flex h-full items-center justify-center">
              <div className="text-center">
                <svg className="mx-auto h-8 w-8 animate-spin text-primary" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">{searching ? "Searching..." : "Loading..."}</p>
              </div>
            </div>
          ) : searchResults.length > 0 ? (
            // Search Results
            <div className="space-y-1">
              <h3 className="mb-2 text-sm font-semibold text-black dark:text-white">
                Search Results ({searchResults.length})
              </h3>
              {searchResults.map((result) => (
                <div
                  key={result.file.path}
                  onClick={() => {
                    setSelectedFile(result.file);
                    openFile(result.file.path);
                  }}
                  className={`flex items-center gap-3 rounded-lg p-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 ${
                    selectedFile?.path === result.file.path ? "bg-primary/10" : ""
                  }`}
                >
                  <div className="text-gray-600 dark:text-gray-400">{getFileIcon(result.file.name)}</div>
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-sm font-medium text-black dark:text-white">{result.file.name}</p>
                    <p className="truncate text-xs text-gray-500 dark:text-gray-400">{result.file.path}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-600 dark:text-gray-400">{formatBytes(result.file.size)}</p>
                    <p className="text-xs text-gray-500">Score: {result.score.toFixed(1)}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : listing ? (
            // Directory Listing
            <div>
              {/* Folders */}
              {listing.directories.length > 0 && (
                <div className="mb-4">
                  <h3 className="mb-2 text-sm font-semibold text-black dark:text-white">
                    Folders ({listing.dir_count})
                  </h3>
                  <div className={viewMode === "grid" ? "grid grid-cols-4 gap-2" : "space-y-1"}>
                    {listing.directories.map((dir) => (
                      <div
                        key={dir.path}
                        onDoubleClick={() => loadDirectory(dir.path)}
                        className="flex items-center gap-3 rounded-lg p-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800"
                      >
                        {getFileIcon("", true)}
                        <span className="truncate text-sm text-black dark:text-white">{dir.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Files */}
              <div>
                <h3 className="mb-2 text-sm font-semibold text-black dark:text-white">
                  Files ({listing.file_count}) - {formatBytes(listing.total_size)}
                </h3>
                <div className={viewMode === "grid" ? "grid grid-cols-4 gap-2" : "space-y-1"}>
                  {listing.files.map((file) => (
                    <div
                      key={file.path}
                      onClick={() => {
                        setSelectedFile(file);
                        openFile(file.path);
                      }}
                      className={`flex items-center gap-3 rounded-lg p-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 ${
                        selectedFile?.path === file.path ? "bg-primary/10" : ""
                      }`}
                    >
                      <div className="text-gray-600 dark:text-gray-400">{getFileIcon(file.name)}</div>
                      <div className="flex-1 min-w-0">
                        <p className="truncate text-sm text-black dark:text-white">{file.name}</p>
                        {viewMode === "list" && (
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {formatBytes(file.size)} • {formatDate(file.modified)}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                  {listing.files.length === 0 && (
                    <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">No files in this directory</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center">
              <div className="text-center">
                <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                </svg>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">Select a folder to browse</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

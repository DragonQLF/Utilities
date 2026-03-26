"use client";
import React, { useState, useMemo } from "react";
import { DesktopOnly } from "@/components/DesktopOnly";
import Badge from "../ui/badge/Badge";
import { useProcessList, ProcessInfo } from "@/hooks/useProcessList";
import { Table, TableHeader, TableBody, TableRow, TableCell } from "../ui/table";

export default function ProcessManager() {
  return (
    <DesktopOnly>
      <ProcessManagerContent />
    </DesktopOnly>
  );
}

function ProcessManagerContent() {
  const { processes, loading, killProcess } = useProcessList(2000);
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [processesPerPage] = useState(15);
  const [selectedProcess, setSelectedProcess] = useState<ProcessInfo | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  // Filter processes by search term and status
  const filteredProcesses = useMemo(() => {
    return processes.filter((process) => {
      const matchesSearch = process.name.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = selectedStatus === "all" || process.status.toLowerCase() === selectedStatus.toLowerCase();
      return matchesSearch && matchesStatus;
    });
  }, [processes, searchTerm, selectedStatus]);

  // Sort by CPU usage (highest first)
  const sortedProcesses = useMemo(() => {
    return [...filteredProcesses].sort((a, b) => b.cpu - a.cpu);
  }, [filteredProcesses]);

  // Pagination
  const totalPages = Math.ceil(sortedProcesses.length / processesPerPage);
  const startIndex = (currentPage - 1) * processesPerPage;
  const endIndex = startIndex + processesPerPage;
  const currentProcesses = sortedProcesses.slice(startIndex, endIndex);

  const handleTerminateProcess = async (pid: number, name: string) => {
    if (confirm(`Are you sure you want to terminate ${name} (PID: ${pid})?`)) {
      try {
        await killProcess(pid);
      } catch (err) {
        alert(`Failed to terminate process: ${err}`);
      }
    }
  };

  const handleProcessDetails = (process: ProcessInfo) => {
    setSelectedProcess(process);
    setShowDetails(true);
  };

  const formatMemory = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  };

  const formatRuntime = (seconds?: number) => {
    if (!seconds) return "0h 0m 0s";
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hours}h ${minutes}m ${secs}s`;
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case "running": return "success";
      case "sleeping": return "warning";
      case "idle": return "light";
      case "zombie": return "error";
      default: return "light";
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="mb-6 flex items-center justify-between">
          <div className="h-7 w-48 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
          <div className="flex gap-2">
            <div className="h-10 w-64 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700"></div>
            <div className="h-10 w-32 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700"></div>
          </div>
        </div>
        <div className="space-y-3">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="flex items-center gap-4 py-3">
              <div className="h-6 w-6 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700"></div>
              <div className="h-4 w-48 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
              <div className="h-4 w-16 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
              <div className="h-4 w-20 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
              <div className="ml-auto flex gap-2">
                <div className="h-8 w-8 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700"></div>
                <div className="h-8 w-8 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700"></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          Process Manager
        </h3>
        <span className="text-sm text-gray-500 dark:text-gray-400">
          Monitor and manage running processes
        </span>
      </div>

      {/* Controls */}
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[200px]">
          <input
            type="text"
            placeholder="Search processes..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full rounded-lg border-0 bg-transparent px-3 py-1.5 text-sm text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none dark:text-white dark:placeholder-gray-500"
          />
        </div>
        
        <select
          value={selectedStatus}
          onChange={(e) => {
            setSelectedStatus(e.target.value);
            setCurrentPage(1);
          }}
          className="rounded-lg border-0 bg-transparent px-3 py-1.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none dark:text-white"
        >
          <option value="all">All Statuses</option>
          <option value="running">Running</option>
          <option value="sleeping">Sleeping</option>
          <option value="idle">Idle</option>
        </select>

        <select
          value={processesPerPage}
          onChange={(e) => {
            setCurrentPage(1);
          }}
          className="rounded-lg border-0 bg-transparent px-3 py-1.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none dark:text-white"
        >
          <option value={15}>15 per page</option>
          <option value={25}>25 per page</option>
          <option value={50}>50 per page</option>
          <option value={100}>100 per page</option>
        </select>
      </div>

      {/* Process Table */}
      <div className="overflow-x-auto">
        <div className="min-w-full max-w-6xl">
          <Table>
            <TableHeader>
              <TableRow>
                <TableCell className="w-48 px-3 py-3 text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Process Name</TableCell>
                <TableCell className="w-16 px-3 py-3 text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">PID</TableCell>
                <TableCell className="w-20 px-3 py-3 text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Status</TableCell>
                <TableCell className="w-16 px-3 py-3 text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">User</TableCell>
                <TableCell className="w-14 px-3 py-3 text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">CPU %</TableCell>
                <TableCell className="w-16 px-3 py-3 text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">RAM</TableCell>
                <TableCell className="w-16 px-3 py-3 text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">VIRT</TableCell>
                <TableCell className="w-20 px-3 py-3 text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Disk R/W</TableCell>
                <TableCell className="w-20 px-3 py-3 text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Run Time</TableCell>
                <TableCell className="w-20 px-3 py-3 text-right text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Actions</TableCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {currentProcesses.map((process, index) => (
                <TableRow 
                  key={process.pid} 
                  className="hover:bg-gray-50 dark:hover:bg-gray-800/50"
                >
                  <TableCell className="w-48 px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800 flex-shrink-0">
                        <svg
                          className="h-4 w-4 text-gray-600 dark:text-gray-400"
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
                      <button
                        onClick={() => handleProcessDetails(process)}
                        className="font-medium text-gray-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 text-sm truncate text-left flex-1"
                        title={process.name}
                      >
                        {process.name}
                      </button>
                    </div>
                  </TableCell>
                  <TableCell className="w-16 px-3 py-3 font-mono text-xs text-gray-700 dark:text-gray-300">
                    {process.pid}
                  </TableCell>
                  <TableCell className="w-20 px-3 py-3">
                    <Badge color={getStatusColor(process.status)} size="sm">
                      {process.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="w-16 px-3 py-3 text-sm text-gray-700 dark:text-gray-300 truncate">
                    {process.user || "N/A"}
                  </TableCell>
                  <TableCell className="w-14 px-3 py-3">
                    <span
                      className={`inline-flex font-semibold text-sm ${
                        process.cpu > 10
                          ? "text-red-600 dark:text-red-400"
                          : process.cpu > 5
                          ? "text-yellow-600 dark:text-yellow-400"
                          : "text-green-600 dark:text-green-400"
                      }`}
                    >
                      {process.cpu.toFixed(1)}%
                    </span>
                  </TableCell>
                  <TableCell className="w-16 px-3 py-3 text-sm text-gray-700 dark:text-gray-300 font-mono">
                    {formatMemory(process.memory * 1024 * 1024)}
                  </TableCell>
                  <TableCell className="w-16 px-3 py-3 text-sm text-gray-700 dark:text-gray-300 font-mono">
                    {process.virtual_memory ? formatMemory(process.virtual_memory) : "N/A"}
                  </TableCell>
                  <TableCell className="w-20 px-3 py-3 text-sm text-gray-700 dark:text-gray-300 font-mono">
                    {process.disk_read !== undefined && process.disk_write !== undefined
                      ? `${process.disk_read.toFixed(1)}/${process.disk_write.toFixed(1)} MB`
                      : "0.0/0.0 MB"}
                  </TableCell>
                  <TableCell className="w-20 px-3 py-3 text-sm text-gray-700 dark:text-gray-300">
                    {process.run_time || formatRuntime()}
                  </TableCell>
                  <TableCell className="w-20 px-3 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => handleProcessDetails(process)}
                        className="inline-flex items-center justify-center rounded-lg bg-blue-100 p-1.5 text-blue-600 transition-colors hover:bg-blue-200 dark:bg-blue-900/20 dark:text-blue-400 dark:hover:bg-blue-900/40 flex-shrink-0"
                        title="View Details"
                      >
                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </button>
                      <button
                        onClick={() => handleTerminateProcess(process.pid, process.name)}
                        className="inline-flex items-center justify-center rounded-lg bg-red-100 p-1.5 text-red-600 transition-colors hover:bg-red-200 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/40 flex-shrink-0"
                        title="Terminate Process"
                      >
                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Pagination */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-gray-200 pt-4 dark:border-gray-800">
        <div className="text-sm text-gray-500 dark:text-gray-400">
          Page {currentPage} of {totalPages} ({sortedProcesses.length} processes)
        </div>
        
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentPage(1)}
            disabled={currentPage === 1}
            className="rounded-lg bg-gray-100 px-3 py-1 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700"
          >
            &lt;&lt;
          </button>
          <button
            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
            className="rounded-lg bg-gray-100 px-3 py-1 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700"
          >
            &lt;
          </button>
          <span className="px-3 py-1 text-sm text-gray-600 dark:text-gray-400">
            {currentPage}
          </span>
          <button
            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
            disabled={currentPage === totalPages}
            className="rounded-lg bg-gray-100 px-3 py-1 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700"
          >
            &gt;
          </button>
          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={currentPage === totalPages}
            className="rounded-lg bg-gray-100 px-3 py-1 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700"
          >
            &gt;&gt;
          </button>
        </div>
      </div>

      {/* Process Details Modal */}
      {showDetails && selectedProcess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-2xl rounded-lg bg-white p-6 dark:bg-gray-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                Process Details: {selectedProcess.name}
              </h3>
              <button
                onClick={() => setShowDetails(false)}
                className="rounded-lg bg-gray-100 p-2 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-sm text-gray-500 dark:text-gray-400">Process ID</span>
                <p className="font-mono text-sm text-gray-900 dark:text-white">{selectedProcess.pid}</p>
              </div>
              <div>
                <span className="text-sm text-gray-500 dark:text-gray-400">Status</span>
                <p className="text-sm text-gray-900 dark:text-white">{selectedProcess.status}</p>
              </div>
              <div>
                <span className="text-sm text-gray-500 dark:text-gray-400">CPU Usage</span>
                <p className="text-sm text-gray-900 dark:text-white">{selectedProcess.cpu.toFixed(2)}%</p>
              </div>
              <div>
                <span className="text-sm text-gray-500 dark:text-gray-400">Memory Usage</span>
                <p className="text-sm text-gray-900 dark:text-white">{formatMemory(selectedProcess.memory * 1024 * 1024)}</p>
              </div>
              <div>
                <span className="text-sm text-gray-500 dark:text-gray-400">Virtual Memory</span>
                <p className="text-sm text-gray-900 dark:text-white">
                  {selectedProcess.virtual_memory ? formatMemory(selectedProcess.virtual_memory) : "N/A"}
                </p>
              </div>
              <div>
                <span className="text-sm text-gray-500 dark:text-gray-400">User</span>
                <p className="text-sm text-gray-900 dark:text-white">{selectedProcess.user || "N/A"}</p>
              </div>
              <div>
                <span className="text-sm text-gray-500 dark:text-gray-400">Disk Read/Write</span>
                <p className="text-sm text-gray-900 dark:text-white">
                  {selectedProcess.disk_read !== undefined && selectedProcess.disk_write !== undefined
                    ? `${selectedProcess.disk_read.toFixed(1)}/${selectedProcess.disk_write.toFixed(1)} MB`
                    : "0.0/0.0 MB"}
                </p>
              </div>
              <div>
                <span className="text-sm text-gray-500 dark:text-gray-400">Run Time</span>
                <p className="text-sm text-gray-900 dark:text-white">{selectedProcess.run_time || "N/A"}</p>
              </div>
              {selectedProcess.command && (
                <div className="col-span-2">
                  <span className="text-sm text-gray-500 dark:text-gray-400">Command</span>
                  <p className="font-mono text-sm text-gray-900 dark:text-white break-all">{selectedProcess.command}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

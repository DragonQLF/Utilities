/**
 * API utility that detects runtime environment and routes calls appropriately
 * - In Tauri: uses invoke() to call Rust commands directly
 * - In Browser: uses fetch() to call HTTP API endpoints
 */

import { invoke } from "@tauri-apps/api/core";

// Detect if running in Tauri or browser
export const isTauriApp = (): boolean => {
  if (typeof window === "undefined") return false;
  return "__TAURI_INTERNALS__" in window;
};

// Get the base URL for API calls when in browser mode
export const getApiBaseUrl = (): string => {
  if (typeof window === "undefined") return "";
  // When running in browser (phone), use the current host
  return window.location.origin;
};

/**
 * Universal API call - automatically routes to Tauri or HTTP based on runtime
 */
export async function universalInvoke<T>(
  command: string,
  args?: Record<string, unknown>
): Promise<T> {
  if (isTauriApp()) {
    // Running in Tauri desktop app - use direct invoke
    return invoke<T>(command, args);
  } else {
    // Running in browser (phone) - use HTTP API
    return httpInvoke<T>(command, args);
  }
}

/**
 * HTTP-based invoke for browser clients (phones)
 * Maps Tauri commands to HTTP API endpoints
 */
async function httpInvoke<T>(
  command: string,
  args?: Record<string, unknown>
): Promise<T> {
  const baseUrl = getApiBaseUrl();

  // Map Tauri commands to HTTP endpoints
  const endpointMap: Record<string, { method: string; path: string }> = {
    // Phone link commands
    start_phone_link: { method: "POST", path: "/api/phone/start" },
    stop_phone_link: { method: "POST", path: "/api/phone/stop" },
    get_phone_link_status: { method: "GET", path: "/api/phone/status" },
    generate_phone_qr: { method: "GET", path: "/api/qr" },
    get_paired_devices: { method: "GET", path: "/api/devices" },
    remove_paired_device: { method: "POST", path: "/api/phone/remove-device" },

    // Clipboard commands
    get_clipboard_text: { method: "GET", path: "/api/clipboard" },
    set_clipboard_text: { method: "POST", path: "/api/clipboard" },
    get_clipboard_history: { method: "GET", path: "/api/clipboard/history" },
    clear_clipboard_history: { method: "POST", path: "/api/clipboard/clear" },
    copy_to_clipboard: { method: "POST", path: "/api/clipboard" },

    // System info commands
    get_system_info: { method: "GET", path: "/api/system/info" },
    get_system_vitals: { method: "GET", path: "/api/system/vitals" },
    get_disk_usage: { method: "GET", path: "/api/system/disks" },
    get_disk_list: { method: "GET", path: "/api/system/disks" },
    get_network_info: { method: "GET", path: "/api/system/network" },
    get_process_list: { method: "GET", path: "/api/system/processes" },
    get_performance_history: { method: "GET", path: "/api/system/performance" },
    kill_process: { method: "POST", path: "/api/system/kill-process" },

    // Media converter commands
    get_media_jobs: { method: "GET", path: "/api/media/jobs" },
    get_conversion_jobs: { method: "GET", path: "/api/media/jobs" },
    get_media_formats: { method: "GET", path: "/api/media/formats" },

    // Downloader commands
    get_downloader_jobs: { method: "GET", path: "/api/downloader/jobs" },
    get_download_jobs: { method: "GET", path: "/api/downloader/jobs" },

    // Settings commands (desktop-only, will need special handling)
    set_autostart: { method: "POST", path: "/api/settings/autostart" },
    get_autostart_status: { method: "GET", path: "/api/settings/autostart" },

    // File explorer commands
    search_files: { method: "POST", path: "/api/files/search" },
    fuzzy_search_files: { method: "POST", path: "/api/files/fuzzy-search" },
    list_directory: { method: "POST", path: "/api/files/list" },
    index_directory: { method: "POST", path: "/api/files/index" },
    get_system_directories: { method: "GET", path: "/api/files/system-dirs" },
    get_file_stats: { method: "GET", path: "/api/files/stats" },

    // Add more command mappings as needed
  };

  const endpoint = endpointMap[command];
  if (!endpoint) {
    throw new Error(`Command "${command}" not available in browser mode`);
  }

  const url = `${baseUrl}${endpoint.path}`;
  const options: RequestInit = {
    method: endpoint.method,
    headers: {
      "Content-Type": "application/json",
    },
  };

  if (args && endpoint.method !== "GET") {
    options.body = JSON.stringify(args);
  }

  const response = await fetch(url, options);

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`API call failed: ${error}`);
  }

  return response.json();
}

/**
 * Clipboard utilities
 */
export const clipboard = {
  async getText(): Promise<string> {
    if (isTauriApp()) {
      return invoke<string>("get_clipboard_text");
    } else {
      const response = await fetch(`${getApiBaseUrl()}/api/clipboard`);
      const data = await response.json();
      return data.content;
    }
  },

  async setText(text: string): Promise<void> {
    if (isTauriApp()) {
      return invoke("set_clipboard_text", { text });
    } else {
      await fetch(`${getApiBaseUrl()}/api/clipboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });
    }
  },

  /**
   * Copy text to clipboard (works in both Tauri and browser)
   */
  async copy(text: string): Promise<void> {
    if (isTauriApp()) {
      return this.setText(text);
    } else if (navigator.clipboard) {
      // Use browser clipboard API if available
      return navigator.clipboard.writeText(text);
    } else {
      // Fallback to server clipboard
      return this.setText(text);
    }
  },
};

/**
 * File upload utility for browser mode
 */
export async function uploadFile(file: File, deviceId?: string): Promise<{
  status: string;
  filename: string;
  path: string;
}> {
  const formData = new FormData();
  formData.append("file", file);
  if (deviceId) {
    formData.append("device_id", deviceId);
  }

  const response = await fetch(`${getApiBaseUrl()}/api/upload`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error("Upload failed");
  }

  return response.json();
}

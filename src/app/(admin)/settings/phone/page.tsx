"use client";

import React, { useEffect, useState } from "react";
import { universalInvoke } from "@/lib/api";
import DOMPurify from "dompurify";

interface PhoneStatus {
  running: boolean;
  ip: string;
  port: number;
  url: string;
}

interface PairedDevice {
  id: string;
  name: string;
  device_type: string;
  status: string;
  paired_at: number;
  last_connected: number | null;
  ip_address: string | null;
}

export default function PhoneSettingsPage() {
  const [status, setStatus] = useState<PhoneStatus | null>(null);
  const [qrCode, setQrCode] = useState<string>("");
  const [devices, setDevices] = useState<PairedDevice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Load initial status
  useEffect(() => {
    loadStatus();
    loadDevices();
  }, []);
  
  // WebSocket connection for real-time device updates
  useEffect(() => {
    if (!status?.running) return;
    
    const ws = new WebSocket(`ws://${status.ip}:${status.port}/ws`);
    
    ws.onopen = () => {
      console.log("📱 WebSocket connected for device updates");
    };
    
    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        
        if (message.type === "device_added") {
          console.log("📱 Device added:", message.data);
          loadDevices();
        } else if (message.type === "device_removed") {
          console.log("📱 Device removed:", message.data);
          loadDevices();
        } else if (message.type === "device_list") {
          console.log("📱 Initial device list received");
          setDevices(message.devices);
        }
      } catch (err) {
        console.error("Failed to parse WebSocket message:", err);
      }
    };
    
    ws.onerror = (error) => {
      console.error("WebSocket error:", error);
    };
    
    ws.onclose = () => {
      console.log("📱 WebSocket disconnected");
    };
    
    return () => {
      ws.close();
    };
  }, [status?.running, status?.ip, status?.port]);

  const loadStatus = async () => {
    try {
      const result = await universalInvoke<PhoneStatus>("get_phone_link_status");
      setStatus(result);
      if (result.running) {
        loadQrCode();
      }
    } catch (err) {
      console.error("Failed to load status:", err);
    }
  };

  const loadQrCode = async () => {
    try {
      const svg = await universalInvoke<string>("generate_phone_qr");
      // Sanitize SVG from trusted backend source
      const sanitized = DOMPurify.sanitize(svg, {
        USE_PROFILES: { svg: true, svgFilters: true }
      });
      setQrCode(sanitized);
    } catch (err) {
      console.error("Failed to load QR code:", err);
    }
  };

  const loadDevices = async () => {
    try {
      const result = await universalInvoke<PairedDevice[]>("get_paired_devices");
      setDevices(result);
    } catch (err) {
      console.error("Failed to load devices:", err);
    }
  };

  const handleStartServer = async () => {
    setLoading(true);
    setError("");
    try {
      await universalInvoke("start_phone_link");
      await loadStatus();
      await loadQrCode();
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleStopServer = async () => {
    setLoading(true);
    setError("");
    try {
      await universalInvoke("stop_phone_link");
      await loadStatus();
      setQrCode("");
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveDevice = async (deviceId: string) => {
    try {
      await universalInvoke("remove_paired_device", { deviceId });
      await loadDevices();
      // Show success feedback
      console.log(`Device ${deviceId} removed successfully`);
    } catch (err) {
      console.error("Failed to remove device:", err);
      setError(String(err));
    }
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleString();
  };

  return (
    <div className="mx-auto w-full max-w-[1170px]">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          Phone Communication
        </h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Configure phone-to-desktop communication and file sharing
        </p>
      </div>

      {/* Server Status Card */}
      <div className="mb-6 rounded-xl bg-transparent p-6 border-0">
        <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-white">
          Server Status
        </h2>

        {error && (
          <div className="mb-4 rounded-lg bg-red-50 p-4 dark:bg-red-900/20">
            <p className="text-sm text-red-800 dark:text-red-300">{error}</p>
          </div>
        )}

        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-600 dark:text-gray-400">Status</p>
            <p className="text-lg font-semibold text-black dark:text-white">
              {status?.running ? (
                <span className="text-green-600 dark:text-green-400">
                  🟢 Running
                </span>
              ) : (
                <span className="text-gray-600 dark:text-gray-400">
                  ⚫ Stopped
                </span>
              )}
            </p>
          </div>

          {status?.running && (
            <div className="text-right">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Server URL
              </p>
              <p className="font-mono text-lg font-semibold text-black dark:text-white">
                {status.url}
              </p>
            </div>
          )}
        </div>

        <div className="flex gap-3">
          {!status?.running ? (
            <button
              onClick={handleStartServer}
              disabled={loading}
              className="rounded-lg bg-blue-600 dark:bg-blue-500 px-6 py-2.5 text-white hover:bg-blue-700 dark:hover:bg-blue-600 disabled:opacity-50 transition-colors"
            >
              {loading ? "Starting..." : "Start Server"}
            </button>
          ) : (
            <button
              onClick={handleStopServer}
              disabled={loading}
              className="rounded-lg bg-red-600 dark:bg-red-500 px-6 py-2.5 text-white hover:bg-red-700 dark:hover:bg-red-600 disabled:opacity-50 transition-colors"
            >
              {loading ? "Stopping..." : "Stop Server"}
            </button>
          )}
        </div>
      </div>

      {/* QR Code Card */}
      {status?.running && qrCode && (
        <div className="mb-6 rounded-xl bg-transparent p-6 border-0">
          <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-white">
            Pairing QR Code
          </h2>
          <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">
            Scan this QR code with your phone to pair it with this computer.
            The code expires after 5 minutes.
          </p>
          <div className="flex justify-center rounded-lg bg-transparent p-4 border-0">
            {/* SVG generated by trusted Rust backend and sanitized with DOMPurify */}
            <div dangerouslySetInnerHTML={{ __html: qrCode }} />
          </div>
          <div className="mt-4 rounded-lg bg-blue-50 p-4 dark:bg-blue-900/20">
            <p className="text-sm text-blue-800 dark:text-blue-300">
              <strong>How to pair:</strong>
            </p>
            <ol className="mt-2 list-inside list-decimal space-y-1 text-sm text-blue-800 dark:text-blue-300">
              <li>Open your phone&apos;s camera or QR code scanner</li>
              <li>Scan the QR code above</li>
              <li>Open the link in your browser</li>
              <li>Enter a device name and tap &quot;Pair&quot;</li>
            </ol>
          </div>
        </div>
      )}

      {/* Paired Devices Card */}
      <div className="rounded-xl bg-transparent p-6 border-0">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
            Paired Devices
          </h2>
          <button
            onClick={loadDevices}
            className="text-sm text-primary hover:underline"
          >
            Refresh
          </button>
        </div>

        {devices.length === 0 ? (
          <div className="py-8 text-center">
            <svg
              className="mx-auto mb-4 h-16 w-16 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"
              />
            </svg>
            <p className="text-gray-600 dark:text-gray-400">
              No devices paired yet
            </p>
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-500">
              Start the server and scan the QR code to pair a device
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {devices.map((device) => (
              <div
                key={device.id}
                className="flex items-center justify-between rounded-lg border-0 p-4"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <h3 className="font-semibold text-gray-900 dark:text-white">
                      {device.name}
                    </h3>
                    <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                      {device.device_type}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        device.status === "connected"
                          ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300"
                          : "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300"
                      }`}
                    >
                      {device.status}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 text-sm text-gray-600 dark:text-gray-400">
                    <p>Paired: {formatDate(device.paired_at)}</p>
                    {device.last_connected && (
                      <p>
                        Last connected: {formatDate(device.last_connected)}
                      </p>
                    )}
                    {device.ip_address && <p>IP: {device.ip_address}</p>}
                  </div>
                </div>
                <button
                  onClick={() => handleRemoveDevice(device.id)}
                  className="ml-4 rounded-lg bg-red-50 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-100 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/30"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Feature Info */}
      <div className="mt-6 rounded-xl bg-transparent p-6 border-0">
        <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-white">
          Available Features
        </h2>
        <ul className="list-inside list-disc space-y-2 text-sm text-gray-600 dark:text-gray-400">
          <li>✅ QR code pairing for secure connections</li>
          <li>✅ Device discovery and persistent pairing</li>
          <li>✅ File upload via WebSocket</li>
          <li>✅ HTTP file server for media sharing</li>
          <li>✅ Real-time WebSocket communication</li>
          <li>🔄 Remote control functionality (coming soon)</li>
        </ul>
      </div>
    </div>
  );
}

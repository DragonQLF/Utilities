"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

export function PhonePairingHandler() {
  const searchParams = useSearchParams();

  useEffect(() => {
    const pairCode = searchParams?.get("pair");
    if (pairCode) {
      handlePairing(pairCode);
    }
  }, [searchParams]);

  const handlePairing = async (code: string) => {
    try {
      // Generate or retrieve device ID
      let deviceId = localStorage.getItem("device_id");
      if (!deviceId) {
        deviceId = "device_" + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
        localStorage.setItem("device_id", deviceId);
      }

      // Detect device info
      const userAgent = navigator.userAgent;
      const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent);

      let deviceType = "browser";
      let deviceName = "Browser";

      if (isMobile) {
        if (/iPhone|iPad|iPod/i.test(userAgent)) {
          deviceType = "ios";
          deviceName = "iOS Device";
        } else if (/Android/i.test(userAgent)) {
          deviceType = "android";
          deviceName = "Android Device";
        } else {
          deviceType = "phone";
          deviceName = "Mobile Device";
        }
      }

      // Send pairing request
      const response = await fetch("/api/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pairing_code: code,
          device_name: deviceName,
          device_type: deviceType,
          device_id: deviceId,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        console.log("Device paired successfully:", data);

        // Remove pair parameter from URL
        window.history.replaceState({}, document.title, window.location.pathname);

        // Show success message
        alert("✅ Device paired successfully! You can now access your desktop from this device.");

        // Refresh to load normal app
        window.location.reload();
      } else {
        const error = await response.text();
        console.error("Pairing failed:", error);
        alert("❌ Pairing failed: " + error);
      }
    } catch (error) {
      console.error("Pairing error:", error);
      alert("❌ Failed to pair device. Please try again.");
    }
  };

  return null; // This component doesn't render anything
}

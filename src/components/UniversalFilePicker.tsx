"use client";

import React, { useRef, useState } from "react";
import { isTauriApp, uploadFile } from "@/lib/api";

interface UniversalFilePickerProps {
  onFilesSelected: (files: string[]) => void;
  accept?: string;
  multiple?: boolean;
  directory?: boolean;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Universal file picker that works on both desktop and phone
 * - Desktop: Uses Tauri file dialog, returns file paths
 * - Phone: Uses HTML input, uploads files, returns server paths
 */
export function UniversalFilePicker({
  onFilesSelected,
  accept,
  multiple = false,
  directory = false,
  disabled = false,
  className = "",
  children,
}: UniversalFilePickerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleClick = async () => {
    if (isTauriApp()) {
      // Desktop: Use Tauri dialog
      try {
        const { open } = await import("@tauri-apps/plugin-dialog");
        const selected = await open({
          multiple,
          directory,
          filters: accept ? [{
            name: "Files",
            extensions: accept.split(",").map(ext => ext.trim().replace(".", ""))
          }] : undefined,
        });

        if (selected) {
          const files = Array.isArray(selected) ? selected : [selected];
          onFilesSelected(files);
        }
      } catch (error) {
        console.error("File selection failed:", error);
      }
    } else {
      // Phone: Use HTML file input
      fileInputRef.current?.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploading(true);
    try {
      // Upload files to server
      const uploadedPaths: string[] = [];
      for (const file of files) {
        const result = await uploadFile(file);
        uploadedPaths.push(result.path);
      }

      onFilesSelected(uploadedPaths);
    } catch (error) {
      console.error("File upload error:", error);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  return (
    <>
      <button
        onClick={handleClick}
        disabled={disabled || uploading}
        className={className}
        type="button"
      >
        {uploading ? "Uploading..." : children}
      </button>
      {!isTauriApp() && (
        <input
          ref={fileInputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleFileChange}
          className="hidden"
          {...(directory ? { webkitdirectory: "", directory: "" } as any : {})}
        />
      )}
    </>
  );
}

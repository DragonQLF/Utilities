"use client";
import React, { useRef } from "react";
import { isTauriApp } from "@/lib/api";

interface FileSelectorProps {
  onFilesSelected: (files: string[] | File[]) => void;
  accept?: string;
  multiple?: boolean;
  directory?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function FileSelector({
  onFilesSelected,
  accept,
  multiple = false,
  directory = false,
  children,
  className = "",
}: FileSelectorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onFilesSelected(files);
    }
    // Reset input so same file can be selected again
    e.target.value = "";
  };

  return (
    <>
      <button onClick={handleClick} className={className} type="button">
        {children}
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

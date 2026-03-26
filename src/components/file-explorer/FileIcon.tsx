import React from 'react';
import { FileIcon as ReactFileIcon, defaultStyles } from 'react-file-icon';

interface FileIconProps {
  fileName: string;
  size?: number;
}

export function FileIcon({ fileName, size = 32 }: FileIconProps) {
  // Extract file extension
  const extension = fileName.split('.').pop()?.toLowerCase() || '';
  
  // Get the style for this extension
  const style = defaultStyles[extension as keyof typeof defaultStyles] || defaultStyles.txt;
  
  return (
    <div style={{ width: size, height: size }}>
      <ReactFileIcon extension={extension} {...style} />
    </div>
  );
}

// Helper to get file type category
export function getFileCategory(fileName: string): string {
  const extension = fileName.split('.').pop()?.toLowerCase() || '';
  
  const categories: Record<string, string[]> = {
    'Document': ['doc', 'docx', 'pdf', 'txt', 'rtf', 'odt'],
    'Spreadsheet': ['xls', 'xlsx', 'csv', 'ods'],
    'Presentation': ['ppt', 'pptx', 'odp', 'key'],
    'Image': ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'],
    'Video': ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v'],
    'Audio': ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'],
    'Archive': ['zip', 'rar', '7z', 'tar', 'gz', 'bz2'],
    'Code': ['js', 'ts', 'jsx', 'tsx', 'py', 'java', 'cpp', 'c', 'h', 'cs', 'php', 'rb', 'go', 'rs', 'swift'],
    'Executable': ['exe', 'msi', 'app', 'dmg', 'deb', 'rpm'],
  };
  
  for (const [category, extensions] of Object.entries(categories)) {
    if (extensions.includes(extension)) {
      return category;
    }
  }
  
  return 'File';
}

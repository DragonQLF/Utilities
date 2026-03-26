"use client";
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { ApexOptions } from "apexcharts";
import { DesktopOnly } from "@/components/DesktopOnly";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

interface DiskIoStats {
  name: string;
  readBytesPerSec: number;
  writeBytesPerSec: number;
  readMbPerSec: number;
  writeMbPerSec: number;
}

export default function DiskIoChart() {
  return (
    <DesktopOnly>
      <DiskIoContent />
    </DesktopOnly>
  );
}

function DiskIoContent() {
  const [diskIoData, setDiskIoData] = useState<DiskIoStats[][]>([]);
  const [timestamps, setTimestamps] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch disk I/O data
  const fetchDiskIo = async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const stats = await invoke<DiskIoStats[]>("get_disk_io_stats");
      if (stats.length > 0) {
        setDiskIoData(prev => {
          const updated = [...prev, stats];
          // Keep last 60 data points (2 minutes at 2-second intervals)
          return updated.slice(-60);
        });
        setTimestamps(prev => {
          const updated = [...prev, Date.now()];
          return updated.slice(-60);
        });
        setLoading(false);
      }
    } catch (err) {
      console.log("Disk I/O stats not available:", err);
      setLoading(false);
    }
  };

  // Initial fetch and interval
  useEffect(() => {
    fetchDiskIo();
    const interval = setInterval(fetchDiskIo, 2000);
    return () => clearInterval(interval);
  }, []);

  if (loading || timestamps.length === 0) {
    return (
      <div className="col-span-12 p-6">
        <div className="mb-6">
          <div className="h-7 w-48 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
          <div className="mt-2 h-4 w-64 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
        </div>
        <div className="h-[350px] animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700"></div>
      </div>
    );
  }

  // Get unique disk names for consistent ordering
  const getDiskNames = (): string[] => {
    const names = new Set<string>();
    diskIoData.forEach(data => {
      data.forEach(stat => names.add(stat.name));
    });
    return Array.from(names).sort();
  };

  // Generate colors for disks
  const getDiskColor = (diskName: string, isRead: boolean): string => {
    const readColors = ["#10B981", "#059669", "#047857", "#065F46", "#064E3B"];
    const writeColors = ["#EF4444", "#DC2626", "#B91C1C", "#991B1B", "#7F1D1D"];
    const colors = isRead ? readColors : writeColors;
    
    // Use a simple hash of the disk name to pick a color consistently
    let hash = 0;
    for (let i = 0; i < diskName.length; i++) {
      hash = diskName.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colorIndex = Math.abs(hash) % colors.length;
    return colors[colorIndex];
  };

  // Build series data
  const series: any[] = [];
  const colors: string[] = [];
  const diskNames = getDiskNames();

  diskNames.forEach(diskName => {
    // Read series
    series.push({
      name: `${diskName} Read`,
      data: timestamps.map((timestamp, i) => {
        const dataPoint = diskIoData[i];
        const diskStat = dataPoint?.find(stat => stat.name === diskName);
        const value = diskStat?.readMbPerSec || 0;
        return {
          x: timestamp,
          y: typeof value === 'number' && !isNaN(value) && isFinite(value) ? value : 0,
        };
      }),
    });
    colors.push(getDiskColor(diskName, true));

    // Write series
    series.push({
      name: `${diskName} Write`,
      data: timestamps.map((timestamp, i) => {
        const dataPoint = diskIoData[i];
        const diskStat = dataPoint?.find(stat => stat.name === diskName);
        const value = diskStat?.writeMbPerSec || 0;
        return {
          x: timestamp,
          y: typeof value === 'number' && !isNaN(value) && isFinite(value) ? value : 0,
        };
      }),
    });
    colors.push(getDiskColor(diskName, false));
  });

  const options: ApexOptions = {
    legend: {
      show: true,
      position: "top",
      horizontalAlign: "left",
    },
    colors,
    chart: {
      fontFamily: "Outfit, sans-serif",
      height: 350,
      type: "area",
      toolbar: {
        show: false,
      },
      animations: {
        enabled: true,
        speed: 0,
        animateGradually: {
          enabled: true,
          delay: 0,
        },
        dynamicAnimation: {
          enabled: false,
        },
      },
    },
    stroke: {
      curve: "smooth",
      width: 2,
    },
    fill: {
      type: "gradient",
      gradient: {
        opacityFrom: 0.4,
        opacityTo: 0.1,
      },
    },
    markers: {
      size: 0,
    },
    grid: {
      borderColor: "#e5e7eb",
      strokeDashArray: 5,
      xaxis: {
        lines: {
          show: false,
        },
      },
      yaxis: {
        lines: {
          show: true,
        },
      },
    },
    dataLabels: {
      enabled: false,
    },
    tooltip: {
      enabled: true,
      x: {
        format: "HH:mm:ss",
      },
      y: {
        formatter: (value) => `${value} MB/s`,
      },
    },
    xaxis: {
      type: "datetime",
      labels: {
        datetimeUTC: false,
        format: "HH:mm:ss",
      },
    },
    yaxis: {
      min: 0,
      labels: {
        formatter: (value) => `${value} MB/s`,
      },
    },
  };

  return (
    <div className="col-span-12 p-6">
      <div className="mb-6">
        <h4 className="text-title-md font-bold text-gray-800 dark:text-white">
          Disk I/O Performance
        </h4>
        <span className="text-sm text-gray-500 dark:text-gray-400">
          Real-time read/write speeds (updates every 2 seconds)
        </span>
      </div>

      <div>
        <div id="diskIoChart" className="-ml-5">
          <Chart options={options} series={series} type="area" height={350} />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-center gap-4 text-xs text-gray-500 dark:text-gray-400">
        <div className="flex items-center gap-2">
          <span className="block h-2 w-2 rounded-full bg-green-600"></span>
          <span>Read Operations</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="block h-2 w-2 rounded-full bg-red-600"></span>
          <span>Write Operations</span>
        </div>
      </div>
    </div>
  );
}

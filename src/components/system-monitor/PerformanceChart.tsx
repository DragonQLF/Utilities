"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { ApexOptions } from "apexcharts";
import { DesktopOnly } from "@/components/DesktopOnly";
import { usePerformanceHistory } from "@/hooks/usePerformanceHistory";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

export default function PerformanceChart() {
  return (
    <DesktopOnly>
      <PerformanceChartContent />
    </DesktopOnly>
  );
}

function PerformanceChartContent() {
  const [selectedMetric, setSelectedMetric] = useState<"cpu" | "memory" | "gpu" | "all">("all");
  const { history, loading } = usePerformanceHistory(1000);

  // Comprehensive data validation
  const hasValidData = history && 
    history.timestamps && 
    history.cpu && 
    history.memory && 
    history.timestamps.length > 0 &&
    history.timestamps.some(t => t && t > 0);

  if (loading || !hasValidData) {
    return (
      <div className="col-span-12 p-6">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <div className="h-7 w-48 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
            <div className="mt-2 h-4 w-64 animate-pulse rounded bg-gray-200 dark:bg-gray-700"></div>
          </div>
          <div className="flex gap-2">
            <div className="h-8 w-16 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700"></div>
            <div className="h-8 w-20 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700"></div>
            <div className="h-8 w-16 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700"></div>
            <div className="h-8 w-12 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700"></div>
          </div>
        </div>
        <div className="h-[350px] animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700"></div>
      </div>
    );
  }

  // Get sorted GPU names for consistent ordering
  const getSortedGpuNames = (): string[] => {
    if (!history.gpuUsage) return [];
    return Object.keys(history.gpuUsage).sort();
  };

  // Generate consistent color for a given GPU name
  const getGpuColor = (gpuName: string, index: number): string => {
    const gpuColors = ["#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#06B6D4", "#14B8A6"];
    // Use a simple hash of the GPU name to pick a color consistently
    let hash = 0;
    for (let i = 0; i < gpuName.length; i++) {
      hash = gpuName.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colorIndex = Math.abs(hash) % gpuColors.length;
    return gpuColors[colorIndex];
  };

  // Build series based on selected metric with validation
  const series: any[] = [];

  if (selectedMetric === "cpu" || selectedMetric === "all") {
    const cpuData = history.timestamps
      .map((timestamp, i) => {
        const value = history.cpu[i] || 0;
        return {
          x: timestamp * 1000,
          y: typeof value === 'number' && !isNaN(value) && isFinite(value) ? Math.max(0, Math.min(100, value)) : 0,
        };
      })
      .filter(point => point.x > 0);
    
    if (cpuData.length > 0) {
      series.push({
        name: "CPU Usage",
        data: cpuData,
      });
    }
  }

  if (selectedMetric === "memory" || selectedMetric === "all") {
    const memoryData = history.timestamps
      .map((timestamp, i) => {
        const value = history.memory[i] || 0;
        return {
          x: timestamp * 1000,
          y: typeof value === 'number' && !isNaN(value) && isFinite(value) ? Math.max(0, Math.min(100, value)) : 0,
        };
      })
      .filter(point => point.x > 0);
    
    if (memoryData.length > 0) {
      series.push({
        name: "Memory Usage",
        data: memoryData,
      });
    }
  }

  // Add GPU usage series with consistent colors and ordering
  if (selectedMetric === "gpu" || selectedMetric === "all") {
    if (history.gpuUsage) {
      const sortedGpuNames = getSortedGpuNames();
      sortedGpuNames.forEach((gpuName) => {
        const gpuData = history.timestamps
          .map((timestamp, i) => {
            const value = history.gpuUsage![gpuName][i] || 0;
            return {
              x: timestamp * 1000,
              y: typeof value === 'number' && !isNaN(value) && isFinite(value) ? Math.max(0, Math.min(100, value)) : 0,
            };
          })
          .filter(point => point.x > 0);
        
        if (gpuData.length > 0) {
          series.push({
            name: `${gpuName} Usage`,
            data: gpuData,
          });
        }
      });
    }
  }

  // Build colors array with consistent GPU colors
  const colors: string[] = [];
  if (selectedMetric === "cpu" || selectedMetric === "all") {
    colors.push("#3B82F6"); // CPU always blue
  }
  if (selectedMetric === "memory" || selectedMetric === "all") {
    colors.push("#10B981"); // Memory always green
  }
  if ((selectedMetric === "gpu" || selectedMetric === "all") && history.gpuUsage) {
    const sortedGpuNames = getSortedGpuNames();
    sortedGpuNames.forEach((gpuName) => {
      colors.push(getGpuColor(gpuName, 0));
    });
  }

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
        formatter: (value) => `${value}%`,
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
      max: 100,
      labels: {
        formatter: (value) => `${value}%`,
      },
    },
  };

  return (
    <div className="col-span-12 p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h4 className="text-title-md font-bold text-gray-800 dark:text-white">
            System Performance
          </h4>
          <span className="text-sm text-gray-500 dark:text-gray-400">
            Real-time monitoring (updates every 1-2 seconds)
          </span>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setSelectedMetric("cpu")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              selectedMetric === "cpu"
                ? "bg-blue-100 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400"
                : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
            }`}
          >
            CPU
          </button>
          <button
            onClick={() => setSelectedMetric("memory")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              selectedMetric === "memory"
                ? "bg-green-100 text-green-600 dark:bg-green-900/20 dark:text-green-400"
                : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
            }`}
          >
            Memory
          </button>
          <button
            onClick={() => setSelectedMetric("gpu")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              selectedMetric === "gpu"
                ? "bg-amber-100 text-amber-600 dark:bg-amber-900/20 dark:text-amber-400"
                : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
            }`}
          >
            GPU
          </button>
          <button
            onClick={() => setSelectedMetric("all")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              selectedMetric === "all"
                ? "bg-purple-100 text-purple-600 dark:bg-purple-900/20 dark:text-purple-400"
                : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
            }`}
          >
            All
          </button>
        </div>
      </div>

      <div>
        {series.length > 0 ? (
          <div id="performanceChart" className="-ml-5">
            <Chart options={options} series={series} type="area" height={350} />
          </div>
        ) : (
          <div className="flex h-[350px] items-center justify-center text-gray-500 dark:text-gray-400">
            <p>No data available for selected metric</p>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-center gap-4 text-xs text-gray-500 dark:text-gray-400">
        <div className="flex items-center gap-2">
          <span className="block h-2 w-2 rounded-full bg-blue-600"></span>
          <span>CPU Target: &lt;2% idle</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="block h-2 w-2 rounded-full bg-green-600"></span>
          <span>Memory Target: &lt;100MB idle</span>
        </div>
      </div>
    </div>
  );
}

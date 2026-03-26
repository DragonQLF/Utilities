"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { DesktopOnly } from "@/components/DesktopOnly";
import { ApexOptions } from "apexcharts";
import { usePerformanceHistory } from "@/hooks/usePerformanceHistory";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

export default function GpuTemperatureChart() {
  return (
    <DesktopOnly>
      <GpuTemperatureChartContent />
    </DesktopOnly>
  );
}

function GpuTemperatureChartContent() {
  const { history, loading } = usePerformanceHistory(1000);

  if (loading || !history || !history.timestamps || !history.gpuTemps) {
    return (
      <div className="col-span-12">
        <h4 className="text-title-md font-bold text-gray-800 dark:text-white">Loading GPU temperatures...</h4>
      </div>
    );
  }

  // Ensure we have valid data with valid timestamps
  if (history.timestamps.length === 0 || history.timestamps.every(t => !t || t === 0)) {
    return (
      <div className="col-span-12">
        <h4 className="text-title-md font-bold text-gray-800 dark:text-white">Collecting data...</h4>
        <p className="text-sm text-gray-500">GPU temperature data will appear shortly</p>
      </div>
    );
  }

  // Check if we have GPU temperature data
  const hasGpuData = history.gpuTemps && Object.keys(history.gpuTemps).length > 0;

  if (!hasGpuData) {
    return (
      <div className="col-span-12">
        <h4 className="text-title-md font-bold text-gray-800 dark:text-white">GPU Temperature Monitor</h4>
        <p className="text-sm text-gray-500">No GPU temperature data available</p>
      </div>
    );
  }

  // Build series for each GPU
  const series = Object.entries(history.gpuTemps).map(([gpuName, values]) => ({
    name: gpuName,
    data: history.timestamps.map((timestamp, i) => {
      const value = values[i] || 0;
      return {
        x: timestamp * 1000,
        y: typeof value === 'number' && !isNaN(value) && isFinite(value) ? value : 0,
      };
    }),
  }));

  const options: ApexOptions = {
    legend: {
      show: true,
      position: "top",
      horizontalAlign: "left",
    },
    colors: ["#EF4444", "#F59E0B", "#10B981", "#3B82F6", "#8B5CF6", "#EC4899"],
    chart: {
      fontFamily: "Outfit, sans-serif",
      height: 300,
      type: "line",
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
        formatter: (value) => `${value}°C`,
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
        formatter: (value) => `${value}°C`,
      },
    },
  };

  return (
    <div className="col-span-12">
      <div className="mb-6">
        <h4 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          GPU Temperature Monitor
        </h4>
        <span className="text-sm text-gray-500 dark:text-gray-400">
          Real-time GPU temperatures (updates every 1-2 seconds)
        </span>
      </div>

      <div className="rounded-2xl border-0 bg-transparent p-6">
        <div id="gpuTempChart" className="-ml-5">
          <Chart options={options} series={series} type="line" height={300} />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-center gap-4 text-xs text-gray-500 dark:text-gray-400">
        <div className="flex items-center gap-2">
          <span className="block h-2 w-2 rounded-full bg-red-600"></span>
          <span>Safe operating temp: &lt;85°C</span>
        </div>
      </div>
    </div>
  );
}

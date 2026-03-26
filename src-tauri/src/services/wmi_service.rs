use regex::Regex;
use serde::Deserialize;
use std::sync::mpsc::{channel, Receiver, Sender};
use std::thread;
use wmi::WMIConnection;

#[derive(Deserialize, Debug)]
#[serde(rename_all = "PascalCase")]
struct GpuEngineLoadInfo {
    name: String,
    utilization_percentage: Option<u16>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "PascalCase")]
struct Win32TemperatureProbe {
    current_reading: Option<i32>,
    description: Option<String>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "PascalCase")]
struct DiskPerformanceInfo {
    name: String,
    disk_read_bytes_per_sec: Option<u64>,
    disk_write_bytes_per_sec: Option<u64>,
}

/// Get GPU usage for specified engine type (using WMI)
/// Typically use "3D" for 3D graphics engine utilization
#[allow(dead_code)]
#[cfg(target_os = "windows")]
pub async fn query_gpu_usage_by_engine(engine_type: &str) -> Result<f32, String> {
    let engine_type = engine_type.to_string();

    let results: Vec<GpuEngineLoadInfo> = wmi_query_in_thread(
        "SELECT Name, UtilizationPercentage FROM Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine".to_string(),
    )?;

    // Extract engine type using regex (e.g., "engtype_3D")
    let re = Regex::new(r"engtype_(\w+)").map_err(|e| e.to_string())?;

    results
        .iter()
        .find_map(|engine| {
            re.captures(&engine.name)
                .and_then(|captures| captures.get(1))
                .filter(|engine_name| engine_name.as_str() == engine_type)
                .and_then(|_| {
                    engine
                        .utilization_percentage
                        .map(|load| load as f32 / 100.0)
                })
        })
        .ok_or_else(|| format!("No usage data available for engine type: {}", engine_type))
}

#[allow(dead_code)]
#[cfg(not(target_os = "windows"))]
pub async fn query_gpu_usage_by_engine(_engine_type: &str) -> Result<f32, String> {
    Err("WMI queries are only available on Windows".to_string())
}

/// Query GPU engines and return usage per physical device
/// Engine name format: pid_XXXX_luid_XXXXXXXXXX_phys_0_engtype_3D
/// This works for NVIDIA, AMD, and Intel GPUs via Windows Performance Counters
#[cfg(target_os = "windows")]
pub async fn query_gpu_usage_by_physical_device() -> Result<std::collections::HashMap<u32, f32>, String> {
    let results: Vec<GpuEngineLoadInfo> = wmi_query_in_thread(
        "SELECT Name, UtilizationPercentage FROM Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine".to_string(),
    )?;

    // Regex to extract physical device ID and engine type
    // Example: pid_1234_luid_0x00000000_0x0000D3B5_phys_0_eng_0_engtype_3D
    let re = Regex::new(r"phys_(\d+)_eng_\d+_engtype_3D").map_err(|e| e.to_string())?;

    let mut device_engines: std::collections::HashMap<u32, Vec<f32>> = std::collections::HashMap::new();

    for engine in results {
        if let Some(captures) = re.captures(&engine.name) {
            if let Some(phys_id_str) = captures.get(1) {
                if let Ok(phys_id) = phys_id_str.as_str().parse::<u32>() {
                    if let Some(usage) = engine.utilization_percentage {
                        device_engines.entry(phys_id)
                            .or_insert_with(Vec::new)
                            .push(usage as f32);
                    }
                }
            }
        }
    }

    if device_engines.is_empty() {
        return Err("No 3D GPU engines found".to_string());
    }

    // Average usage per physical device
    let mut device_usage = std::collections::HashMap::new();
    for (phys_id, usages) in device_engines {
        let avg = usages.iter().sum::<f32>() / usages.len() as f32;
        device_usage.insert(phys_id, avg);
    }

    Ok(device_usage)
}

/// Query all GPU engines and return total 3D usage (legacy, kept for compatibility)
#[cfg(target_os = "windows")]
pub async fn query_total_gpu_3d_usage() -> Result<f32, String> {
    let device_usage = query_gpu_usage_by_physical_device().await?;

    // Return average across all devices
    let total: f32 = device_usage.values().sum();
    Ok(total / device_usage.len() as f32)
}

#[cfg(not(target_os = "windows"))]
pub async fn query_total_gpu_3d_usage() -> Result<f32, String> {
    Err("WMI queries are only available on Windows".to_string())
}

/// Query disk I/O performance (read/write speeds in bytes per second)
#[cfg(target_os = "windows")]
pub async fn query_disk_io() -> Result<std::collections::HashMap<String, (u64, u64)>, String> {
    let results: Vec<DiskPerformanceInfo> = wmi_query_in_thread(
        "SELECT Name, DiskReadBytesPersec, DiskWriteBytesPersec FROM Win32_PerfFormattedData_PerfDisk_PhysicalDisk".to_string(),
    )?;

    let mut disk_io: std::collections::HashMap<String, (u64, u64)> = std::collections::HashMap::new();

    for disk in results {
        // Skip the "_Total" entry
        if disk.name == "_Total" {
            continue;
        }

        let read_bytes = disk.disk_read_bytes_per_sec.unwrap_or(0);
        let write_bytes = disk.disk_write_bytes_per_sec.unwrap_or(0);

        disk_io.insert(disk.name, (read_bytes, write_bytes));
    }

    Ok(disk_io)
}

#[cfg(not(target_os = "windows"))]
pub async fn query_disk_io() -> Result<std::collections::HashMap<String, (u64, u64)>, String> {
    Err("WMI queries are only available on Windows".to_string())
}

/// Get CPU temperature using WMI
#[cfg(target_os = "windows")]
pub async fn query_cpu_temperature() -> Result<f32, String> {
    let results: Vec<Win32TemperatureProbe> = wmi_query_in_thread(
        "SELECT CurrentReading, Description FROM Win32_TemperatureProbe".to_string(),
    )?;

    // Find CPU temperature probe
    for probe in results {
        if let Some(desc) = &probe.description {
            if desc.to_lowercase().contains("cpu") || desc.to_lowercase().contains("processor") {
                if let Some(reading) = probe.current_reading {
                    // WMI returns temperature in tenths of degrees Kelvin
                    // Convert to Celsius: (reading / 10) - 273.15
                    let celsius = (reading as f32 / 10.0) - 273.15;
                    return Ok(celsius);
                }
            }
        }
    }

    Err("No CPU temperature probe found".to_string())
}

#[cfg(not(target_os = "windows"))]
pub async fn query_cpu_temperature() -> Result<f32, String> {
    Err("WMI queries are only available on Windows".to_string())
}

/// Execute WMI query in separate thread
fn wmi_query_in_thread<T>(query: String) -> Result<Vec<T>, String>
where
    T: for<'de> Deserialize<'de> + std::fmt::Debug + Send + 'static,
{
    type ResultChannel<T> = Result<Vec<T>, String>;
    type SenderChannel<T> = Sender<ResultChannel<T>>;
    type ReceiverChannel<T> = Receiver<ResultChannel<T>>;

    let (tx, rx): (SenderChannel<T>, ReceiverChannel<T>) = channel();

    // Spawn separate thread to execute WMI query
    thread::spawn(move || {
        let result = (|| {
            let wmi_con = WMIConnection::new()
                .map_err(|e| format!("Failed to create WMI connection: {:?}", e))?;

            // Execute WMI query
            let results: Vec<T> = wmi_con
                .raw_query(&query)
                .map_err(|e| format!("Failed to execute query: {:?}", e))?;

            Ok(results)
        })();

        // Send result to main thread
        let _ = tx.send(result);
    });

    // Receive result in main thread
    rx.recv()
        .map_err(|_| "Failed to receive data from thread".to_string())?
}

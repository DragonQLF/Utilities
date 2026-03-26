use crate::models::hardware::{
    CpuVitals, DiskVitals, HardwareMonitorState, MemoryVitals, NetworkVitals, PerformanceHistory,
    ProcessInfo, SystemInfo, SystemVitals,
};
use crate::services::{
    cpu_service, disk_service, gpu_service, hardware_service, memory_service, network_service,
    process_service, temperature_service,
};
use std::sync::{Arc, Mutex};
use tauri::command;

/// Network stats for tracking deltas
pub struct NetworkStatsState(pub Arc<Mutex<network_service::NetworkStats>>);

/// Get complete system information (CPU model, memory total, GPU, hostname)
#[command]
pub async fn get_system_info(state: tauri::State<'_, HardwareMonitorState>) -> Result<SystemInfo, String> {
    let mut system_info = hardware_service::get_system_info(&state).await;

    // Get wallpaper as base64 data URL
    if let Ok(wallpaper_data) = get_wallpaper_data().await {
        system_info.wallpaper = Some(wallpaper_data);
    }

    // Populate RAM speed and slots from memory service
    #[cfg(target_os = "windows")]
    {
        if let Ok(memory_details) = crate::services::motherboard_service::get_memory_details().await {
            system_info.memory.speed = memory_details.speed;
            system_info.memory.slots = memory_details.slots;
        }
    }

    Ok(system_info)
}

/// Get current system vitals (CPU%, Memory%, Disk%, Network speeds)
#[command]
pub fn get_system_vitals(
    state: tauri::State<'_, HardwareMonitorState>,
    network_stats: tauri::State<'_, NetworkStatsState>,
) -> SystemVitals {
    // CPU vitals
    let cpu_usage = cpu_service::overall_cpu_usage(&state);
    let cpu_cores = cpu_service::cpu_count(&state);
    let cpu_speed = cpu_service::cpu_frequency(&state);
    let per_core_usage = cpu_service::per_cpu_usage(&state);

    // Memory vitals
    let mem_percentage = memory_service::memory_usage_percent(&state);
    let mem_used = memory_service::used_memory_gb(&state);
    let mem_total = memory_service::total_memory_gb(&state);

    // Disk vitals
    let (disk_used, disk_total, disk_percentage) = disk_service::total_disk_usage(&state);
    let (disk_read_speed, disk_write_speed) = disk_service::get_disk_io_speed(&state);

    // Network vitals - get all values in one call to avoid race condition
    let (download, upload, download_speed, upload_speed) = network_service::get_network_speed(&state, &network_stats.0);

    SystemVitals {
        cpu: CpuVitals {
            usage: cpu_usage,
            cores: cpu_cores,
            speed: cpu_speed,
            per_core_usage,
        },
        memory: MemoryVitals {
            used: mem_used,
            total: mem_total,
            percentage: mem_percentage,
        },
        disk: DiskVitals {
            used: disk_used,
            total: disk_total,
            percentage: disk_percentage,
            read_bytes_per_sec: disk_read_speed,
            write_bytes_per_sec: disk_write_speed,
        },
        network: NetworkVitals { 
            download, 
            upload,
            download_speed,
            upload_speed,
        },
    }
}

/// Get list of running processes
#[command]
pub fn get_process_list(state: tauri::State<'_, HardwareMonitorState>) -> Vec<ProcessInfo> {
    process_service::get_process_list(&state)
}

/// Kill a process by PID
#[command]
pub fn kill_process(state: tauri::State<'_, HardwareMonitorState>, pid: u32) -> Result<(), String> {
    process_service::kill_process(&state, pid)
}

/// Get performance history for charts (last 60 seconds)
#[command]
pub fn get_performance_history(state: tauri::State<'_, HardwareMonitorState>) -> PerformanceHistory {
    let cpu_history = state.cpu_history.lock().unwrap();
    let memory_history = state.memory_history.lock().unwrap();
    let gpu_usage_histories = state.gpu_usage_histories.lock().unwrap();
    let gpu_temp_histories = state.gpu_temp_histories.lock().unwrap();

    let now = chrono::Utc::now().timestamp();
    let timestamps: Vec<i64> = (0..cpu_history.len())
        .map(|i| now - (cpu_history.len() - i - 1) as i64)
        .collect();

    // Convert GPU histories to HashMap<String, Vec<f32>>
    let gpu_usage: std::collections::HashMap<String, Vec<f32>> = gpu_usage_histories
        .iter()
        .map(|(name, history)| (name.clone(), history.iter().copied().collect()))
        .collect();

    let gpu_temps: std::collections::HashMap<String, Vec<f32>> = gpu_temp_histories
        .iter()
        .map(|(name, history)| (name.clone(), history.iter().copied().collect()))
        .collect();

    PerformanceHistory {
        timestamps,
        cpu: cpu_history.iter().copied().collect(),
        memory: memory_history.iter().copied().collect(),
        gpu_usage,
        gpu_temps,
    }
}

/// Get GPU usage percentage (aggregated)
#[command]
pub async fn get_gpu_usage() -> Result<f32, String> {
    gpu_service::get_gpu_usage().await
}

/// Get per-GPU usage for all GPUs
#[command]
pub async fn get_all_gpu_usage() -> Result<Vec<crate::models::hardware::NameValue>, String> {
    gpu_service::get_all_gpu_usage().await
}

/// Get GPU temperature
#[command]
pub async fn get_gpu_temperature() -> Result<Vec<crate::models::hardware::NameValue>, String> {
    gpu_service::get_gpu_temperature().await
}

/// Get detailed GPU information
#[command]
pub async fn get_gpu_info() -> Result<Vec<crate::models::hardware::GpuInfo>, String> {
    gpu_service::get_gpu_info().await
}

/// Get CPU temperature
#[command]
pub async fn get_cpu_temperature() -> Result<f32, String> {
    temperature_service::get_cpu_temperature().await
}

/// Get individual disk information
#[command]
pub fn get_disk_list() -> Vec<disk_service::DiskInfo> {
    disk_service::get_disk_list()
}

/// Get disk I/O statistics (read/write speeds)
#[command]
pub async fn get_disk_io_stats() -> Vec<disk_service::DiskIoStats> {
    disk_service::get_disk_io_stats().await
}

/// Get OS version
#[command]
pub fn get_os_version() -> String {
    sysinfo::System::long_os_version().unwrap_or_else(|| "Unknown".to_string())
}

/// Get kernel version
#[command]
pub fn get_kernel_version() -> String {
    sysinfo::System::kernel_version().unwrap_or_else(|| "Unknown".to_string())
}

/// Get system uptime in seconds
#[command]
pub fn get_system_uptime() -> u64 {
    sysinfo::System::uptime()
}

/// Get per-core CPU usage
#[command]
pub fn get_per_core_usage(state: tauri::State<'_, HardwareMonitorState>) -> Vec<serde_json::Value> {
    let usage_vec = cpu_service::per_cpu_usage(&state);
    usage_vec
        .into_iter()
        .map(|usage| serde_json::json!({"usage": usage}))
        .collect()
}

/// Get motherboard information
#[command]
pub async fn get_motherboard_info() -> Result<crate::services::motherboard_service::MotherboardInfo, String> {
    crate::services::motherboard_service::get_motherboard_info().await
}

/// Get network adapter information
#[command]
pub async fn get_network_adapters() -> Result<Vec<crate::services::network_service::NetworkAdapter>, String> {
    crate::services::network_service::get_network_adapters().await
}

/// Get current wallpaper as base64 data URL
#[command]
pub async fn get_wallpaper_data() -> Result<String, String> {
    use std::fs;
    use base64::{Engine as _, engine::general_purpose};
    
    // Get the wallpaper path
    let path = match wallpaper::get() {
        Ok(p) => p,
        Err(e) => return Err(format!("Failed to get wallpaper path: {}", e)),
    };
    
    if path.is_empty() {
        return Err("No wallpaper set".to_string());
    }
    
    // Read the file
    let image_data = match fs::read(&path) {
        Ok(data) => data,
        Err(e) => return Err(format!("Failed to read wallpaper file: {}", e)),
    };
    
    // Detect image format from file extension or magic bytes
    let mime_type = if path.to_lowercase().ends_with(".jpg") || path.to_lowercase().ends_with(".jpeg") {
        "image/jpeg"
    } else if path.to_lowercase().ends_with(".png") {
        "image/png"
    } else if path.to_lowercase().ends_with(".bmp") {
        "image/bmp"
    } else {
        // Default to jpeg for TranscodedWallpaper
        "image/jpeg"
    };
    
    // Convert to base64
    let base64_data = general_purpose::STANDARD.encode(&image_data);
    let data_url = format!("data:{};base64,{}", mime_type, base64_data);
    
    println!("Wallpaper converted to data URL, size: {} bytes", image_data.len());
    Ok(data_url)
}

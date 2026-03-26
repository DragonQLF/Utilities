use crate::models::hardware::{CpuInfo, GpuInfo, HardwareMonitorState, MemoryInfo, SystemInfo};
use crate::services::gpu_service;

/// Collect comprehensive system information
pub async fn get_system_info(state: &HardwareMonitorState) -> SystemInfo {
    // Extract all data from the locked system in a limited scope
    let (hostname, cpu, memory) = {
        let system = state.system.lock().unwrap();

        // Get hostname
        let hostname = sysinfo::System::host_name().unwrap_or_else(|| "Unknown".to_string());

        // Get CPU info
        let cpus = system.cpus();
        let cpu = if !cpus.is_empty() {
            let first_cpu = &cpus[0];
            CpuInfo {
                model: first_cpu.brand().to_string(),
                speed: format!("{:.2} GHz", first_cpu.frequency() as f32 / 1000.0),
                cores: cpus.len() as u32,
                vendor: first_cpu.vendor_id().to_string(),
            }
        } else {
            CpuInfo {
                model: "Unknown".to_string(),
                speed: "0 GHz".to_string(),
                cores: 0,
                vendor: "Unknown".to_string(),
            }
        };

        // Get memory info
        let total_bytes = system.total_memory();
        let total_gb = total_bytes as f32 / (1024.0 * 1024.0 * 1024.0);
        let memory = MemoryInfo {
            total: format!("{:.1} GB", total_gb),
            total_bytes,
            speed: None, // Will be populated by memory service
            slots: None, // Will be populated by memory service
        };

        (hostname, cpu, memory)
    }; // MutexGuard is dropped here

    // Get actual GPU info from GPU service (async, after lock is released)
    let gpu = get_gpu_info().await;

    SystemInfo {
        hostname,
        cpu,
        memory,
        gpu,
        wallpaper: None, // Will be populated by the async command
    }
}

/// Get GPU information using GPU service
async fn get_gpu_info() -> Option<GpuInfo> {
    match gpu_service::get_gpu_info().await {
        Ok(gpus) => {
            // Return the first GPU if available
            gpus.into_iter().next()
        }
        Err(_) => {
            // If GPU detection fails, return None
            None
        }
    }
}

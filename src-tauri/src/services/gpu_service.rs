use crate::models::hardware::{GpuInfo, NameValue};
use tokio::task::spawn_blocking;

#[cfg(target_os = "windows")]
use nvapi::{PhysicalGpu, UtilizationDomain};

#[cfg(target_os = "windows")]
use dxgi::{Factory, adapter::AdapterDesc};

/// Get GPU usage percentage (aggregated - kept for compatibility)
#[cfg(target_os = "windows")]
pub async fn get_gpu_usage() -> Result<f32, String> {
    // Try NVAPI first for NVIDIA GPUs
    if let Ok(usage) = get_nvidia_gpu_usage().await {
        return Ok((usage * 100.0).round());
    }

    // Fallback to WMI for other GPUs
    match super::wmi_service::query_total_gpu_3d_usage().await {
        Ok(usage) => Ok(usage),
        Err(e) => Err(format!("Failed to get GPU usage: {}", e)),
    }
}

/// Get per-GPU usage for all GPUs
#[cfg(target_os = "windows")]
pub async fn get_all_gpu_usage() -> Result<Vec<NameValue>, String> {
    let mut usages = Vec::new();

    // Get all GPUs first to map names
    let gpus = get_gpu_info().await?;

    // PRIORITY 1: Use NVAPI for NVIDIA GPUs (most accurate)
    if let Ok(nvidia_usages) = get_all_nvidia_gpu_usage().await {
        usages.extend(nvidia_usages);
    }

    // PRIORITY 2: Use Windows Performance Counters for non-NVIDIA GPUs (AMD/Intel)
    // Note: WMI often only reports the active/discrete GPU, integrated GPUs may be idle/disabled
    if usages.len() < gpus.len() {
        if let Ok(wmi_devices) = super::wmi_service::query_gpu_usage_by_physical_device().await {
            // Apply WMI usage to non-NVIDIA GPUs that aren't already tracked
            for gpu in &gpus {
                if gpu.vendor != "NVIDIA" && !usages.iter().any(|u: &NameValue| u.name == gpu.name) {
                    // Use the first available WMI device (usually phys_0)
                    if let Some((_, usage_percent)) = wmi_devices.iter().next() {
                        usages.push(NameValue {
                            name: gpu.name.clone(),
                            value: usage_percent.round() as i32, // Round instead of truncate
                        });
                    }
                }
            }
        }
    }

    // FALLBACK: For any detected GPUs without monitoring data, show as 0% (inactive/disabled)
    for gpu in &gpus {
        if !usages.iter().any(|u: &NameValue| u.name == gpu.name) {
            usages.push(NameValue {
                name: gpu.name.clone(),
                value: 0, // Integrated GPUs are often inactive when discrete GPU is present
            });
        }
    }

    if usages.is_empty() {
        return Err("No GPU usage data available".to_string());
    }

    Ok(usages)
}

#[cfg(not(target_os = "windows"))]
pub async fn get_gpu_usage() -> Result<f32, String> {
    Err("GPU usage monitoring is only available on Windows".to_string())
}

#[cfg(not(target_os = "windows"))]
pub async fn get_all_gpu_usage() -> Result<Vec<NameValue>, String> {
    Err("GPU usage monitoring is only available on Windows".to_string())
}

/// Get GPU temperature
#[cfg(target_os = "windows")]
pub async fn get_gpu_temperature() -> Result<Vec<NameValue>, String> {
    get_nvidia_gpu_temperature().await
        .map_err(|e| format!("Failed to get GPU temperature: {}", e))
}

#[cfg(not(target_os = "windows"))]
pub async fn get_gpu_temperature() -> Result<Vec<NameValue>, String> {
    Err("GPU temperature monitoring is only available on Windows".to_string())
}

/// Get detailed GPU information - detects NVIDIA, AMD, and Intel GPUs
#[cfg(target_os = "windows")]
pub async fn get_gpu_info() -> Result<Vec<GpuInfo>, String> {
    // Run all GPU detections in parallel
    let (nvidia_res, amd_res, intel_res) = tokio::join!(
        get_nvidia_gpu_info(),
        get_amd_gpu_info(),
        get_intel_gpu_info(),
    );

    let mut gpus = Vec::new();

    // Add NVIDIA GPUs
    if let Ok(nvidia_gpus) = nvidia_res {
        gpus.extend(nvidia_gpus);
    }

    // Add AMD GPUs
    if let Ok(amd_gpus) = amd_res {
        gpus.extend(amd_gpus);
    }

    // Add Intel GPUs
    if let Ok(intel_gpus) = intel_res {
        gpus.extend(intel_gpus);
    }

    if gpus.is_empty() {
        return Err("No GPUs detected".to_string());
    }

    Ok(gpus)
}

#[cfg(not(target_os = "windows"))]
pub async fn get_gpu_info() -> Result<Vec<GpuInfo>, String> {
    Ok(vec![GpuInfo {
        name: "GPU monitoring not available on this platform".to_string(),
        vendor: "Unknown".to_string(),
        memory_total: 0,
    }])
}

// NVIDIA-specific implementations
#[cfg(target_os = "windows")]
async fn get_nvidia_gpu_usage() -> Result<f32, nvapi::Status> {
    let handle = spawn_blocking(|| {
        let gpus = PhysicalGpu::enumerate()?;

        if gpus.is_empty() {
            return Err(nvapi::Status::Error);
        }

        let mut total_usage = 0.0;
        let mut gpu_count = 0;

        for gpu in gpus.iter() {
            let usage = gpu.usages()?;

            if let Some(gpu_usage) = usage.get(&UtilizationDomain::Graphics) {
                // Percentage is a tuple struct, extract the value with .0
                let usage_f32 = gpu_usage.0 as f32 / 100.0;
                total_usage += usage_f32;
                gpu_count += 1;
            }
        }

        if gpu_count == 0 {
            return Err(nvapi::Status::Error);
        }

        Ok(total_usage / gpu_count as f32)
    });

    handle.await.map_err(|_| nvapi::Status::Error)?
}

#[cfg(target_os = "windows")]
async fn get_all_nvidia_gpu_usage() -> Result<Vec<NameValue>, nvapi::Status> {
    let handle = spawn_blocking(|| {
        let gpus = PhysicalGpu::enumerate()?;

        if gpus.is_empty() {
            return Err(nvapi::Status::Error);
        }

        let mut usages = Vec::new();

        for gpu in gpus.iter() {
            let usage = gpu.usages()?;

            if let Some(gpu_usage) = usage.get(&UtilizationDomain::Graphics) {
                let name = gpu.full_name().unwrap_or_else(|_| "Unknown GPU".to_string());
                usages.push(NameValue {
                    name,
                    value: gpu_usage.0 as i32,
                });
            }
        }

        Ok(usages)
    });

    handle.await.map_err(|_| nvapi::Status::Error)?
}

#[cfg(target_os = "windows")]
async fn get_nvidia_gpu_temperature() -> Result<Vec<NameValue>, nvapi::Status> {
    let handle = spawn_blocking(|| {
        let gpus = PhysicalGpu::enumerate()?;

        if gpus.is_empty() {
            return Err(nvapi::Status::Error);
        }

        let mut temperatures = Vec::new();

        for gpu in gpus.iter() {
            let thermal_settings = gpu.thermal_settings(None)?;

            temperatures.push(NameValue {
                name: gpu.full_name().unwrap_or_else(|_| "Unknown GPU".to_string()),
                value: thermal_settings[0].current_temperature.0,
            });
        }

        Ok(temperatures)
    });

    handle.await.map_err(|_| nvapi::Status::Error)?
}

#[cfg(target_os = "windows")]
async fn get_nvidia_gpu_info() -> Result<Vec<GpuInfo>, String> {
    let handle = spawn_blocking(|| {
        let gpus = match PhysicalGpu::enumerate() {
            Ok(gpus) => gpus,
            Err(e) => return Err(format!("Failed to enumerate GPUs: {:?}", e)),
        };

        if gpus.is_empty() {
            return Ok(vec![]);
        }

        let mut gpu_info_list = Vec::new();

        for gpu in gpus.iter() {
            let name = gpu.full_name()
                .unwrap_or_else(|_| "Unknown GPU".to_string());

            // Get memory info
            let memory_info = match gpu.memory_info() {
                Ok(info) => info,
                Err(_) => {
                    gpu_info_list.push(GpuInfo {
                        name,
                        vendor: "NVIDIA".to_string(),
                        memory: Some("Unknown".to_string()),
                    });
                    continue;
                }
            };

            // Convert kibibytes to gigabytes for display
            let memory_gb = memory_info.dedicated.0 as f32 / 1024.0 / 1024.0;
            let memory_str = format!("{:.1} GB", memory_gb);

            gpu_info_list.push(GpuInfo {
                name,
                vendor: "NVIDIA".to_string(),
                memory: Some(memory_str),
            });
        }

        Ok(gpu_info_list)
    });

    handle.await.map_err(|e| format!("Task join error: {}", e))?
}

/// Get AMD GPU information using DXGI
#[cfg(target_os = "windows")]
async fn get_amd_gpu_info() -> Result<Vec<GpuInfo>, String> {
    let handle = spawn_blocking(|| {
        let factory = Factory::new().map_err(|e| format!("Failed to create DXGI factory: {:?}", e))?;

        let mut gpu_info_list = Vec::new();
        let mut seen_devices = std::collections::HashSet::new();

        for adapter in factory.adapters() {
            let desc: AdapterDesc = adapter.get_desc();
            let gpu_name = desc.description();

            // Filter for AMD GPUs and deduplicate by device ID
            if (gpu_name.contains("AMD") || gpu_name.contains("Radeon")) && seen_devices.insert(desc.device_id()) {
                let memory_dedicated_mb = desc.dedicated_video_memory() / 1024 / 1024;
                let memory_gb = memory_dedicated_mb as f32 / 1024.0;
                let memory_str = if memory_gb > 0.1 {
                    format!("{:.1} GB", memory_gb)
                } else {
                    "Shared".to_string()
                };

                gpu_info_list.push(GpuInfo {
                    name: gpu_name.trim_end_matches('\0').to_string(),
                    vendor: "AMD".to_string(),
                    memory: Some(memory_str),
                });
            }
        }

        Ok(gpu_info_list)
    });

    handle.await.map_err(|e| format!("AMD GPU detection failed: {}", e))?
}

/// Get Intel GPU information using DXGI
#[cfg(target_os = "windows")]
async fn get_intel_gpu_info() -> Result<Vec<GpuInfo>, String> {
    let handle = spawn_blocking(|| {
        let factory = Factory::new().map_err(|e| format!("Failed to create DXGI factory: {:?}", e))?;

        let mut gpu_info_list = Vec::new();
        let mut seen_devices = std::collections::HashSet::new();

        for adapter in factory.adapters() {
            let desc: AdapterDesc = adapter.get_desc();
            let gpu_name = desc.description();

            // Filter for Intel GPUs and deduplicate by device ID
            if gpu_name.contains("Intel") && seen_devices.insert(desc.device_id()) {
                let memory_dedicated_mb = desc.dedicated_video_memory() / 1024 / 1024;
                let memory_shared_mb = desc.shared_system_memory() / 1024 / 1024;

                let memory_str = if memory_dedicated_mb > 100 {
                    format!("{} MB", memory_dedicated_mb)
                } else {
                    format!("{} MB Shared", memory_shared_mb)
                };

                gpu_info_list.push(GpuInfo {
                    name: gpu_name.trim_end_matches('\0').to_string(),
                    vendor: "Intel".to_string(),
                    memory: Some(memory_str),
                });
            }
        }

        Ok(gpu_info_list)
    });

    handle.await.map_err(|e| format!("Intel GPU detection failed: {}", e))?
}


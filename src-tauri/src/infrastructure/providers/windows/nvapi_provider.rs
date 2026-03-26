#[cfg(target_os = "windows")]
use nvapi::{Gpu, Kibibytes, Percentage};

#[cfg(target_os = "windows")]
pub async fn get_nvidia_gpu_usage() -> Result<f32, String> {
    tokio::task::spawn_blocking(|| -> Result<f32, String> {
        nvapi::initialize().map_err(|e| format!("NVAPI init failed: {:?}", e))?;

        let gpus = Gpu::enumerate().map_err(|e| format!("Failed to enumerate GPUs: {:?}", e))?;

        if let Some(gpu) = gpus.first() {
            let usage = gpu
                .utilization()
                .map_err(|e| format!("Failed to get GPU usage: {:?}", e))?;

            Ok(usage.gpu.0 as f32)
        } else {
            Err("No NVIDIA GPU found".to_string())
        }
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
}

#[cfg(target_os = "windows")]
pub async fn get_nvidia_gpu_temperature() -> Result<Vec<(String, i32)>, String> {
    tokio::task::spawn_blocking(|| -> Result<Vec<(String, i32)>, String> {
        nvapi::initialize().map_err(|e| format!("NVAPI init failed: {:?}", e))?;

        let gpus = Gpu::enumerate().map_err(|e| format!("Failed to enumerate GPUs: {:?}", e))?;

        let mut temps = Vec::new();

        for (i, gpu) in gpus.iter().enumerate() {
            if let Ok(temp) = gpu.thermal_settings(0) {
                for sensor in temp.sensor {
                    if sensor.target != nvapi::sys::thermal::ThermalTarget::None {
                        temps.push((
                            format!("GPU {} - {:?}", i, sensor.target),
                            sensor.current_temp as i32,
                        ));
                    }
                }
            }
        }

        if temps.is_empty() {
            Err("No temperature data available".to_string())
        } else {
            Ok(temps)
        }
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
}

#[cfg(target_os = "windows")]
pub async fn get_nvidia_gpu_info() -> Result<Vec<(String, String, u64)>, String> {
    tokio::task::spawn_blocking(|| -> Result<Vec<(String, String, u64)>, String> {
        nvapi::initialize().map_err(|e| format!("NVAPI init failed: {:?}", e))?;

        let gpus = Gpu::enumerate().map_err(|e| format!("Failed to enumerate GPUs: {:?}", e))?;

        let mut gpu_info = Vec::new();

        for gpu in gpus {
            let name = gpu
                .full_name()
                .map_err(|e| format!("Failed to get GPU name: {:?}", e))?;

            let memory = gpu
                .memory_info()
                .map(|info| info.dedicated.0 / 1024) // Convert KB to MB
                .unwrap_or(0);

            gpu_info.push((name, "NVIDIA".to_string(), memory));
        }

        if gpu_info.is_empty() {
            Err("No NVIDIA GPU found".to_string())
        } else {
            Ok(gpu_info)
        }
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
}

#[cfg(not(target_os = "windows"))]
pub async fn get_nvidia_gpu_usage() -> Result<f32, String> {
    Err("NVIDIA GPU monitoring is only available on Windows".to_string())
}

#[cfg(not(target_os = "windows"))]
pub async fn get_nvidia_gpu_temperature() -> Result<Vec<(String, i32)>, String> {
    Err("NVIDIA GPU monitoring is only available on Windows".to_string())
}

#[cfg(not(target_os = "windows"))]
pub async fn get_nvidia_gpu_info() -> Result<Vec<(String, String, u64)>, String> {
    Err("NVIDIA GPU monitoring is only available on Windows".to_string())
}

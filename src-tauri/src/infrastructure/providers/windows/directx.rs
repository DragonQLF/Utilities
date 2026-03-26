#[cfg(target_os = "windows")]
use dxgi;

#[cfg(target_os = "windows")]
pub async fn get_amd_gpu_info() -> Result<Vec<(String, String, u64)>, String> {
    tokio::task::spawn_blocking(|| -> Result<Vec<(String, String, u64)>, String> {
        let factory = dxgi::Factory::create()
            .map_err(|e| format!("Failed to create DXGI factory: {:?}", e))?;

        let mut gpus = Vec::new();

        for adapter in factory.enumerate_adapters() {
            let desc = adapter
                .get_desc()
                .map_err(|e| format!("Failed to get adapter desc: {:?}", e))?;

            let description = String::from_utf16_lossy(&desc.Description);

            // Check if it's an AMD GPU
            if description.to_lowercase().contains("amd")
                || description.to_lowercase().contains("radeon")
            {
                let memory_mb = desc.DedicatedVideoMemory / (1024 * 1024);
                gpus.push((description.trim_end_matches('\0').to_string(), "AMD".to_string(), memory_mb));
            }
        }

        if gpus.is_empty() {
            Err("No AMD GPU found".to_string())
        } else {
            Ok(gpus)
        }
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
}

#[cfg(target_os = "windows")]
pub async fn get_intel_gpu_info() -> Result<Vec<(String, String, u64)>, String> {
    tokio::task::spawn_blocking(|| -> Result<Vec<(String, String, u64)>, String> {
        let factory = dxgi::Factory::create()
            .map_err(|e| format!("Failed to create DXGI factory: {:?}", e))?;

        let mut gpus = Vec::new();

        for adapter in factory.enumerate_adapters() {
            let desc = adapter
                .get_desc()
                .map_err(|e| format!("Failed to get adapter desc: {:?}", e))?;

            let description = String::from_utf16_lossy(&desc.Description);

            // Check if it's an Intel GPU
            if description.to_lowercase().contains("intel") {
                let memory_mb = desc.DedicatedVideoMemory / (1024 * 1024);
                gpus.push((description.trim_end_matches('\0').to_string(), "Intel".to_string(), memory_mb));
            }
        }

        if gpus.is_empty() {
            Err("No Intel GPU found".to_string())
        } else {
            Ok(gpus)
        }
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
}

#[cfg(not(target_os = "windows"))]
pub async fn get_amd_gpu_info() -> Result<Vec<(String, String, u64)>, String> {
    Err("AMD GPU detection is only available on Windows".to_string())
}

#[cfg(not(target_os = "windows"))]
pub async fn get_intel_gpu_info() -> Result<Vec<(String, String, u64)>, String> {
    Err("Intel GPU detection is only available on Windows".to_string())
}

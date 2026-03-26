#[cfg(target_os = "windows")]
use wmi::WMIConnection;

#[cfg(target_os = "windows")]
pub async fn get_cpu_temperature() -> Result<f32, String> {
    tokio::task::spawn_blocking(|| -> Result<f32, String> {
        let wmi_con = WMIConnection::new()
            .map_err(|e| format!("Failed to connect to WMI: {:?}", e))?;

        let results: Vec<std::collections::HashMap<String, wmi::Variant>> = wmi_con
            .raw_query("SELECT * FROM MSAcpi_ThermalZoneTemperature")
            .map_err(|e| format!("WMI query failed: {:?}", e))?;

        if let Some(result) = results.first() {
            if let Some(wmi::Variant::UI4(temp)) = result.get("CurrentTemperature") {
                // WMI returns temperature in tenths of Kelvin
                let celsius = (*temp as f32 / 10.0) - 273.15;
                return Ok(celsius);
            }
        }

        Err("No CPU temperature data available".to_string())
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
}

#[cfg(not(target_os = "windows"))]
pub async fn get_cpu_temperature() -> Result<f32, String> {
    Err("CPU temperature monitoring is only available on Windows".to_string())
}

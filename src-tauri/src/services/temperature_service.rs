/// Get CPU temperature in Celsius
pub async fn get_cpu_temperature() -> Result<f32, String> {
    #[cfg(target_os = "windows")]
    {
        super::wmi_service::query_cpu_temperature().await
    }

    #[cfg(not(target_os = "windows"))]
    {
        Err("CPU temperature monitoring is only available on Windows".to_string())
    }
}

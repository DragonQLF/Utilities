use crate::models::hardware::HardwareMonitorState;

/// Return memory usage (%)
pub fn memory_usage_percent(state: &HardwareMonitorState) -> i32 {
    let system = state.system.lock().unwrap();
    let used = system.used_memory() as f64;
    let total = system.total_memory() as f64;
    if total == 0.0 {
        0
    } else {
        ((used / total) * 100.0).round() as i32
    }
}

/// Get used memory in GB
pub fn used_memory_gb(state: &HardwareMonitorState) -> f32 {
    let system = state.system.lock().unwrap();
    let bytes = system.used_memory();
    bytes as f32 / (1024.0 * 1024.0 * 1024.0)
}

/// Get total memory in GB
pub fn total_memory_gb(state: &HardwareMonitorState) -> f32 {
    let system = state.system.lock().unwrap();
    let bytes = system.total_memory();
    bytes as f32 / (1024.0 * 1024.0 * 1024.0)
}

/// Get total memory in bytes
#[allow(dead_code)]
pub fn total_memory_bytes(state: &HardwareMonitorState) -> u64 {
    let system = state.system.lock().unwrap();
    system.total_memory()
}

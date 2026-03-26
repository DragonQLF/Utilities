use crate::models::hardware::HardwareMonitorState;

/// Return overall CPU usage (%)
/// Average the usage of each core and round
pub fn overall_cpu_usage(state: &HardwareMonitorState) -> i32 {
    let system = state.system.lock().unwrap();
    let cpus = system.cpus();
    if cpus.is_empty() {
        return 0;
    }
    let total: f32 = cpus.iter().map(|c| c.cpu_usage()).sum();
    (total / cpus.len() as f32).round() as i32
}

/// Return vector of CPU usage (%) for each core
#[allow(dead_code)]
pub fn per_cpu_usage(state: &HardwareMonitorState) -> Vec<f32> {
    let system = state.system.lock().unwrap();
    system.cpus().iter().map(|c| c.cpu_usage()).collect()
}

/// Get CPU count
pub fn cpu_count(state: &HardwareMonitorState) -> u32 {
    let system = state.system.lock().unwrap();
    system.cpus().len() as u32
}

/// Get CPU frequency in GHz
pub fn cpu_frequency(state: &HardwareMonitorState) -> f32 {
    let system = state.system.lock().unwrap();
    let cpus = system.cpus();
    if cpus.is_empty() {
        return 0.0;
    }
    // Get frequency from first CPU (all cores typically same)
    cpus[0].frequency() as f32 / 1000.0 // Convert MHz to GHz
}

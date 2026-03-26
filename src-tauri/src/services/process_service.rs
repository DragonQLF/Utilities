use crate::models::hardware::{HardwareMonitorState, ProcessInfo};
use sysinfo::ProcessesToUpdate;

/// Get list of all running processes with CPU and memory usage
pub fn get_process_list(state: &HardwareMonitorState) -> Vec<ProcessInfo> {
    let mut system = state.system.lock().unwrap();

    // Refresh process list
    system.refresh_processes(ProcessesToUpdate::All, true);

    let num_cores = system.cpus().len() as f32;

    system
        .processes()
        .values()
        .map(|process| {
            let pid = process.pid().as_u32();
            let name = process.name().to_string_lossy().into_owned();

            // Normalize CPU usage by core count
            let cpu = process.cpu_usage() / num_cores;

            // Memory in MB
            let memory = process.memory() as f32 / (1024.0 * 1024.0);

            // Determine status
            let status = if cpu > 1.0 {
                "Running".to_string()
            } else if memory > 50.0 {
                "Idle".to_string()
            } else {
                "Sleeping".to_string()
            };

            ProcessInfo {
                pid,
                name,
                cpu,
                memory,
                status,
            }
        })
        .collect()
}

/// Kill a process by PID
pub fn kill_process(state: &HardwareMonitorState, pid: u32) -> Result<(), String> {
    let system = state.system.lock().unwrap();

    let pid = sysinfo::Pid::from_u32(pid);

    if let Some(process) = system.process(pid) {
        if process.kill() {
            Ok(())
        } else {
            Err("Failed to kill process".to_string())
        }
    } else {
        Err("Process not found".to_string())
    }
}

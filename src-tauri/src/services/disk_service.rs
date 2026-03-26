use crate::models::hardware::HardwareMonitorState;
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DiskInfo {
    pub name: String,
    pub mount_point: String,
    pub total_gb: f32,
    pub used_gb: f32,
    pub free_gb: f32,
    pub percentage: i32,
    pub disk_type: String,
    pub file_system: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DiskIoStats {
    pub name: String,
    pub read_bytes_per_sec: u64,
    pub write_bytes_per_sec: u64,
    pub read_mb_per_sec: f32,
    pub write_mb_per_sec: f32,
}

/// Get total disk usage across all disks
pub fn total_disk_usage(_state: &HardwareMonitorState) -> (f32, f32, i32) {
    let disks = sysinfo::Disks::new_with_refreshed_list();

    let mut total_space: u64 = 0;
    let mut used_space: u64 = 0;

    for disk in disks.list() {
        total_space += disk.total_space();
        used_space += disk.total_space() - disk.available_space();
    }

    let total_gb = total_space as f32 / (1024.0 * 1024.0 * 1024.0);
    let used_gb = used_space as f32 / (1024.0 * 1024.0 * 1024.0);
    let percentage = if total_space == 0 {
        0
    } else {
        ((used_space as f64 / total_space as f64) * 100.0).round() as i32
    };

    (used_gb, total_gb, percentage)
}

/// Get individual disk information
pub fn get_disk_list() -> Vec<DiskInfo> {
    let disks = sysinfo::Disks::new_with_refreshed_list();

    disks
        .list()
        .iter()
        .map(|disk| {
            let total = disk.total_space();
            let available = disk.available_space();
            let used = total - available;

            let total_gb = total as f32 / (1024.0 * 1024.0 * 1024.0);
            let used_gb = used as f32 / (1024.0 * 1024.0 * 1024.0);
            let free_gb = available as f32 / (1024.0 * 1024.0 * 1024.0);

            let percentage = if total == 0 {
                0
            } else {
                ((used as f64 / total as f64) * 100.0).round() as i32
            };

            DiskInfo {
                name: disk.name().to_string_lossy().into_owned(),
                mount_point: disk.mount_point().to_string_lossy().into_owned(),
                total_gb,
                used_gb,
                free_gb,
                percentage,
                disk_type: format!("{:?}", disk.kind()),
                file_system: disk.file_system().to_string_lossy().into_owned(),
            }
        })
        .collect()
}

/// Get disk I/O statistics
pub async fn get_disk_io_stats() -> Vec<DiskIoStats> {
    match crate::services::wmi_service::query_disk_io().await {
        Ok(disk_io) => {
            disk_io
                .into_iter()
                .map(|(name, (read_bytes, write_bytes))| {
                    let read_mb = read_bytes as f32 / (1024.0 * 1024.0);
                    let write_mb = write_bytes as f32 / (1024.0 * 1024.0);

                    DiskIoStats {
                        name,
                        read_bytes_per_sec: read_bytes,
                        write_bytes_per_sec: write_bytes,
                        read_mb_per_sec: read_mb,
                        write_mb_per_sec: write_mb,
                    }
                })
                .collect()
        }
        Err(_) => vec![],
    }
}

/// Get aggregated disk I/O speed across all disks (for system vitals)
pub fn get_disk_io_speed(_state: &HardwareMonitorState) -> (f32, f32) {
    // Use blocking runtime to call async function
    let rt = tokio::runtime::Runtime::new().unwrap();
    let stats = rt.block_on(get_disk_io_stats());
    
    let total_read: f32 = stats.iter().map(|s| s.read_bytes_per_sec as f32).sum();
    let total_write: f32 = stats.iter().map(|s| s.write_bytes_per_sec as f32).sum();
    
    (total_read, total_write)
}

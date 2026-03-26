use crate::models::hardware::HardwareMonitorState;
use std::sync::Arc;
use std::sync::Mutex;

/// Network adapter information
#[derive(Debug, Clone, serde::Serialize)]
pub struct NetworkAdapter {
    pub name: String,
    pub adapter_type: String,
    pub mac_address: Option<String>,
    pub received: u64,      // Total bytes received
    pub transmitted: u64,   // Total bytes transmitted
}

/// Get network adapter information
pub async fn get_network_adapters() -> Result<Vec<NetworkAdapter>, String> {
    let networks = sysinfo::Networks::new_with_refreshed_list();

    let mut adapters = Vec::new();

    for (interface_name, network) in networks.list() {
        // Determine adapter type based on name patterns
        let adapter_type = if interface_name.to_lowercase().contains("wi-fi")
            || interface_name.to_lowercase().contains("wireless")
            || interface_name.to_lowercase().contains("wlan") {
            "WiFi".to_string()
        } else if interface_name.to_lowercase().contains("ethernet")
            || interface_name.to_lowercase().contains("eth") {
            "Ethernet".to_string()
        } else if interface_name.to_lowercase().contains("loopback")
            || interface_name.to_lowercase().contains("lo") {
            "Loopback".to_string()
        } else {
            "Other".to_string()
        };

        // Get MAC address
        let mac_address = network.mac_address();
        let mac_str = if mac_address.0.iter().any(|&b| b != 0) {
            Some(format!(
                "{:02X}:{:02X}:{:02X}:{:02X}:{:02X}:{:02X}",
                mac_address.0[0], mac_address.0[1], mac_address.0[2],
                mac_address.0[3], mac_address.0[4], mac_address.0[5]
            ))
        } else {
            None
        };

        adapters.push(NetworkAdapter {
            name: interface_name.clone(),
            adapter_type,
            mac_address: mac_str,
            received: network.received(),
            transmitted: network.transmitted(),
        });
    }

    Ok(adapters)
}

/// Network statistics tracker with Networks instance
pub struct NetworkStats {
    pub networks: sysinfo::Networks,
    pub last_received: u64,
    pub last_transmitted: u64,
    pub initialized: bool,
}

impl Default for NetworkStats {
    fn default() -> Self {
        Self {
            networks: sysinfo::Networks::new_with_refreshed_list(),
            last_received: 0,
            last_transmitted: 0,
            initialized: false,
        }
    }
}

/// Get current network download and upload speeds
/// Returns: (download_mb_per_sec, upload_mb_per_sec, download_bytes_per_sec, upload_bytes_per_sec)
pub fn get_network_speed(
    _state: &HardwareMonitorState,
    stats: &Arc<Mutex<NetworkStats>>,
) -> (f32, f32, f32, f32) {
    let mut stats = stats.lock().unwrap();
    
    // Refresh the networks to get current data
    // true = remove interfaces that are no longer listed
    stats.networks.refresh(true);

    let mut total_received: u64 = 0;
    let mut total_transmitted: u64 = 0;

    // Sum up all network interfaces
    for (_interface_name, network) in stats.networks.list() {
        total_received += network.received();
        total_transmitted += network.transmitted();
    }

    // On first call, just initialize the values and return 0
    if !stats.initialized {
        stats.last_received = total_received;
        stats.last_transmitted = total_transmitted;
        stats.initialized = true;
        return (0.0, 0.0, 0.0, 0.0);
    }

    // Calculate delta since last check
    let download_bytes = total_received.saturating_sub(stats.last_received);
    let upload_bytes = total_transmitted.saturating_sub(stats.last_transmitted);

    // Update stats for next call
    stats.last_received = total_received;
    stats.last_transmitted = total_transmitted;

    // Convert to MB/s
    let download_mb = download_bytes as f32 / (1024.0 * 1024.0);
    let upload_mb = upload_bytes as f32 / (1024.0 * 1024.0);
    
    // Also return bytes per second
    let download_bytes_per_sec = download_bytes as f32;
    let upload_bytes_per_sec = upload_bytes as f32;

    (download_mb, upload_mb, download_bytes_per_sec, upload_bytes_per_sec)
}

/// Get current network speed rates in bytes per second (deprecated - use get_network_speed instead)
pub fn get_network_speed_rate(_stats: &Arc<Mutex<NetworkStats>>) -> (f32, f32) {
    // This function is deprecated and should not be used
    (0.0, 0.0)
}

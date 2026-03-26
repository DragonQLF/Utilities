use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use chrono::Utc;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
#[allow(non_camel_case_types)]
pub enum DeviceType {
    Android,
    iOS,  // Suppress warning: iOS is correct branding, not IOs
    Browser,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum DeviceStatus {
    Paired,
    Connected,
    Disconnected,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PairedDevice {
    pub id: String,
    pub name: String,
    pub device_type: DeviceType,
    pub status: DeviceStatus,
    pub paired_at: i64,
    pub last_connected: Option<i64>,
    pub ip_address: Option<String>,
}

#[derive(Default, Clone)]
pub struct DeviceManager {
    pub devices: Arc<Mutex<HashMap<String, PairedDevice>>>,
}

impl DeviceManager {
    pub fn new() -> Self {
        Self {
            devices: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn add_device(&self, device: PairedDevice) {
        let mut devices = self.devices.lock().unwrap();
        devices.insert(device.id.clone(), device);
    }

    // Future feature: Track individual device connections
    #[allow(dead_code)]
    pub fn get_device(&self, device_id: &str) -> Option<PairedDevice> {
        let devices = self.devices.lock().unwrap();
        devices.get(device_id).cloned()
    }

    // Future feature: Update device status when connecting/disconnecting
    #[allow(dead_code)]
    pub fn update_device_status(&self, device_id: &str, status: DeviceStatus) {
        let mut devices = self.devices.lock().unwrap();
        if let Some(device) = devices.get_mut(device_id) {
            device.status = status;
            if matches!(device.status, DeviceStatus::Connected) {
                device.last_connected = Some(Utc::now().timestamp_millis());
            }
        }
    }

    // Future feature: Track device IP addresses
    #[allow(dead_code)]
    pub fn update_device_ip(&self, device_id: &str, ip: String) {
        let mut devices = self.devices.lock().unwrap();
        if let Some(device) = devices.get_mut(device_id) {
            device.ip_address = Some(ip);
        }
    }

    pub fn get_all_devices(&self) -> Vec<PairedDevice> {
        let devices = self.devices.lock().unwrap();
        let mut device_list: Vec<PairedDevice> = devices.values().cloned().collect();
        device_list.sort_by(|a, b| b.paired_at.cmp(&a.paired_at));
        device_list
    }

    pub fn remove_device(&self, device_id: &str) {
        let mut devices = self.devices.lock().unwrap();
        devices.remove(device_id);
    }

    // Future feature: Get only connected devices for WebSocket broadcasts
    #[allow(dead_code)]
    pub fn get_connected_devices(&self) -> Vec<PairedDevice> {
        let devices = self.devices.lock().unwrap();
        devices
            .values()
            .filter(|d| matches!(d.status, DeviceStatus::Connected))
            .cloned()
            .collect()
    }
}

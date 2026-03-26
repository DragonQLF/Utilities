use wmi::WMIConnection;

/// Motherboard information
#[derive(Debug, Clone, serde::Serialize)]
pub struct MotherboardInfo {
    pub manufacturer: Option<String>,
    pub model: Option<String>,
    pub chipset: Option<String>,
    pub bios: Option<String>,
}

/// Get motherboard information (manufacturer, model, chipset, BIOS)
#[cfg(target_os = "windows")]
pub async fn get_motherboard_info() -> Result<MotherboardInfo, String> {
    let wmi_con = WMIConnection::new()
        .map_err(|e| format!("WMI connection failed: {:?}", e))?;

    // Get motherboard info from Win32_BaseBoard
    let board_results: Vec<BaseboardWmi> = wmi_con
        .raw_query("SELECT Manufacturer, Product FROM Win32_BaseBoard")
        .map_err(|e| format!("Failed to query motherboard: {:?}", e))?;

    // Get BIOS info from Win32_BIOS
    let bios_results: Vec<BiosWmi> = wmi_con
        .raw_query("SELECT SMBIOSBIOSVersion FROM Win32_BIOS")
        .map_err(|e| format!("Failed to query BIOS: {:?}", e))?;

    let board = board_results.first();
    let bios = bios_results.first();

    Ok(MotherboardInfo {
        manufacturer: board.and_then(|b| b.manufacturer.clone()),
        model: board.and_then(|b| b.product.clone()),
        chipset: None, // Chipset is difficult to detect via WMI, would require device enumeration
        bios: bios.and_then(|b| b.smbios_bios_version.clone()),
    })
}

/// Get motherboard information (manufacturer, model, chipset, BIOS)
#[cfg(not(target_os = "windows"))]
pub async fn get_motherboard_info() -> Result<MotherboardInfo, String> {
    Err("Motherboard info only available on Windows".to_string())
}

/// Get memory details (speed and slots)
#[cfg(target_os = "windows")]
pub async fn get_memory_details() -> Result<MemoryDetails, String> {
    let wmi_con = WMIConnection::new()
        .map_err(|e| format!("WMI connection failed: {:?}", e))?;

    // Get memory info from physical memory modules
    let memory_results: Vec<MemoryWmi> = wmi_con
        .raw_query("SELECT Speed, ConfiguredClockSpeed FROM Win32_PhysicalMemory")
        .map_err(|e| format!("Failed to query memory: {:?}", e))?;

    // Get total memory slots from motherboard
    let slot_results: Vec<MemorySlotsWmi> = wmi_con
        .raw_query("SELECT MemoryDevices FROM Win32_PhysicalMemoryArray")
        .map_err(|e| format!("Failed to query memory slots: {:?}", e))?;

    let memory = memory_results.first();
    let slots = slot_results.first();

    let ram_speed = memory
        .and_then(|m| m.configured_clock_speed.or(m.speed))
        .map(|s| format!("{} MHz", s));

    let ram_slots = slots
        .and_then(|s| s.memory_devices)
        .map(|total_slots| {
            let used_slots = memory_results.len() as u32;
            format!("{}/{} slots", used_slots, total_slots)
        });

    Ok(MemoryDetails {
        speed: ram_speed,
        slots: ram_slots,
    })
}

/// Get memory details (speed and slots)
#[cfg(not(target_os = "windows"))]
pub async fn get_memory_details() -> Result<MemoryDetails, String> {
    Err("Memory details only available on Windows".to_string())
}

#[cfg(target_os = "windows")]
#[derive(serde::Deserialize, Debug)]
struct BaseboardWmi {
    #[serde(rename = "Manufacturer")]
    manufacturer: Option<String>,
    #[serde(rename = "Product")]
    product: Option<String>,
}

#[cfg(target_os = "windows")]
#[derive(serde::Deserialize, Debug)]
struct BiosWmi {
    #[serde(rename = "SMBIOSBIOSVersion")]
    smbios_bios_version: Option<String>,
}

#[cfg(target_os = "windows")]
#[derive(serde::Deserialize, Debug)]
struct MemoryWmi {
    #[serde(rename = "Speed")]
    speed: Option<u32>,
    #[serde(rename = "ConfiguredClockSpeed")]
    configured_clock_speed: Option<u32>,
}

#[cfg(target_os = "windows")]
#[derive(serde::Deserialize, Debug)]
struct MemorySlotsWmi {
    #[serde(rename = "MemoryDevices")]
    memory_devices: Option<u32>,
}

#[derive(Debug, Clone)]
pub struct MemoryDetails {
    pub speed: Option<String>,
    pub slots: Option<String>,
}

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};
use sysinfo;

/// Main application state for hardware monitoring
pub struct HardwareMonitorState {
    pub system: Arc<Mutex<sysinfo::System>>,
    pub cpu_history: Arc<Mutex<VecDeque<f32>>>,
    pub memory_history: Arc<Mutex<VecDeque<f32>>>,
    pub gpu_usage_histories: Arc<Mutex<HashMap<String, VecDeque<f32>>>>, // GPU name -> usage history
    pub gpu_temp_histories: Arc<Mutex<HashMap<String, VecDeque<f32>>>>,  // GPU name -> temp history
    pub process_cpu_histories: Arc<Mutex<HashMap<sysinfo::Pid, VecDeque<f32>>>>,
    pub process_memory_histories: Arc<Mutex<HashMap<sysinfo::Pid, VecDeque<f32>>>>,
}

impl Default for HardwareMonitorState {
    fn default() -> Self {
        Self {
            system: Arc::new(Mutex::new(sysinfo::System::new_all())),
            cpu_history: Arc::new(Mutex::new(VecDeque::with_capacity(60))),
            memory_history: Arc::new(Mutex::new(VecDeque::with_capacity(60))),
            gpu_usage_histories: Arc::new(Mutex::new(HashMap::new())),
            gpu_temp_histories: Arc::new(Mutex::new(HashMap::new())),
            process_cpu_histories: Arc::new(Mutex::new(HashMap::new())),
            process_memory_histories: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}

/// Complete system information
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfo {
    pub hostname: String,
    pub cpu: CpuInfo,
    pub memory: MemoryInfo,
    pub gpu: Option<GpuInfo>,
    pub wallpaper: Option<String>,
}

/// CPU information
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CpuInfo {
    pub model: String,
    pub speed: String,
    pub cores: u32,
    pub vendor: String,
}

/// Memory information
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryInfo {
    pub total: String,
    pub total_bytes: u64,
    pub speed: Option<String>,      // RAM speed in MHz
    pub slots: Option<String>,      // Number of memory slots
}

/// GPU information
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuInfo {
    pub name: String,
    pub vendor: String,
    pub memory: Option<String>,
}

/// Name-value pair for temperatures and other metrics
#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct NameValue {
    pub name: String,
    pub value: i32,
}

/// System vitals (current usage)
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemVitals {
    pub cpu: CpuVitals,
    pub memory: MemoryVitals,
    pub disk: DiskVitals,
    pub network: NetworkVitals,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CpuVitals {
    pub usage: i32,
    pub cores: u32,
    pub speed: f32,
    pub per_core_usage: Vec<f32>, // Individual core usage percentages
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryVitals {
    pub used: f32,
    pub total: f32,
    pub percentage: i32,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskVitals {
    pub used: f32,
    pub total: f32,
    pub percentage: i32,
    pub read_bytes_per_sec: f32,  // Disk read speed in bytes/sec
    pub write_bytes_per_sec: f32, // Disk write speed in bytes/sec
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkVitals {
    pub download: f32,      // Total downloaded bytes
    pub upload: f32,        // Total uploaded bytes
    pub download_speed: f32, // Current download speed in bytes/sec
    pub upload_speed: f32,   // Current upload speed in bytes/sec
}

/// Process information
#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProcessInfo {
    pub pid: u32,
    pub name: String,
    pub cpu: f32,
    pub memory: f32,
    pub status: String,
}

/// Performance history data
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PerformanceHistory {
    pub timestamps: Vec<i64>,
    pub cpu: Vec<f32>,
    pub memory: Vec<f32>,
    pub gpu_usage: HashMap<String, Vec<f32>>,  // GPU name -> usage history
    pub gpu_temps: HashMap<String, Vec<f32>>,  // GPU name -> temp history
}

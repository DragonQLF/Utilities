use crate::phone::{
    device::{DeviceManager, PairedDevice},
    pairing::{generate_pairing_url, generate_qr_code, PairingManager},
    server::start_phone_server,
};
use crate::models::clipboard::ClipboardState;
use crate::models::media::MediaConverterState;
use crate::models::downloader::DownloaderState;
use crate::commands::file_explorer::FileExplorerState;
use local_ip_address::local_ip;
use std::sync::Arc;
use tauri::State;
use tokio::sync::Mutex;

pub struct PhoneServerHandle {
    pub is_running: Arc<Mutex<bool>>,
    pub port: u16,
    pub device_manager: DeviceManager,
    pub pairing_manager: PairingManager,
}

impl PhoneServerHandle {
    pub fn new(port: u16) -> Self {
        Self {
            is_running: Arc::new(Mutex::new(false)),
            port,
            device_manager: DeviceManager::new(),
            pairing_manager: PairingManager::new(),
        }
    }
}

#[tauri::command]
pub async fn start_phone_link(
    app_handle: tauri::AppHandle,
    handle: State<'_, PhoneServerHandle>,
    clipboard_state: State<'_, ClipboardState>,
    media_state: State<'_, MediaConverterState>,
    downloader_state: State<'_, DownloaderState>,
    file_explorer_state: State<'_, FileExplorerState>,
) -> Result<String, String> {
    let mut is_running = handle.is_running.lock().await;

    if *is_running {
        return Ok("Server already running".to_string());
    }

    let port = handle.port;
    let device_manager = handle.device_manager.clone();
    let pairing_manager = handle.pairing_manager.clone();
    let clipboard_state = clipboard_state.inner().clone();
    let media_state = media_state.inner().clone();
    let downloader_state = downloader_state.inner().clone();
    let file_explorer_state = file_explorer_state.inner().clone();

    // Start server in background
    let is_running_clone = handle.is_running.clone();
    tauri::async_runtime::spawn(async move {
        println!("🚀 Starting phone server on port {}...", port);
        match start_phone_server(
            port,
            device_manager,
            pairing_manager,
            clipboard_state,
            media_state,
            downloader_state,
            file_explorer_state,
            Some(app_handle),
        )
        .await
        {
            Ok(_) => {
                println!("✅ Phone server started successfully");
            }
            Err(e) => {
                eprintln!("❌ Phone server error: {}", e);
                // Mark as not running if it failed
                *is_running_clone.lock().await = false;
            }
        }
    });

    *is_running = true;

    let ip = local_ip()
        .map(|ip| ip.to_string())
        .unwrap_or_else(|_| "localhost".to_string());

    Ok(format!("Server started on {}:{}", ip, port))
}

#[tauri::command]
pub async fn stop_phone_link(
    handle: State<'_, PhoneServerHandle>,
) -> Result<String, String> {
    let mut is_running = handle.is_running.lock().await;
    *is_running = false;
    Ok("Server stopped".to_string())
}

#[tauri::command]
pub async fn get_phone_link_status(
    handle: State<'_, PhoneServerHandle>,
) -> Result<serde_json::Value, String> {
    let is_running = *handle.is_running.lock().await;
    let ip = local_ip()
        .map(|ip| ip.to_string())
        .unwrap_or_else(|_| "localhost".to_string());

    Ok(serde_json::json!({
        "running": is_running,
        "ip": ip,
        "port": handle.port,
        "url": format!("http://{}:{}", ip, handle.port)
    }))
}

#[tauri::command]
pub async fn generate_phone_qr(
    handle: State<'_, PhoneServerHandle>,
) -> Result<String, String> {
    let ip = local_ip()
        .map(|ip| ip.to_string())
        .unwrap_or_else(|_| "localhost".to_string());

    let pairing_code = handle.pairing_manager.generate_pairing_code();
    let url = generate_pairing_url(&ip, handle.port, &pairing_code.code);

    generate_qr_code(&url)
}

#[tauri::command]
pub fn get_paired_devices(
    handle: State<'_, PhoneServerHandle>,
) -> Result<Vec<PairedDevice>, String> {
    Ok(handle.device_manager.get_all_devices())
}

#[tauri::command]
pub fn remove_paired_device(
    device_id: String,
    handle: State<'_, PhoneServerHandle>,
) -> Result<(), String> {
    handle.device_manager.remove_device(&device_id);
    Ok(())
}

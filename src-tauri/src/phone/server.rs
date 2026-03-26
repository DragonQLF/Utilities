use axum::{
    extract::{ws::{Message, WebSocket}, Multipart, State, WebSocketUpgrade},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Arc;
use tokio::sync::RwLock;
use tower_http::cors::CorsLayer;
use tower_http::services::{ServeDir, ServeFile};
use local_ip_address::local_ip;
use arboard;
use sysinfo::System;
use axum::body::Body;
use axum::http::Request;

use super::{
    device::{DeviceManager, DeviceStatus, DeviceType, PairedDevice},
    file_transfer::save_uploaded_file,
    pairing::{generate_pairing_url, generate_qr_code, PairingManager, PairingRequest},
};
use crate::models::clipboard::ClipboardState;
use crate::models::media::MediaConverterState;
use crate::models::downloader::DownloaderState;
use crate::commands::file_explorer::FileExplorerState;

pub type ConnectedDevices = Arc<RwLock<HashMap<String, tokio::sync::mpsc::Sender<String>>>>;

/// Proxy handler for dev mode - forwards requests to Next.js dev server
async fn proxy_handler(req: Request<Body>) -> Response<Body> {
    let uri = req.uri();
    let url = format!("http://localhost:3000{}", uri);

    println!("📱 Proxying {} {} to Next.js dev server", req.method(), uri);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .unwrap();

    let mut request_builder = client.request(req.method().clone(), &url);

    // List of headers that should NOT be forwarded (hop-by-hop headers)
    const HOP_BY_HOP_HEADERS: &[&str] = &[
        "connection",
        "keep-alive",
        "proxy-authenticate",
        "proxy-authorization",
        "te",
        "trailers",
        "transfer-encoding",
        "upgrade",
        "host", // Don't forward original host
    ];

    // Copy only safe headers
    for (key, value) in req.headers() {
        let key_str = key.as_str().to_lowercase();
        if !HOP_BY_HOP_HEADERS.contains(&key_str.as_str()) {
            request_builder = request_builder.header(key, value);
        }
    }

    // Set correct host for Next.js dev server
    request_builder = request_builder.header("Host", "localhost:3000");

    // For POST/PUT/PATCH, copy body
    if req.method() == "POST" || req.method() == "PUT" || req.method() == "PATCH" {
        let body_bytes = axum::body::to_bytes(req.into_body(), usize::MAX).await.unwrap_or_default();
        request_builder = request_builder.body(body_bytes);
    }

    match request_builder.send().await {
        Ok(resp) => {
            let status = resp.status();
            println!("✅ Proxy received {} response from Next.js", status);

            let mut response = Response::builder().status(status);

            // Copy response headers (excluding hop-by-hop)
            for (key, value) in resp.headers().iter() {
                let key_str = key.as_str().to_lowercase();
                if !HOP_BY_HOP_HEADERS.contains(&key_str.as_str()) {
                    response = response.header(key, value);
                }
            }

            // Stream the body instead of loading it all into memory
            let body_bytes = match resp.bytes().await {
                Ok(bytes) => {
                    println!("✅ Proxy forwarding {} bytes to phone", bytes.len());
                    bytes
                }
                Err(e) => {
                    eprintln!("❌ Failed to read response body: {}", e);
                    return (StatusCode::BAD_GATEWAY, "Failed to read response from dev server").into_response();
                }
            };

            match response.body(Body::from(body_bytes)) {
                Ok(resp) => resp,
                Err(e) => {
                    eprintln!("❌ Failed to build response: {}", e);
                    (StatusCode::INTERNAL_SERVER_ERROR, "Failed to build proxy response").into_response()
                }
            }
        }
        Err(e) => {
            eprintln!("❌ Proxy request failed: {}", e);
            (StatusCode::BAD_GATEWAY, format!("Failed to proxy to dev server: {}", e)).into_response()
        }
    }
}

#[derive(Clone)]
pub struct PhoneServerState {
    pub device_manager: DeviceManager,
    pub pairing_manager: PairingManager,
    // Future feature: Track WebSocket connections for real-time broadcasts
    #[allow(dead_code)]
    pub connected_devices: ConnectedDevices,
    pub clipboard_state: ClipboardState,
    pub media_state: MediaConverterState,
    pub downloader_state: DownloaderState,
    pub file_explorer_state: FileExplorerState,
    pub port: u16,
}

impl PhoneServerState {
    pub fn new(
        port: u16,
        device_manager: DeviceManager,
        pairing_manager: PairingManager,
        clipboard_state: ClipboardState,
        media_state: MediaConverterState,
        downloader_state: DownloaderState,
        file_explorer_state: FileExplorerState,
    ) -> Self {
        Self {
            device_manager,
            pairing_manager,
            connected_devices: Arc::new(RwLock::new(HashMap::new())),
            clipboard_state,
            media_state,
            downloader_state,
            file_explorer_state,
            port,
        }
    }
}

/// Start the phone integration HTTP + WebSocket server
pub async fn start_phone_server(
    port: u16,
    device_manager: DeviceManager,
    pairing_manager: PairingManager,
    clipboard_state: ClipboardState,
    media_state: MediaConverterState,
    downloader_state: DownloaderState,
    file_explorer_state: FileExplorerState,
    app_handle: Option<tauri::AppHandle>,
) -> Result<(), String> {
    let state = PhoneServerState::new(
        port,
        device_manager,
        pairing_manager,
        clipboard_state,
        media_state,
        downloader_state,
        file_explorer_state,
    );

    // Check if Next.js dev server is running on port 3000
    let is_dev_mode = tokio::net::TcpStream::connect("127.0.0.1:3000").await.is_ok();

    let mut app = Router::new()
        // API routes (must come before static file serving)
        .route("/api/phone/status", get(phone_status_handler))
        .route("/api/qr", get(qr_code_handler))
        .route("/api/pair", post(pair_device_handler))
        .route("/api/devices", get(list_devices_handler))
        .route("/api/phone/remove-device", post(remove_device_handler))
        .route("/api/upload", post(upload_file_handler))
        .route("/api/clipboard", get(get_clipboard_handler))
        .route("/api/clipboard", post(set_clipboard_handler))
        // System monitoring APIs
        .route("/api/system/info", get(system_info_handler))
        .route("/api/system/cpu", get(cpu_info_handler))
        .route("/api/system/memory", get(memory_info_handler))
        .route("/api/system/disks", get(disks_info_handler))
        // Clipboard APIs
        .route("/api/clipboard/history", get(clipboard_history_handler))
        .route("/api/clipboard/clear", post(clear_clipboard_handler))
        // Media converter APIs
        .route("/api/media/jobs", get(media_jobs_handler))
        .route("/api/media/formats", get(media_formats_handler))
        // Downloader APIs
        .route("/api/downloader/jobs", get(downloader_jobs_handler))
        // Settings APIs
        .route("/api/settings/autostart", get(get_autostart_handler))
        .route("/api/settings/autostart", post(set_autostart_handler))
        // File explorer APIs
        .route("/api/files/search", post(search_files_handler))
        .route("/api/files/fuzzy-search", post(fuzzy_search_files_handler))
        .route("/api/files/list", post(list_directory_handler))
        .route("/api/files/index", post(index_directory_handler))
        .route("/api/files/system-dirs", get(get_system_dirs_handler))
        .route("/api/files/stats", get(get_file_stats_handler))
        .route("/ws", get(websocket_handler));

    // Choose between dev mode (proxy) and production mode (static files)
    if is_dev_mode {
        println!("Phone server in DEV MODE: Proxying to Next.js dev server at localhost:3000");
        app = app.fallback(proxy_handler);
    } else {
        // Get the path to the dist directory (Next.js static build)
        let static_dir = if let Some(handle) = app_handle {
            // Production mode with Tauri - use PathResolver to find bundled resources
            use tauri::Manager;
            let resource_path = handle.path().resource_dir()
                .map_err(|e| format!("Failed to get resource directory: {}", e))?;
            let dist_path = resource_path.join("dist");
            
            if dist_path.exists() {
                println!("Using Tauri bundled dist path: {}", dist_path.display());
                dist_path
            } else {
                return Err(format!("Bundled dist folder not found at {}. The resources may not have been bundled correctly.", dist_path.display()));
            }
        } else {
            // Fallback for dev mode without Tauri handle
            let dist_path_dev = std::env::current_dir()
                .ok()
                .map(|p| p.join("dist"));
            
            if let Some(ref dev_path) = dist_path_dev {
                if dev_path.exists() {
                    println!("Using dev dist path: {}", dev_path.display());
                    dev_path.clone()
                } else {
                    return Err(format!("Static files not found at {}. Please run 'npm run build' first.", dev_path.display()));
                }
            } else {
                return Err("Could not determine static files path".to_string());
            }
        };

        println!("Phone server in PRODUCTION MODE: Serving static files from {}", static_dir.display());

        app = app.fallback_service(
            ServeDir::new(&static_dir)
                .append_index_html_on_directories(true)
                .fallback(ServeFile::new(static_dir.join("index.html")))
        );
    }

    let app = app.layer(CorsLayer::permissive()).with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], port));

    println!("Phone server starting on {}", addr);

    axum::serve(
        tokio::net::TcpListener::bind(addr)
            .await
            .map_err(|e| format!("Failed to bind server: {}", e))?,
        app,
    )
    .await
    .map_err(|e| format!("Server error: {}", e))
}

#[derive(Serialize)]
struct PhoneStatusResponse {
    running: bool,
    ip: String,
    port: u16,
    url: String,
}

/// Get phone link status
async fn phone_status_handler(State(state): State<PhoneServerState>) -> Json<PhoneStatusResponse> {
    let ip = local_ip().unwrap_or_else(|_| "localhost".parse().unwrap());

    Json(PhoneStatusResponse {
        running: true,  // If this endpoint is accessible, the server is running
        ip: ip.to_string(),
        port: state.port,
        url: format!("http://{}:{}", ip, state.port),
    })
}

/// Generate QR code
async fn qr_code_handler(State(state): State<PhoneServerState>) -> Response {
    let ip = match local_ip() {
        Ok(ip) => ip.to_string(),
        Err(_) => return (StatusCode::INTERNAL_SERVER_ERROR, "Could not get local IP").into_response(),
    };

    let pairing_code = state.pairing_manager.generate_pairing_code();
    let url = generate_pairing_url(&ip, state.port, &pairing_code.code);

    match generate_qr_code(&url) {
        Ok(svg) => (StatusCode::OK, [("Content-Type", "image/svg+xml")], svg).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e).into_response(),
    }
}

#[derive(Serialize)]
struct PairResponse {
    device_id: String,
    status: String,
}

/// Pair device
async fn pair_device_handler(
    State(state): State<PhoneServerState>,
    Json(req): Json<PairingRequest>,
) -> Response {
    if !state.pairing_manager.verify_code(&req.pairing_code) {
        return (StatusCode::BAD_REQUEST, "Invalid pairing code").into_response();
    }

    state.pairing_manager.consume_code(&req.pairing_code);

    let device_type = match req.device_type.to_lowercase().as_str() {
        "android" => DeviceType::Android,
        "ios" => DeviceType::iOS,
        "browser" => DeviceType::Browser,
        _ => DeviceType::Unknown,
    };

    let device = PairedDevice {
        id: req.device_id.clone(),
        name: req.device_name,
        device_type,
        status: DeviceStatus::Paired,
        paired_at: chrono::Utc::now().timestamp_millis(),
        last_connected: None,
        ip_address: None,
    };

    state.device_manager.add_device(device.clone());
    
    // Broadcast device_added event to all connected clients
    broadcast_event(&state, "device_added", serde_json::json!(device)).await;

    Json(PairResponse {
        device_id: req.device_id,
        status: "paired".to_string(),
    })
    .into_response()
}

/// List devices
async fn list_devices_handler(State(state): State<PhoneServerState>) -> Json<Vec<PairedDevice>> {
    Json(state.device_manager.get_all_devices())
}

#[derive(Deserialize)]
struct RemoveDeviceRequest {
    #[serde(rename = "deviceId")]
    device_id: String,
}

/// Remove paired device
async fn remove_device_handler(
    State(state): State<PhoneServerState>,
    Json(req): Json<RemoveDeviceRequest>,
) -> Response {
    state.device_manager.remove_device(&req.device_id);
    
    // Broadcast device_removed event to all connected clients
    broadcast_event(&state, "device_removed", serde_json::json!({
        "device_id": req.device_id
    })).await;
    
    Json(serde_json::json!({"status": "success"})).into_response()
}

/// Upload file
async fn upload_file_handler(
    State(_state): State<PhoneServerState>,
    mut multipart: Multipart,
) -> Response {
    let mut filename = String::new();
    let mut file_data = Vec::new();

    while let Some(field) = multipart.next_field().await.unwrap_or(None) {
        let field_name = field.name().unwrap_or("").to_string();

        if field_name == "file" {
            filename = field.file_name().unwrap_or("unknown").to_string();
            file_data = field.bytes().await.unwrap_or_default().to_vec();
        }
    }

    match save_uploaded_file(&filename, file_data).await {
        Ok(path) => Json(serde_json::json!({
            "status": "success",
            "filename": filename,
            "path": path.to_string_lossy()
        }))
        .into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e).into_response(),
    }
}

#[derive(Serialize)]
struct ClipboardResponse {
    content: String,
}

#[derive(Deserialize)]
struct ClipboardRequest {
    content: String,
}

/// Get desktop clipboard content
async fn get_clipboard_handler() -> Response {
    match arboard::Clipboard::new() {
        Ok(mut clipboard) => {
            match clipboard.get_text() {
                Ok(content) => Json(ClipboardResponse { content }).into_response(),
                Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to read clipboard: {}", e)).into_response(),
            }
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to access clipboard: {}", e)).into_response(),
    }
}

/// Set desktop clipboard content
async fn set_clipboard_handler(Json(req): Json<ClipboardRequest>) -> Response {
    match arboard::Clipboard::new() {
        Ok(mut clipboard) => {
            match clipboard.set_text(&req.content) {
                Ok(_) => Json(serde_json::json!({"status": "success"})).into_response(),
                Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to write clipboard: {}", e)).into_response(),
            }
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to access clipboard: {}", e)).into_response(),
    }
}

/// Get comprehensive system information
async fn system_info_handler() -> Json<serde_json::Value> {
    let mut sys = System::new_all();
    sys.refresh_all();

    Json(serde_json::json!({
        "hostname": System::host_name().unwrap_or_default(),
        "os_name": System::name().unwrap_or_default(),
        "os_version": System::os_version().unwrap_or_default(),
        "kernel_version": System::kernel_version().unwrap_or_default(),
        "uptime_seconds": System::uptime(),
        "cpu_usage": sys.global_cpu_usage(),
        "cpu_count": sys.cpus().len(),
        "total_memory": sys.total_memory(),
        "used_memory": sys.used_memory(),
        "memory_usage_percent": (sys.used_memory() as f32 / sys.total_memory() as f32) * 100.0,
    }))
}

/// Get detailed CPU information
async fn cpu_info_handler() -> Json<serde_json::Value> {
    let mut sys = System::new_all();
    sys.refresh_cpu_all();

    let cpus: Vec<_> = sys.cpus().iter().map(|cpu| {
        serde_json::json!({
            "name": cpu.name(),
            "brand": cpu.brand(),
            "frequency_mhz": cpu.frequency(),
            "usage_percent": cpu.cpu_usage(),
        })
    }).collect();

    Json(serde_json::json!({
        "cpus": cpus,
        "global_usage": sys.global_cpu_usage(),
        "core_count": sys.cpus().len(),
    }))
}

/// Get memory information
async fn memory_info_handler() -> Json<serde_json::Value> {
    let mut sys = System::new_all();
    sys.refresh_memory();

    let total = sys.total_memory();
    let used = sys.used_memory();
    let available = sys.available_memory();

    Json(serde_json::json!({
        "total_bytes": total,
        "used_bytes": used,
        "available_bytes": available,
        "usage_percent": (used as f32 / total as f32) * 100.0,
        "swap_total_bytes": sys.total_swap(),
        "swap_used_bytes": sys.used_swap(),
    }))
}

/// Get disk information
async fn disks_info_handler() -> Json<serde_json::Value> {
    use sysinfo::Disks;

    let disks = Disks::new_with_refreshed_list();

    let disk_list: Vec<_> = disks.iter().map(|disk| {
        let total = disk.total_space();
        let available = disk.available_space();
        let used = total - available;

        serde_json::json!({
            "name": disk.name().to_string_lossy(),
            "mount_point": disk.mount_point().to_string_lossy(),
            "total_bytes": total,
            "available_bytes": available,
            "used_bytes": used,
            "usage_percent": if total > 0 { (used as f32 / total as f32) * 100.0 } else { 0.0 },
            "file_system": disk.file_system().to_string_lossy(),
            "removable": disk.is_removable(),
        })
    }).collect();

    Json(serde_json::json!({
        "disks": disk_list,
        "count": disk_list.len(),
    }))
}

/// Get clipboard history
async fn clipboard_history_handler(State(state): State<PhoneServerState>) -> Json<serde_json::Value> {
    let history = state.clipboard_state.history.lock().unwrap();
    let items: Vec<_> = history.iter().cloned().collect();
    Json(serde_json::json!(items))
}

/// Clear clipboard history
async fn clear_clipboard_handler(State(state): State<PhoneServerState>) -> Json<serde_json::Value> {
    let mut history = state.clipboard_state.history.lock().unwrap();
    history.clear();
    Json(serde_json::json!({"status": "success"}))
}

/// Get media converter jobs
async fn media_jobs_handler(State(state): State<PhoneServerState>) -> Json<serde_json::Value> {
    let jobs = state.media_state.jobs.lock().unwrap();
    let job_list: Vec<_> = jobs.values().cloned().collect();
    Json(serde_json::json!(job_list))
}

/// Get supported media formats
async fn media_formats_handler() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "video": ["mp4", "avi", "mkv", "mov", "wmv", "flv", "webm"],
        "audio": ["mp3", "wav", "aac", "flac", "ogg", "m4a", "wma"],
        "image": ["jpg", "png", "gif", "bmp", "webp", "tiff", "svg"]
    }))
}

/// Get downloader jobs
async fn downloader_jobs_handler(State(state): State<PhoneServerState>) -> Json<serde_json::Value> {
    let jobs = state.downloader_state.jobs.lock().unwrap();
    let job_list: Vec<_> = jobs.values().cloned().collect();
    Json(serde_json::json!(job_list))
}

/// Get autostart status
async fn get_autostart_handler() -> Json<serde_json::Value> {
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::*;
        use winreg::RegKey;

        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let path = r"Software\Microsoft\Windows\CurrentVersion\Run";

        match hkcu.open_subkey_with_flags(path, KEY_READ) {
            Ok(key) => {
                let app_name = "UtilityDashboard";
                match key.get_value::<String, _>(app_name) {
                    Ok(_) => Json(serde_json::json!({"enabled": true})),
                    Err(_) => Json(serde_json::json!({"enabled": false})),
                }
            }
            Err(_) => Json(serde_json::json!({"enabled": false})),
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        Json(serde_json::json!({"enabled": false, "error": "Only supported on Windows"}))
    }
}

#[derive(Deserialize)]
struct AutostartRequest {
    enabled: bool,
}

/// Set autostart status
async fn set_autostart_handler(Json(req): Json<AutostartRequest>) -> Response {
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::*;
        use winreg::RegKey;

        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let path = r"Software\Microsoft\Windows\CurrentVersion\Run";

        match hkcu.open_subkey_with_flags(path, KEY_WRITE) {
            Ok(key) => {
                let app_name = "UtilityDashboard";

                if req.enabled {
                    match std::env::current_exe() {
                        Ok(exe_path) => {
                            match key.set_value(app_name, &exe_path.to_string_lossy().to_string()) {
                                Ok(_) => Json(serde_json::json!({"status": "success"})).into_response(),
                                Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to set registry: {}", e)).into_response(),
                            }
                        }
                        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to get exe path: {}", e)).into_response(),
                    }
                } else {
                    let _ = key.delete_value(app_name);
                    Json(serde_json::json!({"status": "success"})).into_response()
                }
            }
            Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to open registry: {}", e)).into_response(),
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        (StatusCode::BAD_REQUEST, "Only supported on Windows").into_response()
    }
}

/// Search files with full-text search
async fn search_files_handler(
    State(state): State<PhoneServerState>,
    Json(query): Json<crate::file_explorer::SearchQuery>,
) -> Response {
    // For short queries, use fuzzy search
    if query.query.len() <= 3 && !query.query.is_empty() {
        return fuzzy_search_files_handler(State(state), Json(query)).await;
    }

    let indexer = match state.file_explorer_state.indexer.lock() {
        Ok(idx) => idx,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, format!("Lock error: {}", e)).into_response(),
    };

    let mut results = match indexer.search(&query) {
        Ok(r) => r,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, format!("Search error: {}", e)).into_response(),
    };

    // Apply filters if specified
    let has_filters = query.file_types.is_some()
        || query.extensions.is_some()
        || query.date_from.is_some()
        || query.date_to.is_some()
        || query.size_min.is_some()
        || query.size_max.is_some()
        || query.path_filter.is_some();

    if has_filters {
        let files: Vec<_> = results.iter().map(|r| r.file.clone()).collect();
        let filtered_files = crate::file_explorer::search::filter_files(&files, &query);
        results.retain(|r| filtered_files.iter().any(|f| f.path == r.file.path));
    }

    Json(results).into_response()
}

/// Fuzzy search for quick filename matching
async fn fuzzy_search_files_handler(
    State(state): State<PhoneServerState>,
    Json(query): Json<crate::file_explorer::SearchQuery>,
) -> Response {
    // Get stats to decide strategy
    let database = match state.file_explorer_state.database.lock() {
        Ok(db) => db,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, format!("Lock error: {}", e)).into_response(),
    };

    let (count, _) = match database.get_stats() {
        Ok(stats) => stats,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, format!("Database error: {}", e)).into_response(),
    };

    // For small datasets, scan directory
    if count < 1000 {
        let path = query.path_filter.as_ref()
            .map(|s| s.as_str())
            .unwrap_or("C:\\Users");

        let files = match crate::file_explorer::search::scan_directory(path, Some(3)) {
            Ok(f) => f,
            Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, format!("Scan error: {}", e)).into_response(),
        };

        let results = crate::file_explorer::search::fuzzy_search(&query.query, &files);
        return Json(results).into_response();
    }

    // For larger datasets, return empty for now
    Json(Vec::<crate::file_explorer::SearchResult>::new()).into_response()
}

#[derive(Deserialize)]
struct ListDirectoryRequest {
    path: String,
}

/// List directory contents
async fn list_directory_handler(
    State(_state): State<PhoneServerState>,
    Json(req): Json<ListDirectoryRequest>,
) -> Response {
    use std::path::Path;

    let path_buf = Path::new(&req.path);

    if !path_buf.exists() {
        return (StatusCode::NOT_FOUND, "Path does not exist").into_response();
    }

    if !path_buf.is_dir() {
        return (StatusCode::BAD_REQUEST, "Path is not a directory").into_response();
    }

    let mut directories = Vec::new();
    let mut files = Vec::new();
    let mut total_size = 0u64;

    match std::fs::read_dir(path_buf) {
        Ok(entries) => {
            for entry in entries.filter_map(|e| e.ok()) {
                let Ok(metadata) = entry.metadata() else { continue };
                let entry_path = entry.path();
                let name = entry.file_name().to_string_lossy().to_string();

                let modified = metadata
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as i64)
                    .unwrap_or(0);

                if metadata.is_dir() {
                    directories.push(crate::file_explorer::DirectoryInfo {
                        path: entry_path.to_string_lossy().to_string(),
                        name,
                        modified,
                        size: 0,
                        file_count: 0,
                    });
                } else {
                    let extension = entry_path
                        .extension()
                        .and_then(|e| e.to_str())
                        .unwrap_or("")
                        .to_string();

                    total_size += metadata.len();

                    files.push(crate::file_explorer::FileEntry {
                        id: 0,
                        path: entry_path.to_string_lossy().to_string(),
                        name,
                        extension: extension.clone(),
                        size: metadata.len(),
                        modified,
                        created: modified,
                        file_type: crate::file_explorer::FileType::from_extension(&extension),
                        mime_type: mime_guess::from_path(&entry_path)
                            .first_or_octet_stream()
                            .to_string(),
                        content_indexed: false,
                        thumbnail_path: None,
                    });
                }
            }

            directories.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
            files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

            let listing = crate::file_explorer::DirectoryListing {
                path: req.path.clone(),
                parent: path_buf.parent().map(|p| p.to_string_lossy().to_string()),
                file_count: files.len(),
                dir_count: directories.len(),
                directories,
                files,
                total_size,
            };

            Json(listing).into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to read directory: {}", e)).into_response(),
    }
}

#[derive(Deserialize)]
struct IndexDirectoryRequest {
    path: String,
}

/// Index a directory
async fn index_directory_handler(
    State(state): State<PhoneServerState>,
    Json(req): Json<IndexDirectoryRequest>,
) -> Response {
    let files = match crate::file_explorer::search::scan_directory(&req.path, None) {
        Ok(f) => f,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, format!("Scan error: {}", e)).into_response(),
    };

    let database = match state.file_explorer_state.database.lock() {
        Ok(db) => db,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, format!("Lock error: {}", e)).into_response(),
    };

    let indexer = match state.file_explorer_state.indexer.lock() {
        Ok(idx) => idx,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, format!("Lock error: {}", e)).into_response(),
    };

    let mut writer = match indexer.get_writer() {
        Ok(w) => w,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, format!("Writer error: {}", e)).into_response(),
    };

    let mut indexed_count = 0;

    for file in &files {
        if let Err(e) = database.insert_file(file) {
            eprintln!("Failed to insert file: {}", e);
            continue;
        }

        if let Ok(Some(content)) = crate::file_explorer::parser::extract_text_from_file(std::path::Path::new(&file.path)) {
            if indexer.index_file(&mut writer, file, Some(&content)).is_ok() {
                indexed_count += 1;
            }
        } else if indexer.index_file(&mut writer, file, None).is_ok() {
            indexed_count += 1;
        }
    }

    if let Err(e) = indexer.commit_writer(&mut writer) {
        return (StatusCode::INTERNAL_SERVER_ERROR, format!("Commit error: {}", e)).into_response();
    }

    Json(serde_json::json!({"indexed": indexed_count})).into_response()
}

/// Get system directories
async fn get_system_dirs_handler() -> Response {
    let mut dirs = Vec::new();

    if let Some(home) = dirs::home_dir() {
        dirs.push(crate::file_explorer::DirectoryInfo {
            path: home.to_string_lossy().to_string(),
            name: "Home".to_string(),
            modified: 0,
            size: 0,
            file_count: 0,
        });
    }

    if let Some(documents) = dirs::document_dir() {
        dirs.push(crate::file_explorer::DirectoryInfo {
            path: documents.to_string_lossy().to_string(),
            name: "Documents".to_string(),
            modified: 0,
            size: 0,
            file_count: 0,
        });
    }

    if let Some(downloads) = dirs::download_dir() {
        dirs.push(crate::file_explorer::DirectoryInfo {
            path: downloads.to_string_lossy().to_string(),
            name: "Downloads".to_string(),
            modified: 0,
            size: 0,
            file_count: 0,
        });
    }

    if let Some(pictures) = dirs::picture_dir() {
        dirs.push(crate::file_explorer::DirectoryInfo {
            path: pictures.to_string_lossy().to_string(),
            name: "Pictures".to_string(),
            modified: 0,
            size: 0,
            file_count: 0,
        });
    }

    Json(dirs).into_response()
}

/// Get file stats
async fn get_file_stats_handler(State(state): State<PhoneServerState>) -> Response {
    let database = match state.file_explorer_state.database.lock() {
        Ok(db) => db,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, format!("Lock error: {}", e)).into_response(),
    };

    match database.get_stats() {
        Ok((count, size)) => Json(serde_json::json!({"count": count, "total_size": size})).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, format!("Stats error: {}", e)).into_response(),
    }
}

/// Broadcast event to all connected WebSocket clients
async fn broadcast_event(state: &PhoneServerState, event_type: &str, data: serde_json::Value) {
    let message = serde_json::json!({
        "type": event_type,
        "data": data
    }).to_string();
    
    let connections = state.connected_devices.read().await;
    for tx in connections.values() {
        let _ = tx.send(message.clone()).await;
    }
}

/// WebSocket handler
async fn websocket_handler(
    ws: WebSocketUpgrade,
    State(state): State<PhoneServerState>,
) -> Response {
    ws.on_upgrade(|socket| handle_socket(socket, state))
}

async fn handle_socket(socket: WebSocket, state: PhoneServerState) {
    println!("WebSocket connected");
    
    // Generate unique connection ID
    let connection_id = uuid::Uuid::new_v4().to_string();
    
    // Create channel for this connection
    let (tx, mut rx) = tokio::sync::mpsc::channel::<String>(100);
    
    // Register this connection
    {
        let mut connections = state.connected_devices.write().await;
        connections.insert(connection_id.clone(), tx);
    }
    
    // Split socket into sender and receiver
    let (mut sender, mut receiver) = socket.split();
    
    // Send initial device list
    let devices = state.device_manager.get_all_devices();
    let initial_msg = serde_json::json!({
        "type": "device_list",
        "devices": devices
    });
    let _ = sender.send(Message::Text(initial_msg.to_string().into())).await;

    // Spawn task to handle outgoing messages
    let send_task = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            if sender.send(Message::Text(msg.into())).await.is_err() {
                break;
            }
        }
    });

    // Handle incoming messages (for future features)
    while let Some(msg) = receiver.next().await {
        if let Ok(msg) = msg {
            match msg {
                Message::Close(_) => break,
                _ => {}
            }
        } else {
            break;
        }
    }
    
    // Cleanup: remove connection
    {
        let mut connections = state.connected_devices.write().await;
        connections.remove(&connection_id);
    }
    
    send_task.abort();
    println!("WebSocket closed");
}

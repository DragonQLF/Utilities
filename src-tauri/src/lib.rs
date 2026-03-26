mod commands;
mod file_explorer;
mod infrastructure;
mod models;
mod phone;
mod services;

use commands::clipboard::{clear_clipboard_history, copy_to_clipboard, get_clipboard_history};
use commands::hardware::{
    get_all_gpu_usage, get_cpu_temperature, get_disk_io_stats, get_disk_list, get_gpu_info,
    get_gpu_temperature, get_gpu_usage, get_kernel_version, get_motherboard_info,
    get_network_adapters, get_os_version, get_per_core_usage, get_performance_history,
    get_process_list, get_system_info, get_system_uptime, get_system_vitals, kill_process,
    NetworkStatsState,
};
use commands::downloader::{
    add_download_job, clear_completed_downloads, detect_platform, fetch_playlist_info,
    fetch_video_info, get_active_download_count, get_download_jobs, remove_download_job, start_download,
};
use commands::media::{
    add_conversion_job, check_ffmpeg_installed, clear_completed_jobs, download_ffmpeg,
    get_conversion_jobs, get_files_in_directory, get_supported_formats, is_ffmpeg_bundled, open_file,
    remove_conversion_job, show_in_explorer, start_conversion,
};
use commands::phone::{
    generate_phone_qr, get_paired_devices, get_phone_link_status, remove_paired_device,
    start_phone_link, stop_phone_link, PhoneServerHandle,
};
use commands::app::{get_autostart_status, set_autostart};
use commands::document::{check_libreoffice_installed, get_libreoffice_status};
use commands::websearch::web_search;
use commands::file_explorer::{
    fuzzy_search_files, get_file_stats, get_system_directories, index_directory, list_directory,
    search_files, FileExplorerState,
};
use models::clipboard::ClipboardState;
use models::downloader::DownloaderState;
use models::hardware::HardwareMonitorState;
use models::media::MediaConverterState;
use services::{clipboard_service, cpu_service, gpu_service, memory_service, network_service};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{menu::*, tray::*, Emitter, Manager};
use tokio::time;

/// Background worker that collects system metrics every second
async fn monitoring_worker(state: Arc<HardwareMonitorState>) {
    const HISTORY_SIZE: usize = 60; // Keep 60 seconds of history

    loop {
        // Wait 1 second
        time::sleep(Duration::from_secs(1)).await;

        // Refresh system data
        {
            let mut system = state.system.lock().unwrap();
            system.refresh_all();
        }

        // Collect CPU usage
        let cpu_usage = cpu_service::overall_cpu_usage(&state) as f32;
        {
            let mut history = state.cpu_history.lock().unwrap();
            if history.len() >= HISTORY_SIZE {
                history.pop_front();
            }
            history.push_back(cpu_usage);
        }

        // Collect memory usage
        let memory_usage = memory_service::memory_usage_percent(&state) as f32;
        {
            let mut history = state.memory_history.lock().unwrap();
            if history.len() >= HISTORY_SIZE {
                history.pop_front();
            }
            history.push_back(memory_usage);
        }

        // Collect GPU metrics for all detected GPUs
        // Get per-GPU usage
        if let Ok(usages) = gpu_service::get_all_gpu_usage().await {
            for usage_data in usages {
                let mut histories = state.gpu_usage_histories.lock().unwrap();
                let history = histories.entry(usage_data.name.clone()).or_insert_with(|| {
                    std::collections::VecDeque::with_capacity(HISTORY_SIZE)
                });
                if history.len() >= HISTORY_SIZE {
                    history.pop_front();
                }
                history.push_back(usage_data.value as f32);
            }
        }

        // Collect GPU temperatures
        if let Ok(temps) = gpu_service::get_gpu_temperature().await {
            for temp in temps {
                let mut histories = state.gpu_temp_histories.lock().unwrap();
                let history = histories.entry(temp.name.clone()).or_insert_with(|| {
                    std::collections::VecDeque::with_capacity(HISTORY_SIZE)
                });
                if history.len() >= HISTORY_SIZE {
                    history.pop_front();
                }
                history.push_back(temp.value as f32);
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Initialize hardware monitor state
    let monitor_state = HardwareMonitorState::default();
    let network_stats = NetworkStatsState(Arc::new(Mutex::new(
        network_service::NetworkStats::default(),
    )));

    // Initialize clipboard state (keep 1000 items)
    let clipboard_state = ClipboardState::new(1000);

    // Initialize media converter state
    let media_state = MediaConverterState::new();

    // Initialize downloader state
    let downloader_state = DownloaderState::new();

    // Initialize phone server handle (port 8080)
    let phone_server = PhoneServerHandle::new(8080);

    // Initialize file explorer state
    let file_explorer_state = FileExplorerState::new().expect("Failed to initialize file explorer");

    // Spawn monitoring worker
    let monitor_state_clone = HardwareMonitorState {
        system: monitor_state.system.clone(),
        cpu_history: monitor_state.cpu_history.clone(),
        memory_history: monitor_state.memory_history.clone(),
        gpu_usage_histories: monitor_state.gpu_usage_histories.clone(),
        gpu_temp_histories: monitor_state.gpu_temp_histories.clone(),
        process_cpu_histories: monitor_state.process_cpu_histories.clone(),
        process_memory_histories: monitor_state.process_memory_histories.clone(),
    };

    let clipboard_state_clone = ClipboardState {
        history: clipboard_state.history.clone(),
        max_history: clipboard_state.max_history,
    };

    tauri::Builder::default()
        .setup(|app| {
            // Spawn monitoring worker using Tauri's runtime
            tauri::async_runtime::spawn(async move {
                monitoring_worker(Arc::new(monitor_state_clone)).await;
            });

            // Spawn clipboard monitor worker
            tauri::async_runtime::spawn(async move {
                clipboard_service::clipboard_monitor_worker(Arc::new(clipboard_state_clone)).await;
            });

            // Setup system tray with comprehensive quick access menu

            // Window controls
            let show_item = MenuItemBuilder::with_id("show", "Show Window").build(app)?;
            let hide_item = MenuItemBuilder::with_id("hide", "Hide Window").build(app)?;

            // Quick navigation - Main pages
            let dashboard_item = MenuItemBuilder::with_id("nav_dashboard", "Dashboard").build(app)?;
            let clipboard_item = MenuItemBuilder::with_id("nav_clipboard", "Clipboard Manager").build(app)?;

            // Media submenu
            let media_main = MenuItemBuilder::with_id("nav_media", "Media Converter").build(app)?;
            let media_image = MenuItemBuilder::with_id("nav_media_image", "Image Converter").build(app)?;
            let media_video = MenuItemBuilder::with_id("nav_media_video", "Video Converter").build(app)?;
            let media_submenu = SubmenuBuilder::new(app, "Media Tools")
                .item(&media_main)
                .item(&media_image)
                .item(&media_video)
                .build()?;

            // Downloader submenu
            let downloader_main = MenuItemBuilder::with_id("nav_downloader", "Downloader").build(app)?;
            let downloader_youtube = MenuItemBuilder::with_id("nav_downloader_youtube", "YouTube Downloader").build(app)?;
            let downloader_instagram = MenuItemBuilder::with_id("nav_downloader_instagram", "Instagram Downloader").build(app)?;
            let downloader_tiktok = MenuItemBuilder::with_id("nav_downloader_tiktok", "TikTok Downloader").build(app)?;
            let downloader_submenu = SubmenuBuilder::new(app, "Downloaders")
                .item(&downloader_main)
                .item(&downloader_youtube)
                .item(&downloader_instagram)
                .item(&downloader_tiktok)
                .build()?;

            // Settings submenu
            let settings_general = MenuItemBuilder::with_id("nav_settings_general", "General Settings").build(app)?;
            let settings_phone = MenuItemBuilder::with_id("nav_settings_phone", "Phone Settings").build(app)?;
            let settings_advanced = MenuItemBuilder::with_id("nav_settings_advanced", "Advanced Settings").build(app)?;
            let settings_submenu = SubmenuBuilder::new(app, "Settings")
                .item(&settings_general)
                .item(&settings_phone)
                .item(&settings_advanced)
                .build()?;

            // Application controls
            let quit_item = MenuItemBuilder::with_id("quit", "Quit Application").build(app)?;

            let menu = MenuBuilder::new(app)
                .item(&show_item)
                .item(&hide_item)
                .separator()
                .text("quick-nav-label", "Quick Navigation")
                .item(&dashboard_item)
                .item(&clipboard_item)
                .item(&media_submenu)
                .item(&downloader_submenu)
                .item(&settings_submenu)
                .separator()
                .item(&quit_item)
                .build()?;

            let _tray = TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .show_menu_on_left_click(false) // Only show menu on right-click
                .tooltip("Windows Utility Dashboard")
                .on_menu_event(|app, event| {
                    let window = app.get_webview_window("main");

                    match event.id().as_ref() {
                        // Window controls
                        "quit" => {
                            app.exit(0);
                        }
                        "show" => {
                            if let Some(win) = window {
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "hide" => {
                            if let Some(win) = window {
                                let _ = win.hide();
                            }
                        }

                        // Quick navigation - emit event to frontend for safe navigation
                        "nav_dashboard" => {
                            if let Some(win) = &window {
                                let _ = win.emit("navigate", "/");
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "nav_clipboard" => {
                            if let Some(win) = &window {
                                let _ = win.emit("navigate", "/clipboard");
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }

                        // Media tools
                        "nav_media" => {
                            if let Some(win) = &window {
                                let _ = win.emit("navigate", "/media");
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "nav_media_image" => {
                            if let Some(win) = &window {
                                let _ = win.emit("navigate", "/media/image");
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "nav_media_video" => {
                            if let Some(win) = &window {
                                let _ = win.emit("navigate", "/media/video");
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }

                        // Downloaders
                        "nav_downloader" => {
                            if let Some(win) = &window {
                                let _ = win.emit("navigate", "/downloader");
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "nav_downloader_youtube" => {
                            if let Some(win) = &window {
                                let _ = win.emit("navigate", "/downloader/youtube");
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "nav_downloader_instagram" => {
                            if let Some(win) = &window {
                                let _ = win.emit("navigate", "/downloader/instagram");
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "nav_downloader_tiktok" => {
                            if let Some(win) = &window {
                                let _ = win.emit("navigate", "/downloader/tiktok");
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }

                        // Settings
                        "nav_settings_general" => {
                            if let Some(win) = &window {
                                let _ = win.emit("navigate", "/settings/general");
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "nav_settings_phone" => {
                            if let Some(win) = &window {
                                let _ = win.emit("navigate", "/settings/phone");
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                        "nav_settings_advanced" => {
                            if let Some(win) = &window {
                                let _ = win.emit("navigate", "/settings/advanced");
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }

                        _ => {}
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    // Left-click toggles window visibility (no menu)
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            // Check if window is visible AND not minimized
                            let is_visible = window.is_visible().unwrap_or(false);
                            let is_minimized = window.is_minimized().unwrap_or(false);

                            if is_visible && !is_minimized {
                                // Window is visible and not minimized, hide it
                                let _ = window.hide();
                            } else {
                                // Window is hidden or minimized, show and focus it
                                let _ = window.unminimize();
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    }
                })
                .build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                // Prevent window from closing, hide instead
                window.hide().unwrap();
                api.prevent_close();
            }
        })
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_shell::init())
        .manage(monitor_state)
        .manage(network_stats)
        .manage(clipboard_state)
        .manage(media_state)
        .manage(downloader_state)
        .manage(phone_server)
        .manage(file_explorer_state)
        .invoke_handler(tauri::generate_handler![
            get_system_info,
            get_system_vitals,
            get_process_list,
            kill_process,
            get_performance_history,
            get_gpu_usage,
            get_all_gpu_usage,
            get_gpu_temperature,
            get_gpu_info,
            get_cpu_temperature,
            get_disk_list,
            get_disk_io_stats,
            get_os_version,
            get_kernel_version,
            get_system_uptime,
            get_per_core_usage,
            get_motherboard_info,
            get_network_adapters,
            get_clipboard_history,
            clear_clipboard_history,
            copy_to_clipboard,
            check_ffmpeg_installed,
            is_ffmpeg_bundled,
            download_ffmpeg,
            add_conversion_job,
            start_conversion,
            get_conversion_jobs,
            remove_conversion_job,
            clear_completed_jobs,
            get_supported_formats,
            get_files_in_directory,
            open_file,
            show_in_explorer,
            detect_platform,
            fetch_video_info,
            fetch_playlist_info,
            add_download_job,
            start_download,
            get_download_jobs,
            get_active_download_count,
            remove_download_job,
            clear_completed_downloads,
            start_phone_link,
            stop_phone_link,
            get_phone_link_status,
            generate_phone_qr,
            get_paired_devices,
            remove_paired_device,
            set_autostart,
            get_autostart_status,
            search_files,
            fuzzy_search_files,
            list_directory,
            index_directory,
            get_system_directories,
            get_file_stats,
            web_search,
            check_libreoffice_installed,
            get_libreoffice_status,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

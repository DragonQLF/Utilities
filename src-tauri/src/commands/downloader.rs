use crate::models::downloader::{
    DownloadJob, DownloadPlatform, DownloadStatus, DownloaderState, PlaylistInfo, VideoFormat,
};
use crate::services::downloader_service;
use chrono::Utc;
use std::sync::Arc;
use tauri::State;
use uuid::Uuid;

#[tauri::command]
pub fn detect_platform(url: String) -> Result<String, String> {
    downloader_service::detect_platform(&url)
        .map(|p| format!("{:?}", p))
        .ok_or_else(|| "Unknown platform".to_string())
}

#[tauri::command]
pub async fn fetch_video_info(url: String, app: tauri::AppHandle) -> Result<(String, Vec<VideoFormat>), String> {
    downloader_service::fetch_video_info(&url, Some(&app)).await
}

#[tauri::command]
pub async fn fetch_playlist_info(url: String, app: tauri::AppHandle) -> Result<PlaylistInfo, String> {
    downloader_service::fetch_playlist_info(&url, Some(&app)).await
}

#[tauri::command]
pub fn add_download_job(
    url: String,
    quality: String,
    output_path: String,
    state: State<DownloaderState>,
) -> Result<DownloadJob, String> {
    // Detect platform
    let platform = downloader_service::detect_platform(&url)
        .ok_or_else(|| "Unsupported platform or invalid URL".to_string())?;

    // Check if playlist
    let is_playlist = downloader_service::is_playlist_url(&url);

    // Create job
    let job = DownloadJob {
        id: Uuid::new_v4().to_string(),
        url: url.clone(),
        platform,
        title: "Fetching info...".to_string(),
        status: DownloadStatus::Queued,
        progress: 0.0,
        output_path: output_path.clone(),
        quality: quality.clone(),
        format: "mp4".to_string(),
        file_size: None,
        downloaded_bytes: None,
        download_speed: None,
        eta_seconds: None,
        error_message: None,
        created_at: Utc::now().timestamp_millis(),
        completed_at: None,
        is_playlist,
        playlist_count: None,
    };

    state.add_job(job.clone());

    Ok(job)
}

#[tauri::command]
pub async fn start_download(
    job_id: String,
    max_concurrent: Option<u32>,
    state: State<'_, DownloaderState>,
    app: tauri::AppHandle,
) -> Result<(), String> {
    // Get job
    let job = {
        let jobs = state.jobs.lock().unwrap();
        jobs.get(&job_id)
            .cloned()
            .ok_or_else(|| "Job not found".to_string())?
    };

    // Check if this URL is already queued or downloading (skip checking itself)
    {
        let jobs = state.jobs.lock().unwrap();
        for existing_job in jobs.values() {
            // Skip checking the current job
            if existing_job.id == job_id {
                continue;
            }

            // Check if another job with same URL is already active
            if existing_job.url == job.url {
                match existing_job.status {
                    DownloadStatus::Queued | DownloadStatus::Downloading | DownloadStatus::FetchingInfo => {
                        return Err(format!(
                            "This URL is already being downloaded: \"{}\"",
                            existing_job.title
                        ));
                    }
                    _ => {} // Allow re-download if failed, completed, or cancelled
                }
            }
        }
    }

    // Check concurrent download limit
    let max_concurrent = max_concurrent.unwrap_or(3); // Default to 3
    {
        let active = state.active_downloads.lock().unwrap();
        if active.len() >= max_concurrent as usize {
            return Err(format!(
                "Maximum concurrent downloads ({}) reached. Please wait for a download to complete.",
                max_concurrent
            ));
        }
    }

    // Add to active downloads
    {
        let mut active = state.active_downloads.lock().unwrap();
        active.push(job_id.clone());
    }

    // Start download in background
    let state_clone = Arc::new((*state.inner()).clone());
    let job_id_clone = job_id.clone();
    let app_clone = app.clone();

    tokio::spawn(async move {
        let result = if job.is_playlist {
            // Download playlist
            let template = format!("{}/%(playlist_index)s - %(title)s.%(ext)s", job.output_path);
            downloader_service::download_playlist(
                job_id_clone.clone(),
                job.url,
                template,
                job.quality,
                state_clone.clone(),
                Some(app_clone.clone()),
            )
            .await
        } else if matches!(job.platform, DownloadPlatform::Spotify) {
            // Download Spotify (requires credentials - for now return error)
            Err("Spotify downloads require API credentials. Please configure in settings.".to_string())
        } else {
            // Download single video
            downloader_service::download_video(
                job_id_clone.clone(),
                job.url,
                job.output_path,
                job.quality,
                state_clone.clone(),
                Some(app_clone.clone()),
            )
            .await
        };

        // Remove from active downloads and update status
        {
            let mut active = state_clone.active_downloads.lock().unwrap();
            active.retain(|id| id != &job_id_clone);
        }

        if let Err(e) = result {
            eprintln!("Download failed: {}", e);
            // Update job status to failed
            state_clone.update_job_error(&job_id_clone, e);
        }

        // Note: Frontend will automatically start queued downloads when it detects available slots
    });

    Ok(())
}

#[tauri::command]
pub fn get_download_jobs(state: State<DownloaderState>) -> Result<Vec<DownloadJob>, String> {
    Ok(state.get_all_jobs())
}

#[tauri::command]
pub fn remove_download_job(job_id: String, state: State<DownloaderState>) -> Result<(), String> {
    state.remove_job(&job_id);
    Ok(())
}

#[tauri::command]
pub fn clear_completed_downloads(state: State<DownloaderState>) -> Result<(), String> {
    state.clear_completed();
    Ok(())
}

#[tauri::command]
pub fn get_active_download_count(state: State<DownloaderState>) -> Result<usize, String> {
    let active = state.active_downloads.lock().unwrap();
    Ok(active.len())
}

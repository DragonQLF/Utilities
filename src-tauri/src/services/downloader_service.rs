use crate::models::downloader::{
    DownloadPlatform, DownloadStatus, DownloaderState, PlaylistEntry, PlaylistInfo,
    VideoFormat,
};
use serde_json::Value;
use std::process::{Command, Stdio};
use std::sync::Arc;
use tauri::{AppHandle, Manager};

/// Detect platform from URL
pub fn detect_platform(url: &str) -> Option<DownloadPlatform> {
    if url.contains("youtube.com") || url.contains("youtu.be") {
        Some(DownloadPlatform::YouTube)
    } else if url.contains("tiktok.com") {
        Some(DownloadPlatform::TikTok)
    } else if url.contains("instagram.com") {
        Some(DownloadPlatform::Instagram)
    } else if url.contains("spotify.com") {
        Some(DownloadPlatform::Spotify)
    } else {
        None
    }
}

/// Check if URL is a playlist
pub fn is_playlist_url(url: &str) -> bool {
    url.contains("playlist") || url.contains("/sets/") || url.contains("/album/")
}

/// Get yt-dlp command path
fn get_ytdlp_command(app: Option<&AppHandle>) -> String {
    if let Some(app_handle) = app {
        app_handle
            .path()
            .resolve("yt-dlp", tauri::path::BaseDirectory::Resource)
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|_| "yt-dlp".to_string())
    } else {
        "yt-dlp".to_string()
    }
}

/// Fetch video information and available formats
pub async fn fetch_video_info(
    url: &str,
    app: Option<&AppHandle>,
) -> Result<(String, Vec<VideoFormat>), String> {
    let ytdlp_cmd = get_ytdlp_command(app);
    let url_owned = url.to_string();

    let output = tokio::task::spawn_blocking(move || {
        Command::new(&ytdlp_cmd)
            .args(&["--dump-json", "--skip-download", &url_owned])
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .output()
    })
    .await
    .map_err(|e| format!("Failed to execute yt-dlp: {}", e))?
    .map_err(|e| format!("yt-dlp execution error: {}", e))?;

    if !output.status.success() {
        let error = String::from_utf8_lossy(&output.stderr);
        return Err(format!("yt-dlp failed: {}", error));
    }

    let json: Value = serde_json::from_slice(&output.stdout)
        .map_err(|e| format!("Failed to parse yt-dlp output: {}", e))?;

    let title = json["title"]
        .as_str()
        .unwrap_or("Unknown")
        .to_string();

    let formats: Vec<VideoFormat> = json["formats"]
        .as_array()
        .unwrap_or(&vec![])
        .iter()
        .filter(|f| f["height"].is_number()) // Only video formats
        .map(|f| VideoFormat {
            format_id: f["format_id"].as_str().unwrap_or("").to_string(),
            resolution: format!("{}p", f["height"].as_u64().unwrap_or(0)),
            ext: f["ext"].as_str().unwrap_or("").to_string(),
            filesize: f["filesize"].as_u64(),
            quality_note: f["format_note"]
                .as_str()
                .unwrap_or("Unknown")
                .to_string(),
        })
        .collect();

    Ok((title, formats))
}

/// Fetch playlist information
pub async fn fetch_playlist_info(
    url: &str,
    app: Option<&AppHandle>,
) -> Result<PlaylistInfo, String> {
    let ytdlp_cmd = get_ytdlp_command(app);
    let url_owned = url.to_string();

    let output = tokio::task::spawn_blocking(move || {
        Command::new(&ytdlp_cmd)
            .args(&["--dump-json", "--flat-playlist", &url_owned])
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .output()
    })
    .await
    .map_err(|e| format!("Failed to execute yt-dlp: {}", e))?
    .map_err(|e| format!("yt-dlp execution error: {}", e))?;

    if !output.status.success() {
        let error = String::from_utf8_lossy(&output.stderr);
        return Err(format!("yt-dlp failed: {}", error));
    }

    // Parse each line as separate JSON (yt-dlp outputs one JSON per video)
    let stdout_str = String::from_utf8_lossy(&output.stdout);
    let lines: Vec<&str> = stdout_str.lines().collect();

    let mut entries = Vec::new();
    let mut playlist_title = "Unknown Playlist".to_string();
    let mut playlist_id = String::new();

    for (i, line) in lines.iter().enumerate() {
        if let Ok(json) = serde_json::from_str::<Value>(line) {
            if i == 0 {
                // First entry usually has playlist info
                if let Some(title) = json["playlist_title"].as_str() {
                    playlist_title = title.to_string();
                }
                if let Some(id) = json["playlist_id"].as_str() {
                    playlist_id = id.to_string();
                }
            }

            entries.push(PlaylistEntry {
                id: json["id"].as_str().unwrap_or("").to_string(),
                title: json["title"].as_str().unwrap_or("Unknown").to_string(),
                url: json["url"].as_str().unwrap_or("").to_string(),
                duration: json["duration"].as_u64().map(|d| d as u32),
            });
        }
    }

    Ok(PlaylistInfo {
        id: playlist_id,
        title: playlist_title,
        url: url.to_string(),
        entry_count: entries.len() as u32,
        entries,
    })
}

/// Download video from URL
pub async fn download_video(
    job_id: String,
    url: String,
    output_path: String,
    quality: String,
    state: Arc<DownloaderState>,
    app: Option<AppHandle>,
) -> Result<(), String> {
    use std::io::{BufRead, BufReader};

    // Update status
    state.update_job_status(&job_id, DownloadStatus::FetchingInfo, 0.0);

    let ytdlp_cmd = get_ytdlp_command(app.as_ref());

    // Fetch info first to get title
    if let Ok((title, _)) = fetch_video_info(&url, app.as_ref()).await {
        state.update_job_title(&job_id, title);
    }

    state.update_job_status(&job_id, DownloadStatus::Downloading, 0.0);

    // Build format selector based on quality
    let format = match quality.as_str() {
        "2160p" => "bestvideo[height<=2160]+bestaudio/best",
        "1440p" => "bestvideo[height<=1440]+bestaudio/best",
        "1080p" => "bestvideo[height<=1080]+bestaudio/best",
        "720p" => "bestvideo[height<=720]+bestaudio/best",
        "480p" => "bestvideo[height<=480]+bestaudio/best",
        "360p" => "bestvideo[height<=360]+bestaudio/best",
        _ => "bestvideo+bestaudio/best",
    };

    let job_id_clone = job_id.clone();
    let state_clone = state.clone();

    let result = tokio::task::spawn_blocking(move || {
        let mut child = Command::new(&ytdlp_cmd)
            .args(&[
                "-f",
                format,
                "-o",
                &output_path,
                "--merge-output-format",
                "mp4",
                "-c",                           // Continue/resume downloads
                "--no-mtime",                   // Don't use Last-modified header
                "--retries",                    // Number of retries
                "10",
                "--fragment-retries",           // Retry fragments
                "10",
                "--retry-sleep",                // Sleep between retries
                "3",
                "--newline",                    // Output progress on separate lines
                &url,
            ])
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("Failed to spawn yt-dlp: {}", e))?;

        // Read stderr for progress updates
        if let Some(stderr) = child.stderr.take() {
            let reader = BufReader::new(stderr);
            for line in reader.lines() {
                if let Ok(line) = line {
                    // Parse progress from lines like: [download]  45.2% of ~10.50MiB at 1.20MiB/s ETA 00:07
                    if line.contains("[download]") && line.contains("%") {
                        if let Some(percent_pos) = line.find('%') {
                            // Extract percentage from before the % sign
                            let before_percent = &line[..percent_pos];
                            if let Some(last_space) = before_percent.rfind(|c: char| c.is_whitespace()) {
                                let percent_str = before_percent[last_space + 1..].trim();
                                if let Ok(progress) = percent_str.parse::<f32>() {
                                    state_clone.update_job_status(
                                        &job_id_clone,
                                        DownloadStatus::Downloading,
                                        progress,
                                    );
                                }
                            }
                        }
                    }
                }
            }
        }

        // Wait for process to complete
        let status = child.wait().map_err(|e| format!("Failed to wait for yt-dlp: {}", e))?;

        if status.success() {
            Ok(())
        } else {
            Err("Download failed".to_string())
        }
    })
    .await
    .map_err(|e| format!("Failed to execute yt-dlp: {}", e))?;

    match result {
        Ok(_) => {
            state.update_job_status(&job_id, DownloadStatus::Completed, 100.0);
            Ok(())
        }
        Err(error_msg) => {
            state.update_job_error(&job_id, error_msg.clone());
            Err(error_msg)
        }
    }
}

/// Download entire playlist
pub async fn download_playlist(
    job_id: String,
    url: String,
    output_template: String,
    quality: String,
    state: Arc<DownloaderState>,
    app: Option<AppHandle>,
) -> Result<(), String> {
    use std::io::{BufRead, BufReader};

    state.update_job_status(&job_id, DownloadStatus::FetchingInfo, 0.0);

    let ytdlp_cmd = get_ytdlp_command(app.as_ref());

    // Fetch playlist info
    if let Ok(playlist_info) = fetch_playlist_info(&url, app.as_ref()).await {
        state.update_job_title(&job_id, playlist_info.title);
    }

    state.update_job_status(&job_id, DownloadStatus::Downloading, 0.0);

    // Build format selector
    let format = match quality.as_str() {
        "2160p" => "bestvideo[height<=2160]+bestaudio/best",
        "1440p" => "bestvideo[height<=1440]+bestaudio/best",
        "1080p" => "bestvideo[height<=1080]+bestaudio/best",
        "720p" => "bestvideo[height<=720]+bestaudio/best",
        "480p" => "bestvideo[height<=480]+bestaudio/best",
        "360p" => "bestvideo[height<=360]+bestaudio/best",
        _ => "bestvideo+bestaudio/best",
    };

    let job_id_clone = job_id.clone();
    let state_clone = state.clone();

    let result = tokio::task::spawn_blocking(move || {
        let mut child = Command::new(&ytdlp_cmd)
            .args(&[
                "-f",
                format,
                "-o",
                &output_template,
                "--merge-output-format",
                "mp4",
                "--yes-playlist",
                "-c",                           // Continue/resume downloads
                "--no-mtime",                   // Don't use Last-modified header
                "--retries",                    // Number of retries
                "10",
                "--fragment-retries",           // Retry fragments
                "10",
                "--retry-sleep",                // Sleep between retries
                "3",
                "--newline",                    // Output progress on separate lines
                &url,
            ])
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("Failed to spawn yt-dlp: {}", e))?;

        // Read stderr for progress updates
        if let Some(stderr) = child.stderr.take() {
            let reader = BufReader::new(stderr);
            for line in reader.lines() {
                if let Ok(line) = line {
                    // Parse progress from lines like: [download]  45.2% of ~10.50MiB at 1.20MiB/s ETA 00:07
                    if line.contains("[download]") && line.contains("%") {
                        if let Some(percent_pos) = line.find('%') {
                            // Extract percentage from before the % sign
                            let before_percent = &line[..percent_pos];
                            if let Some(last_space) = before_percent.rfind(|c: char| c.is_whitespace()) {
                                let percent_str = before_percent[last_space + 1..].trim();
                                if let Ok(progress) = percent_str.parse::<f32>() {
                                    state_clone.update_job_status(
                                        &job_id_clone,
                                        DownloadStatus::Downloading,
                                        progress,
                                    );
                                }
                            }
                        }
                    }
                }
            }
        }

        // Wait for process to complete
        let status = child.wait().map_err(|e| format!("Failed to wait for yt-dlp: {}", e))?;

        if status.success() {
            Ok(())
        } else {
            Err("Download failed".to_string())
        }
    })
    .await
    .map_err(|e| format!("Failed to execute yt-dlp: {}", e))?;

    match result {
        Ok(_) => {
            state.update_job_status(&job_id, DownloadStatus::Completed, 100.0);
            Ok(())
        }
        Err(error_msg) => {
            state.update_job_error(&job_id, error_msg.clone());
            Err(error_msg)
        }
    }
}

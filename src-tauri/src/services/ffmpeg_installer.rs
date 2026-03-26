use std::path::PathBuf;
use std::io::Write;
use futures_util::StreamExt;
use tauri::{AppHandle, Manager};

const FFMPEG_DOWNLOAD_URL: &str = "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip";

/// Get the path where FFmpeg should be stored
pub fn get_ffmpeg_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let app_data = app.path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?;

    Ok(app_data.join("ffmpeg"))
}

/// Get the path to the FFmpeg executable
pub fn get_ffmpeg_exe_path(app: &AppHandle) -> Result<PathBuf, String> {
    let ffmpeg_dir = get_ffmpeg_dir(app)?;
    Ok(ffmpeg_dir.join("bin").join("ffmpeg.exe"))
}

/// Check if FFmpeg is already installed in app directory
pub fn is_ffmpeg_installed(app: &AppHandle) -> bool {
    if let Ok(exe_path) = get_ffmpeg_exe_path(app) {
        exe_path.exists()
    } else {
        false
    }
}

/// Download and install FFmpeg
pub async fn download_and_install_ffmpeg(
    app: AppHandle,
    progress_callback: impl Fn(u64, u64) + Send + 'static,
) -> Result<String, String> {
    // Create ffmpeg directory
    let ffmpeg_dir = get_ffmpeg_dir(&app)?;
    std::fs::create_dir_all(&ffmpeg_dir)
        .map_err(|e| format!("Failed to create ffmpeg directory: {}", e))?;

    // Download FFmpeg
    let client = reqwest::Client::new();
    let response = client
        .get(FFMPEG_DOWNLOAD_URL)
        .send()
        .await
        .map_err(|e| format!("Failed to download FFmpeg: {}", e))?;

    let total_size = response.content_length().unwrap_or(0);

    // Download to temp file
    let temp_zip = ffmpeg_dir.join("ffmpeg_temp.zip");
    let mut file = std::fs::File::create(&temp_zip)
        .map_err(|e| format!("Failed to create temp file: {}", e))?;

    let mut downloaded: u64 = 0;
    let mut stream = response.bytes_stream();

    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| format!("Failed to read chunk: {}", e))?;
        file.write_all(&chunk)
            .map_err(|e| format!("Failed to write chunk: {}", e))?;

        downloaded += chunk.len() as u64;
        progress_callback(downloaded, total_size);
    }

    file.flush().map_err(|e| format!("Failed to flush file: {}", e))?;
    drop(file);

    // Extract zip file
    extract_ffmpeg(&temp_zip, &ffmpeg_dir)?;

    // Clean up temp file
    let _ = std::fs::remove_file(&temp_zip);

    // Verify installation
    let exe_path = get_ffmpeg_exe_path(&app)?;
    if exe_path.exists() {
        Ok(exe_path.to_string_lossy().to_string())
    } else {
        Err("FFmpeg installation failed - executable not found".to_string())
    }
}

/// Extract FFmpeg from zip archive
fn extract_ffmpeg(zip_path: &PathBuf, dest_dir: &PathBuf) -> Result<(), String> {
    let file = std::fs::File::open(zip_path)
        .map_err(|e| format!("Failed to open zip file: {}", e))?;

    let mut archive = zip::ZipArchive::new(file)
        .map_err(|e| format!("Failed to read zip archive: {}", e))?;

    for i in 0..archive.len() {
        let mut file = archive.by_index(i)
            .map_err(|e| format!("Failed to read file from archive: {}", e))?;

        let outpath = match file.enclosed_name() {
            Some(path) => {
                // Remove the first directory component (e.g., "ffmpeg-master-latest-win64-gpl/")
                let components: Vec<_> = path.components().skip(1).collect();
                if components.is_empty() {
                    continue;
                }
                dest_dir.join(components.iter().collect::<PathBuf>())
            }
            None => continue,
        };

        if file.name().ends_with('/') {
            std::fs::create_dir_all(&outpath)
                .map_err(|e| format!("Failed to create directory: {}", e))?;
        } else {
            if let Some(p) = outpath.parent() {
                std::fs::create_dir_all(p)
                    .map_err(|e| format!("Failed to create parent directory: {}", e))?;
            }
            let mut outfile = std::fs::File::create(&outpath)
                .map_err(|e| format!("Failed to create output file: {}", e))?;
            std::io::copy(&mut file, &mut outfile)
                .map_err(|e| format!("Failed to extract file: {}", e))?;
        }
    }

    Ok(())
}

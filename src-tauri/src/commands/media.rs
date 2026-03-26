use crate::models::media::{ConversionJob, ConversionSettings, ConversionStatus, MediaConverterState};
use crate::services::{ffmpeg_installer, media_service};
use chrono::Utc;
use std::sync::Arc;
use tauri::{AppHandle, State};
use uuid::Uuid;

#[tauri::command]
pub fn check_ffmpeg_installed(app: AppHandle) -> Result<String, String> {
    // First check if bundled FFmpeg exists
    if ffmpeg_installer::is_ffmpeg_installed(&app) {
        return Ok("Bundled FFmpeg installed".to_string());
    }

    // Fall back to system FFmpeg
    media_service::check_ffmpeg()
}

#[tauri::command]
pub fn is_ffmpeg_bundled(app: AppHandle) -> bool {
    ffmpeg_installer::is_ffmpeg_installed(&app)
}

#[tauri::command]
pub async fn download_ffmpeg(app: AppHandle) -> Result<String, String> {
    ffmpeg_installer::download_and_install_ffmpeg(app, |downloaded, total| {
        println!("Downloaded: {} / {}", downloaded, total);
    })
    .await
}

#[tauri::command]
pub fn add_conversion_job(
    input_path: String,
    output_format: String,
    output_dir: Option<String>,
    _settings: ConversionSettings,
    state: State<MediaConverterState>,
) -> Result<ConversionJob, String> {
    // Validate input file exists
    if !std::path::Path::new(&input_path).exists() {
        return Err("Input file does not exist".to_string());
    }

    // Get file metadata
    let metadata = std::fs::metadata(&input_path)
        .map_err(|e| format!("Failed to read file metadata: {}", e))?;

    let file_size = metadata.len();

    // Get input format
    let input_format = crate::models::media::get_file_extension(&input_path)
        .ok_or_else(|| "Could not determine input file format".to_string())?;

    // Generate output path - use provided directory or same as input
    let output_path = if let Some(dir) = output_dir {
        let input_file_path = std::path::Path::new(&input_path);
        let stem = input_file_path.file_stem().and_then(|s| s.to_str()).unwrap_or("output");

        // Use proper path construction for cross-platform compatibility
        let output_dir_path = std::path::Path::new(&dir);
        let output_file = output_dir_path.join(format!("{}_converted.{}", stem, output_format));
        output_file.to_string_lossy().to_string()
    } else {
        media_service::get_output_filename(&input_path, &output_format)
    };

    // Create job
    let job = ConversionJob {
        id: Uuid::new_v4().to_string(),
        input_path: input_path.clone(),
        output_path: output_path.clone(),
        input_format,
        output_format: output_format.clone(),
        status: ConversionStatus::Queued,
        progress: 0.0,
        error_message: None,
        file_size,
        created_at: Utc::now().timestamp_millis(),
        completed_at: None,
    };

    state.add_job(job.clone());

    Ok(job)
}

#[tauri::command]
pub async fn start_conversion(
    job_id: String,
    settings: ConversionSettings,
    state: State<'_, MediaConverterState>,
    app: AppHandle,
) -> Result<(), String> {
    // Get job
    let job = {
        let jobs = state.jobs.lock().unwrap();
        jobs.get(&job_id)
            .cloned()
            .ok_or_else(|| "Job not found".to_string())?
    };

    // Check if already converting
    {
        let active = state.active_conversions.lock().unwrap();
        if active.contains(&job_id) {
            return Err("Conversion already in progress".to_string());
        }
    }

    // Add to active conversions
    {
        let mut active = state.active_conversions.lock().unwrap();
        active.push(job_id.clone());
    }

    // Start conversion in background
    let state_clone = Arc::new((*state.inner()).clone());
    let job_id_clone = job_id.clone();
    let app_clone = app.clone();

    tokio::spawn(async move {
        let result = media_service::convert_media(
            job_id_clone.clone(),
            job.input_path,
            job.output_path,
            settings,
            state_clone.clone(),
            Some(app_clone),
        )
        .await;

        // Remove from active conversions
        {
            let mut active = state_clone.active_conversions.lock().unwrap();
            active.retain(|id| id != &job_id_clone);
        }

        if let Err(e) = result {
            eprintln!("Conversion failed: {}", e);
        }
    });

    Ok(())
}

#[tauri::command]
pub fn get_conversion_jobs(state: State<MediaConverterState>) -> Result<Vec<ConversionJob>, String> {
    Ok(state.get_all_jobs())
}

#[tauri::command]
pub fn remove_conversion_job(job_id: String, state: State<MediaConverterState>) -> Result<(), String> {
    state.remove_job(&job_id);
    Ok(())
}

#[tauri::command]
pub fn clear_completed_jobs(state: State<MediaConverterState>) -> Result<(), String> {
    state.clear_completed();
    Ok(())
}

#[tauri::command]
pub fn get_supported_formats() -> Result<SupportedFormats, String> {
    Ok(SupportedFormats {
        video: crate::models::media::VIDEO_FORMATS.iter().map(|s| s.to_string()).collect(),
        audio: crate::models::media::AUDIO_FORMATS.iter().map(|s| s.to_string()).collect(),
        image: crate::models::media::IMAGE_FORMATS.iter().map(|s| s.to_string()).collect(),
        document: crate::models::media::DOCUMENT_FORMATS.iter().map(|s| s.to_string()).collect(),
    })
}

#[derive(serde::Serialize)]
pub struct SupportedFormats {
    pub video: Vec<String>,
    pub audio: Vec<String>,
    pub image: Vec<String>,
    pub document: Vec<String>,
}

#[tauri::command]
pub fn open_file(file_path: String, app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;

    app.opener()
        .open_path(&file_path, None::<&str>)
        .map_err(|e| format!("Failed to open file: {}", e))?;

    Ok(())
}

#[tauri::command]
pub fn get_files_in_directory(
    dir_path: String,
    extensions: Vec<String>,
) -> Result<Vec<String>, String> {
    use std::path::Path;

    let path = Path::new(&dir_path);
    if !path.exists() {
        return Err(format!("Directory does not exist: {}", dir_path));
    }
    if !path.is_dir() {
        return Err(format!("Path is not a directory: {}", dir_path));
    }

    let mut files = Vec::new();
    collect_files_recursive(path, &extensions, &mut files)?;

    Ok(files)
}

/// Recursively collect all files with specified extensions
fn collect_files_recursive(
    dir: &std::path::Path,
    extensions: &[String],
    files: &mut Vec<String>,
) -> Result<(), String> {
    use std::fs;

    let entries = fs::read_dir(dir)
        .map_err(|e| format!("Failed to read directory: {}", e))?;

    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read entry: {}", e))?;
        let path = entry.path();

        if path.is_dir() {
            // Recursively search subdirectories
            collect_files_recursive(&path, extensions, files)?;
        } else if path.is_file() {
            // Check if file has one of the specified extensions
            if let Some(ext) = path.extension() {
                if let Some(ext_str) = ext.to_str() {
                    if extensions.iter().any(|e| e.eq_ignore_ascii_case(ext_str)) {
                        if let Some(path_str) = path.to_str() {
                            files.push(path_str.to_string());
                        }
                    }
                }
            }
        }
    }

    Ok(())
}

#[tauri::command]
pub fn show_in_explorer(file_path: String) -> Result<(), String> {
    use std::path::Path;

    // Verify file exists
    let path = Path::new(&file_path);
    if !path.exists() {
        return Err(format!("File does not exist: {}", file_path));
    }

    #[cfg(target_os = "windows")]
    {
        use std::process::Command;

        // Canonicalize the path to get the absolute Windows path with backslashes
        let canonical_path = path
            .canonicalize()
            .map_err(|e| format!("Failed to canonicalize path: {}", e))?;

        let path_str = canonical_path
            .to_str()
            .ok_or_else(|| "Invalid path format".to_string())?;

        // Use explorer with /select to highlight the file
        Command::new("explorer")
            .arg("/select,")
            .arg(path_str)
            .spawn()
            .map_err(|e| format!("Failed to show in explorer: {}", e))?;
    }

    #[cfg(target_os = "macos")]
    {
        use std::process::Command;
        Command::new("open")
            .args(["-R", &file_path])
            .spawn()
            .map_err(|e| format!("Failed to show in finder: {}", e))?;
    }

    #[cfg(target_os = "linux")]
    {
        use std::process::Command;
        // Try xdg-open with the parent directory
        if let Some(parent) = path.parent() {
            Command::new("xdg-open")
                .arg(parent)
                .spawn()
                .map_err(|e| format!("Failed to show in file manager: {}", e))?;
        }
    }

    Ok(())
}

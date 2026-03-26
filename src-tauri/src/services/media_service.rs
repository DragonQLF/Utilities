use crate::models::media::{ConversionSettings, ConversionStatus, MediaConverterState};
use crate::services::document_service;
use std::process::{Command, Stdio};
use std::sync::Arc;
use tauri::{AppHandle, Manager};

/// Convert media file using FFmpeg or LibreOffice (for documents)
pub async fn convert_media(
    job_id: String,
    input_path: String,
    output_path: String,
    _settings: ConversionSettings,
    state: Arc<MediaConverterState>,
    app: Option<AppHandle>,
) -> Result<(), String> {
    // Update status to converting
    state.update_job_status(&job_id, ConversionStatus::Converting, 0.0);

    // Get input and output extensions
    let input_ext = std::path::Path::new(&input_path)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();
    
    let output_ext = std::path::Path::new(&output_path)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();

    // Check if this is a document conversion that requires LibreOffice
    if document_service::requires_libreoffice(&input_ext, &output_ext) {
        return convert_document(job_id, input_path, output_path, input_ext, output_ext, state).await;
    }

    // Use bundled FFmpeg via Tauri sidecar
    let ffmpeg_command = if let Some(app_handle) = &app {
        app_handle
            .path()
            .resolve("ffmpeg", tauri::path::BaseDirectory::Resource)
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|_| "ffmpeg".to_string())
    } else {
        "ffmpeg".to_string()
    };

    // Build FFmpeg command
    let mut cmd = Command::new(&ffmpeg_command);
    cmd.arg("-i")
        .arg(&input_path)
        .arg("-y"); // Overwrite output file

    // Get output format from path
    let output_format = std::path::Path::new(&output_path)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();

    // Apply format-specific encoding options
    match output_format.as_str() {
        // Video formats - use preset and crf
        "mp4" | "webm" | "mkv" | "mov" | "avi" | "flv" | "wmv" | "m4v" => {
            cmd.arg("-preset").arg("medium");
            cmd.arg("-crf").arg("23");
        }
        // Audio formats - use audio quality
        "mp3" | "aac" | "m4a" | "ogg" | "opus" => {
            cmd.arg("-q:a").arg("2"); // High quality audio
        }
        // WebP - use quality setting
        "webp" => {
            cmd.arg("-quality").arg("85");
        }
        // JPEG - use q:v
        "jpg" | "jpeg" => {
            cmd.arg("-q:v").arg("2"); // High quality (2-31, lower is better)
        }
        // PNG and other lossless formats - no quality needed
        "png" | "bmp" | "tiff" | "gif" => {
            // No additional quality options needed
        }
        // Default - no additional options
        _ => {}
    }

    // Output file
    cmd.arg(&output_path);

    // Set up stderr capture for progress
    cmd.stdout(Stdio::piped());
    cmd.stderr(Stdio::piped());

    // Execute FFmpeg
    let output = tokio::task::spawn_blocking(move || cmd.output())
        .await
        .map_err(|e| format!("Failed to execute FFmpeg: {}", e))?
        .map_err(|e| format!("FFmpeg execution error: {}", e))?;

    if output.status.success() {
        state.update_job_status(&job_id, ConversionStatus::Completed, 100.0);
        Ok(())
    } else {
        let error_msg = String::from_utf8_lossy(&output.stderr).to_string();
        state.update_job_error(&job_id, error_msg.clone());
        Err(error_msg)
    }
}

/// Convert document using LibreOffice
async fn convert_document(
    job_id: String,
    input_path: String,
    output_path: String,
    input_ext: String,
    output_ext: String,
    state: Arc<MediaConverterState>,
) -> Result<(), String> {
    // Check if LibreOffice is installed
    if !document_service::is_libreoffice_installed() {
        let error_msg = "LibreOffice is not installed. Please install LibreOffice from https://www.libreoffice.org/download/ to convert Office documents and PDFs.".to_string();
        state.update_job_error(&job_id, error_msg.clone());
        return Err(error_msg);
    }

    // Get output directory
    let output_dir = std::path::Path::new(&output_path)
        .parent()
        .and_then(|p| p.to_str())
        .map(|s| s.to_string())
        .ok_or_else(|| "Invalid output path".to_string())?;

    // Update progress
    state.update_job_status(&job_id, ConversionStatus::Converting, 25.0);

    // Clone strings for moving into closure
    let input_path_clone = input_path.clone();
    let output_dir_clone = output_dir.clone();
    let output_ext_clone = output_ext.clone();

    // Perform conversion based on direction
    let result = if document_service::is_office_format(&input_ext) && output_ext == "pdf" {
        // Office → PDF
        tokio::task::spawn_blocking(move || {
            document_service::convert_office_to_pdf(&input_path_clone, &output_dir_clone)
        })
        .await
        .map_err(|e| format!("Task execution error: {}", e))?
    } else if input_ext == "pdf" && document_service::is_office_format(&output_ext) {
        // PDF → Office
        tokio::task::spawn_blocking(move || {
            document_service::convert_pdf_to_office(&input_path_clone, &output_dir_clone, &output_ext_clone)
        })
        .await
        .map_err(|e| format!("Task execution error: {}", e))?
    } else {
        return Err(format!("Unsupported document conversion: {} to {}", input_ext, output_ext));
    };

    // Update progress
    state.update_job_status(&job_id, ConversionStatus::Converting, 75.0);

    match result {
        Ok(converted_path) => {
            // Verify the output file exists
            if std::path::Path::new(&converted_path).exists() {
                // If the converted path is different from expected output path, rename it
                if converted_path != output_path {
                    std::fs::rename(&converted_path, &output_path)
                        .map_err(|e| format!("Failed to move converted file: {}", e))?;
                }
                state.update_job_status(&job_id, ConversionStatus::Completed, 100.0);
                Ok(())
            } else {
                let error_msg = format!("Conversion completed but output file not found: {}", converted_path);
                state.update_job_error(&job_id, error_msg.clone());
                Err(error_msg)
            }
        }
        Err(e) => {
            state.update_job_error(&job_id, e.clone());
            Err(e)
        }
    }
}

/// Check if FFmpeg is installed
pub fn check_ffmpeg() -> Result<String, String> {
    let output = Command::new("ffmpeg")
        .arg("-version")
        .output()
        .map_err(|e| format!("FFmpeg not found. Please install FFmpeg: {}", e))?;

    if output.status.success() {
        let version = String::from_utf8_lossy(&output.stdout);
        let first_line = version.lines().next().unwrap_or("Unknown version");
        Ok(first_line.to_string())
    } else {
        Err("FFmpeg is not properly installed".to_string())
    }
}

/// Get suggested output filename
pub fn get_output_filename(input_path: &str, output_format: &str) -> String {
    let path = std::path::Path::new(input_path);
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("output");
    let parent = path.parent().and_then(|p| p.to_str()).unwrap_or(".");

    format!("{}/{}_converted.{}", parent, stem, output_format)
}

/// Estimate output file size (rough estimation)
#[allow(dead_code)]
pub fn estimate_output_size(input_size: u64, quality: &str) -> u64 {
    match quality {
        "low" => input_size / 3,
        "medium" => input_size / 2,
        "high" => (input_size as f64 * 0.8) as u64,
        "original" => input_size,
        _ => input_size / 2,
    }
}

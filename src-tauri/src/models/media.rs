use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ConversionStatus {
    Queued,
    Converting,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversionJob {
    pub id: String,
    pub input_path: String,
    pub output_path: String,
    pub input_format: String,
    pub output_format: String,
    pub status: ConversionStatus,
    pub progress: f32,
    pub error_message: Option<String>,
    pub file_size: u64,
    pub created_at: i64,
    pub completed_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversionSettings {
    pub quality: String,  // "low", "medium", "high", "original"
    pub resolution: Option<String>,  // "720p", "1080p", "4k", etc.
    pub bitrate: Option<String>,
    pub codec: Option<String>,
}

impl Default for ConversionSettings {
    fn default() -> Self {
        Self {
            quality: "high".to_string(),
            resolution: None,
            bitrate: None,
            codec: None,
        }
    }
}

#[derive(Default, Clone)]
pub struct MediaConverterState {
    pub jobs: Arc<Mutex<HashMap<String, ConversionJob>>>,
    pub active_conversions: Arc<Mutex<Vec<String>>>,
}

impl MediaConverterState {
    pub fn new() -> Self {
        Self {
            jobs: Arc::new(Mutex::new(HashMap::new())),
            active_conversions: Arc::new(Mutex::new(Vec::new())),
        }
    }

    pub fn add_job(&self, job: ConversionJob) {
        let mut jobs = self.jobs.lock().unwrap();
        jobs.insert(job.id.clone(), job);
    }

    pub fn update_job_status(&self, id: &str, status: ConversionStatus, progress: f32) {
        let mut jobs = self.jobs.lock().unwrap();
        if let Some(job) = jobs.get_mut(id) {
            job.status = status;
            job.progress = progress;
        }
    }

    pub fn update_job_error(&self, id: &str, error: String) {
        let mut jobs = self.jobs.lock().unwrap();
        if let Some(job) = jobs.get_mut(id) {
            job.status = ConversionStatus::Failed;
            job.error_message = Some(error);
        }
    }

    pub fn get_all_jobs(&self) -> Vec<ConversionJob> {
        let jobs = self.jobs.lock().unwrap();
        jobs.values().cloned().collect()
    }

    pub fn remove_job(&self, id: &str) {
        let mut jobs = self.jobs.lock().unwrap();
        jobs.remove(id);
    }

    pub fn clear_completed(&self) {
        let mut jobs = self.jobs.lock().unwrap();
        jobs.retain(|_, job| {
            job.status != ConversionStatus::Completed && job.status != ConversionStatus::Failed
        });
    }
}

/// Supported media formats
pub const VIDEO_FORMATS: &[&str] = &["mp4", "webm", "mkv", "mov", "avi", "flv", "wmv", "m4v"];
pub const AUDIO_FORMATS: &[&str] = &["mp3", "aac", "m4a", "flac", "wav", "ogg", "opus", "wma"];
pub const IMAGE_FORMATS: &[&str] = &["jpg", "jpeg", "png", "webp", "gif", "bmp", "tiff", "svg"];
pub const DOCUMENT_FORMATS: &[&str] = &["pdf", "doc", "docx", "odt", "rtf", "xls", "xlsx", "ods", "ppt", "pptx", "odp"];

pub fn get_file_extension(path: &str) -> Option<String> {
    std::path::Path::new(path)
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_lowercase())
}

/// Check if a file format is supported for media conversion
#[allow(dead_code)]
pub fn is_supported_format(path: &str) -> bool {
    if let Some(ext) = get_file_extension(path) {
        VIDEO_FORMATS.contains(&ext.as_str())
            || AUDIO_FORMATS.contains(&ext.as_str())
            || IMAGE_FORMATS.contains(&ext.as_str())
            || DOCUMENT_FORMATS.contains(&ext.as_str())
    } else {
        false
    }
}

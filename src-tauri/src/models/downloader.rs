use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "PascalCase")]
pub enum DownloadPlatform {
    YouTube,
    TikTok,
    Instagram,
    Spotify,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum DownloadStatus {
    Queued,
    FetchingInfo,
    Downloading,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VideoFormat {
    pub format_id: String,
    pub resolution: String,
    pub ext: String,
    pub filesize: Option<u64>,
    pub quality_note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadJob {
    pub id: String,
    pub url: String,
    pub platform: DownloadPlatform,
    pub title: String,
    pub status: DownloadStatus,
    pub progress: f32,
    pub output_path: String,
    pub quality: String,
    pub format: String,
    pub file_size: Option<u64>,
    pub downloaded_bytes: Option<u64>,
    pub download_speed: Option<f32>, // bytes per second
    pub eta_seconds: Option<u32>,
    pub error_message: Option<String>,
    pub created_at: i64,
    pub completed_at: Option<i64>,
    pub is_playlist: bool,
    pub playlist_count: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaylistInfo {
    pub id: String,
    pub title: String,
    pub url: String,
    pub entry_count: u32,
    pub entries: Vec<PlaylistEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaylistEntry {
    pub id: String,
    pub title: String,
    pub url: String,
    pub duration: Option<u32>,
}

#[derive(Default, Clone)]
pub struct DownloaderState {
    pub jobs: Arc<Mutex<HashMap<String, DownloadJob>>>,
    pub active_downloads: Arc<Mutex<Vec<String>>>,
}

impl DownloaderState {
    pub fn new() -> Self {
        Self {
            jobs: Arc::new(Mutex::new(HashMap::new())),
            active_downloads: Arc::new(Mutex::new(Vec::new())),
        }
    }

    pub fn add_job(&self, job: DownloadJob) {
        let mut jobs = self.jobs.lock().unwrap();
        jobs.insert(job.id.clone(), job);
    }

    /// Get a specific download job by ID
    #[allow(dead_code)]
    pub fn get_job(&self, job_id: &str) -> Option<DownloadJob> {
        let jobs = self.jobs.lock().unwrap();
        jobs.get(job_id).cloned()
    }

    pub fn update_job_status(&self, job_id: &str, status: DownloadStatus, progress: f32) {
        let mut jobs = self.jobs.lock().unwrap();
        if let Some(job) = jobs.get_mut(job_id) {
            job.status = status;
            job.progress = progress;

            if matches!(job.status, DownloadStatus::Completed) {
                job.completed_at = Some(chrono::Utc::now().timestamp_millis());
            }
        }
    }

    pub fn update_job_title(&self, job_id: &str, title: String) {
        let mut jobs = self.jobs.lock().unwrap();
        if let Some(job) = jobs.get_mut(job_id) {
            job.title = title;
        }
    }

    pub fn update_job_error(&self, job_id: &str, error: String) {
        let mut jobs = self.jobs.lock().unwrap();
        if let Some(job) = jobs.get_mut(job_id) {
            job.status = DownloadStatus::Failed;
            job.error_message = Some(error);
        }
    }

    pub fn get_all_jobs(&self) -> Vec<DownloadJob> {
        let jobs = self.jobs.lock().unwrap();
        let mut job_list: Vec<DownloadJob> = jobs.values().cloned().collect();
        job_list.sort_by(|a, b| b.created_at.cmp(&a.created_at));
        job_list
    }

    pub fn remove_job(&self, job_id: &str) {
        let mut jobs = self.jobs.lock().unwrap();
        jobs.remove(job_id);
    }

    pub fn clear_completed(&self) {
        let mut jobs = self.jobs.lock().unwrap();
        jobs.retain(|_, job| !matches!(job.status, DownloadStatus::Completed));
    }
}

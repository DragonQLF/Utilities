pub mod database;
pub mod indexer;
pub mod parser;
pub mod search;
pub mod watcher;

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileEntry {
    pub id: i64,
    pub path: String,
    pub name: String,
    pub extension: String,
    pub size: u64,
    pub modified: i64,
    pub created: i64,
    pub file_type: FileType,
    pub mime_type: String,
    pub content_indexed: bool,
    pub thumbnail_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum FileType {
    Document,
    Image,
    Video,
    Audio,
    Archive,
    Code,
    Spreadsheet,
    Presentation,
    Ebook,
    Other,
}

impl FileType {
    pub fn from_extension(ext: &str) -> Self {
        match ext.to_lowercase().as_str() {
            "pdf" | "doc" | "docx" | "txt" | "md" | "rtf" | "odt" => FileType::Document,
            "jpg" | "jpeg" | "png" | "gif" | "bmp" | "webp" | "svg" | "ico" => FileType::Image,
            "mp4" | "mkv" | "avi" | "mov" | "wmv" | "flv" | "webm" => FileType::Video,
            "mp3" | "wav" | "aac" | "flac" | "ogg" | "m4a" | "wma" => FileType::Audio,
            "zip" | "rar" | "7z" | "tar" | "gz" | "bz2" => FileType::Archive,
            "rs" | "js" | "ts" | "tsx" | "jsx" | "py" | "java" | "c" | "cpp" | "h" | "hpp" | "cs" | "go" | "rb" | "php" | "swift" | "kt" => FileType::Code,
            "xls" | "xlsx" | "csv" | "ods" | "numbers" => FileType::Spreadsheet,
            "ppt" | "pptx" | "odp" | "key" => FileType::Presentation,
            "epub" | "mobi" | "azw3" => FileType::Ebook,
            _ => FileType::Other,
        }
    }

    /// Get list of file extensions for this type (available for UI filter dropdowns)
    #[allow(dead_code)]
    pub fn extensions(&self) -> Vec<&str> {
        match self {
            FileType::Document => vec!["pdf", "doc", "docx", "txt", "md", "rtf", "odt"],
            FileType::Image => vec!["jpg", "jpeg", "png", "gif", "bmp", "webp", "svg"],
            FileType::Video => vec!["mp4", "mkv", "avi", "mov", "wmv", "flv", "webm"],
            FileType::Audio => vec!["mp3", "wav", "aac", "flac", "ogg", "m4a", "wma"],
            FileType::Archive => vec!["zip", "rar", "7z", "tar", "gz", "bz2"],
            FileType::Code => vec!["rs", "js", "ts", "tsx", "jsx", "py", "java", "c", "cpp"],
            FileType::Spreadsheet => vec!["xls", "xlsx", "csv", "ods", "numbers"],
            FileType::Presentation => vec!["ppt", "pptx", "odp", "key"],
            FileType::Ebook => vec!["epub", "mobi", "azw3"],
            FileType::Other => vec![],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchQuery {
    pub query: String,
    pub file_types: Option<Vec<FileType>>,
    pub extensions: Option<Vec<String>>,
    pub date_from: Option<i64>,
    pub date_to: Option<i64>,
    pub size_min: Option<u64>,
    pub size_max: Option<u64>,
    pub path_filter: Option<String>,
    pub limit: Option<usize>,
    pub offset: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResult {
    pub file: FileEntry,
    pub score: f32,
    pub highlights: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DirectoryListing {
    pub path: String,
    pub parent: Option<String>,
    pub directories: Vec<DirectoryInfo>,
    pub files: Vec<FileEntry>,
    pub total_size: u64,
    pub file_count: usize,
    pub dir_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DirectoryInfo {
    pub path: String,
    pub name: String,
    pub modified: i64,
    pub size: u64,
    pub file_count: usize,
}

/// Get data directory for file explorer
pub fn get_data_dir() -> PathBuf {
    let app_data = dirs::data_dir().expect("Failed to get data directory");
    let explorer_dir = app_data.join("WindowsUtilityDashboard").join("file-explorer");
    std::fs::create_dir_all(&explorer_dir).ok();
    explorer_dir
}

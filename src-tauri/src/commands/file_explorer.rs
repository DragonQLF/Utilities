use crate::file_explorer::*;
use std::path::Path;
use std::sync::{Arc, Mutex};
use tauri::command;

#[derive(Clone)]
pub struct FileExplorerState {
    pub database: Arc<Mutex<database::Database>>,
    pub indexer: Arc<Mutex<indexer::Indexer>>,
}

impl FileExplorerState {
    pub fn new() -> Result<Self, Box<dyn std::error::Error>> {
        let db = database::Database::new()?;
        let idx = indexer::Indexer::new()?;

        Ok(Self {
            database: Arc::new(Mutex::new(db)),
            indexer: Arc::new(Mutex::new(idx)),
        })
    }
}

/// Search for files using full-text search with filters
#[command]
pub async fn search_files(
    query: SearchQuery,
    state: tauri::State<'_, FileExplorerState>,
) -> Result<Vec<SearchResult>, String> {
    // For short queries (1-3 characters), use fuzzy search on indexed files
    if query.query.len() <= 3 && query.query.len() > 0 {
        return fuzzy_search_files(query, state).await;
    }

    let indexer = state.indexer.lock().map_err(|e| e.to_string())?;

    // Perform full-text search with Tantivy
    let mut results = indexer.search(&query).map_err(|e| e.to_string())?;

    // Apply additional filters if any are specified
    let has_filters = query.file_types.is_some()
        || query.extensions.is_some()
        || query.date_from.is_some()
        || query.date_to.is_some()
        || query.size_min.is_some()
        || query.size_max.is_some()
        || query.path_filter.is_some();

    if has_filters {
        let files: Vec<_> = results.iter().map(|r| r.file.clone()).collect();
        let filtered_files = search::filter_files(&files, &query);

        // Keep only results whose files are in the filtered set
        results.retain(|r| filtered_files.iter().any(|f| f.path == r.file.path));
    }

    Ok(results)
}

/// Fuzzy search for quick filename matching (for short queries or as fallback)
#[command]
pub async fn fuzzy_search_files(
    query: SearchQuery,
    state: tauri::State<'_, FileExplorerState>,
) -> Result<Vec<SearchResult>, String> {
    // Get all indexed files from database
    let database = state.database.lock().map_err(|e| e.to_string())?;
    let (count, _) = database.get_stats().map_err(|e| e.to_string())?;

    // For now, scan the directory if not many files indexed
    if count < 1000 {
        // Fall back to directory scan for small datasets
        let path = query.path_filter.as_ref()
            .map(|s| s.as_str())
            .unwrap_or("C:\\Users");

        let files = search::scan_directory(path, Some(3))
            .map_err(|e| e.to_string())?;

        let results = search::fuzzy_search(&query.query, &files);
        return Ok(results);
    }

    // For larger datasets, could query database for all files
    // For now, return empty as this needs proper implementation
    Ok(vec![])
}

/// List files in a directory
#[command]
pub async fn list_directory(path: String) -> Result<DirectoryListing, String> {
    let path_buf = Path::new(&path);

    if !path_buf.exists() {
        return Err("Path does not exist".to_string());
    }

    if !path_buf.is_dir() {
        return Err("Path is not a directory".to_string());
    }

    let mut directories = Vec::new();
    let mut files = Vec::new();
    let mut total_size = 0u64;

    for entry in std::fs::read_dir(path_buf).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let metadata = entry.metadata().map_err(|e| e.to_string())?;
        let entry_path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();

        let modified = metadata
            .modified()
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as i64)
            .unwrap_or(0);

        if metadata.is_dir() {
            // Get directory size and file count (non-recursive for performance)
            let (dir_size, file_count) = get_dir_info(&entry_path);

            directories.push(DirectoryInfo {
                path: entry_path.to_string_lossy().to_string(),
                name,
                modified,
                size: dir_size,
                file_count,
            });
        } else {
            let extension = entry_path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_string();

            let file_type = FileType::from_extension(&extension);
            let mime_type = mime_guess::from_path(&entry_path)
                .first_or_octet_stream()
                .to_string();

            total_size += metadata.len();

            files.push(FileEntry {
                id: 0,
                path: entry_path.to_string_lossy().to_string(),
                name,
                extension,
                size: metadata.len(),
                modified,
                created: metadata
                    .created()
                    .ok()
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as i64)
                    .unwrap_or(modified),
                file_type,
                mime_type,
                content_indexed: false,
                thumbnail_path: None,
            });
        }
    }

    // Sort directories and files by name
    directories.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

    let file_count = files.len();
    let dir_count = directories.len();

    Ok(DirectoryListing {
        path: path.clone(),
        parent: path_buf.parent().map(|p| p.to_string_lossy().to_string()),
        directories,
        file_count,
        dir_count,
        files,
        total_size,
    })
}

/// Index a directory and its contents
#[command]
pub async fn index_directory(
    path: String,
    state: tauri::State<'_, FileExplorerState>,
) -> Result<usize, String> {
    let files = search::scan_directory(&path, None).map_err(|e| e.to_string())?;

    let database = state.database.lock().map_err(|e| e.to_string())?;
    let indexer = state.indexer.lock().map_err(|e| e.to_string())?;
    let mut writer = indexer.get_writer().map_err(|e| e.to_string())?;

    let mut indexed_count = 0;

    for file in &files {
        // Insert into database
        database.insert_file(file).map_err(|e| e.to_string())?;

        // Extract and index content
        if let Ok(Some(content)) = parser::extract_text_from_file(Path::new(&file.path)) {
            indexer
                .index_file(&mut writer, file, Some(&content))
                .map_err(|e| e.to_string())?;
            indexed_count += 1;
        } else {
            indexer
                .index_file(&mut writer, file, None)
                .map_err(|e| e.to_string())?;
        }
    }

    indexer
        .commit_writer(&mut writer)
        .map_err(|e| e.to_string())?;

    Ok(indexed_count)
}

/// Get common system directories
#[command]
pub async fn get_system_directories() -> Result<Vec<DirectoryInfo>, String> {
    let mut dirs = Vec::new();

    // Home directory
    if let Some(home) = dirs::home_dir() {
        if let Some(info) = get_directory_info(&home) {
            dirs.push(info);
        }
    }

    // Documents
    if let Some(documents) = dirs::document_dir() {
        if let Some(info) = get_directory_info(&documents) {
            dirs.push(info);
        }
    }

    // Downloads
    if let Some(downloads) = dirs::download_dir() {
        if let Some(info) = get_directory_info(&downloads) {
            dirs.push(info);
        }
    }

    // Pictures
    if let Some(pictures) = dirs::picture_dir() {
        if let Some(info) = get_directory_info(&pictures) {
            dirs.push(info);
        }
    }

    // Videos
    if let Some(videos) = dirs::video_dir() {
        if let Some(info) = get_directory_info(&videos) {
            dirs.push(info);
        }
    }

    // Music
    if let Some(music) = dirs::audio_dir() {
        if let Some(info) = get_directory_info(&music) {
            dirs.push(info);
        }
    }

    // Desktop
    if let Some(desktop) = dirs::desktop_dir() {
        if let Some(info) = get_directory_info(&desktop) {
            dirs.push(info);
        }
    }

    Ok(dirs)
}

/// Get file stats from database
#[command]
pub async fn get_file_stats(
    state: tauri::State<'_, FileExplorerState>,
) -> Result<(usize, u64), String> {
    let database = state.database.lock().map_err(|e| e.to_string())?;
    database.get_stats().map_err(|e| e.to_string())
}

fn get_dir_info(path: &Path) -> (u64, usize) {
    let mut total_size = 0u64;
    let mut file_count = 0usize;

    if let Ok(entries) = std::fs::read_dir(path) {
        for entry in entries.filter_map(|e| e.ok()) {
            if let Ok(metadata) = entry.metadata() {
                if metadata.is_file() {
                    total_size += metadata.len();
                    file_count += 1;
                }
            }
        }
    }

    (total_size, file_count)
}

fn get_directory_info(path: &Path) -> Option<DirectoryInfo> {
    let metadata = path.metadata().ok()?;
    let modified = metadata
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);

    let (size, file_count) = get_dir_info(path);

    Some(DirectoryInfo {
        path: path.to_string_lossy().to_string(),
        name: path.file_name()?.to_string_lossy().to_string(),
        modified,
        size,
        file_count,
    })
}

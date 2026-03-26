use super::{FileEntry, SearchQuery, SearchResult};
use fuzzy_matcher::FuzzyMatcher;
use fuzzy_matcher::skim::SkimMatcherV2;
use walkdir::WalkDir;

/// Fuzzy search for file names (used for quick client-side filtering)
pub fn fuzzy_search(query: &str, files: &[FileEntry]) -> Vec<SearchResult> {
    let matcher = SkimMatcherV2::default();
    let mut results: Vec<_> = files
        .iter()
        .filter_map(|file| {
            let score = matcher.fuzzy_match(&file.name, query)?;
            Some(SearchResult {
                file: file.clone(),
                score: score as f32,
                highlights: vec![],
            })
        })
        .collect();

    results.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap());
    results
}

pub fn scan_directory(
    path: &str,
    max_depth: Option<usize>,
) -> Result<Vec<FileEntry>, Box<dyn std::error::Error>> {
    let mut files = Vec::new();
    let walker = if let Some(depth) = max_depth {
        WalkDir::new(path).max_depth(depth)
    } else {
        WalkDir::new(path)
    };

    for entry in walker.into_iter().filter_map(|e| e.ok()) {
        if entry.file_type().is_file() {
            if let Ok(file_entry) = create_file_entry_from_walkdir(&entry) {
                files.push(file_entry);
            }
        }
    }

    Ok(files)
}

fn create_file_entry_from_walkdir(
    entry: &walkdir::DirEntry,
) -> Result<FileEntry, Box<dyn std::error::Error>> {
    let metadata = entry.metadata()?;
    let path = entry.path();

    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_string();

    let extension = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_string();

    let modified = metadata
        .modified()?
        .duration_since(std::time::UNIX_EPOCH)?
        .as_millis() as i64;

    let created = metadata
        .created()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or(modified);

    let file_type = super::FileType::from_extension(&extension);
    let mime_type = mime_guess::from_path(path)
        .first_or_octet_stream()
        .to_string();

    Ok(FileEntry {
        id: 0,
        path: path.to_string_lossy().to_string(),
        name,
        extension,
        size: metadata.len(),
        modified,
        created,
        file_type,
        mime_type,
        content_indexed: false,
        thumbnail_path: None,
    })
}

/// Apply advanced filters to search results (type, extension, date, size, path)
pub fn filter_files(files: &[FileEntry], query: &SearchQuery) -> Vec<FileEntry> {
    files
        .iter()
        .filter(|file| {
            // Filter by file type
            if let Some(ref types) = query.file_types {
                if !types.contains(&file.file_type) {
                    return false;
                }
            }

            // Filter by extension
            if let Some(ref extensions) = query.extensions {
                if !extensions.contains(&file.extension) {
                    return false;
                }
            }

            // Filter by date range
            if let Some(date_from) = query.date_from {
                if file.modified < date_from {
                    return false;
                }
            }

            if let Some(date_to) = query.date_to {
                if file.modified > date_to {
                    return false;
                }
            }

            // Filter by size range
            if let Some(size_min) = query.size_min {
                if file.size < size_min {
                    return false;
                }
            }

            if let Some(size_max) = query.size_max {
                if file.size > size_max {
                    return false;
                }
            }

            // Filter by path
            if let Some(ref path_filter) = query.path_filter {
                if !file.path.contains(path_filter) {
                    return false;
                }
            }

            true
        })
        .cloned()
        .collect()
}

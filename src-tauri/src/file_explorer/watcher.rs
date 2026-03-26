use notify::{Event, RecommendedWatcher, RecursiveMode, Watcher};
use std::path::Path;

// Future feature: Automatic file system watching for real-time index updates
#[allow(dead_code)]
pub struct FileWatcher {
    watcher: RecommendedWatcher,
}

impl FileWatcher {
    #[allow(dead_code)]
    pub fn new(
        tx: std::sync::mpsc::Sender<notify::Result<Event>>,
    ) -> Result<Self, Box<dyn std::error::Error>> {
        let watcher = notify::recommended_watcher(move |res| {
            let _ = tx.send(res);
        })?;

        Ok(Self { watcher })
    }

    #[allow(dead_code)]
    pub fn watch(&mut self, path: &Path) -> Result<(), Box<dyn std::error::Error>> {
        self.watcher.watch(path, RecursiveMode::Recursive)?;
        Ok(())
    }

    #[allow(dead_code)]
    pub fn unwatch(&mut self, path: &Path) -> Result<(), Box<dyn std::error::Error>> {
        self.watcher.unwatch(path)?;
        Ok(())
    }
}

#[allow(dead_code)]
pub fn handle_file_event(
    event: Event,
    database: &super::database::Database,
    indexer: &super::indexer::Indexer,
) -> Result<(), Box<dyn std::error::Error>> {
    use notify::EventKind;

    match event.kind {
        EventKind::Create(_) | EventKind::Modify(_) => {
            // Re-index modified/created files
            for path in &event.paths {
                if path.is_file() {
                    // Index the file
                    if let Ok(entry) = create_file_entry(path) {
                        database.insert_file(&entry)?;

                        // Extract and index content
                        if let Ok(Some(content)) = super::parser::extract_text_from_file(path) {
                            let mut writer = indexer.get_writer()?;
                            indexer.index_file(&mut writer, &entry, Some(&content))?;
                            indexer.commit_writer(&mut writer)?;
                        }
                    }
                }
            }
        }
        EventKind::Remove(_) => {
            // Remove from database and index
            for path in &event.paths {
                let path_str = path.to_string_lossy().to_string();
                database.delete_file(&path_str)?;
            }
        }
        _ => {}
    }

    Ok(())
}

#[allow(dead_code)]
fn create_file_entry(path: &Path) -> Result<super::FileEntry, Box<dyn std::error::Error>> {
    let metadata = std::fs::metadata(path)?;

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

    Ok(super::FileEntry {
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

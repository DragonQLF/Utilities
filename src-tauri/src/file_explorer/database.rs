use super::{FileEntry, FileType, get_data_dir};
use rusqlite::{params, Connection, Result};

pub struct Database {
    conn: Connection,
}

impl Database {
    pub fn new() -> Result<Self> {
        let db_path = get_data_dir().join("files.db");
        let conn = Connection::open(db_path)?;

        // Create tables
        conn.execute(
            "CREATE TABLE IF NOT EXISTS files (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                path TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                extension TEXT NOT NULL,
                size INTEGER NOT NULL,
                modified INTEGER NOT NULL,
                created INTEGER NOT NULL,
                file_type TEXT NOT NULL,
                mime_type TEXT NOT NULL,
                content_indexed INTEGER DEFAULT 0,
                thumbnail_path TEXT,
                indexed_at INTEGER DEFAULT (strftime('%s', 'now'))
            )",
            [],
        )?;

        // Create full-text search virtual table
        conn.execute(
            "CREATE VIRTUAL TABLE IF NOT EXISTS files_fts USING fts5(
                path,
                name,
                content,
                content=files,
                content_rowid=id
            )",
            [],
        )?;

        // Create indexes
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_path ON files(path)",
            [],
        )?;
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_extension ON files(extension)",
            [],
        )?;
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_file_type ON files(file_type)",
            [],
        )?;
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_modified ON files(modified)",
            [],
        )?;

        Ok(Self { conn })
    }

    pub fn insert_file(&self, file: &FileEntry) -> Result<i64> {
        self.conn.execute(
            "INSERT OR REPLACE INTO files
            (path, name, extension, size, modified, created, file_type, mime_type, content_indexed, thumbnail_path)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                &file.path,
                &file.name,
                &file.extension,
                file.size as i64,
                file.modified,
                file.created,
                format!("{:?}", file.file_type).to_lowercase(),
                &file.mime_type,
                file.content_indexed as i64,
                &file.thumbnail_path,
            ],
        )?;
        Ok(self.conn.last_insert_rowid())
    }

    // Future feature: Direct file lookup by path for UI preview/details
    #[allow(dead_code)]
    pub fn get_file_by_path(&self, path: &str) -> Result<Option<FileEntry>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, path, name, extension, size, modified, created, file_type, mime_type, content_indexed, thumbnail_path
             FROM files WHERE path = ?1"
        )?;

        let mut rows = stmt.query(params![path])?;

        if let Some(row) = rows.next()? {
            Ok(Some(self.row_to_file_entry(row)?))
        } else {
            Ok(None)
        }
    }

    // Future feature: SQLite FTS5 search as fallback when Tantivy unavailable
    #[allow(dead_code)]
    pub fn search_files(&self, query: &str, limit: usize) -> Result<Vec<FileEntry>> {
        let mut stmt = self.conn.prepare(
            "SELECT f.id, f.path, f.name, f.extension, f.size, f.modified, f.created, f.file_type, f.mime_type, f.content_indexed, f.thumbnail_path
             FROM files f
             JOIN files_fts fts ON f.id = fts.rowid
             WHERE files_fts MATCH ?1
             ORDER BY rank
             LIMIT ?2"
        )?;

        let rows = stmt.query_map(params![query, limit as i64], |row| {
            Ok(FileEntry {
                id: row.get(0)?,
                path: row.get(1)?,
                name: row.get(2)?,
                extension: row.get(3)?,
                size: row.get::<_, i64>(4)? as u64,
                modified: row.get(5)?,
                created: row.get(6)?,
                file_type: self.parse_file_type(&row.get::<_, String>(7)?),
                mime_type: row.get(8)?,
                content_indexed: row.get::<_, i64>(9)? != 0,
                thumbnail_path: row.get(10)?,
            })
        })?;

        let mut results = Vec::new();
        for row in rows {
            results.push(row?);
        }
        Ok(results)
    }

    // Future feature: List previously indexed files from database cache
    #[allow(dead_code)]
    pub fn list_directory_files(&self, dir_path: &str) -> Result<Vec<FileEntry>> {
        let pattern = format!("{}%", dir_path.replace("\\", "/"));
        let mut stmt = self.conn.prepare(
            "SELECT id, path, name, extension, size, modified, created, file_type, mime_type, content_indexed, thumbnail_path
             FROM files
             WHERE path LIKE ?1
             ORDER BY name"
        )?;

        let rows = stmt.query_map(params![pattern], |row| {
            Ok(FileEntry {
                id: row.get(0)?,
                path: row.get(1)?,
                name: row.get(2)?,
                extension: row.get(3)?,
                size: row.get::<_, i64>(4)? as u64,
                modified: row.get(5)?,
                created: row.get(6)?,
                file_type: self.parse_file_type(&row.get::<_, String>(7)?),
                mime_type: row.get(8)?,
                content_indexed: row.get::<_, i64>(9)? != 0,
                thumbnail_path: row.get(10)?,
            })
        })?;

        let mut results = Vec::new();
        for row in rows {
            results.push(row?);
        }
        Ok(results)
    }

    // Used by file watcher for automatic index updates
    #[allow(dead_code)]
    pub fn delete_file(&self, path: &str) -> Result<()> {
        self.conn.execute("DELETE FROM files WHERE path = ?1", params![path])?;
        Ok(())
    }

    pub fn get_stats(&self) -> Result<(usize, u64)> {
        let mut stmt = self.conn.prepare("SELECT COUNT(*), SUM(size) FROM files")?;
        let mut rows = stmt.query([])?;

        if let Some(row) = rows.next()? {
            let count: i64 = row.get(0)?;
            let total_size: Option<i64> = row.get(1)?;
            Ok((count as usize, total_size.unwrap_or(0) as u64))
        } else {
            Ok((0, 0))
        }
    }

    fn row_to_file_entry(&self, row: &rusqlite::Row) -> Result<FileEntry> {
        Ok(FileEntry {
            id: row.get(0)?,
            path: row.get(1)?,
            name: row.get(2)?,
            extension: row.get(3)?,
            size: row.get::<_, i64>(4)? as u64,
            modified: row.get(5)?,
            created: row.get(6)?,
            file_type: self.parse_file_type(&row.get::<_, String>(7)?),
            mime_type: row.get(8)?,
            content_indexed: row.get::<_, i64>(9)? != 0,
            thumbnail_path: row.get(10)?,
        })
    }

    fn parse_file_type(&self, type_str: &str) -> FileType {
        match type_str {
            "document" => FileType::Document,
            "image" => FileType::Image,
            "video" => FileType::Video,
            "audio" => FileType::Audio,
            "archive" => FileType::Archive,
            "code" => FileType::Code,
            "spreadsheet" => FileType::Spreadsheet,
            "presentation" => FileType::Presentation,
            "ebook" => FileType::Ebook,
            _ => FileType::Other,
        }
    }
}

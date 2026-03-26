use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tokio::fs;
use tokio::io::AsyncWriteExt;

// Future feature: File transfer tracking structs
#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(dead_code)]
pub struct FileTransferRequest {
    pub filename: String,
    pub filesize: u64,
    pub device_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(dead_code)]
pub struct FileTransferResponse {
    pub transfer_id: String,
    pub upload_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[allow(dead_code)]
pub enum TransferStatus {
    Pending,
    Transferring,
    Completed,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(dead_code)]
pub struct FileTransfer {
    pub id: String,
    pub filename: String,
    pub filesize: u64,
    pub device_id: String,
    pub status: TransferStatus,
    pub progress: f32,
    pub created_at: i64,
    pub completed_at: Option<i64>,
    pub error_message: Option<String>,
}

/// Save uploaded file to downloads directory
pub async fn save_uploaded_file(
    filename: &str,
    data: Vec<u8>,
) -> Result<PathBuf, String> {
    // Get downloads directory
    let downloads_dir = dirs::download_dir()
        .ok_or_else(|| "Could not find downloads directory".to_string())?;

    // Create unique filename to avoid overwrites
    let stem = PathBuf::from(filename)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("file")
        .to_string();

    let extension = PathBuf::from(filename)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_string();

    let mut output_path = downloads_dir.join(filename);
    let mut counter = 1;

    // Find unique filename
    while output_path.exists() {
        let new_name = if extension.is_empty() {
            format!("{} ({})", stem, counter)
        } else {
            format!("{} ({}).{}", stem, counter, extension)
        };
        output_path = downloads_dir.join(new_name);
        counter += 1;
    }

    // Write file
    let mut file = fs::File::create(&output_path)
        .await
        .map_err(|e| format!("Failed to create file: {}", e))?;

    file.write_all(&data)
        .await
        .map_err(|e| format!("Failed to write file: {}", e))?;

    Ok(output_path)
}

/// Read file for download
/// Future feature: Will be used for downloading converted media/files to phone
#[allow(dead_code)]
pub async fn read_file_for_download(path: &str) -> Result<Vec<u8>, String> {
    fs::read(path)
        .await
        .map_err(|e| format!("Failed to read file: {}", e))
}

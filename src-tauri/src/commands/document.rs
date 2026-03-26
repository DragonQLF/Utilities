use crate::services::document_service;

/// Check if LibreOffice is installed on the system
#[tauri::command]
pub fn check_libreoffice_installed() -> bool {
    document_service::is_libreoffice_installed()
}

/// Get LibreOffice installation status with details
#[tauri::command]
pub fn get_libreoffice_status() -> Result<LibreOfficeStatus, String> {
    let installed = document_service::is_libreoffice_installed();
    
    Ok(LibreOfficeStatus {
        installed,
        message: if installed {
            "LibreOffice is installed and ready for document conversions".to_string()
        } else {
            "LibreOffice is not installed. Please install LibreOffice to convert Office documents and PDFs.".to_string()
        },
        download_url: "https://www.libreoffice.org/download/download/".to_string(),
    })
}

#[derive(serde::Serialize)]
pub struct LibreOfficeStatus {
    pub installed: bool,
    pub message: String,
    pub download_url: String,
}

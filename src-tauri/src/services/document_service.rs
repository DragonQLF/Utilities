use std::process::Command;
use std::path::Path;

/// Check if LibreOffice is installed and available
pub fn is_libreoffice_installed() -> bool {
    // Try to find soffice executable
    let result = if cfg!(target_os = "windows") {
        // Check common Windows installation paths
        let paths = vec![
            r"C:\Program Files\LibreOffice\program\soffice.exe",
            r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
        ];
        
        paths.iter().any(|path| Path::new(path).exists())
            || Command::new("soffice").arg("--version").output().is_ok()
    } else if cfg!(target_os = "macos") {
        Command::new("/Applications/LibreOffice.app/Contents/MacOS/soffice")
            .arg("--version")
            .output()
            .is_ok()
            || Command::new("soffice").arg("--version").output().is_ok()
    } else {
        // Linux
        Command::new("soffice").arg("--version").output().is_ok()
            || Command::new("libreoffice").arg("--version").output().is_ok()
    };
    
    result
}

/// Get the LibreOffice executable path
fn get_soffice_path() -> Option<String> {
    if cfg!(target_os = "windows") {
        let paths = vec![
            r"C:\Program Files\LibreOffice\program\soffice.exe",
            r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
        ];
        
        for path in paths {
            if Path::new(path).exists() {
                return Some(path.to_string());
            }
        }
        
        // Try PATH
        if Command::new("soffice").arg("--version").output().is_ok() {
            return Some("soffice".to_string());
        }
    } else if cfg!(target_os = "macos") {
        let app_path = "/Applications/LibreOffice.app/Contents/MacOS/soffice";
        if Path::new(app_path).exists() {
            return Some(app_path.to_string());
        }
        
        if Command::new("soffice").arg("--version").output().is_ok() {
            return Some("soffice".to_string());
        }
    } else {
        // Linux
        if Command::new("soffice").arg("--version").output().is_ok() {
            return Some("soffice".to_string());
        }
        if Command::new("libreoffice").arg("--version").output().is_ok() {
            return Some("libreoffice".to_string());
        }
    }
    
    None
}

/// Convert Office document to PDF using LibreOffice
/// Supports: DOC, DOCX, ODT, RTF, XLS, XLSX, ODS, PPT, PPTX, ODP → PDF
pub fn convert_office_to_pdf(input_path: &str, output_dir: &str) -> Result<String, String> {
    let soffice = get_soffice_path()
        .ok_or_else(|| "LibreOffice not found. Please install LibreOffice to convert Office documents.".to_string())?;
    
    // Run LibreOffice in headless mode to convert to PDF
    let output = Command::new(&soffice)
        .arg("--headless")
        .arg("--convert-to")
        .arg("pdf")
        .arg("--outdir")
        .arg(output_dir)
        .arg(input_path)
        .output()
        .map_err(|e| format!("Failed to execute LibreOffice: {}", e))?;
    
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("LibreOffice conversion failed: {}", stderr));
    }
    
    // Construct output filename
    let input_file = Path::new(input_path);
    let file_stem = input_file.file_stem()
        .ok_or_else(|| "Invalid input filename".to_string())?
        .to_string_lossy();
    
    let output_path = Path::new(output_dir)
        .join(format!("{}.pdf", file_stem))
        .to_string_lossy()
        .to_string();
    
    Ok(output_path)
}

/// Convert PDF to Office document using LibreOffice
/// Supports: PDF → DOC, DOCX, ODT (Word), XLS, XLSX (Excel), PPT, PPTX (PowerPoint)
pub fn convert_pdf_to_office(input_path: &str, output_dir: &str, target_format: &str) -> Result<String, String> {
    let soffice = get_soffice_path()
        .ok_or_else(|| "LibreOffice not found. Please install LibreOffice to convert PDF documents.".to_string())?;
    
    // Validate target format
    let valid_formats = ["doc", "docx", "odt", "xls", "xlsx", "ods", "ppt", "pptx", "odp"];
    if !valid_formats.contains(&target_format) {
        return Err(format!("Unsupported target format: {}. Supported: {:?}", target_format, valid_formats));
    }
    
    // Run LibreOffice in headless mode to convert from PDF
    let output = Command::new(&soffice)
        .arg("--headless")
        .arg("--convert-to")
        .arg(target_format)
        .arg("--outdir")
        .arg(output_dir)
        .arg(input_path)
        .output()
        .map_err(|e| format!("Failed to execute LibreOffice: {}", e))?;
    
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("LibreOffice conversion failed: {}", stderr));
    }
    
    // Construct output filename
    let input_file = Path::new(input_path);
    let file_stem = input_file.file_stem()
        .ok_or_else(|| "Invalid input filename".to_string())?
        .to_string_lossy();
    
    let output_path = Path::new(output_dir)
        .join(format!("{}.{}", file_stem, target_format))
        .to_string_lossy()
        .to_string();
    
    Ok(output_path)
}

/// Check if a format is an Office document format
pub fn is_office_format(extension: &str) -> bool {
    matches!(
        extension.to_lowercase().as_str(),
        "doc" | "docx" | "odt" | "rtf" | "xls" | "xlsx" | "ods" | "ppt" | "pptx" | "odp"
    )
}

/// Check if conversion requires LibreOffice
pub fn requires_libreoffice(input_ext: &str, output_ext: &str) -> bool {
    let input = input_ext.to_lowercase();
    let output = output_ext.to_lowercase();
    
    // Office to PDF or PDF to Office
    (is_office_format(&input) && output == "pdf") || (input == "pdf" && is_office_format(&output))
}

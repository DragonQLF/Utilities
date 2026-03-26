use crate::models::clipboard::{ClipboardContent, ClipboardItem, ClipboardState};
use arboard::{Clipboard, ImageData};
use chrono::Utc;
use std::sync::Arc;
use std::time::Duration;
use tokio::time;
use uuid::Uuid;

/// Background worker that monitors clipboard changes
pub async fn clipboard_monitor_worker(state: Arc<ClipboardState>) {
    let mut last_sequence = get_clipboard_sequence();

    loop {
        time::sleep(Duration::from_millis(500)).await;

        let current_sequence = get_clipboard_sequence();

        // Check if clipboard has changed
        if current_sequence != last_sequence {
            last_sequence = current_sequence;

            // Try to read clipboard content
            if let Ok(content) = read_clipboard_content().await {
                let item = ClipboardItem {
                    id: Uuid::new_v4().to_string(),
                    content,
                    timestamp: Utc::now().timestamp_millis(),
                    application: get_foreground_application(),
                };

                state.add_item(item);
            }
        }
    }
}

/// Get clipboard sequence number (changes when clipboard is modified)
fn get_clipboard_sequence() -> u32 {
    #[cfg(target_os = "windows")]
    {
        unsafe {
            windows::Win32::System::DataExchange::GetClipboardSequenceNumber()
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        0
    }
}

/// Read current clipboard content
async fn read_clipboard_content() -> Result<ClipboardContent, String> {
    tokio::task::spawn_blocking(|| {
        let mut clipboard = Clipboard::new().map_err(|e| format!("Failed to access clipboard: {}", e))?;

        // Try to get image first (images take priority)
        if let Ok(img) = clipboard.get_image() {
            return Ok(convert_image_to_content(img));
        }

        // Try to get text
        if let Ok(text) = clipboard.get_text() {
            // Check if text contains file paths (Windows file copy)
            if is_file_list(&text) {
                let paths = parse_file_paths(&text);
                return Ok(ClipboardContent::Files { paths });
            }

            return Ok(ClipboardContent::Text { content: text });
        }

        Err("No supported clipboard content".to_string())
    })
    .await
    .map_err(|e| format!("Task error: {}", e))?
}

/// Convert arboard ImageData to base64 encoded content
fn convert_image_to_content(img: ImageData) -> ClipboardContent {
    use image::{DynamicImage, ImageBuffer, RgbaImage};
    use base64::{Engine as _, engine::general_purpose};
    use std::io::Cursor;

    let width = img.width;
    let height = img.height;

    // Convert RGBA bytes to image
    let img_buffer: RgbaImage = ImageBuffer::from_raw(width as u32, height as u32, img.bytes.into_owned())
        .unwrap_or_else(|| ImageBuffer::new(width as u32, height as u32));

    // Encode to PNG
    let mut png_data = Vec::new();
    let dynamic_img = DynamicImage::ImageRgba8(img_buffer);

    if dynamic_img.write_to(&mut Cursor::new(&mut png_data), image::ImageFormat::Png).is_ok() {
        let base64_data = general_purpose::STANDARD.encode(&png_data);
        ClipboardContent::Image {
            base64_data,
            width: width as u32,
            height: height as u32,
        }
    } else {
        // Fallback if encoding fails
        ClipboardContent::Text {
            content: format!("Image {}x{}", width, height),
        }
    }
}

/// Check if text content represents a file list
fn is_file_list(text: &str) -> bool {
    // Windows file paths typically contain backslashes or drive letters
    text.lines().any(|line| {
        line.contains(":\\") || line.contains(":/") || line.starts_with("file://")
    })
}

/// Parse file paths from text
fn parse_file_paths(text: &str) -> Vec<String> {
    text.lines()
        .map(|line| line.trim().to_string())
        .filter(|line| !line.is_empty())
        .collect()
}

/// Get the name of the foreground application (Windows)
fn get_foreground_application() -> Option<String> {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowTextW};

        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.0.is_null() {
                return None;
            }

            let mut title: [u16; 512] = [0; 512];
            let len = GetWindowTextW(hwnd, &mut title);

            if len > 0 {
                String::from_utf16(&title[..len as usize]).ok()
            } else {
                None
            }
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        None
    }
}

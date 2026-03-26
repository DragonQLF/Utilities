use crate::models::clipboard::{ClipboardItem, ClipboardState};
use tauri::State;
use tauri_plugin_notification::NotificationExt;

#[tauri::command]
pub fn get_clipboard_history(
    state: State<ClipboardState>,
    limit: Option<usize>,
) -> Result<Vec<ClipboardItem>, String> {
    let limit = limit.unwrap_or(100);
    Ok(state.get_history(limit))
}

#[tauri::command]
pub fn clear_clipboard_history(state: State<ClipboardState>) -> Result<(), String> {
    state.clear_history();
    Ok(())
}

#[tauri::command]
pub fn copy_to_clipboard(content: String, app: tauri::AppHandle) -> Result<(), String> {
    use arboard::Clipboard;

    let mut clipboard = Clipboard::new()
        .map_err(|e| format!("Failed to access clipboard: {}", e))?;

    clipboard
        .set_text(content)
        .map_err(|e| format!("Failed to set clipboard: {}", e))?;

    // Send notification on successful copy (ignore errors if permissions not granted)
    let _ = app.notification()
        .builder()
        .title("Copied to Clipboard")
        .body("Content has been copied to your clipboard")
        .show();

    Ok(())
}

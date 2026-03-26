use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use std::collections::VecDeque;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ClipboardContent {
    Text { content: String },
    Image { base64_data: String, width: u32, height: u32 },
    Video { base64_data: String, thumbnail: Option<String>, mime_type: String },
    Gif { base64_data: String, width: u32, height: u32 },
    Files { paths: Vec<String> },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClipboardItem {
    pub id: String,
    pub content: ClipboardContent,
    pub timestamp: i64,
    pub application: Option<String>,
}

#[derive(Default, Clone)]
pub struct ClipboardState {
    pub history: Arc<Mutex<VecDeque<ClipboardItem>>>,
    pub max_history: usize,
}

impl ClipboardState {
    pub fn new(max_history: usize) -> Self {
        Self {
            history: Arc::new(Mutex::new(VecDeque::with_capacity(max_history))),
            max_history,
        }
    }

    pub fn add_item(&self, item: ClipboardItem) {
        let mut history = self.history.lock().unwrap();

        // Don't add duplicate of the most recent item
        if let Some(last) = history.front() {
            if matches_content(&last.content, &item.content) {
                return;
            }
        }

        if history.len() >= self.max_history {
            history.pop_back();
        }
        history.push_front(item);
    }

    pub fn get_history(&self, limit: usize) -> Vec<ClipboardItem> {
        let history = self.history.lock().unwrap();
        history.iter().take(limit).cloned().collect()
    }

    pub fn clear_history(&self) {
        let mut history = self.history.lock().unwrap();
        history.clear();
    }
}

fn matches_content(a: &ClipboardContent, b: &ClipboardContent) -> bool {
    match (a, b) {
        (ClipboardContent::Text { content: c1 }, ClipboardContent::Text { content: c2 }) => c1 == c2,
        (ClipboardContent::Image { base64_data: d1, .. }, ClipboardContent::Image { base64_data: d2, .. }) => d1 == d2,
        (ClipboardContent::Video { base64_data: d1, .. }, ClipboardContent::Video { base64_data: d2, .. }) => d1 == d2,
        (ClipboardContent::Gif { base64_data: d1, .. }, ClipboardContent::Gif { base64_data: d2, .. }) => d1 == d2,
        (ClipboardContent::Files { paths: p1 }, ClipboardContent::Files { paths: p2 }) => p1 == p2,
        _ => false,
    }
}

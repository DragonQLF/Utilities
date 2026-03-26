use serde::{Deserialize, Serialize};
use tauri::command;

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchResult {
    pub title: String,
    pub snippet: String,
    pub url: String,
}

/// Search the web by scraping DuckDuckGo HTML (100% free, no API)
#[command]
pub async fn web_search(query: String, max_results: Option<usize>) -> Result<Vec<SearchResult>, String> {
    let max = max_results.unwrap_or(5);

    // Use DuckDuckGo lite HTML version (no JavaScript needed)
    let url = format!("https://lite.duckduckgo.com/lite/?q={}", urlencoding::encode(&query));

    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .build()
        .map_err(|e| format!("Failed to create client: {}", e))?;

    let response = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Failed to search: {}", e))?;

    let html = response
        .text()
        .await
        .map_err(|e| format!("Failed to get response: {}", e))?;

    // Parse HTML results (simple regex-based parsing)
    let mut results = Vec::new();

    // Find all result links and snippets in the HTML
    let link_pattern = regex::Regex::new(r#"<a[^>]*class="result-link"[^>]*href="([^"]+)"[^>]*>([^<]+)</a>"#).unwrap();
    let snippet_pattern = regex::Regex::new(r#"<td class="result-snippet">([^<]+)</td>"#).unwrap();

    let links: Vec<_> = link_pattern.captures_iter(&html).collect();
    let snippets: Vec<_> = snippet_pattern.captures_iter(&html).collect();

    for (i, link_cap) in links.iter().enumerate().take(max) {
        let url = link_cap.get(1).map(|m| m.as_str()).unwrap_or("").to_string();
        let title = link_cap.get(2).map(|m| m.as_str()).unwrap_or("").to_string();
        let snippet = snippets.get(i)
            .and_then(|s| s.get(1))
            .map(|m| m.as_str())
            .unwrap_or("")
            .to_string();

        if !url.is_empty() && !title.is_empty() {
            results.push(SearchResult {
                title: html_escape::decode_html_entities(&title).to_string(),
                snippet: html_escape::decode_html_entities(&snippet).to_string(),
                url: url.to_string(),
            });
        }
    }

    Ok(results)
}

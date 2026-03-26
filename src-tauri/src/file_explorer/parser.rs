use std::fs;
use std::path::Path;

pub fn extract_text_from_file(path: &Path) -> Result<Option<String>, Box<dyn std::error::Error>> {
    let extension = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    match extension.as_str() {
        "txt" | "md" | "log" | "json" | "xml" | "html" | "css" | "js" | "ts" | "rs" | "py" | "java" | "c" | "cpp" | "h" => {
            extract_text_file(path)
        }
        // PDF parsing temporarily disabled - will add with compatible library later
        // "pdf" => extract_pdf(path),
        "docx" => extract_docx(path),
        "csv" => extract_csv(path),
        "xlsx" | "xls" => extract_excel(path),
        _ => Ok(None),
    }
}

fn extract_text_file(path: &Path) -> Result<Option<String>, Box<dyn std::error::Error>> {
    let content = fs::read_to_string(path)?;
    Ok(Some(content))
}

// PDF extraction temporarily disabled due to dependency conflicts
// fn extract_pdf(path: &Path) -> Result<Option<String>, Box<dyn std::error::Error>> {
//     let text = pdf_extract::extract_text(path)?;
//     if text.trim().is_empty() {
//         Ok(None)
//     } else {
//         Ok(Some(text))
//     }
// }

fn extract_docx(path: &Path) -> Result<Option<String>, Box<dyn std::error::Error>> {
    use docx_rs::*;

    let data = fs::read(path)?;
    let docx = read_docx(&data)?;

    let mut text = String::new();

    // Extract paragraphs
    for child in &docx.document.children {
        if let DocumentChild::Paragraph(para) = child {
            for run_child in &para.children {
                if let ParagraphChild::Run(run) = run_child {
                    for run_content in &run.children {
                        if let RunChild::Text(t) = run_content {
                            text.push_str(&t.text);
                        }
                    }
                }
            }
            text.push('\n');
        }
    }

    if text.trim().is_empty() {
        Ok(None)
    } else {
        Ok(Some(text))
    }
}

fn extract_csv(path: &Path) -> Result<Option<String>, Box<dyn std::error::Error>> {
    use csv::Reader;

    let mut reader = Reader::from_path(path)?;
    let mut text = String::new();

    // Add headers
    if let Ok(headers) = reader.headers() {
        text.push_str(&headers.iter().collect::<Vec<_>>().join(" "));
        text.push('\n');
    }

    // Add rows (limit to first 100 rows for indexing)
    for (i, result) in reader.records().enumerate() {
        if i >= 100 {
            break;
        }
        if let Ok(record) = result {
            text.push_str(&record.iter().collect::<Vec<_>>().join(" "));
            text.push('\n');
        }
    }

    if text.trim().is_empty() {
        Ok(None)
    } else {
        Ok(Some(text))
    }
}

fn extract_excel(path: &Path) -> Result<Option<String>, Box<dyn std::error::Error>> {
    use calamine::{Reader, open_workbook_auto};

    let mut workbook = open_workbook_auto(path)?;
    let mut text = String::new();

    // Read all sheets
    for sheet_name in workbook.sheet_names().to_owned() {
        if let Ok(range) = workbook.worksheet_range(&sheet_name) {
            text.push_str(&format!("Sheet: {}\n", sheet_name));

            // Limit to first 100 rows
            for (row_idx, row) in range.rows().enumerate() {
                if row_idx >= 100 {
                    break;
                }
                let row_text: Vec<String> = row
                    .iter()
                    .map(|cell| cell.to_string())
                    .collect();
                text.push_str(&row_text.join(" "));
                text.push('\n');
            }
        }
    }

    if text.trim().is_empty() {
        Ok(None)
    } else {
        Ok(Some(text))
    }
}

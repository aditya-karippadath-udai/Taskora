use csv::ReaderBuilder;
use std::collections::HashMap;

use crate::models::{CsvColumnMapping, ImportFieldTarget, ImportPreviewRow};
use crate::services::import::json_importer::normalize_date_str;

pub fn looks_like_todoist_csv(headers: &[String]) -> bool {
    let lower: Vec<String> = headers.iter().map(|h| h.trim().to_lowercase()).collect();
    let has_type_indent = lower.contains(&"type".to_string()) && lower.contains(&"indent".to_string());
    let has_content = lower.contains(&"content".to_string()) || lower.contains(&"title".to_string());
    has_type_indent && has_content
}

pub fn parse_todoist_csv(
    content: &str,
    source_filename: &str,
) -> Result<(Vec<String>, Vec<CsvColumnMapping>, Vec<ImportPreviewRow>, Vec<String>), String> {
    let mut reader = ReaderBuilder::new()
        .flexible(true)
        .from_reader(content.as_bytes());

    let headers: Vec<String> = reader
        .headers()
        .map_err(|e| format!("Failed reading Todoist CSV headers: {e}"))?
        .iter()
        .map(|s| s.trim().to_string())
        .collect();

    let col_map: HashMap<String, usize> = headers
        .iter()
        .enumerate()
        .map(|(i, h)| (h.trim().to_uppercase(), i))
        .collect();

    let default_project = infer_project_from_filename(source_filename);
    let mut current_section: Option<String> = None;
    let mut indent_stack: Vec<(usize, usize)> = Vec::new(); // (indent, row_index)
    let mut rows = Vec::new();
    let mut warnings = Vec::new();
    let mut recurring_warned = false;

    for record_res in reader.records() {
        let record = match record_res {
            Ok(r) => r,
            Err(err) => {
                warnings.push(format!("Skipped malformed Todoist CSV line: {err}"));
                continue;
            }
        };

        let get_col = |name: &str| -> String {
            col_map
                .get(name)
                .and_then(|&idx| record.get(idx))
                .map(|s| s.trim().to_string())
                .unwrap_or_default()
        };

        let item_type = get_col("TYPE").to_lowercase();
        let raw_content = {
            let c = get_col("CONTENT");
            if c.is_empty() { get_col("TITLE") } else { c }
        };

        if item_type == "section" {
            if !raw_content.is_empty() {
                current_section = Some(raw_content);
            }
            continue;
        }

        if item_type == "note" || item_type == "meta" || (item_type.is_empty() && raw_content.is_empty()) {
            continue;
        }

        if !item_type.is_empty() && item_type != "task" {
            continue;
        }

        let row_idx = rows.len();
        let indent = get_col("INDENT").parse::<usize>().unwrap_or(1).max(1);
        while let Some(&(top_indent, _)) = indent_stack.last() {
            if top_indent >= indent {
                indent_stack.pop();
            } else {
                break;
            }
        }
        let parent_row_index = indent_stack.last().map(|&(_, p_idx)| p_idx);
        indent_stack.push((indent, row_idx));

        // Todoist exports Priority 4 as Urgent (P1), 3 as High (P2), 2 as Medium (P3), 1 as Normal (P4)
        let raw_prio = get_col("PRIORITY");
        let priority = match raw_prio.to_lowercase().as_str() {
            "4" | "p1" => 1,
            "3" | "p2" => 2,
            "2" | "p3" => 3,
            _ => 4,
        };

        let description = {
            let d = get_col("DESCRIPTION");
            if d.is_empty() { None } else { Some(d) }
        };

        let project_col = get_col("PROJECT");
        let project_name = if !project_col.is_empty() {
            Some(project_col)
        } else {
            default_project.clone()
        };

        let section_col = get_col("SECTION");
        let section_name = if !section_col.is_empty() {
            Some(section_col)
        } else {
            current_section.clone()
        };

        // Parse labels from LABELS column plus inline @label tokens in CONTENT if present
        let mut labels: Vec<String> = Vec::new();
        let labels_col = get_col("LABELS");
        if !labels_col.is_empty() {
            for part in labels_col.split([',', ';']) {
                let cleaned = part.trim().trim_start_matches('@');
                if !cleaned.is_empty() && !labels.iter().any(|l| l.eq_ignore_ascii_case(cleaned)) {
                    labels.push(cleaned.to_string());
                }
            }
        }

        let (cleaned_title, inline_labels) = extract_inline_todoist_labels(&raw_content);
        for lbl in inline_labels {
            if !labels.iter().any(|l| l.eq_ignore_ascii_case(&lbl)) {
                labels.push(lbl);
            }
        }

        let mut row_warnings = Vec::new();
        let date_raw = get_col("DATE");
        let mut due_date = None;
        let mut due_time = None;
        if !date_raw.is_empty() {
            let lower_date = date_raw.to_lowercase();
            if lower_date.contains("every ") || lower_date.contains("ev ") {
                if !recurring_warned {
                    warnings.push(
                        "Todoist recurring expressions were flagged for review instead of silently inventing schedules."
                            .to_string(),
                    );
                    recurring_warned = true;
                }
                row_warnings.push(format!(
                    "Recurring expression '{date_raw}' could not be imported automatically as a Taskora rule."
                ));
            } else if let Some((d, t)) = normalize_date_str(&date_raw) {
                due_date = d;
                due_time = t;
            } else {
                row_warnings.push(format!("Could not parse Todoist date '{date_raw}'."));
            }
        }

        let checked_raw = {
            let c = get_col("CHECKED");
            if c.is_empty() { get_col("COMPLETED") } else { c }
        };
        let status = if matches!(checked_raw.to_lowercase().as_str(), "1" | "true" | "yes" | "completed") {
            "completed".to_string()
        } else {
            "todo".to_string()
        };

        let is_valid = !cleaned_title.trim().is_empty();
        rows.push(ImportPreviewRow {
            row_index: row_idx,
            external_id: {
                let id = get_col("ID");
                if id.is_empty() { None } else { Some(id) }
            },
            title: cleaned_title,
            description,
            priority,
            status,
            due_date,
            due_time,
            deadline: None,
            project_name,
            section_name,
            labels,
            parent_row_index,
            estimated_duration: None,
            is_favorite: false,
            completed_at: None,
            is_valid,
            validation_error: if is_valid { None } else { Some("Empty Todoist task content.".to_string()) },
            warnings: row_warnings,
            duplicate_of_task_id: None,
            duplicate_of_title: None,
            duplicate_reason: None,
        });
    }

    let suggested_mapping = headers
        .iter()
        .map(|h| {
            let target = match h.trim().to_uppercase().as_str() {
                "CONTENT" | "TITLE" => ImportFieldTarget::Title,
                "DESCRIPTION" => ImportFieldTarget::Description,
                "PRIORITY" => ImportFieldTarget::Priority,
                "DATE" => ImportFieldTarget::DueDate,
                "PROJECT" => ImportFieldTarget::Project,
                "SECTION" => ImportFieldTarget::Section,
                "LABELS" => ImportFieldTarget::Labels,
                "CHECKED" | "COMPLETED" => ImportFieldTarget::Status,
                _ => ImportFieldTarget::Ignore,
            };
            CsvColumnMapping {
                source_column: h.clone(),
                target_field: target,
            }
        })
        .collect();

    Ok((headers, suggested_mapping, rows, warnings))
}

fn infer_project_from_filename(filename: &str) -> Option<String> {
    let stem = filename
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(filename)
        .trim_end_matches(".csv")
        .trim();
    if stem.is_empty()
        || stem.eq_ignore_ascii_case("todoist")
        || stem.eq_ignore_ascii_case("tasks")
        || stem.eq_ignore_ascii_case("inbox")
    {
        None
    } else {
        Some(stem.replace(['_', '-'], " "))
    }
}

fn extract_inline_todoist_labels(raw: &str) -> (String, Vec<String>) {
    let mut labels = Vec::new();
    let mut title_tokens = Vec::new();
    for token in raw.split_whitespace() {
        if token.starts_with('@') && token.len() > 1 {
            let clean = token.trim_start_matches('@').trim_end_matches([',', ';']);
            if !clean.is_empty() {
                labels.push(clean.to_string());
                continue;
            }
        }
        title_tokens.push(token);
    }
    let title = title_tokens.join(" ");
    (if title.is_empty() { raw.to_string() } else { title }, labels)
}

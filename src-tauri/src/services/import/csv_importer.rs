use csv::ReaderBuilder;
use std::collections::HashMap;

use crate::models::{CsvColumnMapping, ImportFieldTarget, ImportPreviewRow};
use crate::services::import::json_importer::{normalize_date_str, parse_priority_str};

pub fn suggest_csv_mapping(headers: &[String]) -> Vec<CsvColumnMapping> {
    headers
        .iter()
        .map(|h| {
            let norm = h.trim().to_lowercase().replace(['_', '-'], " ");
            let target = if matches!(
                norm.as_str(),
                "title" | "task" | "task name" | "name" | "content" | "summary" | "subject"
            ) {
                ImportFieldTarget::Title
            } else if matches!(norm.as_str(), "description" | "notes" | "note" | "details" | "body")
            {
                ImportFieldTarget::Description
            } else if matches!(norm.as_str(), "priority" | "prio" | "importance") {
                ImportFieldTarget::Priority
            } else if matches!(
                norm.as_str(),
                "due date" | "duedate" | "due" | "date" | "start date"
            ) {
                ImportFieldTarget::DueDate
            } else if matches!(norm.as_str(), "due time" | "duetime" | "time") {
                ImportFieldTarget::DueTime
            } else if matches!(norm.as_str(), "deadline" | "target date") {
                ImportFieldTarget::Deadline
            } else if matches!(norm.as_str(), "project" | "project name" | "projectname" | "list") {
                ImportFieldTarget::Project
            } else if matches!(norm.as_str(), "section" | "section name" | "sectionname" | "group")
            {
                ImportFieldTarget::Section
            } else if matches!(norm.as_str(), "labels" | "label" | "tags" | "tag" | "categories") {
                ImportFieldTarget::Labels
            } else if matches!(norm.as_str(), "status" | "completed" | "checked" | "done" | "state")
            {
                ImportFieldTarget::Status
            } else if matches!(norm.as_str(), "completed at" | "completedat" | "completion date") {
                ImportFieldTarget::CompletedAt
            } else if matches!(norm.as_str(), "parent" | "parent task" | "parenttaskid" | "parent id")
            {
                ImportFieldTarget::ParentTask
            } else if matches!(
                norm.as_str(),
                "estimated duration" | "estimatedduration" | "duration" | "estimate"
            ) {
                ImportFieldTarget::EstimatedDuration
            } else if matches!(norm.as_str(), "favorite" | "is favorite" | "isfavorite" | "starred")
            {
                ImportFieldTarget::IsFavorite
            } else if matches!(norm.as_str(), "id" | "external id" | "externalid" | "uid") {
                ImportFieldTarget::ExternalId
            } else {
                ImportFieldTarget::Ignore
            };

            CsvColumnMapping {
                source_column: h.clone(),
                target_field: target,
            }
        })
        .collect()
}

pub fn parse_generic_csv(
    content: &str,
    mapping_override: Option<&[CsvColumnMapping]>,
) -> Result<(Vec<String>, Vec<CsvColumnMapping>, Vec<ImportPreviewRow>, Vec<String>), String> {
    let mut reader = ReaderBuilder::new()
        .flexible(true)
        .from_reader(content.as_bytes());

    let headers: Vec<String> = reader
        .headers()
        .map_err(|e| format!("Failed reading CSV headers: {e}"))?
        .iter()
        .map(|s| s.trim().to_string())
        .collect();

    if headers.is_empty() {
        return Err("CSV file does not contain a header row.".to_string());
    }

    let mapping = match mapping_override {
        Some(custom) if !custom.is_empty() => custom.to_vec(),
        _ => suggest_csv_mapping(&headers),
    };

    let col_targets: HashMap<usize, ImportFieldTarget> = headers
        .iter()
        .enumerate()
        .filter_map(|(idx, header)| {
            mapping
                .iter()
                .find(|m| m.source_column.eq_ignore_ascii_case(header))
                .map(|m| (idx, m.target_field))
        })
        .collect();

    let mut rows = Vec::new();
    let mut warnings = Vec::new();
    let mut parent_refs: Vec<(usize, String)> = Vec::new();
    let mut external_id_map: HashMap<String, usize> = HashMap::new();
    let mut title_map: HashMap<String, usize> = HashMap::new();

    for (idx, record_res) in reader.records().enumerate() {
        let record = match record_res {
            Ok(r) => r,
            Err(err) => {
                rows.push(ImportPreviewRow {
                    row_index: idx,
                    external_id: None,
                    title: String::new(),
                    description: None,
                    priority: 4,
                    status: "todo".to_string(),
                    due_date: None,
                    due_time: None,
                    deadline: None,
                    project_name: None,
                    section_name: None,
                    labels: Vec::new(),
                    parent_row_index: None,
                    estimated_duration: None,
                    is_favorite: false,
                    completed_at: None,
                    is_valid: false,
                    validation_error: Some(format!("Malformed CSV row #{}: {err}", idx + 1)),
                    warnings: Vec::new(),
                    duplicate_of_task_id: None,
                    duplicate_of_title: None,
                    duplicate_reason: None,
                });
                continue;
            }
        };

        let mut external_id = None;
        let mut title = String::new();
        let mut description = None;
        let mut priority = 4;
        let mut due_date = None;
        let mut due_time = None;
        let mut deadline = None;
        let mut project_name = None;
        let mut section_name = None;
        let mut labels: Vec<String> = Vec::new();
        let mut status = "todo".to_string();
        let mut completed_at = None;
        let mut estimated_duration = None;
        let mut is_favorite = false;
        let mut row_warnings = Vec::new();

        for (col_idx, value_raw) in record.iter().enumerate() {
            let value = value_raw.trim();
            if value.is_empty() {
                continue;
            }
            let Some(target) = col_targets.get(&col_idx) else {
                continue;
            };
            match target {
                ImportFieldTarget::Title => title = value.to_string(),
                ImportFieldTarget::Description => description = Some(value.to_string()),
                ImportFieldTarget::Priority => priority = parse_priority_str(value),
                ImportFieldTarget::DueDate => match normalize_date_str(value) {
                    Some((d, t)) => {
                        due_date = d;
                        if due_time.is_none() {
                            due_time = t;
                        }
                    }
                    None => row_warnings.push(format!("Unparseable due date '{value}' skipped.")),
                },
                ImportFieldTarget::DueTime => due_time = Some(value.to_string()),
                ImportFieldTarget::Deadline => {
                    deadline = normalize_date_str(value).and_then(|(d, _)| d);
                }
                ImportFieldTarget::Project => project_name = Some(value.to_string()),
                ImportFieldTarget::Section => section_name = Some(value.to_string()),
                ImportFieldTarget::Labels => {
                    labels = value
                        .split([',', ';'])
                        .map(|s| s.trim().trim_start_matches('@').to_string())
                        .filter(|s| !s.is_empty())
                        .collect();
                }
                ImportFieldTarget::Status => {
                    let lower = value.to_lowercase();
                    if matches!(lower.as_str(), "completed" | "done" | "true" | "1" | "yes") {
                        status = "completed".to_string();
                    }
                }
                ImportFieldTarget::CompletedAt => completed_at = Some(value.to_string()),
                ImportFieldTarget::ParentTask => parent_refs.push((idx, value.to_string())),
                ImportFieldTarget::EstimatedDuration => {
                    estimated_duration = parse_duration_minutes(value);
                }
                ImportFieldTarget::IsFavorite => {
                    let lower = value.to_lowercase();
                    is_favorite = matches!(lower.as_str(), "true" | "1" | "yes" | "y");
                }
                ImportFieldTarget::ExternalId => external_id = Some(value.to_string()),
                ImportFieldTarget::Ignore => {}
            }
        }

        if let Some(ref ext) = external_id {
            external_id_map.insert(ext.clone(), idx);
        }
        if !title.is_empty() {
            title_map.entry(title.to_lowercase()).or_insert(idx);
        }

        let validation_error = if title.is_empty() {
            Some("Missing mapped Title value.".to_string())
        } else {
            None
        };

        rows.push(ImportPreviewRow {
            row_index: idx,
            external_id,
            title,
            description,
            priority,
            status,
            due_date,
            due_time,
            deadline,
            project_name,
            section_name,
            labels,
            parent_row_index: None,
            estimated_duration,
            is_favorite,
            completed_at,
            is_valid: validation_error.is_none(),
            validation_error,
            warnings: row_warnings,
            duplicate_of_task_id: None,
            duplicate_of_title: None,
            duplicate_reason: None,
        });
    }

    for (child_idx, ref_val) in parent_refs {
        let resolved = external_id_map
            .get(&ref_val)
            .copied()
            .or_else(|| title_map.get(&ref_val.to_lowercase()).copied());
        if let Some(parent_idx) = resolved {
            if parent_idx != child_idx {
                if let Some(row) = rows.get_mut(child_idx) {
                    row.parent_row_index = Some(parent_idx);
                }
            }
        }
    }

    if rows.is_empty() {
        warnings.push("CSV file contains headers only and zero task rows.".to_string());
    }

    Ok((headers, mapping, rows, warnings))
}

fn parse_duration_minutes(raw: &str) -> Option<i32> {
    let lower = raw.trim().to_lowercase();
    if let Ok(n) = lower.parse::<i32>() {
        return (n > 0).then_some(n);
    }
    if let Some(mins) = lower.strip_suffix('m') {
        if let Ok(n) = mins.trim().parse::<i32>() {
            return (n > 0).then_some(n);
        }
    }
    if let Some(hrs) = lower.strip_suffix('h') {
        if let Ok(n) = hrs.trim().parse::<f32>() {
            let mins = (n * 60.0).round() as i32;
            return (mins > 0).then_some(mins);
        }
    }
    None
}

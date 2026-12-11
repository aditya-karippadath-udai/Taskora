use chrono::NaiveDate;
use serde_json::Value;

use crate::models::{ImportFormat, ImportPreviewRow};

pub fn normalize_priority(val: &Value) -> i32 {
    if let Some(n) = val.as_i64() {
        return (n as i32).clamp(1, 4);
    }
    if let Some(s) = val.as_str() {
        return parse_priority_str(s);
    }
    4
}

pub fn parse_priority_str(raw: &str) -> i32 {
    let lower = raw.trim().to_lowercase();
    match lower.as_str() {
        "1" | "p1" | "urgent" | "critical" => 1,
        "2" | "p2" | "high" => 2,
        "3" | "p3" | "medium" | "normal" => 3,
        _ => 4,
    }
}

pub fn normalize_date_str(raw: &str) -> Option<(Option<String>, Option<String>)> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Some((None, None));
    }

    // YYYY-MM-DD
    if trimmed.len() >= 10 {
        let head = &trimmed[..10];
        if NaiveDate::parse_from_str(head, "%Y-%m-%d").is_ok() {
            let mut time_part = None;
            if trimmed.len() >= 16 && (trimmed.as_bytes()[10] == b'T' || trimmed.as_bytes()[10] == b' ') {
                let candidate = &trimmed[11..16];
                if candidate.len() == 5 && candidate.as_bytes()[2] == b':' {
                    time_part = Some(candidate.to_string());
                }
            }
            return Some((Some(head.to_string()), time_part));
        }
    }

    // YYYY/MM/DD or MM/DD/YYYY
    for fmt in ["%Y/%m/%d", "%m/%d/%Y", "%d-%m-%Y", "%b %d %Y", "%b %d, %Y"] {
        if let Ok(d) = NaiveDate::parse_from_str(trimmed, fmt) {
            return Some((Some(d.format("%Y-%m-%d").to_string()), None));
        }
    }

    None
}

pub fn parse_taskora_json(content: &str) -> Result<(Vec<ImportPreviewRow>, Vec<String>), String> {
    let root: Value =
        serde_json::from_str(content).map_err(|e| format!("Invalid JSON file: {e}"))?;
    let mut warnings = Vec::new();
    let mut project_names_by_id = std::collections::HashMap::new();
    let mut section_names_by_id = std::collections::HashMap::new();
    let mut label_names_by_id = std::collections::HashMap::new();
    let mut task_label_map: std::collections::HashMap<String, Vec<String>> =
        std::collections::HashMap::new();

    if let Some(arr) = root.get("projects").and_then(|v| v.as_array()) {
        for item in arr {
            let proj_obj = item.get("project").unwrap_or(item);
            if let (Some(id), Some(name)) = (
                proj_obj.get("id").and_then(|v| v.as_str()),
                proj_obj.get("name").and_then(|v| v.as_str()),
            ) {
                project_names_by_id.insert(id.to_string(), name.to_string());
            }
            if let Some(secs) = item.get("sections").and_then(|v| v.as_array()) {
                for sec in secs {
                    if let (Some(sid), Some(sname)) = (
                        sec.get("id").and_then(|v| v.as_str()),
                        sec.get("name").and_then(|v| v.as_str()),
                    ) {
                        section_names_by_id.insert(sid.to_string(), sname.to_string());
                    }
                }
            }
        }
    }

    if let Some(arr) = root.get("sections").and_then(|v| v.as_array()) {
        for sec in arr {
            if let (Some(id), Some(name)) = (
                sec.get("id").and_then(|v| v.as_str()),
                sec.get("name").and_then(|v| v.as_str()),
            ) {
                section_names_by_id.insert(id.to_string(), name.to_string());
            }
        }
    }

    if let Some(arr) = root.get("labels").and_then(|v| v.as_array()) {
        for lbl in arr {
            if let (Some(id), Some(name)) = (
                lbl.get("id").and_then(|v| v.as_str()),
                lbl.get("name").and_then(|v| v.as_str()),
            ) {
                label_names_by_id.insert(id.to_string(), name.to_string());
            }
        }
    }

    if let Some(arr) = root.get("taskLabels").and_then(|v| v.as_array()) {
        for link in arr {
            if let (Some(tid), Some(lid)) = (
                link.get("taskId").and_then(|v| v.as_str()),
                link.get("labelId").and_then(|v| v.as_str()),
            ) {
                if let Some(lname) = label_names_by_id.get(lid) {
                    task_label_map
                        .entry(tid.to_string())
                        .or_default()
                        .push(lname.clone());
                }
            }
        }
    }

    let mut raw_tasks: Vec<Value> = Vec::new();
    if let Some(arr) = root.as_array() {
        raw_tasks = arr.clone();
    } else if let Some(arr) = root.get("tasks").and_then(|v| v.as_array()) {
        raw_tasks = arr.clone();
    } else if let Some(arr) = root.get("projects").and_then(|v| v.as_array()) {
        for bundle in arr {
            if let Some(tasks) = bundle.get("tasks").and_then(|v| v.as_array()) {
                raw_tasks.extend(tasks.clone());
            }
        }
    } else {
        return Err(
            "Unrecognized JSON structure. Expected a Taskora export or an array of task objects."
                .to_string(),
        );
    }

    if raw_tasks.is_empty() {
        warnings.push("No tasks found in JSON file.".to_string());
    }

    // First pass: map external IDs to row indices for parent resolution
    let mut id_to_row: std::collections::HashMap<String, usize> = std::collections::HashMap::new();
    for (idx, item) in raw_tasks.iter().enumerate() {
        if let Some(id) = item.get("id").and_then(|v| v.as_str()) {
            id_to_row.insert(id.to_string(), idx);
        }
    }

    let mut rows = Vec::with_capacity(raw_tasks.len());
    for (idx, item) in raw_tasks.iter().enumerate() {
        let external_id = item
            .get("id")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let title = item
            .get("title")
            .or_else(|| item.get("content"))
            .or_else(|| item.get("name"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();

        let mut row_warnings = Vec::new();
        let mut validation_error = None;
        if title.is_empty() {
            validation_error = Some("Task title is missing.".to_string());
        }

        let description = item
            .get("description")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let priority = item
            .get("priority")
            .map(normalize_priority)
            .unwrap_or(4);

        let status_raw = item
            .get("status")
            .and_then(|v| v.as_str())
            .unwrap_or("todo")
            .to_lowercase();
        let status = if status_raw == "completed" || status_raw == "done" {
            "completed".to_string()
        } else {
            "todo".to_string()
        };

        let due_date_raw = item.get("dueDate").and_then(|v| v.as_str());
        let (due_date, inferred_time) = match due_date_raw {
            Some(raw) => match normalize_date_str(raw) {
                Some(pair) => pair,
                None => {
                    row_warnings.push(format!("Unparseable dueDate '{raw}' ignored."));
                    (None, None)
                }
            },
            None => (None, None),
        };
        let due_time = item
            .get("dueTime")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .or(inferred_time);

        let deadline = item
            .get("deadline")
            .and_then(|v| v.as_str())
            .and_then(|raw| normalize_date_str(raw).and_then(|(d, _)| d));

        let project_name = item
            .get("projectName")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .or_else(|| {
                item.get("projectId")
                    .and_then(|v| v.as_str())
                    .and_then(|pid| project_names_by_id.get(pid).cloned())
            });

        let section_name = item
            .get("sectionName")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .or_else(|| {
                item.get("sectionId")
                    .and_then(|v| v.as_str())
                    .and_then(|sid| section_names_by_id.get(sid).cloned())
            });

        let mut labels: Vec<String> = Vec::new();
        if let Some(arr) = item.get("labels").and_then(|v| v.as_array()) {
            for l in arr {
                if let Some(s) = l.as_str() {
                    let t = s.trim();
                    if !t.is_empty() {
                        labels.push(t.to_string());
                    }
                } else if let Some(s) = l.get("name").and_then(|v| v.as_str()) {
                    let t = s.trim();
                    if !t.is_empty() {
                        labels.push(t.to_string());
                    }
                }
            }
        } else if let Some(ref ext_id) = external_id {
            if let Some(mapped) = task_label_map.get(ext_id) {
                labels = mapped.clone();
            }
        }

        let parent_row_index = item
            .get("parentTaskId")
            .and_then(|v| v.as_str())
            .and_then(|pid| id_to_row.get(pid).copied());

        let estimated_duration = item
            .get("estimatedDuration")
            .and_then(|v| v.as_i64())
            .map(|n| n as i32)
            .filter(|n| *n > 0);

        let is_favorite = item
            .get("isFavorite")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let completed_at = item
            .get("completedAt")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        let is_valid = validation_error.is_none();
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
            parent_row_index,
            estimated_duration,
            is_favorite,
            completed_at,
            is_valid,
            validation_error,
            warnings: row_warnings,
            duplicate_of_task_id: None,
            duplicate_of_title: None,
            duplicate_reason: None,
        });
    }

    let _ = ImportFormat::TaskoraJson;
    Ok((rows, warnings))
}

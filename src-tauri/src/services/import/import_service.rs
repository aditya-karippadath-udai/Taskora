use chrono::Utc;
use rusqlite::{params, Connection};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;

use crate::database::DatabaseState;
use crate::models::{
    CsvColumnMapping, DuplicateAction, DuplicateStrategy, ExecuteImportInput, ImportFormat,
    ImportHistoryItem, ImportPreviewResponse, ImportPreviewRow, ImportResult, ParseImportFileInput,
};
use crate::services::import::csv_importer::parse_generic_csv;
use crate::services::import::ical_importer::parse_ical;
use crate::services::import::json_importer::parse_taskora_json;
use crate::services::import::todoist_importer::{looks_like_todoist_csv, parse_todoist_csv};

pub fn load_import_text(
    file_path: Option<&str>,
    content: Option<&str>,
) -> Result<String, String> {
    if let Some(raw) = content {
        return Ok(raw.to_string());
    }
    if let Some(path_str) = file_path.map(str::trim).filter(|s| !s.is_empty()) {
        return fs::read_to_string(Path::new(path_str))
            .map_err(|e| format!("Failed reading import file '{}': {e}", path_str));
    }
    Err("No import file path or text content provided.".to_string())
}

pub fn detect_import_format(file_name: &str, content: &str) -> ImportFormat {
    let lower_name = file_name.trim().to_lowercase();
    let trimmed = content.trim_start();

    if lower_name.ends_with(".ics") || trimmed.starts_with("BEGIN:VCALENDAR") {
        return ImportFormat::Ical;
    }
    if lower_name.ends_with(".json") || trimmed.starts_with('{') || trimmed.starts_with('[') {
        return ImportFormat::TaskoraJson;
    }
    if let Some(first_line) = trimmed.lines().next() {
        let headers: Vec<String> = first_line
            .split(',')
            .map(|s| s.trim().trim_matches('"').to_string())
            .collect();
        if looks_like_todoist_csv(&headers) {
            return ImportFormat::TodoistCsv;
        }
    }
    ImportFormat::Csv
}

pub fn preview_import(
    db: &DatabaseState,
    input: ParseImportFileInput,
) -> Result<ImportPreviewResponse, String> {
    let raw_content = load_import_text(input.file_path.as_deref(), input.content.as_deref())?;
    let detected_format = input
        .format_override
        .unwrap_or_else(|| detect_import_format(&input.file_name, &raw_content));

    let (headers, suggested_mapping, mut rows, warnings) = match detected_format {
        ImportFormat::TaskoraJson => {
            let (r, w) = parse_taskora_json(&raw_content)?;
            (Vec::new(), Vec::new(), r, w)
        }
        ImportFormat::TodoistCsv => parse_todoist_csv(&raw_content, &input.file_name)?,
        ImportFormat::Csv => parse_generic_csv(&raw_content, input.column_mapping.as_deref())?,
        ImportFormat::Ical => {
            let (r, w) = parse_ical(&raw_content)?;
            (Vec::new(), Vec::new(), r, w)
        }
    };

    let (projects_to_create, labels_to_create) = db
        .with_connection::<_, _, crate::database::DatabaseError>(|conn| {
            annotate_duplicates_and_entities(conn, &mut rows)
                .map_err(crate::database::DatabaseError::IntegrityFailed)
        })
        .map_err(|e| e.to_string())?;

    let total_rows = rows.len();
    let valid_rows = rows.iter().filter(|r| r.is_valid).count();
    let invalid_rows = total_rows.saturating_sub(valid_rows);
    let duplicate_rows = rows
        .iter()
        .filter(|r| r.duplicate_of_task_id.is_some())
        .count();

    Ok(ImportPreviewResponse {
        detected_format,
        source_filename: input.file_name,
        headers,
        suggested_mapping,
        total_rows,
        valid_rows,
        invalid_rows,
        duplicate_rows,
        projects_to_create,
        labels_to_create,
        rows,
        warnings,
    })
}

fn annotate_duplicates_and_entities(
    conn: &Connection,
    rows: &mut [ImportPreviewRow],
) -> Result<(Vec<String>, Vec<String>), String> {
    // Load existing projects (case-insensitive)
    let mut existing_projects: HashSet<String> = HashSet::new();
    let mut project_id_to_name: HashMap<String, String> = HashMap::new();
    {
        let mut stmt = conn
            .prepare("SELECT id, name FROM projects WHERE deleted_at IS NULL")
            .map_err(|e| e.to_string())?;
        let mapped = stmt
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        for pair in mapped.flatten() {
            existing_projects.insert(pair.1.to_lowercase());
            project_id_to_name.insert(pair.0, pair.1.to_lowercase());
        }
    }

    // Load existing labels (case-insensitive)
    let mut existing_labels: HashSet<String> = HashSet::new();
    {
        let mut stmt = conn
            .prepare("SELECT name FROM labels")
            .map_err(|e| e.to_string())?;
        let mapped = stmt
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|e| e.to_string())?;
        for name in mapped.flatten() {
            existing_labels.insert(name.to_lowercase());
        }
    }

    // Load existing tasks for duplicate matching
    let mut by_id: HashMap<String, (String, String)> = HashMap::new();
    let mut by_signature: HashMap<(String, String, String), (String, String)> = HashMap::new();
    {
        let mut stmt = conn
            .prepare("SELECT id, title, project_id, due_date FROM tasks WHERE deleted_at IS NULL")
            .map_err(|e| e.to_string())?;
        let mapped = stmt
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, Option<String>>(2)?,
                    row.get::<_, Option<String>>(3)?,
                ))
            })
            .map_err(|e| e.to_string())?;
        for (id, title, pid, due) in mapped.flatten() {
            by_id.insert(id.clone(), (id.clone(), title.clone()));
            let proj_key = pid
                .as_deref()
                .and_then(|p| project_id_to_name.get(p).cloned())
                .unwrap_or_default();
            let sig = (
                title.trim().to_lowercase(),
                proj_key,
                due.unwrap_or_default(),
            );
            by_signature.entry(sig).or_insert((id, title));
        }
    }

    let mut missing_projects_set: HashSet<String> = HashSet::new();
    let mut projects_to_create = Vec::new();
    let mut missing_labels_set: HashSet<String> = HashSet::new();
    let mut labels_to_create = Vec::new();

    for row in rows.iter_mut() {
        if let Some(ref pname) = row.project_name {
            let key = pname.trim().to_lowercase();
            if !key.is_empty() && !existing_projects.contains(&key) && missing_projects_set.insert(key) {
                projects_to_create.push(pname.trim().to_string());
            }
        }
        for lbl in &row.labels {
            let key = lbl.trim().to_lowercase();
            if !key.is_empty() && !existing_labels.contains(&key) && missing_labels_set.insert(key) {
                labels_to_create.push(lbl.trim().to_string());
            }
        }

        if let Some(ref ext_id) = row.external_id {
            if let Some((dup_id, dup_title)) = by_id.get(ext_id) {
                row.duplicate_of_task_id = Some(dup_id.clone());
                row.duplicate_of_title = Some(dup_title.clone());
                row.duplicate_reason = Some("Matched existing task ID".to_string());
                continue;
            }
        }

        let sig = (
            row.title.trim().to_lowercase(),
            row.project_name
                .as_deref()
                .map(|s| s.trim().to_lowercase())
                .unwrap_or_default(),
            row.due_date.clone().unwrap_or_default(),
        );
        if !sig.0.is_empty() {
            if let Some((dup_id, dup_title)) = by_signature.get(&sig) {
                row.duplicate_of_task_id = Some(dup_id.clone());
                row.duplicate_of_title = Some(dup_title.clone());
                row.duplicate_reason =
                    Some("Matched title, project, and due date".to_string());
            }
        }
    }

    Ok((projects_to_create, labels_to_create))
}

pub fn execute_import(
    db: &DatabaseState,
    input: ExecuteImportInput,
) -> Result<ImportResult, String> {
    let preview = preview_import(
        db,
        ParseImportFileInput {
            file_path: input.file_path.clone(),
            content: input.content.clone(),
            file_name: input.file_name.clone(),
            format_override: input.format_override,
            column_mapping: input.column_mapping.clone(),
        },
    )?;

    let skip_invalid = input.skip_invalid_rows.unwrap_or(true);
    if !skip_invalid && preview.invalid_rows > 0 {
        return Err(format!(
            "Import aborted because {} row(s) failed validation.",
            preview.invalid_rows
        ));
    }

    let override_map: HashMap<usize, DuplicateAction> = input
        .per_row_overrides
        .unwrap_or_default()
        .into_iter()
        .map(|o| (o.row_index, o.action))
        .collect();

    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        execute_import_tx(
            conn,
            &preview,
            input.duplicate_strategy,
            &override_map,
            input.default_project_id.as_deref(),
        )
        .map_err(crate::database::DatabaseError::IntegrityFailed)
    })
    .map_err(|e| e.to_string())
}

fn execute_import_tx(
    conn: &mut Connection,
    preview: &ImportPreviewResponse,
    strategy: DuplicateStrategy,
    overrides: &HashMap<usize, DuplicateAction>,
    default_project_id: Option<&str>,
) -> Result<ImportResult, String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let now = Utc::now().to_rfc3339();

    let mut project_by_name: HashMap<String, String> = HashMap::new();
    let mut next_project_pos: i32 = 0;
    {
        let mut stmt = tx
            .prepare("SELECT id, name, position FROM projects WHERE deleted_at IS NULL")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, i32>(2)?,
                ))
            })
            .map_err(|e| e.to_string())?;
        for (id, name, pos) in rows.flatten() {
            project_by_name.insert(name.to_lowercase(), id);
            next_project_pos = next_project_pos.max(pos + 1);
        }
    }

    let mut section_by_key: HashMap<(String, String), String> = HashMap::new();
    {
        let mut stmt = tx
            .prepare("SELECT id, project_id, name FROM sections")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                ))
            })
            .map_err(|e| e.to_string())?;
        for (id, pid, name) in rows.flatten() {
            section_by_key.insert((pid, name.to_lowercase()), id);
        }
    }

    let mut label_by_name: HashMap<String, String> = HashMap::new();
    {
        let mut stmt = tx
            .prepare("SELECT id, name FROM labels")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        for (id, name) in rows.flatten() {
            label_by_name.insert(name.to_lowercase(), id);
        }
    }

    let mut created_projects = Vec::new();
    let mut created_sections = Vec::new();
    let mut created_labels = Vec::new();
    let mut imported_count = 0usize;
    let mut updated_count = 0usize;
    let mut skipped_count = 0usize;
    let mut failed_count = 0usize;
    let mut errors = Vec::new();
    let mut row_to_task_id: HashMap<usize, String> = HashMap::new();

    for row in &preview.rows {
        if !row.is_valid {
            failed_count += 1;
            if let Some(ref err) = row.validation_error {
                errors.push(format!("Row {}: {err}", row.row_index + 1));
            }
            continue;
        }

        // Resolve or create project
        let resolved_project_id: Option<String> = if let Some(ref pname) = row.project_name {
            let key = pname.trim().to_lowercase();
            if let Some(pid) = project_by_name.get(&key) {
                Some(pid.clone())
            } else {
                let new_pid = uuid::Uuid::new_v4().to_string();
                tx.execute(
                    "INSERT INTO projects (id, name, icon, color, view_type, position, created_at, updated_at)
                     VALUES (?1, ?2, 'folder', '#3B82F6', 'list', ?3, ?4, ?4)",
                    params![new_pid, pname.trim(), next_project_pos, now],
                )
                .map_err(|e| e.to_string())?;
                next_project_pos += 1;
                project_by_name.insert(key, new_pid.clone());
                created_projects.push(pname.trim().to_string());
                Some(new_pid)
            }
        } else {
            default_project_id.map(|s| s.to_string())
        };

        // Resolve or create section
        let resolved_section_id: Option<String> = if let (Some(ref pid), Some(ref sname)) =
            (&resolved_project_id, &row.section_name)
        {
            let key = (pid.clone(), sname.trim().to_lowercase());
            if let Some(sid) = section_by_key.get(&key) {
                Some(sid.clone())
            } else {
                let new_sid = uuid::Uuid::new_v4().to_string();
                let pos = section_by_key.keys().filter(|(p, _)| p == pid).count() as i32;
                tx.execute(
                    "INSERT INTO sections (id, project_id, name, position, is_collapsed, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, 0, ?5, ?5)",
                    params![new_sid, pid, sname.trim(), pos, now],
                )
                .map_err(|e| e.to_string())?;
                section_by_key.insert(key, new_sid.clone());
                created_sections.push(sname.trim().to_string());
                Some(new_sid)
            }
        } else {
            None
        };

        // Resolve or create labels
        let mut label_ids: Vec<String> = Vec::new();
        for lbl in &row.labels {
            let clean = lbl.trim();
            if clean.is_empty() {
                continue;
            }
            let key = clean.to_lowercase();
            let lid = if let Some(existing) = label_by_name.get(&key) {
                existing.clone()
            } else {
                let new_lid = uuid::Uuid::new_v4().to_string();
                tx.execute(
                    "INSERT INTO labels (id, name, color, created_at, updated_at)
                     VALUES (?1, ?2, '#3B82F6', ?3, ?3)",
                    params![new_lid, clean, now],
                )
                .map_err(|e| e.to_string())?;
                label_by_name.insert(key, new_lid.clone());
                created_labels.push(clean.to_string());
                new_lid
            };
            label_ids.push(lid);
        }

        // Duplicate resolution
        let duplicate_action = if row.duplicate_of_task_id.is_some() {
            if let Some(&ov) = overrides.get(&row.row_index) {
                ov
            } else {
                match strategy {
                    DuplicateStrategy::Skip | DuplicateStrategy::AskEach => DuplicateAction::Skip,
                    DuplicateStrategy::ImportAsNew => DuplicateAction::ImportAsNew,
                    DuplicateStrategy::UpdateExisting => DuplicateAction::UpdateExisting,
                    DuplicateStrategy::Merge => DuplicateAction::Merge,
                }
            }
        } else {
            DuplicateAction::ImportAsNew
        };

        if let Some(ref dup_id) = row.duplicate_of_task_id {
            match duplicate_action {
                DuplicateAction::Skip => {
                    skipped_count += 1;
                    row_to_task_id.insert(row.row_index, dup_id.clone());
                    continue;
                }
                DuplicateAction::UpdateExisting => {
                    let completed_at = if row.status == "completed" {
                        row.completed_at.clone().or_else(|| Some(now.clone()))
                    } else {
                        None
                    };
                    tx.execute(
                        "UPDATE tasks
                         SET title = ?1, description = ?2, priority = ?3, status = ?4,
                             due_date = ?5, due_time = ?6, deadline = ?7,
                             estimated_duration = ?8, project_id = ?9, section_id = ?10,
                             is_favorite = ?11, completed_at = ?12, updated_at = ?13
                         WHERE id = ?14",
                        params![
                            row.title.trim(),
                            row.description,
                            row.priority.clamp(1, 4),
                            row.status,
                            row.due_date,
                            row.due_time,
                            row.deadline,
                            row.estimated_duration,
                            resolved_project_id,
                            resolved_section_id,
                            if row.is_favorite { 1 } else { 0 },
                            completed_at,
                            now,
                            dup_id
                        ],
                    )
                    .map_err(|e| e.to_string())?;

                    for lid in &label_ids {
                        let _ = tx.execute(
                            "INSERT OR IGNORE INTO task_labels (task_id, label_id, created_at) VALUES (?1, ?2, ?3)",
                            params![dup_id, lid, now],
                        );
                    }
                    updated_count += 1;
                    row_to_task_id.insert(row.row_index, dup_id.clone());
                    continue;
                }
                DuplicateAction::Merge => {
                    tx.execute(
                        "UPDATE tasks
                         SET description = COALESCE(NULLIF(description, ''), ?1),
                             due_date = COALESCE(due_date, ?2),
                             due_time = COALESCE(due_time, ?3),
                             deadline = COALESCE(deadline, ?4),
                             estimated_duration = COALESCE(estimated_duration, ?5),
                             project_id = COALESCE(project_id, ?6),
                             section_id = COALESCE(section_id, ?7),
                             priority = MIN(priority, ?8),
                             updated_at = ?9
                         WHERE id = ?10",
                        params![
                            row.description,
                            row.due_date,
                            row.due_time,
                            row.deadline,
                            row.estimated_duration,
                            resolved_project_id,
                            resolved_section_id,
                            row.priority.clamp(1, 4),
                            now,
                            dup_id
                        ],
                    )
                    .map_err(|e| e.to_string())?;

                    for lid in &label_ids {
                        let _ = tx.execute(
                            "INSERT OR IGNORE INTO task_labels (task_id, label_id, created_at) VALUES (?1, ?2, ?3)",
                            params![dup_id, lid, now],
                        );
                    }
                    updated_count += 1;
                    row_to_task_id.insert(row.row_index, dup_id.clone());
                    continue;
                }
                DuplicateAction::ImportAsNew => {}
            }
        }

        let new_task_id = uuid::Uuid::new_v4().to_string();
        let completed_at = if row.status == "completed" {
            row.completed_at.clone().or_else(|| Some(now.clone()))
        } else {
            None
        };

        tx.execute(
            "INSERT INTO tasks (
                id, title, description, priority, status, due_date, due_time, deadline,
                estimated_duration, actual_duration, parent_task_id, project_id, section_id,
                position, is_favorite, is_archived, created_at, updated_at, completed_at, deleted_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0, NULL, ?10, ?11, ?12, ?13, 0, ?14, ?14, ?15, NULL)",
            params![
                new_task_id,
                row.title.trim(),
                row.description,
                row.priority.clamp(1, 4),
                row.status,
                row.due_date,
                row.due_time,
                row.deadline,
                row.estimated_duration,
                resolved_project_id,
                resolved_section_id,
                row.row_index as i32,
                if row.is_favorite { 1 } else { 0 },
                now,
                completed_at
            ],
        )
        .map_err(|e| e.to_string())?;

        for lid in &label_ids {
            tx.execute(
                "INSERT OR IGNORE INTO task_labels (task_id, label_id, created_at) VALUES (?1, ?2, ?3)",
                params![new_task_id, lid, now],
            )
            .map_err(|e| e.to_string())?;
        }

        imported_count += 1;
        row_to_task_id.insert(row.row_index, new_task_id);
    }

    for row in &preview.rows {
        if !row.is_valid {
            continue;
        }
        if let Some(p_idx) = row.parent_row_index {
            if let (Some(child_id), Some(parent_id)) = (
                row_to_task_id.get(&row.row_index),
                row_to_task_id.get(&p_idx),
            ) {
                if child_id != parent_id {
                    tx.execute(
                        "UPDATE tasks SET parent_task_id = ?1 WHERE id = ?2 AND parent_task_id IS NULL",
                        params![parent_id, child_id],
                    )
                    .map_err(|e| e.to_string())?;
                }
            }
        }
    }

    let history_id = uuid::Uuid::new_v4().to_string();
    let warnings_json = serde_json::to_string(&preview.warnings).unwrap_or_else(|_| "[]".to_string());
    tx.execute(
        "INSERT INTO import_history (
            id, source_format, source_filename, total_records, imported_count,
            updated_count, skipped_count, failed_count, duplicate_strategy, warnings_json, created_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            history_id,
            preview.detected_format.as_str(),
            preview.source_filename,
            preview.total_rows as i64,
            imported_count as i64,
            updated_count as i64,
            skipped_count as i64,
            failed_count as i64,
            strategy.as_str(),
            warnings_json,
            now
        ],
    )
    .map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;

    Ok(ImportResult {
        history_id,
        format: preview.detected_format,
        total_records: preview.total_rows,
        imported_count,
        updated_count,
        skipped_count,
        failed_count,
        created_projects,
        created_sections,
        created_labels,
        warnings: preview.warnings.clone(),
        errors,
    })
}

pub fn list_import_history(db: &DatabaseState) -> Result<Vec<ImportHistoryItem>, String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, source_format, source_filename, total_records, imported_count,
                    updated_count, skipped_count, failed_count, duplicate_strategy,
                    warnings_json, created_at
             FROM import_history
             ORDER BY created_at DESC",
        )?;
        let rows = stmt.query_map([], |row| {
            let fmt_str: String = row.get(1)?;
            let warnings_raw: String = row.get(9)?;
            let warnings: Vec<String> = serde_json::from_str(&warnings_raw).unwrap_or_default();
            Ok(ImportHistoryItem {
                id: row.get(0)?,
                source_format: ImportFormat::from_db(&fmt_str),
                source_filename: row.get(2)?,
                total_records: row.get(3)?,
                imported_count: row.get(4)?,
                updated_count: row.get(5)?,
                skipped_count: row.get(6)?,
                failed_count: row.get(7)?,
                duplicate_strategy: row.get(8)?,
                warnings,
                created_at: row.get(10)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(crate::database::DatabaseError::Sqlite)
    })
    .map_err(|e| e.to_string())
}

#[allow(dead_code)]
fn _keep_csv_mapping_type(_m: CsvColumnMapping) {}

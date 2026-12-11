use chrono::Local;
use rusqlite::Connection;
use std::fs;
use std::path::Path;

use crate::database::queries::task_queries;
use crate::database::DatabaseState;
use crate::models::{
    ExportCalendarRequest, ExportFormat, ExportPreviewResult, ExportProjectsRequest, ExportResult,
    ExportScope, ExportTasksRequest, Project, ProjectViewType, Section, Task,
};
use crate::services::export::csv_exporter::render_tasks_csv;
use crate::services::export::ical_exporter::render_tasks_ical;
use crate::services::export::json_exporter::{
    render_full_workspace_json, render_projects_json, render_tasks_json, to_exported_records,
    ExportedTaskRecord,
};
use crate::services::filters::{filter_executor, filter_manager};
use crate::services::search::search_executor::SqlBuilder;

pub fn query_scoped_tasks(
    conn: &Connection,
    scope: ExportScope,
    project_ids: Option<&[String]>,
    label_id: Option<&str>,
    filter_id: Option<&str>,
    date_from: Option<&str>,
    date_to: Option<&str>,
    include_completed: bool,
    include_deleted: bool,
    include_subtasks: bool,
) -> Result<Vec<Task>, String> {
    if scope == ExportScope::CustomFilter {
        if let Some(fid) = filter_id {
            let def = filter_manager::get_filter_definition_by_id(conn, fid)?;
            let today = Local::now().date_naive();
            let mut all_tasks = Vec::new();
            let mut offset = 0i64;
            loop {
                let (batch, _total, has_more) = filter_executor::execute_filter_query_conn(
                    conn,
                    &def,
                    None,
                    today,
                    None,
                    None,
                    500,
                    offset,
                )
                .map_err(|e| e.to_string())?;
                offset += batch.len() as i64;
                all_tasks.extend(batch);
                if !has_more {
                    break;
                }
            }
            if !include_completed {
                all_tasks.retain(|t| t.status.as_str() != "completed");
            }
            if !include_subtasks {
                all_tasks.retain(|t| t.parent_task_id.is_none());
            }
            return Ok(all_tasks);
        }
    }

    let mut builder = SqlBuilder::new();
    let mut clauses = Vec::new();

    if !include_deleted {
        clauses.push("t.deleted_at IS NULL".to_string());
    }
    if !include_subtasks {
        clauses.push("t.parent_task_id IS NULL".to_string());
    }

    match scope {
        ExportScope::ActiveTasks => {
            clauses.push("t.status = 'todo'".to_string());
        }
        ExportScope::CompletedTasks => {
            clauses.push("t.status = 'completed'".to_string());
        }
        ExportScope::OverdueTasks => {
            let today_str = Local::now().format("%Y-%m-%d").to_string();
            let p_today = builder.push_string(today_str);
            clauses.push("t.status = 'todo'".to_string());
            clauses.push(format!("t.due_date IS NOT NULL AND t.due_date < {p_today}"));
        }
        ExportScope::Project | ExportScope::Projects => {
            if let Some(pids) = project_ids.filter(|ids| !ids.is_empty()) {
                let placeholders: Vec<String> =
                    pids.iter().map(|pid| builder.push_string(pid.clone())).collect();
                clauses.push(format!("t.project_id IN ({})", placeholders.join(", ")));
            }
            if !include_completed {
                clauses.push("t.status = 'todo'".to_string());
            }
        }
        ExportScope::Label => {
            if let Some(lid) = label_id {
                let p_lid = builder.push_string(lid.to_string());
                clauses.push(format!(
                    "EXISTS (SELECT 1 FROM task_labels tl WHERE tl.task_id = t.id AND tl.label_id = {p_lid})"
                ));
            }
            if !include_completed {
                clauses.push("t.status = 'todo'".to_string());
            }
        }
        ExportScope::DateRange => {
            if let Some(from) = date_from.filter(|s| !s.trim().is_empty()) {
                let p_from = builder.push_string(from.trim().to_string());
                clauses.push(format!("t.due_date IS NOT NULL AND t.due_date >= {p_from}"));
            }
            if let Some(to) = date_to.filter(|s| !s.trim().is_empty()) {
                let p_to = builder.push_string(to.trim().to_string());
                clauses.push(format!("t.due_date IS NOT NULL AND t.due_date <= {p_to}"));
            }
            if !include_completed {
                clauses.push("t.status = 'todo'".to_string());
            }
        }
        _ => {
            if !include_completed {
                clauses.push("t.status = 'todo'".to_string());
            }
        }
    }

    let where_sql = if clauses.is_empty() {
        "1=1".to_string()
    } else {
        clauses.join(" AND ")
    };

    let sql = format!(
        "SELECT {}
         FROM tasks t
         WHERE {where_sql}
         ORDER BY COALESCE(t.due_date, '9999-99-99') ASC, t.priority ASC, t.position ASC",
        task_queries::TASK_SELECT_COLUMNS
    );

    let refs = builder.as_refs();
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(refs.as_slice(), task_queries::map_task_row)
        .map_err(|e| e.to_string())?;
    let tasks: Vec<Task> = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    task_queries::attach_labels_batch(conn, tasks).map_err(|e| e.to_string())
}

pub fn export_tasks(db: &DatabaseState, req: ExportTasksRequest) -> Result<ExportResult, String> {
    if req.scope == ExportScope::FullWorkspace {
        return export_all_data(db, req.output_path.as_deref());
    }

    let (records, warnings): (Vec<ExportedTaskRecord>, Vec<String>) = db
        .with_connection::<_, _, crate::database::DatabaseError>(|conn| {
            let tasks = query_scoped_tasks(
                conn,
                req.scope,
                req.project_ids.as_deref(),
                req.label_id.as_deref(),
                req.filter_id.as_deref(),
                req.date_from.as_deref(),
                req.date_to.as_deref(),
                req.include_completed.unwrap_or(req.scope == ExportScope::CompletedTasks || req.scope == ExportScope::AllTasks),
                req.include_deleted.unwrap_or(false),
                req.include_subtasks.unwrap_or(true),
            )
            .map_err(crate::database::DatabaseError::IntegrityFailed)?;
            Ok((to_exported_records(conn, &tasks), Vec::new()))
        })
        .map_err(|e| e.to_string())?;

    let mut all_warnings = warnings;
    let (content, record_count) = match req.format {
        ExportFormat::Json => (
            render_tasks_json(&records, req.fields.as_deref())?,
            records.len(),
        ),
        ExportFormat::Csv => (
            render_tasks_csv(&records, req.fields.as_deref())?,
            records.len(),
        ),
        ExportFormat::Ical => {
            let (ics, cnt, ical_warn) = render_tasks_ical(&records, false);
            all_warnings.extend(ical_warn);
            (ics, cnt)
        }
    };

    finalize_export(req.format, content, record_count, req.output_path.as_deref(), all_warnings)
}

pub fn export_projects(
    db: &DatabaseState,
    req: ExportProjectsRequest,
) -> Result<ExportResult, String> {
    let (projects, sections, records) = db
        .with_connection::<_, _, crate::database::DatabaseError>(|conn| {
            let all_projects = query_projects(conn, req.project_ids.as_deref())
                .map_err(crate::database::DatabaseError::IntegrityFailed)?;
            let pids: Vec<String> = all_projects.iter().map(|p| p.id.clone()).collect();
            let sections = if req.include_sections.unwrap_or(true) {
                query_sections_for_projects(conn, &pids)
                    .map_err(crate::database::DatabaseError::IntegrityFailed)?
            } else {
                Vec::new()
            };
            let tasks = query_scoped_tasks(
                conn,
                ExportScope::Projects,
                Some(&pids),
                None,
                None,
                None,
                None,
                req.include_completed.unwrap_or(true),
                false,
                true,
            )
            .map_err(crate::database::DatabaseError::IntegrityFailed)?;
            let recs = to_exported_records(conn, &tasks);
            Ok((all_projects, sections, recs))
        })
        .map_err(|e| e.to_string())?;

    let (content, record_count, warnings) = match req.format {
        ExportFormat::Json => (
            render_projects_json(&projects, &sections, &records)?,
            records.len(),
            Vec::new(),
        ),
        ExportFormat::Csv => (render_tasks_csv(&records, None)?, records.len(), Vec::new()),
        ExportFormat::Ical => render_tasks_ical(&records, false),
    };

    finalize_export(req.format, content, record_count, req.output_path.as_deref(), warnings)
}

pub fn export_all_data(db: &DatabaseState, output_path: Option<&str>) -> Result<ExportResult, String> {
    let (content, count) = db
        .with_connection::<_, _, crate::database::DatabaseError>(|conn| {
            let json = render_full_workspace_json(conn)
                .map_err(crate::database::DatabaseError::IntegrityFailed)?;
            let cnt: i64 = conn
                .query_row("SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL", [], |row| {
                    row.get(0)
                })
                .unwrap_or(0);
            Ok((json, cnt as usize))
        })
        .map_err(|e| e.to_string())?;

    finalize_export(ExportFormat::Json, content, count, output_path, Vec::new())
}

pub fn export_calendar(
    db: &DatabaseState,
    req: ExportCalendarRequest,
) -> Result<ExportResult, String> {
    let records = db
        .with_connection::<_, _, crate::database::DatabaseError>(|conn| {
            let tasks = query_scoped_tasks(
                conn,
                req.scope,
                req.project_ids.as_deref(),
                req.label_id.as_deref(),
                None,
                req.date_from.as_deref(),
                req.date_to.as_deref(),
                req.include_completed.unwrap_or(false),
                false,
                true,
            )
            .map_err(crate::database::DatabaseError::IntegrityFailed)?;
            Ok(to_exported_records(conn, &tasks))
        })
        .map_err(|e| e.to_string())?;

    let (ics, exported_count, warnings) = render_tasks_ical(
        &records,
        req.include_tasks_without_due_date.unwrap_or(false),
    );
    finalize_export(
        ExportFormat::Ical,
        ics,
        exported_count,
        req.output_path.as_deref(),
        warnings,
    )
}

pub fn get_export_preview(
    db: &DatabaseState,
    req: ExportTasksRequest,
) -> Result<ExportPreviewResult, String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        if req.scope == ExportScope::FullWorkspace {
            let task_count: usize = conn
                .query_row("SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL", [], |r| {
                    r.get::<_, i64>(0)
                })
                .unwrap_or(0) as usize;
            let project_count: usize = conn
                .query_row(
                    "SELECT COUNT(*) FROM projects WHERE deleted_at IS NULL",
                    [],
                    |r| r.get::<_, i64>(0),
                )
                .unwrap_or(0) as usize;
            let section_count: usize = conn
                .query_row("SELECT COUNT(*) FROM sections", [], |r| r.get::<_, i64>(0))
                .unwrap_or(0) as usize;

            let sample_tasks = query_scoped_tasks(
                conn,
                ExportScope::AllTasks,
                None,
                None,
                None,
                None,
                None,
                true,
                false,
                true,
            )
            .unwrap_or_default();
            let recs = to_exported_records(conn, &sample_tasks.into_iter().take(5).collect::<Vec<_>>());
            let sample_items = recs
                .into_iter()
                .filter_map(|r| serde_json::to_value(r).ok())
                .collect();

            return Ok(ExportPreviewResult {
                task_count,
                project_count,
                section_count,
                sample_items,
                estimated_size_bytes: ((task_count * 420) + (project_count * 260) + 1024) as u64,
                warnings: Vec::new(),
            });
        }

        let tasks = query_scoped_tasks(
            conn,
            req.scope,
            req.project_ids.as_deref(),
            req.label_id.as_deref(),
            req.filter_id.as_deref(),
            req.date_from.as_deref(),
            req.date_to.as_deref(),
            req.include_completed.unwrap_or(req.scope == ExportScope::CompletedTasks || req.scope == ExportScope::AllTasks),
            req.include_deleted.unwrap_or(false),
            req.include_subtasks.unwrap_or(true),
        )
        .map_err(crate::database::DatabaseError::IntegrityFailed)?;

        let mut warnings = Vec::new();
        if req.format == ExportFormat::Ical {
            let without_date = tasks.iter().filter(|t| t.due_date.is_none()).count();
            if without_date > 0 {
                warnings.push(format!(
                    "{without_date} task(s) have no due date and will be skipped in iCalendar export."
                ));
            }
        }

        let distinct_projects: std::collections::HashSet<&str> = tasks
            .iter()
            .filter_map(|t| t.project_id.as_deref())
            .collect();
        let recs = to_exported_records(conn, &tasks.iter().take(8).cloned().collect::<Vec<_>>());
        let sample_items = recs
            .into_iter()
            .filter_map(|r| serde_json::to_value(r).ok())
            .collect();

        Ok(ExportPreviewResult {
            task_count: tasks.len(),
            project_count: distinct_projects.len(),
            section_count: 0,
            sample_items,
            estimated_size_bytes: (tasks.len() * 340 + 512) as u64,
            warnings,
        })
    })
    .map_err(|e| e.to_string())
}

fn finalize_export(
    format: ExportFormat,
    content: String,
    record_count: usize,
    output_path: Option<&str>,
    warnings: Vec<String>,
) -> Result<ExportResult, String> {
    let size_bytes = content.len() as u64;
    if let Some(raw_path) = output_path.map(str::trim).filter(|s| !s.is_empty()) {
        let path = Path::new(raw_path);
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed creating export parent directory: {e}"))?;
        }
        fs::write(path, content.as_bytes())
            .map_err(|e| format!("Failed writing export file {}: {e}", path.display()))?;
        return Ok(ExportResult {
            format,
            file_path: Some(raw_path.to_string()),
            content: None,
            record_count,
            size_bytes,
            warnings,
        });
    }

    Ok(ExportResult {
        format,
        file_path: None,
        content: Some(content),
        record_count,
        size_bytes,
        warnings,
    })
}

fn query_projects(conn: &Connection, project_ids: Option<&[String]>) -> Result<Vec<Project>, String> {
    let mut builder = SqlBuilder::new();
    let where_sql = if let Some(pids) = project_ids.filter(|ids| !ids.is_empty()) {
        let placeholders: Vec<String> =
            pids.iter().map(|pid| builder.push_string(pid.clone())).collect();
        format!("deleted_at IS NULL AND id IN ({})", placeholders.join(", "))
    } else {
        "deleted_at IS NULL".to_string()
    };

    let sql = format!(
        "SELECT id, name, description, icon, color, is_favorite, is_archived, view_type,
                position, created_at, updated_at, completed_at, deleted_at, last_accessed_at
         FROM projects
         WHERE {where_sql}
         ORDER BY position ASC"
    );
    let refs = builder.as_refs();
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(refs.as_slice(), |row| {
            let view_str: String = row.get(7)?;
            Ok(Project {
                id: row.get(0)?,
                name: row.get(1)?,
                description: row.get(2)?,
                icon: row.get(3)?,
                color: row.get(4)?,
                is_favorite: row.get::<_, i64>(5)? != 0,
                is_archived: row.get::<_, i64>(6)? != 0,
                view_type: ProjectViewType::from_db(&view_str),
                position: row.get(8)?,
                created_at: row.get(9)?,
                updated_at: row.get(10)?,
                completed_at: row.get(11)?,
                deleted_at: row.get(12)?,
                last_accessed_at: row.get(13)?,
                task_count: 0,
                completed_task_count: 0,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

fn query_sections_for_projects(
    conn: &Connection,
    project_ids: &[String],
) -> Result<Vec<Section>, String> {
    if project_ids.is_empty() {
        return Ok(Vec::new());
    }
    let mut builder = SqlBuilder::new();
    let placeholders: Vec<String> = project_ids
        .iter()
        .map(|pid| builder.push_string(pid.clone()))
        .collect();
    let sql = format!(
        "SELECT id, project_id, name, position, is_collapsed, created_at, updated_at
         FROM sections
         WHERE project_id IN ({})
         ORDER BY position ASC",
        placeholders.join(", ")
    );
    let refs = builder.as_refs();
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(refs.as_slice(), |row| {
            Ok(Section {
                id: row.get(0)?,
                project_id: row.get(1)?,
                name: row.get(2)?,
                position: row.get(3)?,
                is_collapsed: row.get::<_, i64>(4)? != 0,
                created_at: row.get(5)?,
                updated_at: row.get(6)?,
                task_count: 0,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

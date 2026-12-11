use chrono::Utc;
use rusqlite::Connection;
use serde::Serialize;
use std::collections::HashMap;

use crate::database::migrations::CURRENT_SCHEMA_VERSION;
use crate::models::{Project, Section, Task};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedTaskRecord {
    pub id: String,
    pub title: String,
    pub description: Option<String>,
    pub priority: i32,
    pub status: String,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub deadline: Option<String>,
    pub estimated_duration: Option<i32>,
    pub is_favorite: bool,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub section_id: Option<String>,
    pub section_name: Option<String>,
    pub parent_task_id: Option<String>,
    pub labels: Vec<String>,
    pub is_recurring: bool,
    pub recurrence_summary: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub completed_at: Option<String>,
}

pub fn load_lookup_maps(conn: &Connection) -> (HashMap<String, String>, HashMap<String, String>) {
    let mut project_names = HashMap::new();
    if let Ok(mut stmt) = conn.prepare("SELECT id, name FROM projects") {
        if let Ok(rows) = stmt.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))) {
            for r in rows.flatten() {
                project_names.insert(r.0, r.1);
            }
        }
    }

    let mut section_names = HashMap::new();
    if let Ok(mut stmt) = conn.prepare("SELECT id, name FROM sections") {
        if let Ok(rows) = stmt.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))) {
            for r in rows.flatten() {
                section_names.insert(r.0, r.1);
            }
        }
    }

    (project_names, section_names)
}

pub fn to_exported_records(
    conn: &Connection,
    tasks: &[Task],
) -> Vec<ExportedTaskRecord> {
    let (project_names, section_names) = load_lookup_maps(conn);
    tasks
        .iter()
        .map(|t| ExportedTaskRecord {
            id: t.id.clone(),
            title: t.title.clone(),
            description: t.description.clone(),
            priority: t.priority,
            status: t.status.as_str().to_string(),
            due_date: t.due_date.clone(),
            due_time: t.due_time.clone(),
            deadline: t.deadline.clone(),
            estimated_duration: t.estimated_duration,
            is_favorite: t.is_favorite,
            project_id: t.project_id.clone(),
            project_name: t
                .project_id
                .as_ref()
                .and_then(|pid| project_names.get(pid).cloned()),
            section_id: t.section_id.clone(),
            section_name: t
                .section_id
                .as_ref()
                .and_then(|sid| section_names.get(sid).cloned()),
            parent_task_id: t.parent_task_id.clone(),
            labels: t.labels.iter().map(|l| l.name.clone()).collect(),
            is_recurring: t.is_recurring,
            recurrence_summary: t.recurrence_summary.clone(),
            created_at: t.created_at.clone(),
            updated_at: t.updated_at.clone(),
            completed_at: t.completed_at.clone(),
        })
        .collect()
}

pub fn render_tasks_json(
    records: &[ExportedTaskRecord],
    selected_fields: Option<&[String]>,
) -> Result<String, String> {
    let Some(fields) = selected_fields.filter(|f| !f.is_empty()) else {
        let payload = serde_json::json!({
            "format": "taskora-tasks-export-v1",
            "exportedAt": Utc::now().to_rfc3339(),
            "count": records.len(),
            "tasks": records,
        });
        return serde_json::to_string_pretty(&payload)
            .map_err(|e| format!("Failed serializing JSON export: {e}"));
    };

    let mut filtered_items = Vec::with_capacity(records.len());
    for rec in records {
        let val = serde_json::to_value(rec).map_err(|e| e.to_string())?;
        if let serde_json::Value::Object(obj) = val {
            let mut next = serde_json::Map::new();
            for field in fields {
                if let Some(v) = obj.get(field) {
                    next.insert(field.clone(), v.clone());
                }
            }
            filtered_items.push(serde_json::Value::Object(next));
        }
    }

    let payload = serde_json::json!({
        "format": "taskora-tasks-export-v1",
        "exportedAt": Utc::now().to_rfc3339(),
        "count": filtered_items.len(),
        "tasks": filtered_items,
    });
    serde_json::to_string_pretty(&payload)
        .map_err(|e| format!("Failed serializing filtered JSON export: {e}"))
}

pub fn render_projects_json(
    projects: &[Project],
    sections: &[Section],
    tasks: &[ExportedTaskRecord],
) -> Result<String, String> {
    let mut bundle = Vec::with_capacity(projects.len());
    for proj in projects {
        let proj_sections: Vec<&Section> =
            sections.iter().filter(|s| s.project_id == proj.id).collect();
        let proj_tasks: Vec<&ExportedTaskRecord> = tasks
            .iter()
            .filter(|t| t.project_id.as_deref() == Some(&proj.id))
            .collect();
        bundle.push(serde_json::json!({
            "project": proj,
            "sections": proj_sections,
            "tasks": proj_tasks,
        }));
    }

    let payload = serde_json::json!({
        "format": "taskora-projects-export-v1",
        "exportedAt": Utc::now().to_rfc3339(),
        "count": bundle.len(),
        "projects": bundle,
    });
    serde_json::to_string_pretty(&payload)
        .map_err(|e| format!("Failed serializing projects JSON export: {e}"))
}

pub fn render_full_workspace_json(conn: &Connection) -> Result<String, String> {
    let projects = query_table_json(conn, "SELECT id, name, description, icon, color, is_favorite, is_archived, view_type, position, created_at, updated_at, completed_at, deleted_at, last_accessed_at FROM projects ORDER BY position ASC", |row| {
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "name": row.get::<_, String>(1)?,
            "description": row.get::<_, Option<String>>(2)?,
            "icon": row.get::<_, String>(3)?,
            "color": row.get::<_, String>(4)?,
            "isFavorite": row.get::<_, i64>(5)? != 0,
            "isArchived": row.get::<_, i64>(6)? != 0,
            "viewType": row.get::<_, String>(7)?,
            "position": row.get::<_, i32>(8)?,
            "createdAt": row.get::<_, String>(9)?,
            "updatedAt": row.get::<_, String>(10)?,
            "completedAt": row.get::<_, Option<String>>(11)?,
            "deletedAt": row.get::<_, Option<String>>(12)?,
            "lastAccessedAt": row.get::<_, Option<String>>(13)?,
        }))
    })?;

    let sections = query_table_json(conn, "SELECT id, project_id, name, position, is_collapsed, created_at, updated_at FROM sections ORDER BY position ASC", |row| {
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "projectId": row.get::<_, String>(1)?,
            "name": row.get::<_, String>(2)?,
            "position": row.get::<_, i32>(3)?,
            "isCollapsed": row.get::<_, i64>(4)? != 0,
            "createdAt": row.get::<_, String>(5)?,
            "updatedAt": row.get::<_, String>(6)?,
        }))
    })?;

    let labels = query_table_json(conn, "SELECT id, name, color, description, created_at, updated_at FROM labels ORDER BY name ASC", |row| {
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "name": row.get::<_, String>(1)?,
            "color": row.get::<_, String>(2)?,
            "description": row.get::<_, Option<String>>(3)?,
            "createdAt": row.get::<_, String>(4)?,
            "updatedAt": row.get::<_, String>(5)?,
        }))
    })?;

    let tasks = query_table_json(conn, "SELECT id, title, description, priority, status, due_date, due_time, deadline, estimated_duration, actual_duration, parent_task_id, project_id, section_id, position, is_favorite, is_archived, created_at, updated_at, completed_at, deleted_at, recurrence_rule_id, occurrence_date, is_recurring FROM tasks ORDER BY created_at ASC", |row| {
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "title": row.get::<_, String>(1)?,
            "description": row.get::<_, Option<String>>(2)?,
            "priority": row.get::<_, i32>(3)?,
            "status": row.get::<_, String>(4)?,
            "dueDate": row.get::<_, Option<String>>(5)?,
            "dueTime": row.get::<_, Option<String>>(6)?,
            "deadline": row.get::<_, Option<String>>(7)?,
            "estimatedDuration": row.get::<_, Option<i32>>(8)?,
            "actualDuration": row.get::<_, i32>(9)?,
            "parentTaskId": row.get::<_, Option<String>>(10)?,
            "projectId": row.get::<_, Option<String>>(11)?,
            "sectionId": row.get::<_, Option<String>>(12)?,
            "position": row.get::<_, i32>(13)?,
            "isFavorite": row.get::<_, i64>(14)? != 0,
            "isArchived": row.get::<_, i64>(15)? != 0,
            "createdAt": row.get::<_, String>(16)?,
            "updatedAt": row.get::<_, String>(17)?,
            "completedAt": row.get::<_, Option<String>>(18)?,
            "deletedAt": row.get::<_, Option<String>>(19)?,
            "recurrenceRuleId": row.get::<_, Option<String>>(20)?,
            "occurrenceDate": row.get::<_, Option<String>>(21)?,
            "isRecurring": row.get::<_, i64>(22)? != 0,
        }))
    })?;

    let task_labels = query_table_json(conn, "SELECT task_id, label_id, created_at FROM task_labels", |row| {
        Ok(serde_json::json!({
            "taskId": row.get::<_, String>(0)?,
            "labelId": row.get::<_, String>(1)?,
            "createdAt": row.get::<_, String>(2)?,
        }))
    })?;

    let recurrence_rules = query_table_json(conn, "SELECT id, title_template, description_template, priority, project_id, section_id, due_time, estimated_duration, is_favorite, label_ids_json, subtasks_json, frequency, interval, start_date, end_date, max_occurrences, days_of_week, day_of_month, month_of_year, week_of_month, weekday_of_month, monthly_policy, end_condition, timezone, status, rule_summary, default_reminders_json, created_at, updated_at, deleted_at FROM recurrence_rules", |row| {
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "titleTemplate": row.get::<_, String>(1)?,
            "descriptionTemplate": row.get::<_, Option<String>>(2)?,
            "priority": row.get::<_, i32>(3)?,
            "projectId": row.get::<_, Option<String>>(4)?,
            "sectionId": row.get::<_, Option<String>>(5)?,
            "dueTime": row.get::<_, Option<String>>(6)?,
            "estimatedDuration": row.get::<_, Option<i32>>(7)?,
            "isFavorite": row.get::<_, i64>(8)? != 0,
            "labelIdsJson": row.get::<_, String>(9)?,
            "subtasksJson": row.get::<_, String>(10)?,
            "frequency": row.get::<_, String>(11)?,
            "interval": row.get::<_, i32>(12)?,
            "startDate": row.get::<_, String>(13)?,
            "endDate": row.get::<_, Option<String>>(14)?,
            "maxOccurrences": row.get::<_, Option<i32>>(15)?,
            "daysOfWeek": row.get::<_, Option<String>>(16)?,
            "dayOfMonth": row.get::<_, Option<i32>>(17)?,
            "monthOfYear": row.get::<_, Option<i32>>(18)?,
            "weekOfMonth": row.get::<_, Option<i32>>(19)?,
            "weekdayOfMonth": row.get::<_, Option<i32>>(20)?,
            "monthlyPolicy": row.get::<_, String>(21)?,
            "endCondition": row.get::<_, String>(22)?,
            "timezone": row.get::<_, String>(23)?,
            "status": row.get::<_, String>(24)?,
            "ruleSummary": row.get::<_, String>(25)?,
            "defaultRemindersJson": row.get::<_, String>(26)?,
            "createdAt": row.get::<_, String>(27)?,
            "updatedAt": row.get::<_, String>(28)?,
            "deletedAt": row.get::<_, Option<String>>(29)?,
        }))
    })?;

    let reminders = query_table_json(conn, "SELECT id, task_id, recurrence_rule_id, occurrence_date, reminder_type, trigger_at, relative_offset_minutes, status, is_enabled, created_at, updated_at, deleted_at FROM reminders", |row| {
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "taskId": row.get::<_, String>(1)?,
            "recurrenceRuleId": row.get::<_, Option<String>>(2)?,
            "occurrenceDate": row.get::<_, Option<String>>(3)?,
            "reminderType": row.get::<_, String>(4)?,
            "triggerAt": row.get::<_, String>(5)?,
            "relativeOffsetMinutes": row.get::<_, Option<i32>>(6)?,
            "status": row.get::<_, String>(7)?,
            "isEnabled": row.get::<_, i64>(8)? != 0,
            "createdAt": row.get::<_, String>(9)?,
            "updatedAt": row.get::<_, String>(10)?,
            "deletedAt": row.get::<_, Option<String>>(11)?,
        }))
    })?;

    let custom_filters = query_table_json(conn, "SELECT id, name, description, icon, color, query_definition, query_version, position, is_favorite, created_at, updated_at, deleted_at FROM custom_filters", |row| {
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "name": row.get::<_, String>(1)?,
            "description": row.get::<_, Option<String>>(2)?,
            "icon": row.get::<_, Option<String>>(3)?,
            "color": row.get::<_, Option<String>>(4)?,
            "queryDefinition": row.get::<_, String>(5)?,
            "queryVersion": row.get::<_, i32>(6)?,
            "position": row.get::<_, i32>(7)?,
            "isFavorite": row.get::<_, i64>(8)? != 0,
            "createdAt": row.get::<_, String>(9)?,
            "updatedAt": row.get::<_, String>(10)?,
            "deletedAt": row.get::<_, Option<String>>(11)?,
        }))
    })?;

    let goals = query_table_json(conn, "SELECT id, name, description, goal_type, metric_type, target_value, project_id, start_date, end_date, is_active, is_paused, position, created_at, updated_at, deleted_at FROM productivity_goals", |row| {
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "name": row.get::<_, String>(1)?,
            "description": row.get::<_, Option<String>>(2)?,
            "goalType": row.get::<_, String>(3)?,
            "metricType": row.get::<_, String>(4)?,
            "targetValue": row.get::<_, f64>(5)?,
            "projectId": row.get::<_, Option<String>>(6)?,
            "startDate": row.get::<_, String>(7)?,
            "endDate": row.get::<_, Option<String>>(8)?,
            "isActive": row.get::<_, i64>(9)? != 0,
            "isPaused": row.get::<_, i64>(10)? != 0,
            "position": row.get::<_, i32>(11)?,
            "createdAt": row.get::<_, String>(12)?,
            "updatedAt": row.get::<_, String>(13)?,
            "deletedAt": row.get::<_, Option<String>>(14)?,
        }))
    })?;

    let payload = serde_json::json!({
        "format": "taskora-logical-export-v1",
        "application": "Taskora",
        "applicationVersion": env!("CARGO_PKG_VERSION"),
        "schemaVersion": CURRENT_SCHEMA_VERSION,
        "exportedAt": Utc::now().to_rfc3339(),
        "projects": projects,
        "sections": sections,
        "labels": labels,
        "tasks": tasks,
        "taskLabels": task_labels,
        "recurrenceRules": recurrence_rules,
        "reminders": reminders,
        "customFilters": custom_filters,
        "productivityGoals": goals,
    });

    serde_json::to_string_pretty(&payload)
        .map_err(|e| format!("Failed serializing full workspace JSON export: {e}"))
}

fn query_table_json<F>(
    conn: &Connection,
    sql: &str,
    mapper: F,
) -> Result<Vec<serde_json::Value>, String>
where
    F: FnMut(&rusqlite::Row<'_>) -> rusqlite::Result<serde_json::Value>,
{
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], mapper).map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

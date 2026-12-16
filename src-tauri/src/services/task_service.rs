use chrono::{Duration, Local, NaiveDate, NaiveTime, Utc};
use rusqlite::Connection;
use thiserror::Error;
use uuid::Uuid;

use crate::database::queries::{label_queries, project_queries, section_queries, task_queries};
use crate::database::{DatabaseError, DatabaseState};
use crate::models::{
    BulkUpdateTasksInput, CreateSubtaskInput, CreateTaskInput, ReorderTasksInput,
    SearchTasksResponse, Task, TaskActivity, TaskStatus, TaskViewPageResult, TaskViewQuery,
    TodayTasksResponse, UpdateSubtaskInput, UpdateTaskInput,
};
use crate::services::reminders::{reminder_calculator, reminder_manager};

#[derive(Debug, Error)]
pub enum TaskServiceError {
    #[error("{0}")]
    Validation(String),
    #[error("{0}")]
    NotFound(String),
    #[error("A database error occurred while processing the task request.")]
    Database,
}

impl From<DatabaseError> for TaskServiceError {
    fn from(err: DatabaseError) -> Self {
        eprintln!("[taskora::task_service] database error: {err}");
        TaskServiceError::Database
    }
}

impl From<rusqlite::Error> for TaskServiceError {
    fn from(err: rusqlite::Error) -> Self {
        eprintln!("[taskora::task_service] sqlite error: {err}");
        TaskServiceError::Database
    }
}

pub(crate) fn utc_now_iso() -> String {
    Utc::now().to_rfc3339()
}

pub(crate) fn local_today_ymd() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

pub(crate) fn validate_title(raw: &str) -> Result<String, TaskServiceError> {
    let trimmed = raw.trim().to_string();
    if trimmed.is_empty() {
        return Err(TaskServiceError::Validation(
            "Task title cannot be empty.".to_string(),
        ));
    }
    if trimmed.chars().count() > 500 {
        return Err(TaskServiceError::Validation(
            "Task title cannot exceed 500 characters.".to_string(),
        ));
    }
    Ok(trimmed)
}

pub(crate) fn normalize_optional_text(raw: Option<String>) -> Option<String> {
    raw.and_then(|value| {
        let trimmed = value.trim().to_string();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        }
    })
}

pub(crate) fn validate_priority(priority: i32) -> Result<i32, TaskServiceError> {
    if !(1..=4).contains(&priority) {
        return Err(TaskServiceError::Validation(
            "Priority must be between 1 (Urgent) and 4 (Low).".to_string(),
        ));
    }
    Ok(priority)
}

pub(crate) fn validate_date_opt(raw: Option<String>, field_name: &str) -> Result<Option<String>, TaskServiceError> {
    match normalize_optional_text(raw) {
        None => Ok(None),
        Some(value) => {
            NaiveDate::parse_from_str(&value, "%Y-%m-%d").map_err(|_| {
                TaskServiceError::Validation(format!(
                    "{field_name} must be a valid YYYY-MM-DD calendar date."
                ))
            })?;
            Ok(Some(value))
        }
    }
}

pub(crate) fn validate_time_opt(raw: Option<String>) -> Result<Option<String>, TaskServiceError> {
    match normalize_optional_text(raw) {
        None => Ok(None),
        Some(value) => {
            NaiveTime::parse_from_str(&value, "%H:%M").map_err(|_| {
                TaskServiceError::Validation(
                    "Due time must be a valid 24-hour HH:MM time.".to_string(),
                )
            })?;
            Ok(Some(value))
        }
    }
}

pub(crate) fn validate_duration_opt(duration: Option<i32>) -> Result<Option<i32>, TaskServiceError> {
    match duration {
        None => Ok(None),
        Some(minutes) if minutes <= 0 || minutes > 10_080 => Err(TaskServiceError::Validation(
            "Estimated duration must be between 1 and 10,080 minutes.".to_string(),
        )),
        Some(minutes) => Ok(Some(minutes)),
    }
}

pub fn validate_project_and_section_scope(
    conn: &Connection,
    project_id: Option<&str>,
    section_id: Option<&str>,
) -> Result<(), TaskServiceError> {
    if let Some(pid) = project_id {
        let project = project_queries::select_project_by_id(conn, pid)?
            .ok_or_else(|| TaskServiceError::NotFound("Target project not found.".to_string()))?;
        if project.deleted_at.is_some() {
            return Err(TaskServiceError::Validation(
                "Cannot assign a task to a deleted project.".to_string(),
            ));
        }
    }

    if let Some(sid) = section_id {
        let pid = project_id.ok_or_else(|| {
            TaskServiceError::Validation(
                "Cannot assign a section without a valid project.".to_string(),
            )
        })?;
        let section = section_queries::select_section_by_id(conn, sid)?
            .ok_or_else(|| TaskServiceError::NotFound("Target section not found.".to_string()))?;
        if section.project_id != pid {
            return Err(TaskServiceError::Validation(
                "Selected section does not belong to the selected project.".to_string(),
            ));
        }
    }

    Ok(())
}

pub(crate) fn sync_task_labels(
    conn: &Connection,
    task_id: &str,
    label_ids: &[String],
    now: &str,
) -> Result<(), TaskServiceError> {
    label_queries::clear_task_labels(conn, task_id)?;
    for label_id in label_ids {
        let trimmed = label_id.trim();
        if trimmed.is_empty() {
            continue;
        }
        let exists = label_queries::select_label_by_id(conn, trimmed)?.is_some();
        if !exists {
            return Err(TaskServiceError::NotFound("Selected label not found.".to_string()));
        }
        label_queries::assign_label_to_task(conn, task_id, trimmed, now)?;
    }
    Ok(())
}

pub(crate) fn record_activity(
    conn: &Connection,
    task_id: &str,
    event_type: &str,
    description: impl Into<String>,
    timestamp: &str,
) -> Result<(), TaskServiceError> {
    let entry = TaskActivity {
        id: Uuid::new_v4().to_string(),
        task_id: task_id.to_string(),
        event_type: event_type.to_string(),
        event_description: description.into(),
        timestamp: timestamp.to_string(),
    };
    task_queries::insert_activity(conn, &entry)?;
    Ok(())
}

fn validate_parent_relationship(
    conn: &Connection,
    task_id: Option<&str>,
    parent_id: &str,
) -> Result<(), TaskServiceError> {
    if let Some(id) = task_id {
        if id == parent_id {
            return Err(TaskServiceError::Validation(
                "A task cannot be its own parent.".to_string(),
            ));
        }
    }

    let parent = task_queries::select_task_by_id(conn, parent_id)?
        .ok_or_else(|| TaskServiceError::NotFound("Parent task not found.".to_string()))?;

    if parent.deleted_at.is_some() {
        return Err(TaskServiceError::Validation(
            "Cannot attach a subtask to a deleted parent task.".to_string(),
        ));
    }

    let ancestors = task_queries::select_ancestor_depth(conn, parent_id)?;
    if let Some(id) = task_id {
        if ancestors.iter().any(|ancestor_id| ancestor_id == id) {
            return Err(TaskServiceError::Validation(
                "Circular parent relationship detected.".to_string(),
            ));
        }
    }

    Ok(())
}

pub(crate) fn create_task_on_connection(
    conn: &Connection,
    input: CreateTaskInput,
    recurrence_rule_id: Option<String>,
    occurrence_date: Option<String>,
    is_recurring: bool,
    now: &str,
) -> Result<Task, TaskServiceError> {
    let title = validate_title(&input.title)?;
    let description = normalize_optional_text(input.description);
    let priority = validate_priority(input.priority.unwrap_or(4))?;
    let due_date = validate_date_opt(input.due_date, "Due date")?;
    let due_time = validate_time_opt(input.due_time)?;
    let deadline = validate_date_opt(input.deadline, "Deadline")?;
    let estimated_duration = validate_duration_opt(input.estimated_duration)?;
    let parent_task_id = normalize_optional_text(input.parent_task_id);
    let mut project_id = normalize_optional_text(input.project_id);
    let mut section_id = normalize_optional_text(input.section_id);

    if let Some(ref pid) = parent_task_id {
        validate_parent_relationship(conn, None, pid)?;
        if project_id.is_none() {
            if let Some(parent) = task_queries::select_task_by_id(conn, pid)? {
                project_id = parent.project_id;
                section_id = parent.section_id;
            }
        }
    }

    validate_project_and_section_scope(conn, project_id.as_deref(), section_id.as_deref())?;

    let position = task_queries::next_position(conn, parent_task_id.as_deref())?;
    let task_id = Uuid::new_v4().to_string();

    let task = Task {
        id: task_id.clone(),
        title: title.clone(),
        description,
        priority,
        status: TaskStatus::Todo,
        due_date,
        due_time,
        deadline,
        estimated_duration,
        actual_duration: 0,
        parent_task_id,
        project_id,
        section_id,
        position,
        is_favorite: input.is_favorite.unwrap_or(false),
        is_archived: false,
        created_at: now.to_string(),
        updated_at: now.to_string(),
        completed_at: None,
        deleted_at: None,
        recurrence_rule_id,
        occurrence_date,
        is_recurring,
        recurrence_summary: None,
        is_recurrence_modified: false,
        subtask_count: 0,
        completed_subtask_count: 0,
        labels: Vec::new(),
    };

    let reminders_opt = input.reminders;
    task_queries::insert_task(conn, &task)?;

    if let Some(ref label_ids) = input.label_ids {
        sync_task_labels(conn, &task.id, label_ids, now)?;
    }

    if let Some(raw_reminders) = reminders_opt {
        let templates = reminder_manager::sanitize_reminder_templates(Some(raw_reminders))?;
        if !templates.is_empty() {
            if let Some(ref persisted_for_rem) = task_queries::select_task_by_id(conn, &task_id)? {
                let rem_now = reminder_calculator::utc_now_iso();
                reminder_manager::create_reminders_for_task_on_conn(
                    conn,
                    persisted_for_rem,
                    &templates,
                    &rem_now,
                )?;
            }
        }
    }

    record_activity(
        conn,
        &task.id,
        "created",
        format!("Created task \"{}\"", task.title),
        now,
    )?;

    if let Some(subtitles) = input.subtasks {
        for (idx, raw_sub) in subtitles.into_iter().enumerate() {
            let sub_title = raw_sub.trim().to_string();
            if sub_title.is_empty() {
                continue;
            }
            let sub = Task {
                id: Uuid::new_v4().to_string(),
                title: sub_title.clone(),
                description: None,
                priority: 4,
                status: TaskStatus::Todo,
                due_date: None,
                due_time: None,
                deadline: None,
                estimated_duration: None,
                actual_duration: 0,
                parent_task_id: Some(task.id.clone()),
                project_id: task.project_id.clone(),
                section_id: task.section_id.clone(),
                position: idx as i32,
                is_favorite: false,
                is_archived: false,
                created_at: now.to_string(),
                updated_at: now.to_string(),
                completed_at: None,
                deleted_at: None,
                recurrence_rule_id: None,
                occurrence_date: None,
                is_recurring: false,
                recurrence_summary: None,
                is_recurrence_modified: false,
                subtask_count: 0,
                completed_subtask_count: 0,
                labels: Vec::new(),
            };
            task_queries::insert_task(conn, &sub)?;
            record_activity(
                conn,
                &sub.id,
                "created",
                format!("Created subtask \"{}\"", sub.title),
                now,
            )?;
        }
    }

    task_queries::select_task_by_id(conn, &task_id)?.ok_or(TaskServiceError::Database)
}

pub fn create_task(
    db: &DatabaseState,
    input: CreateTaskInput,
) -> Result<Task, TaskServiceError> {
    db.with_connection(|conn| {
        let tx = conn.transaction()?;
        let now = utc_now_iso();
        let persisted = create_task_on_connection(&tx, input, None, None, false, &now)?;
        tx.commit()?;
        Ok(persisted)
    })
}

pub fn get_task(db: &DatabaseState, id: &str) -> Result<Task, TaskServiceError> {
    db.with_connection(|conn| {
        task_queries::select_task_by_id(conn, id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))
    })
}

pub fn get_all_tasks(db: &DatabaseState) -> Result<Vec<Task>, TaskServiceError> {
    db.with_connection(|conn| Ok(task_queries::select_all_tasks(conn)?))
}

pub fn get_inbox_tasks(db: &DatabaseState) -> Result<Vec<Task>, TaskServiceError> {
    db.with_connection(|conn| Ok(task_queries::select_inbox_tasks(conn)?))
}

pub fn get_project_tasks(
    db: &DatabaseState,
    project_id: &str,
) -> Result<Vec<Task>, TaskServiceError> {
    db.with_connection(|conn| {
        let project = project_queries::select_project_by_id(conn, project_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Project not found.".to_string()))?;
        if project.deleted_at.is_some() {
            return Err(TaskServiceError::NotFound("Project not found.".to_string()));
        }
        Ok(task_queries::select_project_tasks(conn, project_id)?)
    })
}

pub fn get_section_tasks(
    db: &DatabaseState,
    section_id: &str,
) -> Result<Vec<Task>, TaskServiceError> {
    db.with_connection(|conn| {
        if section_queries::select_section_by_id(conn, section_id)?.is_none() {
            return Err(TaskServiceError::NotFound("Section not found.".to_string()));
        }
        Ok(task_queries::select_section_tasks(conn, section_id)?)
    })
}

pub fn get_today_tasks(
    db: &DatabaseState,
    today_override: Option<&str>,
) -> Result<TodayTasksResponse, TaskServiceError> {
    let today = match today_override {
        Some(date) => {
            validate_date_opt(Some(date.to_string()), "Date")?.unwrap_or_else(local_today_ymd)
        }
        None => local_today_ymd(),
    };

    db.with_connection(|conn| {
        let overdue = task_queries::select_overdue_tasks(conn, &today)?;
        let due_today = task_queries::select_due_today_tasks(conn, &today)?;
        let completed_today = task_queries::select_completed_today_tasks(conn, &today)?;
        Ok(TodayTasksResponse {
            overdue,
            due_today,
            completed_today,
        })
    })
}

pub fn get_anytime_tasks(db: &DatabaseState) -> Result<Vec<Task>, TaskServiceError> {
    db.with_connection(|conn| Ok(task_queries::select_anytime_tasks(conn)?))
}

pub fn get_completed_tasks(db: &DatabaseState) -> Result<Vec<Task>, TaskServiceError> {
    db.with_connection(|conn| Ok(task_queries::select_completed_tasks(conn)?))
}

pub fn get_deleted_tasks(db: &DatabaseState) -> Result<Vec<Task>, TaskServiceError> {
    db.with_connection(|conn| Ok(task_queries::select_deleted_tasks(conn)?))
}

pub fn update_task(
    db: &DatabaseState,
    input: UpdateTaskInput,
) -> Result<Task, TaskServiceError> {
    db.with_connection(|conn| {
        let mut existing = task_queries::select_task_by_id(conn, &input.id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;

        let prev_priority = existing.priority;
        let prev_due_date = existing.due_date.clone();
        let prev_due_time = existing.due_time.clone();
        let prev_title = existing.title.clone();
        let prev_project_id = existing.project_id.clone();

        if let Some(title_raw) = input.title {
            existing.title = validate_title(&title_raw)?;
        }
        if let Some(desc_opt) = input.description {
            existing.description = normalize_optional_text(desc_opt);
        }
        if let Some(priority) = input.priority {
            existing.priority = validate_priority(priority)?;
        }
        if let Some(due_date_opt) = input.due_date {
            existing.due_date = validate_date_opt(due_date_opt, "Due date")?;
        }
        if let Some(due_time_opt) = input.due_time {
            existing.due_time = validate_time_opt(due_time_opt)?;
        }
        if let Some(deadline_opt) = input.deadline {
            existing.deadline = validate_date_opt(deadline_opt, "Deadline")?;
        }
        if let Some(duration_opt) = input.estimated_duration {
            existing.estimated_duration = validate_duration_opt(duration_opt)?;
        }
        if let Some(is_favorite) = input.is_favorite {
            existing.is_favorite = is_favorite;
        }
        if let Some(parent_opt) = input.parent_task_id {
            let normalized = normalize_optional_text(parent_opt);
            if let Some(ref pid) = normalized {
                validate_parent_relationship(conn, Some(&existing.id), pid)?;
            }
            existing.parent_task_id = normalized;
        }
        if let Some(project_opt) = input.project_id {
            let next_project = normalize_optional_text(project_opt);
            if next_project != existing.project_id && input.section_id.is_none() {
                existing.section_id = None;
            }
            existing.project_id = next_project;
        }
        if let Some(section_opt) = input.section_id {
            existing.section_id = normalize_optional_text(section_opt);
        }

        validate_project_and_section_scope(
            conn,
            existing.project_id.as_deref(),
            existing.section_id.as_deref(),
        )?;

        let now = utc_now_iso();
        existing.updated_at = now.clone();

        let tx = conn.transaction()?;
        task_queries::update_task_record(&tx, &existing)?;

        if existing.project_id != prev_project_id {
            let descendants = task_queries::select_descendant_ids(&tx, &existing.id)?;
            if !descendants.is_empty() {
                task_queries::update_tree_project_and_section(
                    &tx,
                    &descendants,
                    existing.project_id.as_deref(),
                    existing.section_id.as_deref(),
                    &now,
                )?;
            }
        }

        if let Some(ref label_ids) = input.label_ids {
            sync_task_labels(&tx, &existing.id, label_ids, &now)?;
        }

        if existing.priority != prev_priority {
            record_activity(
                &tx,
                &existing.id,
                "priority_changed",
                format!("Changed priority from P{} to P{}", prev_priority, existing.priority),
                &now,
            )?;
        }
        if existing.due_date != prev_due_date {
            let label = existing
                .due_date
                .clone()
                .unwrap_or_else(|| "None".to_string());
            record_activity(
                &tx,
                &existing.id,
                "due_date_changed",
                format!("Updated due date to {}", label),
                &now,
            )?;
        }
        if existing.title != prev_title
            || (existing.priority == prev_priority && existing.due_date == prev_due_date)
        {
            record_activity(&tx, &existing.id, "updated", "Updated task details", &now)?;
        }

        let updated = task_queries::select_task_by_id(&tx, &existing.id)?
            .ok_or(TaskServiceError::Database)?;

        if updated.due_date != prev_due_date || updated.due_time != prev_due_time {
            let rem_now = reminder_calculator::utc_now_iso();
            reminder_manager::recalculate_relative_reminders_for_task_on_conn(
                &tx, &updated, &rem_now,
            )?;
        }

        tx.commit()?;
        Ok(updated)
    })
}

pub fn move_task_to_project(
    db: &DatabaseState,
    task_id: &str,
    project_id: Option<String>,
    section_id: Option<String>,
) -> Result<Task, TaskServiceError> {
    let next_project_id = normalize_optional_text(project_id);
    let next_section_id = if next_project_id.is_some() {
        normalize_optional_text(section_id)
    } else {
        None
    };

    db.with_connection(|conn| {
        let task = task_queries::select_task_by_id(conn, task_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;
        if task.deleted_at.is_some() {
            return Err(TaskServiceError::Validation(
                "Cannot move a deleted task. Restore it first.".to_string(),
            ));
        }

        validate_project_and_section_scope(
            conn,
            next_project_id.as_deref(),
            next_section_id.as_deref(),
        )?;

        let mut tree_ids = vec![task.id.clone()];
        tree_ids.extend(task_queries::select_descendant_ids(conn, &task.id)?);

        let now = utc_now_iso();
        let tx = conn.transaction()?;
        task_queries::update_tree_project_and_section(
            &tx,
            &tree_ids,
            next_project_id.as_deref(),
            next_section_id.as_deref(),
            &now,
        )?;

        let destination_label = match next_project_id {
            Some(ref pid) => project_queries::select_project_by_id(&tx, pid)?
                .map(|p| p.name)
                .unwrap_or_else(|| "Project".to_string()),
            None => "Inbox".to_string(),
        };
        record_activity(
            &tx,
            &task.id,
            "moved",
            format!("Moved task to {}", destination_label),
            &now,
        )?;

        let updated = task_queries::select_task_by_id(&tx, &task.id)?
            .ok_or(TaskServiceError::Database)?;
        tx.commit()?;
        Ok(updated)
    })
}

pub fn move_task_to_section(
    db: &DatabaseState,
    task_id: &str,
    section_id: Option<String>,
) -> Result<Task, TaskServiceError> {
    let next_section_id = normalize_optional_text(section_id);

    db.with_connection(|conn| {
        let task = task_queries::select_task_by_id(conn, task_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;
        if task.deleted_at.is_some() {
            return Err(TaskServiceError::Validation(
                "Cannot move a deleted task. Restore it first.".to_string(),
            ));
        }

        validate_project_and_section_scope(
            conn,
            task.project_id.as_deref(),
            next_section_id.as_deref(),
        )?;

        let mut tree_ids = vec![task.id.clone()];
        tree_ids.extend(task_queries::select_descendant_ids(conn, &task.id)?);

        let now = utc_now_iso();
        let tx = conn.transaction()?;
        task_queries::update_tree_section(&tx, &tree_ids, next_section_id.as_deref(), &now)?;
        record_activity(&tx, &task.id, "moved_section", "Updated task section", &now)?;

        let updated = task_queries::select_task_by_id(&tx, &task.id)?
            .ok_or(TaskServiceError::Database)?;
        tx.commit()?;
        Ok(updated)
    })
}

pub fn complete_task(db: &DatabaseState, id: &str) -> Result<Task, TaskServiceError> {
    db.with_connection(|conn| {
        let mut task = task_queries::select_task_by_id(conn, id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;

        if task.deleted_at.is_some() {
            return Err(TaskServiceError::Validation(
                "Cannot complete a deleted task. Restore it first.".to_string(),
            ));
        }

        let now = utc_now_iso();
        task.status = TaskStatus::Completed;
        task.completed_at = Some(now.clone());
        task.updated_at = now.clone();

        let tx = conn.transaction()?;
        task_queries::update_task_record(&tx, &task)?;
        let rem_now = reminder_calculator::utc_now_iso();
        reminder_manager::cancel_pending_reminders_for_task_on_conn(&tx, &task.id, &rem_now)?;
        record_activity(
            &tx,
            &task.id,
            "completed",
            format!("Completed \"{}\"", task.title),
            &now,
        )?;
        let updated = task_queries::select_task_by_id(&tx, &task.id)?
            .ok_or(TaskServiceError::Database)?;
        tx.commit()?;
        Ok(updated)
    })
}

pub fn reopen_task(db: &DatabaseState, id: &str) -> Result<Task, TaskServiceError> {
    db.with_connection(|conn| {
        let mut task = task_queries::select_task_by_id(conn, id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;

        let now = utc_now_iso();
        task.status = TaskStatus::Todo;
        task.completed_at = None;
        task.updated_at = now.clone();

        let tx = conn.transaction()?;
        task_queries::update_task_record(&tx, &task)?;
        record_activity(
            &tx,
            &task.id,
            "reopened",
            format!("Reopened \"{}\"", task.title),
            &now,
        )?;
        let updated = task_queries::select_task_by_id(&tx, &task.id)?
            .ok_or(TaskServiceError::Database)?;
        tx.commit()?;
        Ok(updated)
    })
}

pub fn delete_task(db: &DatabaseState, id: &str) -> Result<(), TaskServiceError> {
    db.with_connection(|conn| {
        let task = task_queries::select_task_by_id(conn, id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;

        let mut ids_to_delete = vec![task.id.clone()];
        let descendants = task_queries::select_descendant_ids(conn, &task.id)?;
        ids_to_delete.extend(descendants);

        let now = utc_now_iso();
        let rem_now = reminder_calculator::utc_now_iso();
        let tx = conn.transaction()?;
        task_queries::soft_delete_tree(&tx, &ids_to_delete, &now)?;
        for del_id in &ids_to_delete {
            reminder_manager::soft_delete_reminders_for_task_on_conn(&tx, del_id, &rem_now)?;
        }
        record_activity(
            &tx,
            &task.id,
            "deleted",
            format!("Moved \"{}\" to Trash", task.title),
            &now,
        )?;
        tx.commit()?;
        Ok(())
    })
}

pub fn restore_task(db: &DatabaseState, id: &str) -> Result<Task, TaskServiceError> {
    db.with_connection(|conn| {
        let task = task_queries::select_task_by_id(conn, id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;

        if let Some(ref pid) = task.parent_task_id {
            if let Some(parent) = task_queries::select_task_by_id(conn, pid)? {
                if parent.deleted_at.is_some() {
                    return Err(TaskServiceError::Validation(
                        "Restore the parent task to restore this subtask.".to_string(),
                    ));
                }
            }
        }

        let mut ids_to_restore = vec![task.id.clone()];
        let descendants = task_queries::select_descendant_ids(conn, &task.id)?;
        ids_to_restore.extend(descendants);

        let now = utc_now_iso();
        let tx = conn.transaction()?;
        task_queries::restore_tree(&tx, &ids_to_restore, &now)?;

        // If the original project was deleted, safely move restored task tree to Inbox
        if let Some(ref proj_id) = task.project_id {
            let project_missing_or_deleted = project_queries::select_project_by_id(&tx, proj_id)?
                .map(|p| p.deleted_at.is_some())
                .unwrap_or(true);
            if project_missing_or_deleted {
                task_queries::update_tree_project_and_section(
                    &tx,
                    &ids_to_restore,
                    None,
                    None,
                    &now,
                )?;
            } else if let Some(ref sec_id) = task.section_id {
                if section_queries::select_section_by_id(&tx, sec_id)?.is_none() {
                    task_queries::update_tree_section(&tx, &ids_to_restore, None, &now)?;
                }
            }
        }

        record_activity(
            &tx,
            &task.id,
            "restored",
            format!("Restored \"{}\" from Trash", task.title),
            &now,
        )?;
        let restored = task_queries::select_task_by_id(&tx, &task.id)?
            .ok_or(TaskServiceError::Database)?;
        tx.commit()?;
        Ok(restored)
    })
}

pub fn permanently_delete_task(db: &DatabaseState, id: &str) -> Result<(), TaskServiceError> {
    db.with_connection(|conn| {
        let tx = conn.transaction()?;
        let affected = task_queries::permanently_delete_by_id(&tx, id)?;
        if affected == 0 {
            return Err(TaskServiceError::NotFound("Task not found.".to_string()));
        }
        tx.commit()?;
        Ok(())
    })
}

pub fn create_subtask(
    db: &DatabaseState,
    input: CreateSubtaskInput,
) -> Result<Task, TaskServiceError> {
    create_task(
        db,
        CreateTaskInput {
            title: input.title,
            description: input.description,
            priority: input.priority,
            due_date: input.due_date,
            due_time: input.due_time,
            deadline: None,
            estimated_duration: None,
            is_favorite: Some(false),
            parent_task_id: Some(input.parent_task_id),
            project_id: None,
            section_id: None,
            subtasks: None,
            label_ids: None,
            reminders: None,
        },
    )
}

pub fn get_subtasks(db: &DatabaseState, parent_task_id: &str) -> Result<Vec<Task>, TaskServiceError> {
    db.with_connection(|conn| Ok(task_queries::select_subtasks(conn, parent_task_id)?))
}

pub fn update_subtask(
    db: &DatabaseState,
    input: UpdateSubtaskInput,
) -> Result<Task, TaskServiceError> {
    update_task(
        db,
        UpdateTaskInput {
            id: input.id,
            title: input.title,
            description: input.description,
            priority: input.priority,
            due_date: input.due_date,
            due_time: input.due_time,
            deadline: None,
            estimated_duration: None,
            is_favorite: input.is_favorite,
            parent_task_id: None,
            project_id: None,
            section_id: None,
            label_ids: None,
        },
    )
}

pub fn reorder_tasks(db: &DatabaseState, input: ReorderTasksInput) -> Result<(), TaskServiceError> {
    db.with_connection(|conn| {
        let now = utc_now_iso();
        let tx = conn.transaction()?;
        task_queries::update_positions(&tx, &input.task_ids, input.parent_task_id.as_deref(), &now)?;
        tx.commit()?;
        Ok(())
    })
}

pub fn search_tasks(db: &DatabaseState, query: &str) -> Result<SearchTasksResponse, TaskServiceError> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(SearchTasksResponse {
            todo: Vec::new(),
            completed: Vec::new(),
        });
    }

    db.with_connection(|conn| {
        let all = task_queries::search_tasks(conn, trimmed)?;
        let mut todo = Vec::new();
        let mut completed = Vec::new();
        for task in all {
            match task.status {
                TaskStatus::Todo => todo.push(task),
                TaskStatus::Completed => completed.push(task),
            }
        }
        Ok(SearchTasksResponse {todo, completed})
    })
}

pub(crate) fn clone_task_recursive_into_scope(
    conn: &Connection,
    source_id: &str,
    new_parent_id: Option<String>,
    target_project_id: Option<String>,
    target_section_id: Option<String>,
    now: &str,
    is_root: bool,
    rename_copy: bool,
) -> Result<String, TaskServiceError> {
    let source = task_queries::select_task_by_id(conn, source_id)?
        .ok_or_else(|| TaskServiceError::NotFound("Task to duplicate not found.".to_string()))?;

    let new_id = Uuid::new_v4().to_string();
    let new_title = if is_root && rename_copy {
        format!("{} (Copy)", source.title)
    } else {
        source.title.clone()
    };

    let position = if is_root {
        task_queries::next_position(conn, new_parent_id.as_deref())?
    } else {
        source.position
    };

    let cloned = Task {
        id: new_id.clone(),
        title: new_title,
        description: source.description.clone(),
        priority: source.priority,
        status: TaskStatus::Todo,
        due_date: source.due_date.clone(),
        due_time: source.due_time.clone(),
        deadline: source.deadline.clone(),
        estimated_duration: source.estimated_duration,
        actual_duration: 0,
        parent_task_id: new_parent_id,
        project_id: target_project_id.clone(),
        section_id: target_section_id.clone(),
        position,
        is_favorite: source.is_favorite,
        is_archived: false,
        created_at: now.to_string(),
        updated_at: now.to_string(),
        completed_at: None,
        deleted_at: None,
        recurrence_rule_id: None,
        occurrence_date: None,
        is_recurring: false,
        recurrence_summary: None,
        is_recurrence_modified: false,
        subtask_count: 0,
        completed_subtask_count: 0,
        labels: Vec::new(),
    };

    task_queries::insert_task(conn, &cloned)?;
    label_queries::copy_task_labels(conn, &source.id, &new_id, now)?;

    let children = task_queries::select_subtasks(conn, source_id)?;
    for child in children {
        clone_task_recursive_into_scope(
            conn,
            &child.id,
            Some(new_id.clone()),
            target_project_id.clone(),
            target_section_id.clone(),
            now,
            false,
            false,
        )?;
    }

    Ok(new_id)
}

pub fn duplicate_task(db: &DatabaseState, id: &str) -> Result<Task, TaskServiceError> {
    db.with_connection(|conn| {
        let source = task_queries::select_task_by_id(conn, id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;

        let now = utc_now_iso();
        let tx = conn.transaction()?;
        let new_id = clone_task_recursive_into_scope(
            &tx,
            &source.id,
            source.parent_task_id.clone(),
            source.project_id.clone(),
            source.section_id.clone(),
            &now,
            true,
            true,
        )?;
        record_activity(
            &tx,
            &new_id,
            "created",
            format!("Duplicated from \"{}\"", source.title),
            &now,
        )?;
        let duplicated = task_queries::select_task_by_id(&tx, &new_id)?
            .ok_or(TaskServiceError::Database)?;
        tx.commit()?;
        Ok(duplicated)
    })
}

pub fn get_task_activity(
    db: &DatabaseState,
    task_id: &str,
) -> Result<Vec<TaskActivity>, TaskServiceError> {
    db.with_connection(|conn| Ok(task_queries::select_task_activity(conn, task_id)?))
}

pub fn get_tasks_by_date_range(
    db: &DatabaseState,
    start_date: &str,
    end_date: &str,
    include_completed: Option<bool>,
) -> Result<Vec<Task>, TaskServiceError> {
    let start = validate_date_opt(Some(start_date.to_string()), "Start date")?
        .ok_or_else(|| TaskServiceError::Validation("Start date is required.".to_string()))?;
    let end = validate_date_opt(Some(end_date.to_string()), "End date")?
        .ok_or_else(|| TaskServiceError::Validation("End date is required.".to_string()))?;
    if end < start {
        return Err(TaskServiceError::Validation(
            "End date must be on or after start date.".to_string(),
        ));
    }
    db.with_connection(|conn| {
        Ok(task_queries::select_tasks_by_date_range(
            conn,
            &start,
            &end,
            include_completed.unwrap_or(true),
        )?)
    })
}

pub fn get_upcoming_tasks(
    db: &DatabaseState,
    today_override: Option<&str>,
    limit: Option<i64>,
    offset: Option<i64>,
) -> Result<Vec<Task>, TaskServiceError> {
    let today = match today_override {
        Some(date) => {
            validate_date_opt(Some(date.to_string()), "Date")?.unwrap_or_else(local_today_ymd)
        }
        None => local_today_ymd(),
    };
    let clamped_limit = limit.unwrap_or(500).clamp(1, 2000);
    let safe_offset = offset.unwrap_or(0).max(0);
    db.with_connection(|conn| {
        Ok(task_queries::select_upcoming_tasks(
            conn,
            &today,
            clamped_limit,
            safe_offset,
        )?)
    })
}

pub fn get_overdue_tasks(
    db: &DatabaseState,
    today_override: Option<&str>,
) -> Result<Vec<Task>, TaskServiceError> {
    let today = match today_override {
        Some(date) => {
            validate_date_opt(Some(date.to_string()), "Date")?.unwrap_or_else(local_today_ymd)
        }
        None => local_today_ymd(),
    };
    db.with_connection(|conn| Ok(task_queries::select_overdue_tasks(conn, &today)?))
}

pub fn get_completed_tasks_by_date(
    db: &DatabaseState,
    limit: Option<i64>,
    offset: Option<i64>,
    date_group: Option<&str>,
    search: Option<&str>,
    today_override: Option<&str>,
) -> Result<TaskViewPageResult, TaskServiceError> {
    let today_str = match today_override {
        Some(date) => {
            validate_date_opt(Some(date.to_string()), "Date")?.unwrap_or_else(local_today_ymd)
        }
        None => local_today_ymd(),
    };
    let today_naive = NaiveDate::parse_from_str(&today_str, "%Y-%m-%d")
        .unwrap_or_else(|_| Local::now().date_naive());

    let (start_local, end_local): (Option<String>, Option<String>) = match date_group {
        Some("today") => (Some(today_str.clone()), Some(today_str.clone())),
        Some("yesterday") => {
            let yest = (today_naive - Duration::days(1)).format("%Y-%m-%d").to_string();
            (Some(yest.clone()), Some(yest))
        }
        Some("previous_7_days") => {
            let start = (today_naive - Duration::days(7)).format("%Y-%m-%d").to_string();
            let end = (today_naive - Duration::days(2)).format("%Y-%m-%d").to_string();
            (Some(start), Some(end))
        }
        Some("previous_30_days") => {
            let start = (today_naive - Duration::days(30)).format("%Y-%m-%d").to_string();
            let end = (today_naive - Duration::days(8)).format("%Y-%m-%d").to_string();
            (Some(start), Some(end))
        }
        Some("older") => {
            let end = (today_naive - Duration::days(31)).format("%Y-%m-%d").to_string();
            (None, Some(end))
        }
        _ => (None, None),
    };

    let clamped_limit = limit.unwrap_or(100).clamp(1, 500);
    let safe_offset = offset.unwrap_or(0).max(0);

    db.with_connection(|conn| {
        Ok(task_queries::select_completed_tasks_paginated(
            conn,
            clamped_limit,
            safe_offset,
            search,
            start_local.as_deref(),
            end_local.as_deref(),
        )?)
    })
}

pub fn get_task_view_data(
    db: &DatabaseState,
    query: TaskViewQuery,
) -> Result<TaskViewPageResult, TaskServiceError> {
    let today = match query.today_date.as_deref() {
        Some(date) => {
            validate_date_opt(Some(date.to_string()), "Date")?.unwrap_or_else(local_today_ymd)
        }
        None => local_today_ymd(),
    };
    db.with_connection(|conn| Ok(task_queries::select_task_view_data(conn, &query, &today)?))
}

pub fn bulk_complete_tasks(
    db: &DatabaseState,
    task_ids: Vec<String>,
    completed: bool,
) -> Result<Vec<Task>, TaskServiceError> {
    if task_ids.is_empty() {
        return Ok(Vec::new());
    }
    let now = utc_now_iso();
    db.with_connection(|conn| {
        let tx = conn.transaction()?;
        task_queries::bulk_set_completed(&tx, &task_ids, completed, &now)?;
        let rem_now = reminder_calculator::utc_now_iso();
        for id in &task_ids {
            if completed {
                reminder_manager::cancel_pending_reminders_for_task_on_conn(&tx, id, &rem_now)?;
            }
            if let Some(task) = task_queries::select_task_by_id(&tx, id)? {
                let (event_type, desc) = if completed {
                    ("completed", format!("Completed \"{}\"", task.title))
                } else {
                    ("reopened", format!("Reopened \"{}\"", task.title))
                };
                record_activity(&tx, id, event_type, desc, &now)?;
            }
        }
        let mut updated = Vec::with_capacity(task_ids.len());
        for id in &task_ids {
            if let Some(task) = task_queries::select_task_by_id(&tx, id)? {
                updated.push(task);
            }
        }
        tx.commit()?;
        Ok(updated)
    })
}

pub fn bulk_update_tasks(
    db: &DatabaseState,
    input: BulkUpdateTasksInput,
) -> Result<Vec<Task>, TaskServiceError> {
    if input.task_ids.is_empty() {
        return Ok(Vec::new());
    }

    if let Some(priority) = input.priority {
        validate_priority(priority)?;
    }

    let validated_due_date = match input.due_date {
        Some(opt) => Some(validate_date_opt(opt, "Due date")?),
        None => None,
    };

    let normalized_project_opt = input
        .project_id
        .map(|opt| normalize_optional_text(opt));
    let normalized_section_opt = input
        .section_id
        .map(|opt| normalize_optional_text(opt));

    db.with_connection(|conn| {
        if let Some(ref proj_opt) = normalized_project_opt {
            let target_sec = normalized_section_opt.as_ref().and_then(|s| s.as_deref());
            validate_project_and_section_scope(conn, proj_opt.as_deref(), target_sec)?;
        }

        let now = utc_now_iso();
        let tx = conn.transaction()?;

        for id in &input.task_ids {
            let mut existing = match task_queries::select_task_by_id(&tx, id)? {
                Some(t) if t.deleted_at.is_none() => t,
                _ => continue,
            };

            if let Some(priority) = input.priority {
                existing.priority = priority;
            }
            if let Some(ref due_opt) = validated_due_date {
                existing.due_date = due_opt.clone();
            }
            if let Some(ref proj_opt) = normalized_project_opt {
                if &existing.project_id != proj_opt && normalized_section_opt.is_none() {
                    existing.section_id = None;
                }
                existing.project_id = proj_opt.clone();
            }
            if let Some(ref sec_opt) = normalized_section_opt {
                existing.section_id = sec_opt.clone();
            }
            if let Some(archived) = input.is_archived {
                existing.is_archived = archived;
            }

            validate_project_and_section_scope(
                &tx,
                existing.project_id.as_deref(),
                existing.section_id.as_deref(),
            )?;

            existing.updated_at = now.clone();
            task_queries::update_task_record(&tx, &existing)?;

            if validated_due_date.is_some() {
                let rem_now = reminder_calculator::utc_now_iso();
                reminder_manager::recalculate_relative_reminders_for_task_on_conn(
                    &tx,
                    &existing,
                    &rem_now,
                )?;
            }

            if let Some(ref add_labels) = input.add_label_ids {
                for lid in add_labels {
                    let trimmed = lid.trim();
                    if !trimmed.is_empty()
                        && label_queries::select_label_by_id(&tx, trimmed)?.is_some()
                    {
                        label_queries::assign_label_to_task(&tx, &existing.id, trimmed, &now)?;
                    }
                }
            }
            if let Some(ref remove_labels) = input.remove_label_ids {
                for lid in remove_labels {
                    label_queries::remove_label_from_task(&tx, &existing.id, lid.trim())?;
                }
            }
            record_activity(&tx, &existing.id, "updated", "Bulk updated task", &now)?;
        }

        let mut results = Vec::with_capacity(input.task_ids.len());
        for id in &input.task_ids {
            if let Some(task) = task_queries::select_task_by_id(&tx, id)? {
                results.push(task);
            }
        }
        tx.commit()?;
        Ok(results)
    })
}

pub fn bulk_delete_tasks(db: &DatabaseState, task_ids: Vec<String>) -> Result<(), TaskServiceError> {
    if task_ids.is_empty() {
        return Ok(());
    }
    let now = utc_now_iso();
    let rem_now = reminder_calculator::utc_now_iso();
    db.with_connection(|conn| {
        let tx = conn.transaction()?;
        for id in &task_ids {
            if let Some(task) = task_queries::select_task_by_id(&tx, id)? {
                if task.deleted_at.is_some() {
                    continue;
                }
                let mut tree = vec![task.id.clone()];
                tree.extend(task_queries::select_descendant_ids(&tx, &task.id)?);
                task_queries::soft_delete_tree(&tx, &tree, &now)?;
                for del_id in &tree {
                    reminder_manager::soft_delete_reminders_for_task_on_conn(&tx, del_id, &rem_now)?;
                }
                record_activity(
                    &tx,
                    &task.id,
                    "deleted",
                    format!("Moved \"{}\" to Trash", task.title),
                    &now,
                )?;
            }
        }
        tx.commit()?;
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn make_input(title: &str) -> CreateTaskInput {
        CreateTaskInput {
            title: title.to_string(),
            description: None,
            priority: None,
            due_date: None,
            due_time: None,
            deadline: None,
            estimated_duration: None,
            is_favorite: None,
            parent_task_id: None,
            project_id: None,
            section_id: None,
            subtasks: None,
            label_ids: None,
            reminders: None,
        }
    }

    #[test]
    fn test_crud_soft_delete_restore_and_permanent_delete() {
        let db = DatabaseState::initialize_in_memory().expect("db init");

        let created = create_task(&db, make_input("  Write Phase 2 Specs  ")).expect("create");
        assert_eq!(created.title, "Write Phase 2 Specs");
        assert_eq!(created.priority, 4);
        assert_eq!(created.status, TaskStatus::Todo);

        let fetched = get_task(&db, &created.id).expect("read");
        assert_eq!(fetched.id, created.id);

        let updated = update_task(
            &db,
            UpdateTaskInput {
                id: created.id.clone(),
                title: Some("Write SQLite Specs".to_string()),
                description: Some(Some("Detailed description".to_string())),
                priority: Some(1),
                due_date: Some(Some("2026-12-05".to_string())),
                due_time: None,
                deadline: None,
                estimated_duration: Some(Some(45)),
                is_favorite: Some(true),
                parent_task_id: None,
                project_id: None,
                section_id: None,
                label_ids: None,
            },
        )
        .expect("update");
        assert_eq!(updated.title, "Write SQLite Specs");
        assert_eq!(updated.priority, 1);
        assert!(updated.is_favorite);

        delete_task(&db, &created.id).expect("soft delete");
        assert!(get_all_tasks(&db).expect("all").is_empty());
        assert_eq!(get_deleted_tasks(&db).expect("trash").len(), 1);

        let restored = restore_task(&db, &created.id).expect("restore");
        assert!(restored.deleted_at.is_none());
        assert_eq!(get_all_tasks(&db).expect("all").len(), 1);

        permanently_delete_task(&db, &created.id).expect("perm delete");
        assert!(get_task(&db, &created.id).is_err());
    }

    #[test]
    fn test_validation_and_priority_rules() {
        let db = DatabaseState::initialize_in_memory().expect("db init");

        assert!(create_task(&db, make_input("   ")).is_err());

        let mut bad_priority = make_input("Bad Priority");
        bad_priority.priority = Some(9);
        assert!(create_task(&db, bad_priority).is_err());

        let mut bad_date = make_input("Bad Date");
        bad_date.due_date = Some("2026-99-99".to_string());
        assert!(create_task(&db, bad_date).is_err());

        let mut bad_duration = make_input("Bad Duration");
        bad_duration.estimated_duration = Some(-10);
        assert!(create_task(&db, bad_duration).is_err());
    }

    #[test]
    fn test_completion_and_reopen_timestamps() {
        let db = DatabaseState::initialize_in_memory().expect("db init");
        let task = create_task(&db, make_input("Finish review")).expect("create");

        let done = complete_task(&db, &task.id).expect("complete");
        assert_eq!(done.status, TaskStatus::Completed);
        assert!(done.completed_at.is_some());

        let reopened = reopen_task(&db, &task.id).expect("reopen");
        assert_eq!(reopened.status, TaskStatus::Todo);
        assert!(reopened.completed_at.is_none());
    }

    #[test]
    fn test_nested_subtasks_and_circular_prevention() {
        let db = DatabaseState::initialize_in_memory().expect("db init");
        let root = create_task(&db, make_input("Root Task")).expect("root");
        let lvl1 = create_subtask(
            &db,
            CreateSubtaskInput {
                parent_task_id: root.id.clone(),
                title: "Level 1".to_string(),
                description: None,
                priority: Some(2),
                due_date: None,
                due_time: None,
            },
        )
        .expect("lvl1");
        let lvl2 = create_subtask(
            &db,
            CreateSubtaskInput {
                parent_task_id: lvl1.id.clone(),
                title: "Level 2".to_string(),
                description: None,
                priority: None,
                due_date: None,
                due_time: None,
            },
        )
        .expect("lvl2");
        let lvl3 = create_subtask(
            &db,
            CreateSubtaskInput {
                parent_task_id: lvl2.id.clone(),
                title: "Level 3".to_string(),
                description: None,
                priority: None,
                due_date: None,
                due_time: None,
            },
        )
        .expect("lvl3");

        let self_parent = update_task(
            &db,
            UpdateTaskInput {
                id: root.id.clone(),
                title: None,
                description: None,
                priority: None,
                due_date: None,
                due_time: None,
                deadline: None,
                estimated_duration: None,
                is_favorite: None,
                parent_task_id: Some(Some(root.id.clone())),
                project_id: None,
                section_id: None,
                label_ids: None,
            },
        );
        assert!(self_parent.is_err());

        let circular = update_task(
            &db,
            UpdateTaskInput {
                id: root.id.clone(),
                title: None,
                description: None,
                priority: None,
                due_date: None,
                due_time: None,
                deadline: None,
                estimated_duration: None,
                is_favorite: None,
                parent_task_id: Some(Some(lvl3.id.clone())),
                project_id: None,
                section_id: None,
                label_ids: None,
            },
        );
        assert!(circular.is_err());

        delete_task(&db, &root.id).expect("delete root");
        assert!(get_subtasks(&db, &root.id).expect("subs").is_empty());

        restore_task(&db, &root.id).expect("restore root");
        assert_eq!(get_subtasks(&db, &root.id).expect("subs").len(), 1);
        assert_eq!(get_subtasks(&db, &lvl2.id).expect("lvl3").len(), 1);
    }

    #[test]
    fn test_scheduling_and_search_and_duplication() {
        let db = DatabaseState::initialize_in_memory().expect("db init");

        let mut overdue = make_input("Overdue task");
        overdue.due_date = Some("2026-12-01".to_string());
        let overdue_t = create_task(&db, overdue).expect("overdue");

        let mut due_today = make_input("Today task");
        due_today.due_date = Some("2026-12-05".to_string());
        due_today.subtasks = Some(vec!["Step A".to_string(), "Step B".to_string()]);
        let today_t = create_task(&db, due_today).expect("today");

        let anytime_t = create_task(&db, make_input("Anytime task")).expect("anytime");
        assert_eq!(get_anytime_tasks(&db).expect("anytime").len(), 1);

        let today_res = get_today_tasks(&db, Some("2026-12-05")).expect("today query");
        assert_eq!(today_res.overdue.len(), 1);
        assert_eq!(today_res.overdue[0].id, overdue_t.id);
        assert_eq!(today_res.due_today.len(), 1);
        assert_eq!(today_res.due_today[0].id, today_t.id);

        let search = search_tasks(&db, "anytime").expect("search");
        assert_eq!(search.todo.len(), 1);
        assert_eq!(search.todo[0].id, anytime_t.id);

        complete_task(&db, &today_t.id).expect("complete today");
        let dup = duplicate_task(&db, &today_t.id).expect("duplicate");
        assert_ne!(dup.id, today_t.id);
        assert_eq!(dup.status, TaskStatus::Todo);
        assert!(dup.completed_at.is_none());
        assert_eq!(dup.subtask_count, 2);

        let activity = get_task_activity(&db, &today_t.id).expect("activity");
        assert!(activity.len() >= 2);
    }

    #[test]
    fn test_sqlite_file_persistence_across_restart() {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("time")
            .as_nanos();
        let temp_path = std::env::temp_dir().join(format!("taskora_phase2_test_{nanos}.db"));

        let created_id = {
            let db = DatabaseState::initialize(&temp_path).expect("open db 1");
            let task = create_task(&db, make_input("Persistent task")).expect("create");
            task.id
        };

        {
            let db_reopened = DatabaseState::initialize(&temp_path).expect("open db 2");
            let fetched = get_task(&db_reopened, &created_id).expect("read after restart");
            assert_eq!(fetched.title, "Persistent task");
        }

        let _ = std::fs::remove_file(&temp_path);
    }

    #[test]
    fn test_phase4_bulk_operations_date_range_and_pagination() {
        let db = DatabaseState::initialize_in_memory().expect("db init");
        let mut ids = Vec::new();
        for idx in 0..5 {
            let mut input = make_input(&format!("Bulk Task {idx}"));
            input.due_date = Some(format!("2026-12-1{}", idx));
            let created = create_task(&db, input).expect("create");
            ids.push(created.id);
        }

        let range = get_tasks_by_date_range(&db, "2026-12-10", "2026-12-12", Some(true))
            .expect("date range");
        assert_eq!(range.len(), 3);

        let completed = bulk_complete_tasks(&db, ids[0..2].to_vec(), true).expect("bulk complete");
        assert_eq!(completed.len(), 2);
        assert!(completed.iter().all(|t| t.status == TaskStatus::Completed));

        let updated = bulk_update_tasks(
            &db,
            BulkUpdateTasksInput {
                task_ids: ids[2..4].to_vec(),
                priority: Some(1),
                due_date: Some(Some("2026-12-20".to_string())),
                project_id: None,
                section_id: None,
                add_label_ids: None,
                remove_label_ids: None,
                is_archived: None,
            },
        )
        .expect("bulk update");
        assert_eq!(updated.len(), 2);
        assert!(updated.iter().all(|t| t.priority == 1 && t.due_date.as_deref() == Some("2026-12-20")));

        let page1 = get_task_view_data(
            &db,
            TaskViewQuery {
                scope: None,
                project_id: None,
                label_id: None,
                status: None,
                priority: None,
                search: None,
                include_completed: Some(true),
                today_date: Some("2026-12-06".to_string()),
                limit: Some(2),
                offset: Some(0),
                sort_by: Some("title".to_string()),
                sort_direction: Some("asc".to_string()),
            },
        )
        .expect("page1");
        assert_eq!(page1.total_count, 5);
        assert_eq!(page1.items.len(), 2);
        assert!(page1.has_more);

        bulk_delete_tasks(&db, ids[4..5].to_vec()).expect("bulk delete");
        assert_eq!(get_all_tasks(&db).expect("remaining").len(), 4);
    }
}

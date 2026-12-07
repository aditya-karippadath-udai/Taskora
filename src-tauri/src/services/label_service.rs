use chrono::Utc;
use thiserror::Error;
use uuid::Uuid;

use crate::database::queries::{label_queries, task_queries};
use crate::database::{DatabaseError, DatabaseState};
use crate::models::{CreateLabelInput, Label, Task, UpdateLabelInput};

#[derive(Debug, Error)]
pub enum LabelServiceError {
    #[error("{0}")]
    Validation(String),
    #[error("{0}")]
    NotFound(String),
    #[error("A database error occurred while processing the label request.")]
    Database,
}

impl From<DatabaseError> for LabelServiceError {
    fn from(_: DatabaseError) -> Self {
        LabelServiceError::Database
    }
}

impl From<rusqlite::Error> for LabelServiceError {
    fn from(_: rusqlite::Error) -> Self {
        LabelServiceError::Database
    }
}

fn utc_now_iso() -> String {
    Utc::now().to_rfc3339()
}

fn validate_label_name(raw: &str) -> Result<String, LabelServiceError> {
    let trimmed = raw.trim().to_string();
    if trimmed.is_empty() {
        return Err(LabelServiceError::Validation(
            "Label name cannot be empty.".to_string(),
        ));
    }
    if trimmed.chars().count() > 100 {
        return Err(LabelServiceError::Validation(
            "Label name cannot exceed 100 characters.".to_string(),
        ));
    }
    Ok(trimmed)
}

fn validate_hex_color(raw: Option<String>) -> Result<String, LabelServiceError> {
    let color = raw
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "#3B82F6".to_string());

    let valid = color.len() == 7
        && color.starts_with('#')
        && color.chars().skip(1).all(|c| c.is_ascii_hexdigit());

    if !valid {
        return Err(LabelServiceError::Validation(
            "Label color must be a valid 6-digit hex code (e.g. #3B82F6).".to_string(),
        ));
    }
    Ok(color.to_uppercase())
}

fn normalize_optional_text(raw: Option<String>) -> Option<String> {
    raw.and_then(|value| {
        let trimmed = value.trim().to_string();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        }
    })
}

pub fn create_label(
    db: &DatabaseState,
    input: CreateLabelInput,
) -> Result<Label, LabelServiceError> {
    let name = validate_label_name(&input.name)?;
    let color = validate_hex_color(input.color)?;
    let description = normalize_optional_text(input.description);

    db.with_connection(|conn| {
        if label_queries::label_name_exists(conn, &name, None)? {
            return Err(LabelServiceError::Validation(format!(
                "A label named \"{}\" already exists.",
                name
            )));
        }

        let now = utc_now_iso();
        let label = Label {
            id: Uuid::new_v4().to_string(),
            name,
            color,
            description,
            created_at: now.clone(),
            updated_at: now,
            task_count: 0,
        };

        let tx = conn.transaction()?;
        label_queries::insert_label(&tx, &label)?;
        let persisted = label_queries::select_label_by_id(&tx, &label.id)?
            .ok_or(LabelServiceError::Database)?;
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(persisted)
    })
}

pub fn get_labels(db: &DatabaseState) -> Result<Vec<Label>, LabelServiceError> {
    db.with_connection(|conn| Ok(label_queries::select_all_labels(conn)?))
}

pub fn update_label(
    db: &DatabaseState,
    input: UpdateLabelInput,
) -> Result<Label, LabelServiceError> {
    db.with_connection(|conn| {
        let mut existing = label_queries::select_label_by_id(conn, &input.id)?
            .ok_or_else(|| LabelServiceError::NotFound("Label not found.".to_string()))?;

        if let Some(name_raw) = input.name {
            let next_name = validate_label_name(&name_raw)?;
            if label_queries::label_name_exists(conn, &next_name, Some(&existing.id))? {
                return Err(LabelServiceError::Validation(format!(
                    "A label named \"{}\" already exists.",
                    next_name
                )));
            }
            existing.name = next_name;
        }
        if let Some(color_raw) = input.color {
            existing.color = validate_hex_color(Some(color_raw))?;
        }
        if let Some(desc_opt) = input.description {
            existing.description = normalize_optional_text(desc_opt);
        }

        existing.updated_at = utc_now_iso();

        let tx = conn.transaction()?;
        label_queries::update_label_record(&tx, &existing)?;
        let updated = label_queries::select_label_by_id(&tx, &existing.id)?
            .ok_or(LabelServiceError::Database)?;
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(updated)
    })
}

pub fn delete_label(db: &DatabaseState, id: &str) -> Result<(), LabelServiceError> {
    db.with_connection(|conn| {
        let tx = conn.transaction()?;
        let affected = label_queries::delete_label_by_id(&tx, id)?;
        if affected == 0 {
            return Err(LabelServiceError::NotFound("Label not found.".to_string()));
        }
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(())
    })
}

pub fn assign_label_to_task(
    db: &DatabaseState,
    task_id: &str,
    label_id: &str,
) -> Result<Task, LabelServiceError> {
    db.with_connection(|conn| {
        let task = task_queries::select_task_by_id(conn, task_id)?
            .ok_or_else(|| LabelServiceError::NotFound("Task not found.".to_string()))?;
        if task.deleted_at.is_some() {
            return Err(LabelServiceError::Validation(
                "Cannot assign a label to a deleted task.".to_string(),
            ));
        }

        if label_queries::select_label_by_id(conn, label_id)?.is_none() {
            return Err(LabelServiceError::NotFound("Label not found.".to_string()));
        }

        let now = utc_now_iso();
        let tx = conn.transaction()?;
        label_queries::assign_label_to_task(&tx, task_id, label_id, &now)?;
        let updated = task_queries::select_task_by_id(&tx, task_id)?
            .ok_or(LabelServiceError::Database)?;
        tx.commit()?;
        Ok(updated)
    })
}

pub fn remove_label_from_task(
    db: &DatabaseState,
    task_id: &str,
    label_id: &str,
) -> Result<Task, LabelServiceError> {
    db.with_connection(|conn| {
        if task_queries::select_task_by_id(conn, task_id)?.is_none() {
            return Err(LabelServiceError::NotFound("Task not found.".to_string()));
        }

        let tx = conn.transaction()?;
        label_queries::remove_label_from_task(&tx, task_id, label_id)?;
        let updated = task_queries::select_task_by_id(&tx, task_id)?
            .ok_or(LabelServiceError::Database)?;
        tx.commit()?;
        Ok(updated)
    })
}

pub fn get_tasks_by_label(db: &DatabaseState, label_id: &str) -> Result<Vec<Task>, LabelServiceError> {
    db.with_connection(|conn| {
        if label_queries::select_label_by_id(conn, label_id)?.is_none() {
            return Err(LabelServiceError::NotFound("Label not found.".to_string()));
        }
        Ok(task_queries::select_tasks_by_label(conn, label_id)?)
    })
}

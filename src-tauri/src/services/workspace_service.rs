use std::collections::HashMap;

use chrono::{Duration, Local, NaiveDate, Utc};
use thiserror::Error;
use uuid::Uuid;

use crate::database::queries::{project_queries, task_queries, workspace_queries};
use crate::database::{DatabaseError, DatabaseState};
use crate::models::{
    CreateSavedFilterInput, DashboardSummary, FavoriteItemsResponse, RecentSearchItem, SavedFilter,
    UpdateSavedFilterInput, ViewPreferences,
};

#[derive(Debug, Error)]
pub enum WorkspaceServiceError {
    #[error("{0}")]
    Validation(String),
    #[error("{0}")]
    NotFound(String),
    #[error("A database error occurred while processing the workspace request.")]
    Database,
}

impl From<DatabaseError> for WorkspaceServiceError {
    fn from(_: DatabaseError) -> Self {
        WorkspaceServiceError::Database
    }
}

impl From<rusqlite::Error> for WorkspaceServiceError {
    fn from(_: rusqlite::Error) -> Self {
        WorkspaceServiceError::Database
    }
}

fn utc_now_iso() -> String {
    Utc::now().to_rfc3339()
}

fn local_today_ymd() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

fn validate_ymd(raw: Option<&str>) -> Result<String, WorkspaceServiceError> {
    match raw.map(str::trim).filter(|s| !s.is_empty()) {
        Some(value) => {
            NaiveDate::parse_from_str(value, "%Y-%m-%d").map_err(|_| {
                WorkspaceServiceError::Validation(
                    "Date must be a valid YYYY-MM-DD calendar date.".to_string(),
                )
            })?;
            Ok(value.to_string())
        }
        None => Ok(local_today_ymd()),
    }
}

fn validate_hex_color(raw: Option<String>) -> Result<String, WorkspaceServiceError> {
    let color = raw
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "#3B82F6".to_string());

    let valid = color.len() == 7
        && color.starts_with('#')
        && color.chars().skip(1).all(|c| c.is_ascii_hexdigit());

    if !valid {
        return Err(WorkspaceServiceError::Validation(
            "Filter color must be a valid 6-digit hex code.".to_string(),
        ));
    }
    Ok(color.to_uppercase())
}

pub fn get_dashboard_summary(
    db: &DatabaseState,
    today_override: Option<&str>,
) -> Result<DashboardSummary, WorkspaceServiceError> {
    let today_str = validate_ymd(today_override)?;
    let today_naive = NaiveDate::parse_from_str(&today_str, "%Y-%m-%d")
        .map_err(|_| WorkspaceServiceError::Validation("Invalid today date.".to_string()))?;

    let mut week_days = Vec::with_capacity(7);
    for offset in (0..7).rev() {
        let day = today_naive - Duration::days(offset);
        week_days.push((
            day.format("%Y-%m-%d").to_string(),
            day.format("%a").to_string(),
        ));
    }
    let prev_week_start = (today_naive - Duration::days(13))
        .format("%Y-%m-%d")
        .to_string();
    let prev_week_end = (today_naive - Duration::days(7))
        .format("%Y-%m-%d")
        .to_string();

    db.with_connection(|conn| {
        Ok(workspace_queries::select_dashboard_summary(
            conn,
            &today_str,
            &week_days,
            &prev_week_start,
            &prev_week_end,
        )?)
    })
}

pub fn get_favorite_items(db: &DatabaseState) -> Result<FavoriteItemsResponse, WorkspaceServiceError> {
    db.with_connection(|conn| {
        let projects = project_queries::select_favorite_projects(conn)?;
        let tasks = task_queries::select_favorite_tasks(conn)?;
        let filters = workspace_queries::select_favorite_filters(conn)?;
        Ok(FavoriteItemsResponse {
            projects,
            tasks,
            filters,
        })
    })
}

pub fn get_recent_searches(
    db: &DatabaseState,
) -> Result<Vec<RecentSearchItem>, WorkspaceServiceError> {
    db.with_connection(|conn| Ok(workspace_queries::select_recent_searches(conn, 10)?))
}

pub fn save_recent_search(
    db: &DatabaseState,
    query: &str,
) -> Result<Vec<RecentSearchItem>, WorkspaceServiceError> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return get_recent_searches(db);
    }
    let now = utc_now_iso();
    let id = Uuid::new_v4().to_string();
    db.with_connection(|conn| {
        let tx = conn.transaction()?;
        workspace_queries::upsert_recent_search(&tx, &id, trimmed, &now)?;
        let items = workspace_queries::select_recent_searches(&tx, 10)?;
        tx.commit()?;
        Ok(items)
    })
}

pub fn clear_search_history(db: &DatabaseState) -> Result<(), WorkspaceServiceError> {
    db.with_connection(|conn| {
        let tx = conn.transaction()?;
        workspace_queries::clear_recent_searches(&tx)?;
        tx.commit()?;
        Ok(())
    })
}

fn default_view_preferences(scope_key: &str) -> ViewPreferences {
    ViewPreferences {
        scope_key: scope_key.to_string(),
        view_mode: "list".to_string(),
        sort_by: "manual".to_string(),
        sort_direction: "asc".to_string(),
        group_by: "none".to_string(),
        show_completed: true,
        show_descriptions: true,
        density: "comfortable".to_string(),
        show_labels: true,
        show_due_times: true,
        visible_columns: vec![
            "task".to_string(),
            "priority".to_string(),
            "status".to_string(),
            "dueDate".to_string(),
            "project".to_string(),
            "section".to_string(),
            "labels".to_string(),
            "createdAt".to_string(),
        ],
        column_widths: HashMap::new(),
        updated_at: utc_now_iso(),
    }
}

pub fn get_view_preferences(
    db: &DatabaseState,
    scope_key: &str,
) -> Result<ViewPreferences, WorkspaceServiceError> {
    let trimmed = scope_key.trim();
    if trimmed.is_empty() {
        return Err(WorkspaceServiceError::Validation(
            "Scope key cannot be empty.".to_string(),
        ));
    }
    db.with_connection(|conn| {
        Ok(workspace_queries::select_view_preferences(conn, trimmed)?
            .unwrap_or_else(|| default_view_preferences(trimmed)))
    })
}

pub fn save_view_preferences(
    db: &DatabaseState,
    mut prefs: ViewPreferences,
) -> Result<ViewPreferences, WorkspaceServiceError> {
    let trimmed = prefs.scope_key.trim().to_string();
    if trimmed.is_empty() {
        return Err(WorkspaceServiceError::Validation(
            "Scope key cannot be empty.".to_string(),
        ));
    }
    prefs.scope_key = trimmed;
    prefs.view_mode = match prefs.view_mode.as_str() {
        "board" | "table" | "list" => prefs.view_mode,
        _ => "list".to_string(),
    };
    prefs.sort_direction = match prefs.sort_direction.as_str() {
        "desc" => "desc".to_string(),
        _ => "asc".to_string(),
    };
    prefs.density = match prefs.density.as_str() {
        "compact" => "compact".to_string(),
        _ => "comfortable".to_string(),
    };
    prefs.updated_at = utc_now_iso();

    db.with_connection(|conn| {
        let tx = conn.transaction()?;
        workspace_queries::upsert_view_preferences(&tx, &prefs)?;
        tx.commit()?;
        Ok(prefs)
    })
}

pub fn get_saved_filters(db: &DatabaseState) -> Result<Vec<SavedFilter>, WorkspaceServiceError> {
    db.with_connection(|conn| Ok(workspace_queries::select_saved_filters(conn)?))
}

pub fn create_saved_filter(
    db: &DatabaseState,
    input: CreateSavedFilterInput,
) -> Result<SavedFilter, WorkspaceServiceError> {
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err(WorkspaceServiceError::Validation(
            "Filter name cannot be empty.".to_string(),
        ));
    }
    if name.chars().count() > 120 {
        return Err(WorkspaceServiceError::Validation(
            "Filter name cannot exceed 120 characters.".to_string(),
        ));
    }
    let color = validate_hex_color(input.color)?;
    let description = input.description.and_then(|s| {
        let t = s.trim().to_string();
        if t.is_empty() { None } else { Some(t) }
    });

    db.with_connection(|conn| {
        if workspace_queries::saved_filter_name_exists(conn, &name, None)? {
            return Err(WorkspaceServiceError::Validation(format!(
                "A filter named \"{}\" already exists.",
                name
            )));
        }
        let now = utc_now_iso();
        let tx = conn.transaction()?;
        let position = workspace_queries::next_saved_filter_position(&tx)?;
        let filter = SavedFilter {
            id: Uuid::new_v4().to_string(),
            name,
            description,
            filter_json: input.filter_json,
            color,
            is_favorite: input.is_favorite.unwrap_or(false),
            position,
            created_at: now.clone(),
            updated_at: now,
        };
        workspace_queries::insert_saved_filter(&tx, &filter)?;
        tx.commit()?;
        Ok(filter)
    })
}

pub fn update_saved_filter(
    db: &DatabaseState,
    input: UpdateSavedFilterInput,
) -> Result<SavedFilter, WorkspaceServiceError> {
    db.with_connection(|conn| {
        let mut existing = workspace_queries::select_saved_filter_by_id(conn, &input.id)?
            .ok_or_else(|| WorkspaceServiceError::NotFound("Filter not found.".to_string()))?;

        if let Some(name_raw) = input.name {
            let name = name_raw.trim().to_string();
            if name.is_empty() {
                return Err(WorkspaceServiceError::Validation(
                    "Filter name cannot be empty.".to_string(),
                ));
            }
            if workspace_queries::saved_filter_name_exists(conn, &name, Some(&existing.id))? {
                return Err(WorkspaceServiceError::Validation(format!(
                    "A filter named \"{}\" already exists.",
                    name
                )));
            }
            existing.name = name;
        }
        if let Some(desc_opt) = input.description {
            existing.description = desc_opt.and_then(|s| {
                let t = s.trim().to_string();
                if t.is_empty() { None } else { Some(t) }
            });
        }
        if let Some(filter_json) = input.filter_json {
            existing.filter_json = filter_json;
        }
        if let Some(color) = input.color {
            existing.color = validate_hex_color(Some(color))?;
        }
        if let Some(is_favorite) = input.is_favorite {
            existing.is_favorite = is_favorite;
        }
        existing.updated_at = utc_now_iso();

        let tx = conn.transaction()?;
        workspace_queries::update_saved_filter(&tx, &existing)?;
        tx.commit()?;
        Ok(existing)
    })
}

pub fn delete_saved_filter(db: &DatabaseState, id: &str) -> Result<(), WorkspaceServiceError> {
    db.with_connection(|conn| {
        let tx = conn.transaction()?;
        let affected = workspace_queries::delete_saved_filter(&tx, id)?;
        if affected == 0 {
            return Err(WorkspaceServiceError::NotFound("Filter not found.".to_string()));
        }
        tx.commit()?;
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::CreateTaskInput;
    use crate::services::task_service;

    #[test]
    fn test_dashboard_summary_search_history_and_view_preferences() {
        let db = DatabaseState::initialize_in_memory().expect("db init");
        let today = "2026-12-06";

        let t_today = task_service::create_task(
            &db,
            CreateTaskInput {
                title: "Today Task".to_string(),
                description: None,
                priority: Some(1),
                due_date: Some(today.to_string()),
                due_time: None,
                deadline: None,
                estimated_duration: None,
                is_favorite: Some(true),
                parent_task_id: None,
                project_id: None,
                section_id: None,
                subtasks: None,
                label_ids: None,
                reminders: None,
            },
        )
        .expect("today task");

        task_service::complete_task(&db, &t_today.id).expect("complete");

        let summary = get_dashboard_summary(&db, Some(today)).expect("summary");
        assert_eq!(summary.completed_today_count, 1);
        assert_eq!(summary.daily_completions.len(), 7);

        let searches = save_recent_search(&db, "roadmap").expect("save search");
        assert_eq!(searches.len(), 1);
        assert_eq!(searches[0].query, "roadmap");
        clear_search_history(&db).expect("clear history");
        assert!(get_recent_searches(&db).expect("empty searches").is_empty());

        let mut prefs = get_view_preferences(&db, "inbox").expect("default prefs");
        prefs.view_mode = "table".to_string();
        prefs.density = "compact".to_string();
        save_view_preferences(&db, prefs).expect("save prefs");
        let reloaded = get_view_preferences(&db, "inbox").expect("reload prefs");
        assert_eq!(reloaded.view_mode, "table");
        assert_eq!(reloaded.density, "compact");
    }
}

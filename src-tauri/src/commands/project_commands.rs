use tauri::State;

use crate::database::DatabaseState;
use crate::models::{
    CreateProjectInput, DeleteProjectMode, Project, ProjectStatistics, ReorderProjectsInput,
    UpdateProjectInput,
};
use crate::services::project_service;

#[tauri::command]
pub fn create_project(
    db: State<'_, DatabaseState>,
    input: CreateProjectInput,
) -> Result<Project, String> {
    project_service::create_project(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_projects(db: State<'_, DatabaseState>) -> Result<Vec<Project>, String> {
    project_service::get_projects(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_project(db: State<'_, DatabaseState>, id: String) -> Result<Project, String> {
    project_service::get_project(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn update_project(
    db: State<'_, DatabaseState>,
    input: UpdateProjectInput,
) -> Result<Project, String> {
    project_service::update_project(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn delete_project(
    db: State<'_, DatabaseState>,
    id: String,
    mode: DeleteProjectMode,
) -> Result<(), String> {
    project_service::delete_project(&db, &id, mode).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn permanently_delete_project(
    db: State<'_, DatabaseState>,
    id: String,
) -> Result<(), String> {
    project_service::permanently_delete_project(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn duplicate_project(db: State<'_, DatabaseState>, id: String) -> Result<Project, String> {
    project_service::duplicate_project(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn archive_project(db: State<'_, DatabaseState>, id: String) -> Result<Project, String> {
    project_service::archive_project(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn restore_project(db: State<'_, DatabaseState>, id: String) -> Result<Project, String> {
    project_service::restore_project(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn reorder_projects(
    db: State<'_, DatabaseState>,
    input: ReorderProjectsInput,
) -> Result<(), String> {
    project_service::reorder_projects(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn search_projects(
    db: State<'_, DatabaseState>,
    query: String,
) -> Result<Vec<Project>, String> {
    project_service::search_projects(&db, &query).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_project_statistics(
    db: State<'_, DatabaseState>,
    project_id: String,
) -> Result<ProjectStatistics, String> {
    project_service::get_project_statistics(&db, &project_id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_favorite_projects(db: State<'_, DatabaseState>) -> Result<Vec<Project>, String> {
    project_service::get_favorite_projects(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_archived_projects(db: State<'_, DatabaseState>) -> Result<Vec<Project>, String> {
    project_service::get_archived_projects(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_recent_projects(
    db: State<'_, DatabaseState>,
    limit: Option<i64>,
) -> Result<Vec<Project>, String> {
    project_service::get_recent_projects(&db, limit).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn touch_project_access(
    db: State<'_, DatabaseState>,
    project_id: String,
) -> Result<(), String> {
    project_service::touch_project_access(&db, &project_id).map_err(|err| err.to_string())
}

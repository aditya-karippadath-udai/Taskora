use tauri::State;

use crate::database::DatabaseState;
use crate::models::{
    CreateProjectFromTemplateInput, Project, ProjectTemplate, SaveProjectAsTemplateInput,
};
use crate::services::project_service;

#[tauri::command]
pub fn get_project_templates(
    db: State<'_, DatabaseState>,
) -> Result<Vec<ProjectTemplate>, String> {
    project_service::get_project_templates(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn create_project_from_template(
    db: State<'_, DatabaseState>,
    input: CreateProjectFromTemplateInput,
) -> Result<Project, String> {
    project_service::create_project_from_template(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn save_project_as_template(
    db: State<'_, DatabaseState>,
    input: SaveProjectAsTemplateInput,
) -> Result<ProjectTemplate, String> {
    project_service::save_project_as_template(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn delete_project_template(db: State<'_, DatabaseState>, id: String) -> Result<(), String> {
    project_service::delete_project_template(&db, &id).map_err(|err| err.to_string())
}

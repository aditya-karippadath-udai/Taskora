use tauri::State;

use crate::database::DatabaseState;
use crate::models::{CreateSectionInput, ReorderSectionsInput, Section, Task, UpdateSectionInput};
use crate::services::{project_service, task_service};

#[tauri::command]
pub fn create_section(
    db: State<'_, DatabaseState>,
    input: CreateSectionInput,
) -> Result<Section, String> {
    project_service::create_section(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_project_sections(
    db: State<'_, DatabaseState>,
    project_id: String,
) -> Result<Vec<Section>, String> {
    project_service::get_project_sections(&db, &project_id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn update_section(
    db: State<'_, DatabaseState>,
    input: UpdateSectionInput,
) -> Result<Section, String> {
    project_service::update_section(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn delete_section(db: State<'_, DatabaseState>, id: String) -> Result<(), String> {
    project_service::delete_section(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn reorder_sections(
    db: State<'_, DatabaseState>,
    input: ReorderSectionsInput,
) -> Result<(), String> {
    project_service::reorder_sections(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn move_task_to_section(
    db: State<'_, DatabaseState>,
    task_id: String,
    section_id: Option<String>,
) -> Result<Task, String> {
    task_service::move_task_to_section(&db, &task_id, section_id).map_err(|err| err.to_string())
}

use tauri::State;

use crate::database::DatabaseState;
use crate::models::{CreateLabelInput, Label, Task, UpdateLabelInput};
use crate::services::label_service;

#[tauri::command]
pub fn create_label(
    db: State<'_, DatabaseState>,
    input: CreateLabelInput,
) -> Result<Label, String> {
    label_service::create_label(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_labels(db: State<'_, DatabaseState>) -> Result<Vec<Label>, String> {
    label_service::get_labels(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn update_label(
    db: State<'_, DatabaseState>,
    input: UpdateLabelInput,
) -> Result<Label, String> {
    label_service::update_label(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn delete_label(db: State<'_, DatabaseState>, id: String) -> Result<(), String> {
    label_service::delete_label(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn assign_label_to_task(
    db: State<'_, DatabaseState>,
    task_id: String,
    label_id: String,
) -> Result<Task, String> {
    label_service::assign_label_to_task(&db, &task_id, &label_id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn remove_label_from_task(
    db: State<'_, DatabaseState>,
    task_id: String,
    label_id: String,
) -> Result<Task, String> {
    label_service::remove_label_from_task(&db, &task_id, &label_id)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_tasks_by_label(
    db: State<'_, DatabaseState>,
    label_id: String,
) -> Result<Vec<Task>, String> {
    label_service::get_tasks_by_label(&db, &label_id).map_err(|err| err.to_string())
}

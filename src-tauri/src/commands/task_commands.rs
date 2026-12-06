use tauri::State;

use crate::database::DatabaseState;
use crate::models::{
    CreateSubtaskInput, CreateTaskInput, ReorderTasksInput, SearchTasksResponse, Task,
    TaskActivity, TodayTasksResponse, UpdateSubtaskInput, UpdateTaskInput,
};
use crate::services::task_service;

#[tauri::command]
pub fn create_task(db: State<'_, DatabaseState>, input: CreateTaskInput) -> Result<Task, String> {
    task_service::create_task(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_task(db: State<'_, DatabaseState>, id: String) -> Result<Task, String> {
    task_service::get_task(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_all_tasks(db: State<'_, DatabaseState>) -> Result<Vec<Task>, String> {
    task_service::get_all_tasks(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn update_task(db: State<'_, DatabaseState>, input: UpdateTaskInput) -> Result<Task, String> {
    task_service::update_task(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn delete_task(db: State<'_, DatabaseState>, id: String) -> Result<(), String> {
    task_service::delete_task(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn restore_task(db: State<'_, DatabaseState>, id: String) -> Result<Task, String> {
    task_service::restore_task(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn permanently_delete_task(db: State<'_, DatabaseState>, id: String) -> Result<(), String> {
    task_service::permanently_delete_task(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn complete_task(db: State<'_, DatabaseState>, id: String) -> Result<Task, String> {
    task_service::complete_task(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn reopen_task(db: State<'_, DatabaseState>, id: String) -> Result<Task, String> {
    task_service::reopen_task(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_completed_tasks(db: State<'_, DatabaseState>) -> Result<Vec<Task>, String> {
    task_service::get_completed_tasks(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_today_tasks(
    db: State<'_, DatabaseState>,
    today_date: Option<String>,
) -> Result<TodayTasksResponse, String> {
    task_service::get_today_tasks(&db, today_date.as_deref()).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_inbox_tasks(db: State<'_, DatabaseState>) -> Result<Vec<Task>, String> {
    task_service::get_inbox_tasks(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_anytime_tasks(db: State<'_, DatabaseState>) -> Result<Vec<Task>, String> {
    task_service::get_anytime_tasks(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_deleted_tasks(db: State<'_, DatabaseState>) -> Result<Vec<Task>, String> {
    task_service::get_deleted_tasks(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_project_tasks(
    db: State<'_, DatabaseState>,
    project_id: String,
) -> Result<Vec<Task>, String> {
    task_service::get_project_tasks(&db, &project_id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_section_tasks(
    db: State<'_, DatabaseState>,
    section_id: String,
) -> Result<Vec<Task>, String> {
    task_service::get_section_tasks(&db, &section_id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn move_task_to_project(
    db: State<'_, DatabaseState>,
    task_id: String,
    project_id: Option<String>,
    section_id: Option<String>,
) -> Result<Task, String> {
    task_service::move_task_to_project(&db, &task_id, project_id, section_id)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn search_tasks(
    db: State<'_, DatabaseState>,
    query: String,
) -> Result<SearchTasksResponse, String> {
    task_service::search_tasks(&db, &query).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn duplicate_task(db: State<'_, DatabaseState>, id: String) -> Result<Task, String> {
    task_service::duplicate_task(&db, &id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn create_subtask(
    db: State<'_, DatabaseState>,
    input: CreateSubtaskInput,
) -> Result<Task, String> {
    task_service::create_subtask(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_subtasks(
    db: State<'_, DatabaseState>,
    parent_task_id: String,
) -> Result<Vec<Task>, String> {
    task_service::get_subtasks(&db, &parent_task_id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn update_subtask(
    db: State<'_, DatabaseState>,
    input: UpdateSubtaskInput,
) -> Result<Task, String> {
    task_service::update_subtask(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn reorder_tasks(db: State<'_, DatabaseState>, input: ReorderTasksInput) -> Result<(), String> {
    task_service::reorder_tasks(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_task_activity(
    db: State<'_, DatabaseState>,
    task_id: String,
) -> Result<Vec<TaskActivity>, String> {
    task_service::get_task_activity(&db, &task_id).map_err(|err| err.to_string())
}

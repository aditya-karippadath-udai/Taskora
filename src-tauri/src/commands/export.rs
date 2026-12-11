use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

use crate::database::DatabaseState;
use crate::models::{
    ExportCalendarRequest, ExportPreviewResult, ExportProjectsRequest, ExportResult,
    ExportTasksRequest,
};
use crate::services::export::export_service;

#[tauri::command]
pub fn export_tasks(
    db_state: State<'_, DatabaseState>,
    request: ExportTasksRequest,
) -> Result<ExportResult, String> {
    export_service::export_tasks(&db_state, request)
}

#[tauri::command]
pub fn export_projects(
    db_state: State<'_, DatabaseState>,
    request: ExportProjectsRequest,
) -> Result<ExportResult, String> {
    export_service::export_projects(&db_state, request)
}

#[tauri::command]
pub fn export_all_data(
    db_state: State<'_, DatabaseState>,
    output_path: Option<String>,
) -> Result<ExportResult, String> {
    export_service::export_all_data(&db_state, output_path.as_deref())
}

#[tauri::command]
pub fn export_calendar(
    db_state: State<'_, DatabaseState>,
    request: ExportCalendarRequest,
) -> Result<ExportResult, String> {
    export_service::export_calendar(&db_state, request)
}

#[tauri::command]
pub fn get_export_preview(
    db_state: State<'_, DatabaseState>,
    request: ExportTasksRequest,
) -> Result<ExportPreviewResult, String> {
    export_service::get_export_preview(&db_state, request)
}

#[tauri::command]
pub fn pick_export_save_path(
    app: AppHandle,
    default_filename: String,
    extension: String,
) -> Result<Option<String>, String> {
    let ext = extension.trim_start_matches('.').to_string();
    let picked = app
        .dialog()
        .file()
        .set_file_name(&default_filename)
        .add_filter("Export File", &[ext.as_str()])
        .blocking_save_file();

    match picked {
        Some(fp) => fp
            .into_path()
            .map(|p| Some(p.to_string_lossy().to_string()))
            .map_err(|e| format!("Failed resolving save path: {e}")),
        None => Ok(None),
    }
}

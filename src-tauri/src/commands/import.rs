use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

use crate::database::DatabaseState;
use crate::models::{
    ExecuteImportInput, ImportFormat, ImportHistoryItem, ImportPreviewResponse, ImportResult,
    ParseImportFileInput,
};
use crate::services::import::import_service;

#[tauri::command]
pub fn detect_import_format(
    file_name: String,
    file_path: Option<String>,
    content: Option<String>,
) -> Result<ImportFormat, String> {
    let text = import_service::load_import_text(file_path.as_deref(), content.as_deref())?;
    Ok(import_service::detect_import_format(&file_name, &text))
}

#[tauri::command]
pub fn preview_import(
    db_state: State<'_, DatabaseState>,
    input: ParseImportFileInput,
) -> Result<ImportPreviewResponse, String> {
    import_service::preview_import(&db_state, input)
}

#[tauri::command]
pub fn execute_import(
    db_state: State<'_, DatabaseState>,
    input: ExecuteImportInput,
) -> Result<ImportResult, String> {
    import_service::execute_import(&db_state, input)
}

#[tauri::command]
pub fn list_import_history(
    db_state: State<'_, DatabaseState>,
) -> Result<Vec<ImportHistoryItem>, String> {
    import_service::list_import_history(&db_state)
}

#[tauri::command]
pub fn pick_import_file(app: AppHandle) -> Result<Option<String>, String> {
    let picked = app
        .dialog()
        .file()
        .add_filter("Supported Import Files", &["json", "csv", "ics"])
        .blocking_pick_file();

    match picked {
        Some(fp) => fp
            .into_path()
            .map(|p| Some(p.to_string_lossy().to_string()))
            .map_err(|e| format!("Failed resolving import file path: {e}")),
        None => Ok(None),
    }
}

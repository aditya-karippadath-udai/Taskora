use std::fs;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

use crate::database::DatabaseState;
use crate::models::{AppDiagnosticsReport, DiagnosticCheckItem, DiagnosticLogEntry};
use crate::services::diagnostics;
use crate::utils::paths;

#[tauri::command]
pub fn get_app_diagnostics(
    app: AppHandle,
    db: State<'_, DatabaseState>,
) -> Result<AppDiagnosticsReport, String> {
    diagnostics::build_diagnostics_report(&app, &db)
}

#[tauri::command]
pub fn run_diagnostic_checks(
    app: AppHandle,
    db: State<'_, DatabaseState>,
) -> Result<Vec<DiagnosticCheckItem>, String> {
    Ok(diagnostics::run_health_checks(&app, &db))
}

#[tauri::command]
pub fn record_diagnostic_log(
    db: State<'_, DatabaseState>,
    level: String,
    category: String,
    message: String,
) -> Result<DiagnosticLogEntry, String> {
    diagnostics::record_diagnostic_log(&db, &level, &category, &message)
}

#[tauri::command]
pub fn clear_diagnostic_logs(db: State<'_, DatabaseState>) -> Result<(), String> {
    diagnostics::clear_diagnostic_logs(&db)
}

#[tauri::command]
pub fn export_diagnostic_bundle(
    app: AppHandle,
    db: State<'_, DatabaseState>,
) -> Result<Option<String>, String> {
    let report = diagnostics::build_diagnostics_report(&app, &db)?;
    let json = serde_json::to_string_pretty(&report)
        .map_err(|e| format!("Unable to serialize diagnostics report: {e}"))?;

    let picked = app
        .dialog()
        .file()
        .set_file_name("taskora-diagnostics.json")
        .add_filter("JSON", &["json"])
        .blocking_save_file();

    match picked {
        Some(fp) => {
            let path = fp
                .into_path()
                .map_err(|e| format!("Failed resolving save path: {e}"))?;
            fs::write(&path, json).map_err(|e| format!("Failed saving diagnostics file: {e}"))?;
            Ok(Some(path.to_string_lossy().to_string()))
        }
        None => Ok(None),
    }
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), String> {
    diagnostics::open_safe_external_url(&url)
}

#[tauri::command]
pub fn open_data_directory(app: AppHandle) -> Result<(), String> {
    let dir = paths::resolve_app_data_dir(&app).map_err(|e| e.to_string())?;
    diagnostics::open_validated_directory(&dir)
}

use std::path::Path;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

use crate::database::DatabaseState;
use crate::models::{
    BackupDiagnosticsInfo, BackupInspection, BackupRecord, BackupSettings,
    CleanupBackupsResult, CreateBackupInput, UpdateBackupSettingsInput,
};
use crate::services::backup::{backup_manager, backup_scheduler, backup_service};

#[tauri::command]
pub fn create_backup(
    app: AppHandle,
    db_state: State<'_, DatabaseState>,
    input: CreateBackupInput,
) -> Result<BackupRecord, String> {
    backup_service::create_backup(Some(&app), &db_state, input)
}

#[tauri::command]
pub fn list_backups(db_state: State<'_, DatabaseState>) -> Result<Vec<BackupRecord>, String> {
    backup_manager::list_backups(&db_state)
}

#[tauri::command]
pub fn inspect_backup(
    file_path: String,
    password: Option<String>,
) -> Result<BackupInspection, String> {
    Ok(crate::services::backup::backup_validator::inspect_archive(
        Path::new(file_path.trim()),
        password.as_deref(),
    ))
}

#[tauri::command]
pub fn verify_backup(
    db_state: State<'_, DatabaseState>,
    backup_id: Option<String>,
    file_path: String,
    password: Option<String>,
) -> Result<BackupInspection, String> {
    Ok(backup_service::verify_backup_file(
        &db_state,
        backup_id.as_deref(),
        Path::new(file_path.trim()),
        password.as_deref(),
    ))
}

#[tauri::command]
pub fn delete_backup(
    db_state: State<'_, DatabaseState>,
    backup_id: String,
    delete_file_on_disk: Option<bool>,
) -> Result<(), String> {
    backup_manager::delete_backup(&db_state, &backup_id, delete_file_on_disk.unwrap_or(true))
}

#[tauri::command]
pub fn get_backup_settings(db_state: State<'_, DatabaseState>) -> Result<BackupSettings, String> {
    backup_manager::get_backup_settings(&db_state)
}

#[tauri::command]
pub fn update_backup_settings(
    db_state: State<'_, DatabaseState>,
    input: UpdateBackupSettingsInput,
) -> Result<BackupSettings, String> {
    backup_manager::update_backup_settings(&db_state, input)
}

#[tauri::command]
pub fn run_scheduled_backup_now(
    app: AppHandle,
    db_state: State<'_, DatabaseState>,
) -> Result<bool, String> {
    backup_scheduler::evaluate_and_run_scheduled_backup(Some(&app), &db_state)
}

#[tauri::command]
pub fn cleanup_old_backups(
    db_state: State<'_, DatabaseState>,
) -> Result<CleanupBackupsResult, String> {
    backup_manager::cleanup_old_backups(&db_state)
}

#[tauri::command]
pub fn get_backup_diagnostics(
    db_state: State<'_, DatabaseState>,
) -> Result<BackupDiagnosticsInfo, String> {
    backup_manager::get_backup_diagnostics(&db_state)
}

#[tauri::command]
pub fn sync_app_preferences(
    db_state: State<'_, DatabaseState>,
    key: String,
    value_json: String,
) -> Result<(), String> {
    backup_manager::save_app_preference(&db_state, &key, &value_json)
}

#[tauri::command]
pub fn pick_backup_file(app: AppHandle) -> Result<Option<String>, String> {
    let picked = app
        .dialog()
        .file()
        .add_filter("Taskora Backup", &["taskora-backup", "zip"])
        .blocking_pick_file();

    match picked {
        Some(fp) => fp
            .into_path()
            .map(|p| Some(p.to_string_lossy().to_string()))
            .map_err(|e| format!("Failed resolving selected file path: {e}")),
        None => Ok(None),
    }
}

#[tauri::command]
pub fn pick_backup_directory(app: AppHandle) -> Result<Option<String>, String> {
    let picked = app.dialog().file().blocking_pick_folder();
    match picked {
        Some(fp) => fp
            .into_path()
            .map(|p| Some(p.to_string_lossy().to_string()))
            .map_err(|e| format!("Failed resolving selected folder path: {e}")),
        None => Ok(None),
    }
}

#[tauri::command]
pub fn open_backup_folder(folder_path: String) -> Result<(), String> {
    let path = Path::new(folder_path.trim());
    if !path.exists() {
        std::fs::create_dir_all(path)
            .map_err(|e| format!("Unable to create backup directory: {e}"))?;
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(path)
            .spawn()
            .map_err(|e| format!("Failed opening Explorer: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(path)
            .spawn()
            .map_err(|e| format!("Failed opening file manager: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(path)
            .spawn()
            .map_err(|e| format!("Failed opening Finder: {e}"))?;
    }

    Ok(())
}

use std::path::Path;
use tauri::{AppHandle, State};

use crate::database::DatabaseState;
use crate::models::{BackupInspection, RestoreBackupInput, RestoreResult};
use crate::services::restore::{restore_service, restore_validator};

#[tauri::command]
pub fn validate_restore_backup(
    file_path: String,
    password: Option<String>,
) -> Result<BackupInspection, String> {
    restore_validator::validate_for_restore(Path::new(file_path.trim()), password.as_deref())
}

#[tauri::command]
pub fn get_restore_preview(
    file_path: String,
    password: Option<String>,
) -> Result<BackupInspection, String> {
    Ok(crate::services::backup::backup_validator::inspect_archive(
        Path::new(file_path.trim()),
        password.as_deref(),
    ))
}

#[tauri::command]
pub fn restore_backup(
    app: AppHandle,
    db_state: State<'_, DatabaseState>,
    input: RestoreBackupInput,
) -> Result<RestoreResult, String> {
    restore_service::restore_backup(Some(&app), &db_state, input)
}

use std::fs;
use std::path::PathBuf;
use tauri::Manager;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum PathError {
    #[error("Unable to resolve OS application data directory: {0}")]
    ResolveFailed(#[from] tauri::Error),
    #[error("Failed to create application data directory: {0}")]
    Io(#[from] std::io::Error),
}

pub fn resolve_app_data_dir(app: &tauri::AppHandle) -> Result<PathBuf, PathError> {
    let dir = app.path().app_data_dir()?;
    if !dir.exists() {
        fs::create_dir_all(&dir)?;
    }
    Ok(dir)
}

pub fn resolve_database_path(app: &tauri::AppHandle) -> Result<PathBuf, PathError> {
    let dir = resolve_app_data_dir(app)?;
    Ok(dir.join("taskora.db"))
}

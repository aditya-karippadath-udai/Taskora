use crate::database::{DatabaseError, DatabaseState};
use crate::models::{AppRuntimeInfo, HealthCheckResponse};
use crate::utils::paths;

pub fn current_platform_label() -> &'static str {
    if cfg!(target_os = "linux") {
        "Ubuntu / Linux"
    } else if cfg!(target_os = "windows") {
        "Windows"
    } else if cfg!(target_os = "macos") {
        "macOS"
    } else {
        "Desktop"
    }
}

pub fn build_health_check(
    app: &tauri::AppHandle,
    db_state: &DatabaseState,
) -> Result<HealthCheckResponse, DatabaseError> {
    let schema_version = db_state.verify_connection()?;
    let package_info = app.package_info();

    Ok(HealthCheckResponse {
        status: "ok".to_string(),
        app_name: package_info.name.clone(),
        version: package_info.version.to_string(),
        platform: current_platform_label().to_string(),
        sqlite_initialized: true,
        database_path: db_state.db_path().display().to_string(),
        schema_version,
        message: "Tauri v2 Rust backend and SQLite foundation are healthy.".to_string(),
    })
}

pub fn build_runtime_info(
    app: &tauri::AppHandle,
    db_state: &DatabaseState,
) -> Result<AppRuntimeInfo, String> {
    let data_dir = paths::resolve_app_data_dir(app).map_err(|e| e.to_string())?;
    let sqlite_connected = db_state.verify_connection().is_ok();
    let package_info = app.package_info();

    Ok(AppRuntimeInfo {
        is_tauri: true,
        platform_label: current_platform_label().to_string(),
        data_directory: data_dir.display().to_string(),
        database_path: db_state.db_path().display().to_string(),
        sqlite_connected,
        app_version: package_info.version.to_string(),
    })
}

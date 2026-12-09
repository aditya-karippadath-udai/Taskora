use tauri::{AppHandle, State};

use crate::database::DatabaseState;
use crate::models::{AutostartStatus, DesktopCapabilities};
use crate::services::desktop::{autostart, platform, tray};

#[tauri::command]
pub fn minimize_to_tray(app: AppHandle) -> Result<(), String> {
    tray::minimize_to_tray(&app).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn restore_main_window(app: AppHandle) -> Result<(), String> {
    tray::restore_main_window(&app).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_autostart(
    app: AppHandle,
    db: State<'_, DatabaseState>,
    enabled: bool,
) -> Result<AutostartStatus, String> {
    autostart::set_autostart(&app, &db, enabled).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_autostart_status(
    app: AppHandle,
    db: State<'_, DatabaseState>,
) -> Result<AutostartStatus, String> {
    autostart::get_autostart_status(&app, &db).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_desktop_capabilities() -> Result<DesktopCapabilities, String> {
    Ok(platform::current_platform_capabilities())
}

use tauri::{AppHandle, State};

use crate::database::DatabaseState;
use crate::models::{SavedWindowGeometry, UpdateWindowPreferencesInput, WindowPreferences};
use crate::services::desktop::window_manager;

#[tauri::command]
pub fn get_window_preferences(
    db: State<'_, DatabaseState>,
) -> Result<WindowPreferences, String> {
    window_manager::get_window_preferences(&db).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_window_preferences(
    db: State<'_, DatabaseState>,
    input: UpdateWindowPreferencesInput,
) -> Result<WindowPreferences, String> {
    window_manager::update_window_preferences(&db, input).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_saved_window_geometry(
    db: State<'_, DatabaseState>,
) -> Result<Option<SavedWindowGeometry>, String> {
    window_manager::get_saved_window_geometry(&db).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn window_minimize(app: AppHandle, db: State<'_, DatabaseState>) -> Result<(), String> {
    window_manager::handle_window_minimize(&app, &db)
}

#[tauri::command]
pub fn window_toggle_maximize(app: AppHandle) -> Result<bool, String> {
    window_manager::handle_window_toggle_maximize(&app)
}

#[tauri::command]
pub fn request_app_exit(app: AppHandle) -> Result<(), String> {
    window_manager::exit_application_cleanly(&app);
    Ok(())
}

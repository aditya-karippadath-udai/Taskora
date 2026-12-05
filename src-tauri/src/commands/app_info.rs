use crate::database::DatabaseState;
use crate::models::AppRuntimeInfo;
use crate::services::system_service;
use tauri::State;

#[tauri::command]
pub fn get_app_info(
    app: tauri::AppHandle,
    db_state: State<'_, DatabaseState>,
) -> Result<AppRuntimeInfo, String> {
    system_service::build_runtime_info(&app, &db_state).map_err(|err| err.to_string())
}

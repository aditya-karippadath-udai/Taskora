use crate::database::DatabaseState;
use crate::models::HealthCheckResponse;
use crate::services::system_service;
use tauri::State;

#[tauri::command]
pub fn health_check(
    app: tauri::AppHandle,
    db_state: State<'_, DatabaseState>,
) -> Result<HealthCheckResponse, String> {
    system_service::build_health_check(&app, &db_state).map_err(|err| err.to_string())
}

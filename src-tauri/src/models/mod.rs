use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthCheckResponse {
    pub status: String,
    pub app_name: String,
    pub version: String,
    pub platform: String,
    pub sqlite_initialized: bool,
    pub database_path: String,
    pub schema_version: u32,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRuntimeInfo {
    pub is_tauri: bool,
    pub platform_label: String,
    pub data_directory: String,
    pub database_path: String,
    pub sqlite_connected: bool,
    pub app_version: String,
}

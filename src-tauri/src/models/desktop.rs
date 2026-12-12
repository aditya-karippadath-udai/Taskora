use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowPreferences {
    pub id: String,
    pub start_maximized: bool,
    pub minimize_to_tray: bool,
    pub close_to_tray: bool,
    pub remember_window_position: bool,
    pub start_minimized: bool,
    pub confirm_before_exit: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct UpdateWindowPreferencesInput {
    pub start_maximized: Option<bool>,
    pub minimize_to_tray: Option<bool>,
    pub close_to_tray: Option<bool>,
    pub remember_window_position: Option<bool>,
    pub start_minimized: Option<bool>,
    pub confirm_before_exit: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SavedWindowGeometry {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub is_maximized: bool,
    pub monitor_name: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveWindowGeometryInput {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub is_maximized: bool,
    pub monitor_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticLogEntry {
    pub id: String,
    pub level: String,
    pub category: String,
    pub message: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticCheckItem {
    pub name: String,
    pub passed: bool,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppDiagnosticsReport {
    pub app_name: String,
    pub app_version: String,
    pub tauri_version: String,
    pub os_platform: String,
    pub os_arch: String,
    pub schema_version: u32,
    pub database_path: String,
    pub database_size_bytes: u64,
    pub data_directory: String,
    pub backup_directory: String,
    pub tray_supported: bool,
    pub autostart_enabled: bool,
    pub notifications_paused: bool,
    pub enabled_features: Vec<String>,
    pub recent_logs: Vec<DiagnosticLogEntry>,
    pub checks: Vec<DiagnosticCheckItem>,
    pub generated_at: String,
}

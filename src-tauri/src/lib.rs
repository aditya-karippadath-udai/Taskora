pub mod commands;
pub mod database;
pub mod models;
pub mod services;
pub mod utils;

use database::DatabaseState;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            let db_path = utils::paths::resolve_database_path(app.handle())?;
            let db_state = DatabaseState::initialize(&db_path)?;
            app.manage(db_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::health::health_check,
            commands::app_info::get_app_info,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Taskora desktop application");
}

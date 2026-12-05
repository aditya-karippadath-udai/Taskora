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
            commands::task_commands::create_task,
            commands::task_commands::get_task,
            commands::task_commands::get_all_tasks,
            commands::task_commands::update_task,
            commands::task_commands::delete_task,
            commands::task_commands::restore_task,
            commands::task_commands::permanently_delete_task,
            commands::task_commands::complete_task,
            commands::task_commands::reopen_task,
            commands::task_commands::get_completed_tasks,
            commands::task_commands::get_today_tasks,
            commands::task_commands::get_inbox_tasks,
            commands::task_commands::get_anytime_tasks,
            commands::task_commands::get_deleted_tasks,
            commands::task_commands::search_tasks,
            commands::task_commands::duplicate_task,
            commands::task_commands::create_subtask,
            commands::task_commands::get_subtasks,
            commands::task_commands::update_subtask,
            commands::task_commands::reorder_tasks,
            commands::task_commands::get_task_activity,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Taskora desktop application");
}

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
            let _ = services::recurrence::occurrence_generator::generate_due_occurrences(
                &db_state, None, None,
            );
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
            commands::task_commands::get_project_tasks,
            commands::task_commands::get_section_tasks,
            commands::task_commands::move_task_to_project,
            commands::task_commands::search_tasks,
            commands::task_commands::duplicate_task,
            commands::task_commands::create_subtask,
            commands::task_commands::get_subtasks,
            commands::task_commands::update_subtask,
            commands::task_commands::reorder_tasks,
            commands::task_commands::get_task_activity,
            commands::project_commands::create_project,
            commands::project_commands::get_projects,
            commands::project_commands::get_project,
            commands::project_commands::update_project,
            commands::project_commands::delete_project,
            commands::project_commands::permanently_delete_project,
            commands::project_commands::duplicate_project,
            commands::project_commands::archive_project,
            commands::project_commands::restore_project,
            commands::project_commands::reorder_projects,
            commands::project_commands::search_projects,
            commands::project_commands::get_project_statistics,
            commands::project_commands::get_favorite_projects,
            commands::project_commands::get_archived_projects,
            commands::section_commands::create_section,
            commands::section_commands::get_project_sections,
            commands::section_commands::update_section,
            commands::section_commands::delete_section,
            commands::section_commands::reorder_sections,
            commands::section_commands::move_task_to_section,
            commands::label_commands::create_label,
            commands::label_commands::get_labels,
            commands::label_commands::update_label,
            commands::label_commands::delete_label,
            commands::label_commands::assign_label_to_task,
            commands::label_commands::remove_label_from_task,
            commands::label_commands::get_tasks_by_label,
            commands::template_commands::get_project_templates,
            commands::template_commands::create_project_from_template,
            commands::template_commands::save_project_as_template,
            commands::template_commands::delete_project_template,
            commands::task_commands::get_tasks_by_date_range,
            commands::task_commands::get_upcoming_tasks,
            commands::task_commands::get_overdue_tasks,
            commands::task_commands::get_completed_tasks_by_date,
            commands::task_commands::get_task_view_data,
            commands::task_commands::bulk_complete_tasks,
            commands::task_commands::bulk_update_tasks,
            commands::task_commands::bulk_delete_tasks,
            commands::project_commands::get_recent_projects,
            commands::project_commands::touch_project_access,
            commands::workspace_commands::get_dashboard_summary,
            commands::workspace_commands::get_favorite_items,
            commands::workspace_commands::get_recent_searches,
            commands::workspace_commands::save_recent_search,
            commands::workspace_commands::clear_search_history,
            commands::workspace_commands::get_view_preferences,
            commands::workspace_commands::save_view_preferences,
            commands::workspace_commands::get_saved_filters,
            commands::workspace_commands::create_saved_filter,
            commands::workspace_commands::update_saved_filter,
            commands::workspace_commands::delete_saved_filter,
            commands::natural_language::parse_natural_language_task,
            commands::natural_language::preview_natural_language_task,
            commands::natural_language::resolve_natural_language_references,
            commands::natural_language::preview_natural_language_update,
            commands::natural_language::apply_natural_language_update,
            commands::recurrence::create_recurrence_rule,
            commands::recurrence::update_recurrence_rule,
            commands::recurrence::get_recurrence_rule,
            commands::recurrence::list_recurrence_rules,
            commands::recurrence::preview_recurrence_dates,
            commands::recurrence::generate_recurrence_occurrences,
            commands::recurrence::get_series_occurrences,
            commands::recurrence::complete_recurrence_occurrence,
            commands::recurrence::edit_recurrence_occurrence,
            commands::recurrence::delete_recurrence_occurrence,
            commands::recurrence::pause_recurrence_series,
            commands::recurrence::resume_recurrence_series,
            commands::recurrence::stop_recurrence_series,
            commands::recurrence::skip_recurrence_occurrence,
            commands::recurrence::reschedule_recurrence_occurrence,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Taskora desktop application");
}

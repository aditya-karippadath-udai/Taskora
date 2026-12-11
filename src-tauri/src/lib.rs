pub mod commands;
pub mod database;
pub mod models;
pub mod services;
pub mod utils;

use database::DatabaseState;
use models::NotificationCloseBehavior;
use services::backup::backup_scheduler;
use services::desktop::tray::{self, AppTrayState};
use services::reminders::{reminder_manager, scheduler};
use tauri::{Manager, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            let _ = tray::restore_main_window(app);
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .manage(AppTrayState::<tauri::Wry>::new())
        .setup(|app| {
            let db_path = utils::paths::resolve_database_path(app.handle())?;
            let db_state = DatabaseState::initialize(&db_path)?;
            let _ = services::recurrence::occurrence_generator::generate_due_occurrences(
                &db_state, None, None,
            );
            let initial_paused = reminder_manager::get_notification_settings(&db_state)
                .map(|s| s.notifications_paused)
                .unwrap_or(false);
            app.manage(db_state);

            if let Err(err) = tray::setup_tray(app.handle(), initial_paused) {
                eprintln!("Taskora tray setup warning: {err}");
            }

            let scheduler_handle = scheduler::start_centralized_scheduler(app.handle().clone());
            app.manage(scheduler_handle);

            let backup_scheduler_handle =
                backup_scheduler::start_backup_scheduler(app.handle().clone());
            app.manage(backup_scheduler_handle);

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let app_handle = window.app_handle();
                if let Some(tray_state) = app_handle.try_state::<AppTrayState<tauri::Wry>>() {
                    if tray_state.is_exiting() {
                        return;
                    }
                }
                if let Some(db) = app_handle.try_state::<DatabaseState>() {
                    if let Ok(settings) = reminder_manager::get_notification_settings(db.inner()) {
                        if settings.close_behavior == NotificationCloseBehavior::MinimizeToTray {
                            api.prevent_close();
                            let _ = window.hide();
                        }
                    }
                }
            }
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
            commands::reminders::create_reminder,
            commands::reminders::update_reminder,
            commands::reminders::delete_reminder,
            commands::reminders::list_task_reminders,
            commands::reminders::list_upcoming_reminders,
            commands::reminders::snooze_reminder,
            commands::reminders::dismiss_reminder,
            commands::notifications::list_notification_history,
            commands::notifications::dispatch_due_reminders,
            commands::notifications::handle_notification_action,
            commands::notifications::pause_all_notifications,
            commands::notifications::resume_all_notifications,
            commands::notifications::get_notification_settings,
            commands::notifications::update_notification_settings,
            commands::notifications::request_notification_permission,
            commands::notifications::test_notification,
            commands::tray::minimize_to_tray,
            commands::tray::restore_main_window,
            commands::tray::set_autostart,
            commands::tray::get_autostart_status,
            commands::tray::get_desktop_capabilities,
            commands::search::search_all,
            commands::search::search_tasks_page,
            commands::search::search_sections,
            commands::search::search_labels,
            commands::search::search_project_hits,
            commands::search::parse_search_query,
            commands::search::get_search_suggestions,
            commands::search::get_search_history,
            commands::search::save_search_history,
            commands::search::delete_search_history_entry,
            commands::search::get_search_settings,
            commands::search::update_search_settings,
            commands::search::mark_search_saved_as_filter,
            commands::filters::list_custom_filters,
            commands::filters::get_custom_filter,
            commands::filters::create_custom_filter,
            commands::filters::update_custom_filter,
            commands::filters::delete_custom_filter,
            commands::filters::restore_custom_filter,
            commands::filters::duplicate_custom_filter,
            commands::filters::reorder_custom_filters,
            commands::filters::validate_filter_definition,
            commands::filters::preview_custom_filter,
            commands::filters::execute_custom_filter,
            commands::analytics::get_productivity_overview,
            commands::analytics::get_completion_trends,
            commands::analytics::get_completion_heatmap,
            commands::analytics::get_task_creation_completion_stats,
            commands::analytics::get_priority_distribution,
            commands::analytics::get_scheduling_insights,
            commands::analytics::get_estimated_workload,
            commands::analytics::get_project_analytics,
            commands::analytics::get_project_comparison,
            commands::analytics::get_project_analytics_detail,
            commands::analytics::get_activity_history,
            commands::analytics::get_productivity_settings,
            commands::analytics::update_productivity_settings,
            commands::goals::create_goal,
            commands::goals::update_goal,
            commands::goals::delete_goal,
            commands::goals::duplicate_goal,
            commands::goals::pause_goal,
            commands::goals::resume_goal,
            commands::goals::reset_goal_period,
            commands::goals::get_goals,
            commands::goals::get_goal_progress,
            commands::goals::get_goal_history,
            commands::streaks::get_current_streak,
            commands::streaks::get_longest_streak,
            commands::streaks::get_streak_history,
            commands::insights::get_productivity_insights,
            commands::insights::dismiss_productivity_insight,
            commands::insights::reset_dismissed_insights,
            commands::backup::create_backup,
            commands::backup::list_backups,
            commands::backup::inspect_backup,
            commands::backup::verify_backup,
            commands::backup::delete_backup,
            commands::backup::get_backup_settings,
            commands::backup::update_backup_settings,
            commands::backup::run_scheduled_backup_now,
            commands::backup::cleanup_old_backups,
            commands::backup::get_backup_diagnostics,
            commands::backup::sync_app_preferences,
            commands::backup::pick_backup_file,
            commands::backup::pick_backup_directory,
            commands::backup::open_backup_folder,
            commands::restore::validate_restore_backup,
            commands::restore::get_restore_preview,
            commands::restore::restore_backup,
            commands::export::export_tasks,
            commands::export::export_projects,
            commands::export::export_all_data,
            commands::export::export_calendar,
            commands::export::get_export_preview,
            commands::export::pick_export_save_path,
            commands::import::detect_import_format,
            commands::import::preview_import,
            commands::import::execute_import,
            commands::import::list_import_history,
            commands::import::pick_import_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Taskora desktop application");
}

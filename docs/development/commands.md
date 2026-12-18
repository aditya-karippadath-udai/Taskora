# Tauri Commands Reference

All frontend-to-backend communication runs through typed IPC commands registered via `tauri::generate_handler![]` in `src-tauri/src/lib.rs`. Below is the complete inventory grouped by command module (25 modules).

## System & App Info

- **`health`**: `health_check`
- **`app_info`**: `get_app_info`

## Tasks (`task_commands`)

- **CRUD & Lifecycle**: `create_task`, `get_task`, `get_all_tasks`, `update_task`, `delete_task`, `restore_task`, `permanently_delete_task`, `complete_task`, `reopen_task`, `duplicate_task`
- **Views & Queries**: `get_completed_tasks`, `get_today_tasks`, `get_inbox_tasks`, `get_anytime_tasks`, `get_deleted_tasks`, `get_project_tasks`, `get_section_tasks`, `get_tasks_by_date_range`, `get_upcoming_tasks`, `get_overdue_tasks`, `get_completed_tasks_by_date`, `get_task_view_data`, `search_tasks`
- **Hierarchy & Organization**: `move_task_to_project`, `create_subtask`, `get_subtasks`, `update_subtask`, `reorder_tasks`, `get_task_activity`
- **Bulk Operations**: `bulk_complete_tasks`, `bulk_update_tasks`, `bulk_delete_tasks`

## Projects, Sections, Labels & Templates

- **`project_commands`**: `create_project`, `get_projects`, `get_project`, `update_project`, `delete_project`, `permanently_delete_project`, `duplicate_project`, `archive_project`, `restore_project`, `reorder_projects`, `search_projects`, `get_project_statistics`, `get_favorite_projects`, `get_archived_projects`, `get_recent_projects`, `touch_project_access`
- **`section_commands`**: `create_section`, `get_project_sections`, `update_section`, `delete_section`, `reorder_sections`, `move_task_to_section`
- **`label_commands`**: `create_label`, `get_labels`, `update_label`, `delete_label`, `assign_label_to_task`, `remove_label_from_task`, `get_tasks_by_label`
- **`template_commands`**: `get_project_templates`, `create_project_from_template`, `save_project_as_template`, `delete_project_template`

## Workspace (`workspace_commands`)

`get_dashboard_summary`, `get_favorite_items`, `get_recent_searches`, `save_recent_search`, `clear_search_history`, `get_view_preferences`, `save_view_preferences`, `get_saved_filters`, `create_saved_filter`, `update_saved_filter`, `delete_saved_filter`

## Natural Language Parser (`natural_language`)

`parse_natural_language_task`, `preview_natural_language_task`, `resolve_natural_language_references`, `preview_natural_language_update`, `apply_natural_language_update`

## Recurrence (`recurrence`)

`create_recurrence_rule`, `update_recurrence_rule`, `get_recurrence_rule`, `list_recurrence_rules`, `preview_recurrence_dates`, `generate_recurrence_occurrences`, `get_series_occurrences`, `complete_recurrence_occurrence`, `edit_recurrence_occurrence`, `delete_recurrence_occurrence`, `pause_recurrence_series`, `resume_recurrence_series`, `stop_recurrence_series`, `skip_recurrence_occurrence`, `reschedule_recurrence_occurrence`

## Reminders, Notifications & Tray

- **`reminders`**: `create_reminder`, `update_reminder`, `delete_reminder`, `list_task_reminders`, `list_upcoming_reminders`, `snooze_reminder`, `dismiss_reminder`
- **`notifications`**: `list_notification_history`, `dispatch_due_reminders`, `handle_notification_action`, `pause_all_notifications`, `resume_all_notifications`, `get_notification_settings`, `update_notification_settings`, `request_notification_permission`, `test_notification`
- **`tray`**: `minimize_to_tray`, `restore_main_window`, `set_autostart`, `get_autostart_status`, `get_desktop_capabilities`

## Search & Custom Filters

- **`search`**: `search_all`, `search_tasks_page`, `search_sections`, `search_labels`, `search_project_hits`, `parse_search_query`, `get_search_suggestions`, `get_search_history`, `save_search_history`, `delete_search_history_entry`, `get_search_settings`, `update_search_settings`, `mark_search_saved_as_filter`
- **`filters`**: `list_custom_filters`, `get_custom_filter`, `create_custom_filter`, `update_custom_filter`, `delete_custom_filter`, `restore_custom_filter`, `duplicate_custom_filter`, `reorder_custom_filters`, `validate_filter_definition`, `preview_custom_filter`, `execute_custom_filter`

## Productivity, Goals, Streaks & Insights

- **`analytics`**: `get_productivity_overview`, `get_completion_trends`, `get_completion_heatmap`, `get_task_creation_completion_stats`, `get_priority_distribution`, `get_scheduling_insights`, `get_estimated_workload`, `get_project_analytics`, `get_project_comparison`, `get_project_analytics_detail`, `get_activity_history`, `get_productivity_settings`, `update_productivity_settings`
- **`goals`**: `create_goal`, `update_goal`, `delete_goal`, `duplicate_goal`, `pause_goal`, `resume_goal`, `reset_goal_period`, `get_goals`, `get_goal_progress`, `get_goal_history`
- **`streaks`**: `get_current_streak`, `get_longest_streak`, `get_streak_history`
- **`insights`**: `get_productivity_insights`, `dismiss_productivity_insight`, `reset_dismissed_insights`

## Backup, Restore, Export & Import

- **`backup`**: `create_backup`, `list_backups`, `inspect_backup`, `verify_backup`, `delete_backup`, `get_backup_settings`, `update_backup_settings`, `run_scheduled_backup_now`, `cleanup_old_backups`, `get_backup_diagnostics`, `sync_app_preferences`, `pick_backup_file`, `pick_backup_directory`, `open_backup_folder`
- **`restore`**: `validate_restore_backup`, `get_restore_preview`, `restore_backup`
- **`export`**: `export_tasks`, `export_projects`, `export_all_data`, `export_calendar`, `get_export_preview`, `pick_export_save_path`
- **`import`**: `detect_import_format`, `preview_import`, `execute_import`, `list_import_history`, `pick_import_file`

## Desktop Window & Diagnostics

- **`desktop`**: `get_window_preferences`, `update_window_preferences`, `get_saved_window_geometry`, `window_minimize`, `window_toggle_maximize`, `request_app_exit`
- **`diagnostics`**: `get_app_diagnostics`, `run_diagnostic_checks`, `record_diagnostic_log`, `clear_diagnostic_logs`, `export_diagnostic_bundle`, `open_external_url`, `open_data_directory`

## Related Pages

- [Backend (Rust)](/development/backend)
- [Database (SQLite)](/development/database)
- [Architecture](/development/architecture)

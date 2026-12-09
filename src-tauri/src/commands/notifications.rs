use tauri::{AppHandle, Emitter, State};

use crate::database::DatabaseState;
use crate::models::{
    DispatchResult, NotificationActionInput, NotificationHistoryPage, NotificationHistoryQuery,
    NotificationPermissionStatus, NotificationSettings, Task, UpdateNotificationSettingsInput,
};
use crate::services::desktop::tray;
use crate::services::reminders::{
    notification_actions, notification_dispatcher, reminder_manager,
};

#[tauri::command]
pub fn list_notification_history(
    db: State<'_, DatabaseState>,
    query: Option<NotificationHistoryQuery>,
) -> Result<NotificationHistoryPage, String> {
    let q = query.unwrap_or(NotificationHistoryQuery {
        limit: None,
        offset: None,
        notification_type: None,
        search: None,
    });
    reminder_manager::list_notification_history(&db, q).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn dispatch_due_reminders(
    app: AppHandle,
    db: State<'_, DatabaseState>,
) -> Result<DispatchResult, String> {
    notification_dispatcher::dispatch_due_reminders_with_now(Some(&app), &db, None)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn handle_notification_action(
    app: AppHandle,
    db: State<'_, DatabaseState>,
    input: NotificationActionInput,
) -> Result<Option<Task>, String> {
    let task_id = input.task_id.clone();
    let res = notification_actions::handle_notification_action(&db, input)
        .map_err(|e| e.to_string())?;
    let _ = app.emit("reminder://updated", &task_id);
    Ok(res)
}

#[tauri::command]
pub fn pause_all_notifications(
    app: AppHandle,
    db: State<'_, DatabaseState>,
    duration_minutes: Option<i32>,
) -> Result<NotificationSettings, String> {
    let updated = reminder_manager::pause_all_notifications(&db, duration_minutes)
        .map_err(|e| e.to_string())?;
    tray::sync_tray_pause_label(&app, updated.notifications_paused);
    let _ = app.emit("reminder://updated", "settings");
    Ok(updated)
}

#[tauri::command]
pub fn resume_all_notifications(
    app: AppHandle,
    db: State<'_, DatabaseState>,
) -> Result<NotificationSettings, String> {
    let updated = reminder_manager::resume_all_notifications(&db).map_err(|e| e.to_string())?;
    tray::sync_tray_pause_label(&app, updated.notifications_paused);
    let _ = app.emit("reminder://updated", "settings");
    Ok(updated)
}

#[tauri::command]
pub fn get_notification_settings(
    db: State<'_, DatabaseState>,
) -> Result<NotificationSettings, String> {
    reminder_manager::get_notification_settings(&db).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_notification_settings(
    app: AppHandle,
    db: State<'_, DatabaseState>,
    input: UpdateNotificationSettingsInput,
) -> Result<NotificationSettings, String> {
    let updated = reminder_manager::update_notification_settings(&db, input)
        .map_err(|e| e.to_string())?;
    tray::sync_tray_pause_label(&app, updated.notifications_paused);
    let _ = app.emit("reminder://updated", "settings");
    Ok(updated)
}

#[tauri::command]
pub fn request_notification_permission(
    app: AppHandle,
) -> Result<NotificationPermissionStatus, String> {
    notification_dispatcher::check_and_request_permission(&app, true).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn test_notification(
    app: AppHandle,
    db: State<'_, DatabaseState>,
) -> Result<NotificationPermissionStatus, String> {
    notification_dispatcher::send_test_notification(&app, &db).map_err(|e| e.to_string())
}

use tauri::{AppHandle, Emitter, State};

use crate::database::DatabaseState;
use crate::models::{
    CreateReminderInput, Reminder, SnoozeReminderInput, UpcomingReminderItem,
    UpcomingRemindersQuery, UpdateReminderInput,
};
use crate::services::reminders::reminder_manager;

#[tauri::command]
pub fn create_reminder(
    app: AppHandle,
    db: State<'_, DatabaseState>,
    input: CreateReminderInput,
) -> Result<Reminder, String> {
    let created = reminder_manager::create_reminder(&db, input).map_err(|e| e.to_string())?;
    let _ = app.emit("reminder://updated", &created.task_id);
    Ok(created)
}

#[tauri::command]
pub fn update_reminder(
    app: AppHandle,
    db: State<'_, DatabaseState>,
    input: UpdateReminderInput,
) -> Result<Reminder, String> {
    let updated = reminder_manager::update_reminder(&db, input).map_err(|e| e.to_string())?;
    let _ = app.emit("reminder://updated", &updated.task_id);
    Ok(updated)
}

#[tauri::command]
pub fn delete_reminder(
    app: AppHandle,
    db: State<'_, DatabaseState>,
    id: String,
) -> Result<(), String> {
    reminder_manager::delete_reminder(&db, &id).map_err(|e| e.to_string())?;
    let _ = app.emit("reminder://updated", &id);
    Ok(())
}

#[tauri::command]
pub fn list_task_reminders(
    db: State<'_, DatabaseState>,
    task_id: String,
    include_cancelled: Option<bool>,
) -> Result<Vec<Reminder>, String> {
    reminder_manager::list_task_reminders(&db, &task_id, include_cancelled)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_upcoming_reminders(
    db: State<'_, DatabaseState>,
    query: Option<UpcomingRemindersQuery>,
) -> Result<Vec<UpcomingReminderItem>, String> {
    let q = query.unwrap_or(UpcomingRemindersQuery {
        status: None,
        search: None,
        limit: None,
    });
    reminder_manager::list_upcoming_reminders(&db, q).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn snooze_reminder(
    app: AppHandle,
    db: State<'_, DatabaseState>,
    input: SnoozeReminderInput,
) -> Result<Reminder, String> {
    let updated = reminder_manager::snooze_reminder(&db, input).map_err(|e| e.to_string())?;
    let _ = app.emit("reminder://updated", &updated.task_id);
    Ok(updated)
}

#[tauri::command]
pub fn dismiss_reminder(
    app: AppHandle,
    db: State<'_, DatabaseState>,
    id: String,
) -> Result<Reminder, String> {
    let updated = reminder_manager::dismiss_reminder(&db, &id).map_err(|e| e.to_string())?;
    let _ = app.emit("reminder://updated", &updated.task_id);
    Ok(updated)
}

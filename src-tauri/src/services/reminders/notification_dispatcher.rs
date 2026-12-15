use chrono::{DateTime, Duration, Local, Utc};
use tauri::{AppHandle, Emitter};
use tauri_plugin_notification::NotificationExt;
use uuid::Uuid;

use crate::database::queries::{reminder_queries, task_queries};
use crate::database::DatabaseState;
use crate::models::{
    DispatchResult, NotificationHistoryItem, NotificationPermissionStatus,
    NotificationSettings, Reminder, ReminderStatus, ReminderType, Task, TaskStatus,
    TriggeredReminderEvent,
};
use crate::services::desktop::platform;
use crate::services::reminders::reminder_calculator::{self, MissedDecision};
use crate::services::reminders::reminder_manager;
use crate::services::task_service::TaskServiceError;

fn build_notification_copy(task: &Task, reminder: &Reminder, settings: &NotificationSettings) -> (String, String) {
    if !settings.show_task_details_in_notifications {
        let title = match reminder.reminder_type {
            ReminderType::Overdue => "Taskora Overdue Reminder".to_string(),
            _ => "Taskora Reminder".to_string(),
        };
        let body = "You have a task reminder waiting in Taskora.".to_string();
        return (title, body);
    }

    let title = match reminder.reminder_type {
        ReminderType::Overdue => format!("Overdue: {}", task.title),
        _ => task.title.clone(),
    };

    let mut details = Vec::new();
    match reminder.reminder_type {
        ReminderType::BeforeDue => {
            if let Some(mins) = reminder.relative_offset_minutes {
                if mins >= 1440 && mins % 1440 == 0 {
                    let days = mins / 1440;
                    details.push(format!("Due in {} day{}", days, if days == 1 { "" } else { "s" }));
                } else if mins >= 60 && mins % 60 == 0 {
                    let hrs = mins / 60;
                    details.push(format!("Due in {} hour{}", hrs, if hrs == 1 { "" } else { "s" }));
                } else {
                    details.push(format!("Due in {}m", mins));
                }
            } else {
                details.push("Upcoming task".to_string());
            }
        }
        ReminderType::AtDue => details.push("Task is due now".to_string()),
        ReminderType::AfterDue => details.push("Follow-up after due time".to_string()),
        ReminderType::Overdue => details.push("Task is overdue".to_string()),
        ReminderType::Absolute => details.push("Scheduled reminder".to_string()),
    }

    if let Some(ref due_date) = task.due_date {
        if let Some(ref due_time) = task.due_time {
            details.push(format!("{due_date} at {due_time}"));
        } else {
            details.push(format!("Due {due_date}"));
        }
    }

    if task.priority <= 2 {
        details.push(format!("P{}", task.priority));
    }

    (title, details.join(" • "))
}

pub fn dispatch_due_reminders_with_now(
    app: Option<&AppHandle>,
    db: &DatabaseState,
    now_override: Option<DateTime<Utc>>,
) -> Result<DispatchResult, TaskServiceError> {
    let now_dt = now_override.unwrap_or_else(reminder_calculator::utc_now_dt);
    let now_iso = reminder_calculator::format_utc_iso(now_dt);

    let mut result = DispatchResult {
        delivered_count: 0,
        deferred_count: 0,
        skipped_stale_count: 0,
        failed_count: 0,
        events: Vec::new(),
    };

    let due_candidates = db.with_connection(|conn| {
        let mut settings = reminder_queries::select_notification_settings(conn)?;
        if settings.notifications_paused {
            if let Some(ref until_raw) = settings.notifications_paused_until {
                if let Ok(until_dt) = reminder_calculator::parse_utc_iso(until_raw) {
                    if until_dt <= now_dt {
                        settings.notifications_paused = false;
                        settings.notifications_paused_until = None;
                        settings.updated_at = now_iso.clone();
                        reminder_queries::upsert_notification_settings(conn, &settings)?;
                    }
                }
            }
        }

        if !settings.enabled || settings.notifications_paused {
            return Ok::<_, TaskServiceError>((settings, Vec::new()));
        }

        let due = reminder_queries::select_due_reminders(conn, &now_iso)?;
        Ok((settings, due))
    })?;

    let (settings, candidates) = due_candidates;
    if candidates.is_empty() {
        return Ok(result);
    }

    for mut reminder in candidates {
        let task_opt = db.with_connection::<_, _, TaskServiceError>(|conn| {
            Ok(task_queries::select_task_by_id(conn, &reminder.task_id)?)
        })?;
        let Some(task) = task_opt else {
            continue;
        };
        if task.deleted_at.is_some() || task.status == TaskStatus::Completed {
            db.with_connection(|conn| {
                reminder_manager::cancel_pending_reminders_for_task_on_conn(conn, &task.id, &now_iso)
            })?;
            continue;
        }

        // Per-category enablement guards
        if reminder.reminder_type == ReminderType::Overdue && !settings.overdue_reminders_enabled {
            continue;
        }
        if task.is_recurring && !settings.recurring_reminders_enabled {
            continue;
        }
        if !task.is_recurring
            && reminder.reminder_type != ReminderType::Overdue
            && !settings.task_reminders_enabled
        {
            continue;
        }

        if reminder.reminder_type == ReminderType::Overdue
            && reminder.repeat_count > settings.overdue_max_repeats
        {
            db.with_connection(|conn| {
                reminder.status = ReminderStatus::Cancelled;
                reminder.updated_at = now_iso.clone();
                reminder_queries::update_reminder_record(conn, &reminder)?;
                Ok::<(), TaskServiceError>(())
            })?;
            continue;
        }

        // Missed reminder lateness policy
        if let Ok(trigger_dt) = reminder_calculator::parse_utc_iso(&reminder.trigger_at) {
            if reminder_calculator::evaluate_missed_reminder(
                trigger_dt,
                now_dt,
                settings.missed_reminder_policy,
                settings.max_acceptable_lateness_minutes,
            ) == MissedDecision::SkipStale
            {
                db.with_connection(|conn| {
                    reminder.status = ReminderStatus::Cancelled;
                    reminder.last_error = Some("Skipped stale missed reminder.".to_string());
                    reminder.updated_at = now_iso.clone();
                    reminder_queries::update_reminder_record(conn, &reminder)?;
                    Ok::<(), TaskServiceError>(())
                })?;
                result.skipped_stale_count += 1;
                continue;
            }
        }

        // Quiet hours deferral
        if reminder_calculator::is_in_quiet_hours(now_dt, &Local, &settings) {
            if settings.quiet_hours_defer_until_end {
                let deferred_dt =
                    reminder_calculator::next_quiet_hours_end_utc(now_dt, &Local, &settings);
                let deferred_iso = reminder_calculator::format_utc_iso(deferred_dt);
                db.with_connection(|conn| {
                    reminder.trigger_at = deferred_iso;
                    reminder.updated_at = now_iso.clone();
                    reminder_queries::update_reminder_record(conn, &reminder)?;
                    Ok::<(), TaskServiceError>(())
                })?;
                result.deferred_count += 1;
            }
            continue;
        }

        let (notif_title, notif_body) = build_notification_copy(&task, &reminder, &settings);

        // Atomic claim inside transaction before firing OS notification
        let claimed = db.with_connection(|conn| {
            let tx = conn.transaction()?;
            let won = reminder_queries::claim_and_mark_delivered(&tx, &reminder.id, &now_iso)?;
            tx.commit()?;
            Ok::<bool, TaskServiceError>(won)
        })?;
        if !claimed {
            continue;
        }

        // Native desktop notification delivery
        if let Some(app_handle) = app {
            if let Err(err) = app_handle
                .notification()
                .builder()
                .title(&notif_title)
                .body(&notif_body)
                .show()
            {
                db.with_connection(|conn| {
                    reminder_queries::mark_reminder_failed(
                        conn,
                        &reminder.id,
                        &err.to_string(),
                        &now_iso,
                    )?;
                    Ok::<(), TaskServiceError>(())
                })?;
                let _ = app_handle.emit("reminder://updated", &task.id);
                result.failed_count += 1;
                continue;
            }
        }

        // Persist delivery history and schedule next overdue repeat if within repeat limit
        db.with_connection(|conn| {
            let tx = conn.transaction()?;
            let history = NotificationHistoryItem {
                id: Uuid::new_v4().to_string(),
                reminder_id: Some(reminder.id.clone()),
                task_id: task.id.clone(),
                notification_type: reminder.reminder_type.as_str().to_string(),
                title: notif_title.clone(),
                body: notif_body.clone(),
                delivered_at: now_iso.clone(),
                action_taken: None,
                created_at: now_iso.clone(),
            };
            reminder_queries::insert_notification_history(&tx, &history)?;

            if reminder.reminder_type == ReminderType::Overdue
                && reminder.repeat_count < settings.overdue_max_repeats
                && settings.overdue_reminders_enabled
            {
                let next_trigger = reminder_calculator::format_utc_iso(
                    now_dt + Duration::minutes(i64::from(settings.overdue_repeat_interval_minutes)),
                );
                let next_overdue = Reminder {
                    id: Uuid::new_v4().to_string(),
                    task_id: task.id.clone(),
                    recurrence_rule_id: reminder.recurrence_rule_id.clone(),
                    occurrence_date: reminder.occurrence_date.clone(),
                    reminder_type: ReminderType::Overdue,
                    trigger_at: next_trigger,
                    relative_offset_minutes: reminder.relative_offset_minutes,
                    status: ReminderStatus::Scheduled,
                    is_enabled: true,
                    repeat_count: reminder.repeat_count + 1,
                    last_error: None,
                    created_at: now_iso.clone(),
                    updated_at: now_iso.clone(),
                    dismissed_at: None,
                    delivered_at: None,
                    deleted_at: None,
                };
                if reminder_queries::find_duplicate_active_reminder(
                    &tx,
                    &task.id,
                    next_overdue.reminder_type,
                    next_overdue.relative_offset_minutes,
                    &next_overdue.trigger_at,
                    None,
                )?
                .is_none()
                {
                    reminder_queries::insert_reminder(&tx, &next_overdue)?;
                }
            }

            tx.commit()?;
            Ok::<(), TaskServiceError>(())
        })?;

        let notif_type = reminder.reminder_type;
        reminder.status = ReminderStatus::Delivered;
        reminder.delivered_at = Some(now_iso.clone());
        reminder.updated_at = now_iso.clone();

        let fixed_event = TriggeredReminderEvent {
            reminder,
            task_id: task.id.clone(),
            task_title: task.title.clone(),
            notification_title: notif_title,
            notification_body: notif_body,
            notification_type: notif_type,
            delivered_at: now_iso.clone(),
        };

        if let Some(app_handle) = app {
            let _ = app_handle.emit("reminder://triggered", &fixed_event);
            let _ = app_handle.emit("reminder://updated", &task.id);
        }

        result.delivered_count += 1;
        result.events.push(fixed_event);
    }

    Ok(result)
}

pub fn send_test_notification(
    app: &AppHandle,
    db: &DatabaseState,
) -> Result<NotificationPermissionStatus, TaskServiceError> {
    let permission = check_and_request_permission(app, false)?;
    if !permission.granted {
        return Err(TaskServiceError::Validation(
            "Desktop notification permission was not granted by the operating system.".to_string(),
        ));
    }

    let settings = reminder_manager::get_notification_settings(db)?;
    let body = if settings.show_task_details_in_notifications {
        "Taskora native desktop reminders are active and ready."
    } else {
        "Test notification (task detail previews are disabled)."
    };

    app.notification()
        .builder()
        .title("Taskora")
        .body(body)
        .show()
        .map_err(|err| TaskServiceError::Validation(format!("Failed to show notification: {err}")))?;

    Ok(permission)
}

pub fn check_and_request_permission(
    app: &AppHandle,
    request_if_prompt: bool,
) -> Result<NotificationPermissionStatus, TaskServiceError> {
    let caps = platform::current_platform_capabilities();
    let mut state = app
        .notification()
        .permission_state()
        .map_err(|err| TaskServiceError::Validation(format!("Permission check failed: {err}")))?;

    if request_if_prompt && !matches!(state, tauri::plugin::PermissionState::Granted) {
        if let Ok(next_state) = app.notification().request_permission() {
            state = next_state;
        }
    }

    let granted = matches!(state, tauri::plugin::PermissionState::Granted);
    let state_label = match state {
        tauri::plugin::PermissionState::Granted => "granted",
        tauri::plugin::PermissionState::Denied => "denied",
        tauri::plugin::PermissionState::Prompt | tauri::plugin::PermissionState::PromptWithRationale => {
            "prompt"
        }
    };

    Ok(NotificationPermissionStatus {
        granted,
        state: state_label.to_string(),
        platform: caps.platform,
        supports_action_buttons: caps.native_notification_actions_supported,
        note: if caps.native_notification_actions_supported {
            "Native OS alerts enabled; interactive Open, Complete, and Snooze controls are also available inside Taskora."
                .to_string()
        } else {
            "Native OS alerts use libnotify/WinRT; interactive Open, Complete, and Snooze controls are handled in Taskora's reminder host."
                .to_string()
        },
    })
}

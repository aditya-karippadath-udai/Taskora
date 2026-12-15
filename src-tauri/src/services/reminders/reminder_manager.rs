use chrono::Duration;
use rusqlite::Connection;
use uuid::Uuid;

use crate::database::queries::{reminder_queries, task_queries};
use crate::database::DatabaseState;
use crate::models::{
    CreateReminderInput, NotificationCloseBehavior, NotificationHistoryPage,
    NotificationHistoryQuery, NotificationSettings, Reminder, ReminderStatus, ReminderTemplate,
    ReminderType, SnoozeReminderInput, Task, TaskStatus, UpcomingReminderItem,
    UpcomingRemindersQuery, UpdateNotificationSettingsInput, UpdateReminderInput,
};
use crate::services::reminders::reminder_calculator;
use crate::services::task_service::TaskServiceError;

fn validate_settings_values(settings: &NotificationSettings) -> Result<(), TaskServiceError> {
    reminder_calculator::parse_hhmm(&settings.default_reminder_time, "Default reminder time")
        .map_err(TaskServiceError::Validation)?;
    reminder_calculator::parse_hhmm(&settings.quiet_hours_start, "Quiet hours start")
        .map_err(TaskServiceError::Validation)?;
    reminder_calculator::parse_hhmm(&settings.quiet_hours_end, "Quiet hours end")
        .map_err(TaskServiceError::Validation)?;

    if settings.default_lead_minutes < 0 || settings.default_lead_minutes > 10_080 {
        return Err(TaskServiceError::Validation(
            "Default lead minutes must be between 0 and 10,080.".to_string(),
        ));
    }
    if settings.overdue_repeat_interval_minutes < 5 || settings.overdue_repeat_interval_minutes > 10_080 {
        return Err(TaskServiceError::Validation(
            "Overdue repeat interval must be between 5 and 10,080 minutes.".to_string(),
        ));
    }
    if settings.overdue_max_repeats < 0 || settings.overdue_max_repeats > 50 {
        return Err(TaskServiceError::Validation(
            "Overdue maximum repeats must be between 0 and 50.".to_string(),
        ));
    }
    if settings.max_acceptable_lateness_minutes < 1 || settings.max_acceptable_lateness_minutes > 43_200 {
        return Err(TaskServiceError::Validation(
            "Maximum acceptable lateness must be between 1 and 43,200 minutes.".to_string(),
        ));
    }
    for &d in &settings.quiet_hours_days {
        if !(1..=7).contains(&d) {
            return Err(TaskServiceError::Validation(
                "Quiet hours days must use ISO weekday numbers 1..7.".to_string(),
            ));
        }
    }
    Ok(())
}

pub fn create_reminder_on_conn(
    conn: &Connection,
    task: &Task,
    reminder_type: ReminderType,
    relative_offset_minutes: Option<i32>,
    explicit_trigger_at: Option<&str>,
    is_enabled: bool,
    allow_duplicate_skip: bool,
    now_utc: &str,
) -> Result<Option<Reminder>, TaskServiceError> {
    if task.deleted_at.is_some() {
        return Err(TaskServiceError::Validation(
            "Cannot attach a reminder to a deleted task.".to_string(),
        ));
    }

    let settings = reminder_queries::select_notification_settings(conn)?;
    let (trigger_at, normalized_offset) = reminder_calculator::compute_trigger_at(
        reminder_type,
        relative_offset_minutes,
        explicit_trigger_at,
        task.due_date.as_deref(),
        task.due_time.as_deref(),
        &settings.default_reminder_time,
    )
    .map_err(TaskServiceError::Validation)?;

    if reminder_queries::find_duplicate_active_reminder(
        conn,
        &task.id,
        reminder_type,
        normalized_offset,
        &trigger_at,
        None,
    )?
    .is_some()
    {
        if allow_duplicate_skip {
            return Ok(None);
        }
        return Err(TaskServiceError::Validation(
            "An identical active reminder already exists for this task.".to_string(),
        ));
    }

    let reminder = Reminder {
        id: Uuid::new_v4().to_string(),
        task_id: task.id.clone(),
        recurrence_rule_id: task.recurrence_rule_id.clone(),
        occurrence_date: task.occurrence_date.clone(),
        reminder_type,
        trigger_at,
        relative_offset_minutes: normalized_offset,
        status: ReminderStatus::Scheduled,
        is_enabled,
        repeat_count: 0,
        last_error: None,
        created_at: now_utc.to_string(),
        updated_at: now_utc.to_string(),
        dismissed_at: None,
        delivered_at: None,
        deleted_at: None,
    };

    reminder_queries::insert_reminder(conn, &reminder)?;
    Ok(Some(reminder))
}

pub fn create_reminders_for_task_on_conn(
    conn: &Connection,
    task: &Task,
    templates: &[ReminderTemplate],
    now_utc: &str,
) -> Result<Vec<Reminder>, TaskServiceError> {
    let mut created = Vec::new();
    for tpl in templates {
        if let Some(rem) = create_reminder_on_conn(
            conn,
            task,
            tpl.reminder_type,
            tpl.relative_offset_minutes,
            tpl.trigger_at.as_deref(),
            tpl.is_enabled,
            true,
            now_utc,
        )? {
            created.push(rem);
        }
    }
    Ok(created)
}

pub fn create_reminder(
    db: &DatabaseState,
    input: CreateReminderInput,
) -> Result<Reminder, TaskServiceError> {
    let now_utc = reminder_calculator::utc_now_iso();
    db.with_connection(|conn| {
        let task = task_queries::select_task_by_id(conn, &input.task_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;
        let created = create_reminder_on_conn(
            conn,
            &task,
            input.reminder_type,
            input.relative_offset_minutes,
            input.trigger_at.as_deref(),
            input.is_enabled.unwrap_or(true),
            false,
            &now_utc,
        )?;
        created.ok_or(TaskServiceError::Database)
    })
}

pub fn update_reminder(
    db: &DatabaseState,
    input: UpdateReminderInput,
) -> Result<Reminder, TaskServiceError> {
    let now_utc = reminder_calculator::utc_now_iso();
    db.with_connection(|conn| {
        let mut existing = reminder_queries::select_reminder_by_id(conn, &input.id)?
            .ok_or_else(|| TaskServiceError::NotFound("Reminder not found.".to_string()))?;
        if existing.deleted_at.is_some() {
            return Err(TaskServiceError::NotFound("Reminder not found.".to_string()));
        }

        let task = task_queries::select_task_by_id(conn, &existing.task_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Parent task not found.".to_string()))?;
        let settings = reminder_queries::select_notification_settings(conn)?;

        let next_type = input.reminder_type.unwrap_or(existing.reminder_type);
        let next_offset = match input.relative_offset_minutes {
            Some(v) => v,
            None => existing.relative_offset_minutes,
        };
        let next_explicit_trigger = match &input.trigger_at {
            Some(opt) => opt.as_deref(),
            None => Some(existing.trigger_at.as_str()),
        };

        let schedule_changed = input.reminder_type.is_some()
            || input.relative_offset_minutes.is_some()
            || input.trigger_at.is_some();

        if schedule_changed {
            let (trigger_at, normalized_offset) = reminder_calculator::compute_trigger_at(
                next_type,
                next_offset,
                next_explicit_trigger,
                task.due_date.as_deref(),
                task.due_time.as_deref(),
                &settings.default_reminder_time,
            )
            .map_err(TaskServiceError::Validation)?;

            if reminder_queries::find_duplicate_active_reminder(
                conn,
                &task.id,
                next_type,
                normalized_offset,
                &trigger_at,
                Some(&existing.id),
            )?
            .is_some()
            {
                return Err(TaskServiceError::Validation(
                    "An identical active reminder already exists for this task.".to_string(),
                ));
            }

            existing.reminder_type = next_type;
            existing.relative_offset_minutes = normalized_offset;
            existing.trigger_at = trigger_at;
            if matches!(
                existing.status,
                ReminderStatus::Failed | ReminderStatus::Dismissed | ReminderStatus::Cancelled
            ) {
                existing.status = ReminderStatus::Scheduled;
                existing.last_error = None;
            }
        }

        if let Some(enabled) = input.is_enabled {
            existing.is_enabled = enabled;
        }
        existing.updated_at = now_utc;

        reminder_queries::update_reminder_record(conn, &existing)?;
        Ok(existing)
    })
}

pub fn delete_reminder(db: &DatabaseState, id: &str) -> Result<(), TaskServiceError> {
    let now_utc = reminder_calculator::utc_now_iso();
    db.with_connection(|conn| {
        let affected = reminder_queries::delete_reminder_by_id(conn, id, &now_utc)?;
        if affected == 0 {
            return Err(TaskServiceError::NotFound("Reminder not found.".to_string()));
        }
        Ok(())
    })
}

pub fn list_task_reminders(
    db: &DatabaseState,
    task_id: &str,
    include_cancelled: Option<bool>,
) -> Result<Vec<Reminder>, TaskServiceError> {
    db.with_connection(|conn| {
        Ok(reminder_queries::select_reminders_for_task(
            conn,
            task_id,
            include_cancelled.unwrap_or(false),
        )?)
    })
}

pub fn list_upcoming_reminders(
    db: &DatabaseState,
    query: UpcomingRemindersQuery,
) -> Result<Vec<UpcomingReminderItem>, TaskServiceError> {
    let limit = query.limit.unwrap_or(200).clamp(1, 500);
    db.with_connection(|conn| {
        Ok(reminder_queries::select_upcoming_reminders(
            conn,
            query.status,
            query.search.as_deref(),
            limit,
        )?)
    })
}

pub fn snooze_reminder(
    db: &DatabaseState,
    input: SnoozeReminderInput,
) -> Result<Reminder, TaskServiceError> {
    let now_dt = reminder_calculator::utc_now_dt();
    let now_iso = reminder_calculator::format_utc_iso(now_dt);
    let snooze_until = reminder_calculator::compute_snooze_until(now_dt, input.duration_minutes)
        .map_err(TaskServiceError::Validation)?;
    let snooze_iso = reminder_calculator::format_utc_iso(snooze_until);

    db.with_connection(|conn| {
        let mut reminder = reminder_queries::select_reminder_by_id(conn, &input.id)?
            .ok_or_else(|| TaskServiceError::NotFound("Reminder not found.".to_string()))?;
        if reminder.deleted_at.is_some() {
            return Err(TaskServiceError::NotFound("Reminder not found.".to_string()));
        }
        let task = task_queries::select_task_by_id(conn, &reminder.task_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Parent task not found.".to_string()))?;
        if task.deleted_at.is_some() || task.status == TaskStatus::Completed {
            return Err(TaskServiceError::Validation(
                "Cannot snooze a reminder for a completed or deleted task.".to_string(),
            ));
        }

        // Reuse the existing reminder row to avoid duplicate active rows on repeated snoozes
        reminder.trigger_at = snooze_iso;
        reminder.status = ReminderStatus::Snoozed;
        reminder.is_enabled = true;
        reminder.last_error = None;
        reminder.dismissed_at = None;
        reminder.updated_at = now_iso.clone();

        let tx = conn.transaction()?;
        reminder_queries::update_reminder_record(&tx, &reminder)?;
        reminder_queries::update_latest_history_action(
            &tx,
            &reminder.id,
            &format!("snoozed_{}m", input.duration_minutes),
        )?;
        tx.commit()?;

        Ok(reminder)
    })
}

pub fn dismiss_reminder(db: &DatabaseState, id: &str) -> Result<Reminder, TaskServiceError> {
    let now_iso = reminder_calculator::utc_now_iso();
    db.with_connection(|conn| {
        let mut reminder = reminder_queries::select_reminder_by_id(conn, id)?
            .ok_or_else(|| TaskServiceError::NotFound("Reminder not found.".to_string()))?;
        if reminder.deleted_at.is_some() {
            return Err(TaskServiceError::NotFound("Reminder not found.".to_string()));
        }
        reminder.status = ReminderStatus::Dismissed;
        reminder.dismissed_at = Some(now_iso.clone());
        reminder.updated_at = now_iso;

        let tx = conn.transaction()?;
        reminder_queries::update_reminder_record(&tx, &reminder)?;
        reminder_queries::update_latest_history_action(&tx, &reminder.id, "dismissed")?;
        tx.commit()?;

        Ok(reminder)
    })
}

pub fn cancel_pending_reminders_for_task_on_conn(
    conn: &Connection,
    task_id: &str,
    now_utc: &str,
) -> Result<(), TaskServiceError> {
    reminder_queries::cancel_active_reminders_for_task(conn, task_id, now_utc)?;
    Ok(())
}

pub fn soft_delete_reminders_for_task_on_conn(
    conn: &Connection,
    task_id: &str,
    now_utc: &str,
) -> Result<(), TaskServiceError> {
    reminder_queries::soft_delete_reminders_for_task(conn, task_id, now_utc)?;
    Ok(())
}

pub fn recalculate_relative_reminders_for_task_on_conn(
    conn: &Connection,
    task: &Task,
    now_utc: &str,
) -> Result<(), TaskServiceError> {
    let settings = reminder_queries::select_notification_settings(conn)?;
    let reminders = reminder_queries::select_reminders_for_task(conn, &task.id, false)?;

    for mut rem in reminders {
        if rem.status != ReminderStatus::Scheduled {
            continue;
        }
        if rem.reminder_type == ReminderType::Absolute {
            continue;
        }
        if task.due_date.is_none() || task.deleted_at.is_some() || task.status == TaskStatus::Completed {
            rem.status = ReminderStatus::Cancelled;
            rem.updated_at = now_utc.to_string();
            reminder_queries::update_reminder_record(conn, &rem)?;
            continue;
        }

        if let Ok((next_trigger, next_offset)) = reminder_calculator::compute_trigger_at(
            rem.reminder_type,
            rem.relative_offset_minutes,
            None,
            task.due_date.as_deref(),
            task.due_time.as_deref(),
            &settings.default_reminder_time,
        ) {
            if reminder_queries::find_duplicate_active_reminder(
                conn,
                &task.id,
                rem.reminder_type,
                next_offset,
                &next_trigger,
                Some(&rem.id),
            )?
            .is_some()
            {
                rem.status = ReminderStatus::Cancelled;
                rem.updated_at = now_utc.to_string();
                reminder_queries::update_reminder_record(conn, &rem)?;
                continue;
            }
            rem.trigger_at = next_trigger;
            rem.relative_offset_minutes = next_offset;
            rem.updated_at = now_utc.to_string();
            reminder_queries::update_reminder_record(conn, &rem)?;
        }
    }

    Ok(())
}

pub fn sync_occurrence_reminders_for_task_on_conn(
    conn: &Connection,
    task: &Task,
    templates: &[ReminderTemplate],
    now_utc: &str,
) -> Result<(), TaskServiceError> {
    if task.status != TaskStatus::Todo || task.deleted_at.is_some() {
        return Ok(());
    }
    // Cancel pending scheduled reminders created for this occurrence and regenerate from rule defaults
    reminder_queries::cancel_active_reminders_for_task(conn, &task.id, now_utc)?;
    create_reminders_for_task_on_conn(conn, task, templates, now_utc)?;
    Ok(())
}

pub fn get_notification_settings_on_conn(
    conn: &Connection,
) -> Result<NotificationSettings, TaskServiceError> {
    let mut settings = reminder_queries::select_notification_settings(conn)?;
    if settings.notifications_paused {
        if let Some(ref until_raw) = settings.notifications_paused_until {
            if let Ok(until_dt) = reminder_calculator::parse_utc_iso(until_raw) {
                let now_dt = reminder_calculator::utc_now_dt();
                if until_dt <= now_dt {
                    settings.notifications_paused = false;
                    settings.notifications_paused_until = None;
                    settings.updated_at = reminder_calculator::format_utc_iso(now_dt);
                    reminder_queries::upsert_notification_settings(conn, &settings)?;
                }
            }
        }
    }
    Ok(settings)
}

pub fn get_notification_settings(db: &DatabaseState) -> Result<NotificationSettings, TaskServiceError> {
    db.with_connection(|conn| get_notification_settings_on_conn(conn))
}

pub fn update_notification_settings(
    db: &DatabaseState,
    input: UpdateNotificationSettingsInput,
) -> Result<NotificationSettings, TaskServiceError> {
    let now_utc = reminder_calculator::utc_now_iso();
    db.with_connection(|conn| {
        let mut current = get_notification_settings_on_conn(conn)?;

        if let Some(v) = input.enabled {
            current.enabled = v;
        }
        if let Some(v) = input.task_reminders_enabled {
            current.task_reminders_enabled = v;
        }
        if let Some(v) = input.overdue_reminders_enabled {
            current.overdue_reminders_enabled = v;
        }
        if let Some(v) = input.overdue_repeat_interval_minutes {
            current.overdue_repeat_interval_minutes = v;
        }
        if let Some(v) = input.overdue_max_repeats {
            current.overdue_max_repeats = v;
        }
        if let Some(v) = input.recurring_reminders_enabled {
            current.recurring_reminders_enabled = v;
        }
        if let Some(v) = input.sound_enabled {
            current.sound_enabled = v;
        }
        if let Some(v) = input.default_reminder_time {
            current.default_reminder_time = v;
        }
        if let Some(v) = input.default_lead_minutes {
            current.default_lead_minutes = v;
        }
        if let Some(v) = input.show_task_details_in_notifications {
            current.show_task_details_in_notifications = v;
        }
        if let Some(v) = input.missed_reminder_policy {
            current.missed_reminder_policy = v;
        }
        if let Some(v) = input.max_acceptable_lateness_minutes {
            current.max_acceptable_lateness_minutes = v;
        }
        if let Some(v) = input.quiet_hours_enabled {
            current.quiet_hours_enabled = v;
        }
        if let Some(v) = input.quiet_hours_start {
            current.quiet_hours_start = v;
        }
        if let Some(v) = input.quiet_hours_end {
            current.quiet_hours_end = v;
        }
        if let Some(v) = input.quiet_hours_days {
            current.quiet_hours_days = v;
        }
        if let Some(v) = input.quiet_hours_defer_until_end {
            current.quiet_hours_defer_until_end = v;
        }
        if let Some(v) = input.notifications_paused {
            current.notifications_paused = v;
        }
        if let Some(v) = input.notifications_paused_until {
            current.notifications_paused_until = v;
        }
        if let Some(v) = input.close_behavior {
            current.close_behavior = v;
        }
        if let Some(v) = input.launch_on_startup {
            current.launch_on_startup = v;
        }

        validate_settings_values(&current)?;
        current.updated_at = now_utc;
        reminder_queries::upsert_notification_settings(conn, &current)?;
        Ok(current)
    })
}

pub fn set_close_behavior(
    db: &DatabaseState,
    behavior: NotificationCloseBehavior,
) -> Result<NotificationSettings, TaskServiceError> {
    update_notification_settings(
        db,
        UpdateNotificationSettingsInput {
            close_behavior: Some(behavior),
            ..Default::default()
        },
    )
}

pub fn pause_all_notifications(
    db: &DatabaseState,
    duration_minutes: Option<i32>,
) -> Result<NotificationSettings, TaskServiceError> {
    let paused_until = match duration_minutes {
        Some(mins) => {
            if !(1..=43_200).contains(&mins) {
                return Err(TaskServiceError::Validation(
                    "Pause duration must be between 1 minute and 30 days.".to_string(),
                ));
            }
            Some(reminder_calculator::format_utc_iso(
                reminder_calculator::utc_now_dt() + Duration::minutes(i64::from(mins)),
            ))
        }
        None => None,
    };

    update_notification_settings(
        db,
        UpdateNotificationSettingsInput {
            notifications_paused: Some(true),
            notifications_paused_until: Some(paused_until),
            ..Default::default()
        },
    )
}

pub fn resume_all_notifications(db: &DatabaseState) -> Result<NotificationSettings, TaskServiceError> {
    update_notification_settings(
        db,
        UpdateNotificationSettingsInput {
            notifications_paused: Some(false),
            notifications_paused_until: Some(None),
            ..Default::default()
        },
    )
}

pub fn list_notification_history(
    db: &DatabaseState,
    query: NotificationHistoryQuery,
) -> Result<NotificationHistoryPage, TaskServiceError> {
    let limit = query.limit.unwrap_or(50).clamp(1, 200);
    let offset = query.offset.unwrap_or(0).max(0);
    db.with_connection(|conn| {
        Ok(reminder_queries::select_notification_history(
            conn,
            limit,
            offset,
            query.notification_type.as_deref(),
            query.search.as_deref(),
        )?)
    })
}

pub fn sanitize_reminder_templates(
    templates: Option<Vec<ReminderTemplate>>,
) -> Result<Vec<ReminderTemplate>, TaskServiceError> {
    let mut cleaned: Vec<ReminderTemplate> = Vec::new();
    for tpl in templates.unwrap_or_default() {
        match tpl.reminder_type {
            ReminderType::Absolute => {
                let raw = tpl
                    .trigger_at
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .ok_or_else(|| {
                        TaskServiceError::Validation(
                            "Absolute reminder template requires a date and time.".to_string(),
                        )
                    })?;
                let normalized = reminder_calculator::normalize_absolute_trigger_at(raw)
                    .map_err(TaskServiceError::Validation)?;
                if !cleaned.iter().any(|existing| {
                    existing.reminder_type == ReminderType::Absolute
                        && existing.trigger_at.as_deref() == Some(normalized.as_str())
                }) {
                    cleaned.push(ReminderTemplate {
                        reminder_type: ReminderType::Absolute,
                        relative_offset_minutes: None,
                        trigger_at: Some(normalized),
                        is_enabled: tpl.is_enabled,
                    });
                }
            }
            ReminderType::AtDue => {
                if !cleaned.iter().any(|e| e.reminder_type == ReminderType::AtDue) {
                    cleaned.push(ReminderTemplate {
                        reminder_type: ReminderType::AtDue,
                        relative_offset_minutes: Some(0),
                        trigger_at: None,
                        is_enabled: tpl.is_enabled,
                    });
                }
            }
            ReminderType::BeforeDue | ReminderType::AfterDue | ReminderType::Overdue => {
                let offset = match tpl.reminder_type {
                    ReminderType::Overdue => tpl.relative_offset_minutes.unwrap_or(15),
                    _ => tpl.relative_offset_minutes.ok_or_else(|| {
                        TaskServiceError::Validation(
                            "Relative reminder requires an offset in minutes.".to_string(),
                        )
                    })?,
                };
                let max_ok = if tpl.reminder_type == ReminderType::Overdue {
                    0..=525_600
                } else {
                    1..=525_600
                };
                if !max_ok.contains(&offset) {
                    return Err(TaskServiceError::Validation(
                        "Reminder offset must be between 1 minute and 1 year.".to_string(),
                    ));
                }
                if !cleaned.iter().any(|e| {
                    e.reminder_type == tpl.reminder_type
                        && e.relative_offset_minutes == Some(offset)
                }) {
                    cleaned.push(ReminderTemplate {
                        reminder_type: tpl.reminder_type,
                        relative_offset_minutes: Some(offset),
                        trigger_at: None,
                        is_enabled: tpl.is_enabled,
                    });
                }
            }
        }
    }
    Ok(cleaned)
}

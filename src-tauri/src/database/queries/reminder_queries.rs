use rusqlite::{params, Connection, OptionalExtension, Row};

use crate::models::{
    MissedReminderPolicy, NotificationCloseBehavior, NotificationHistoryItem,
    NotificationHistoryPage, NotificationSettings, Reminder, ReminderStatus, ReminderType,
    UpcomingReminderItem,
};

const REMINDER_COLUMNS: &str = "
    r.id,
    r.task_id,
    r.recurrence_rule_id,
    r.occurrence_date,
    r.reminder_type,
    r.trigger_at,
    r.relative_offset_minutes,
    r.status,
    r.is_enabled,
    r.repeat_count,
    r.last_error,
    r.created_at,
    r.updated_at,
    r.dismissed_at,
    r.delivered_at,
    r.deleted_at
";

fn map_reminder_row(row: &Row<'_>) -> rusqlite::Result<Reminder> {
    let type_str: String = row.get(4)?;
    let status_str: String = row.get(7)?;
    let is_enabled_int: i64 = row.get(8)?;

    Ok(Reminder {
        id: row.get(0)?,
        task_id: row.get(1)?,
        recurrence_rule_id: row.get(2)?,
        occurrence_date: row.get(3)?,
        reminder_type: ReminderType::from_db(&type_str),
        trigger_at: row.get(5)?,
        relative_offset_minutes: row.get(6)?,
        status: ReminderStatus::from_db(&status_str),
        is_enabled: is_enabled_int != 0,
        repeat_count: row.get(9)?,
        last_error: row.get(10)?,
        created_at: row.get(11)?,
        updated_at: row.get(12)?,
        dismissed_at: row.get(13)?,
        delivered_at: row.get(14)?,
        deleted_at: row.get(15)?,
    })
}

pub fn insert_reminder(conn: &Connection, reminder: &Reminder) -> rusqlite::Result<()> {
    conn.execute(
        "
        INSERT INTO reminders (
            id, task_id, recurrence_rule_id, occurrence_date,
            reminder_type, trigger_at, relative_offset_minutes,
            status, is_enabled, repeat_count, last_error,
            created_at, updated_at, dismissed_at, delivered_at, deleted_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
        ",
        params![
            reminder.id,
            reminder.task_id,
            reminder.recurrence_rule_id,
            reminder.occurrence_date,
            reminder.reminder_type.as_str(),
            reminder.trigger_at,
            reminder.relative_offset_minutes,
            reminder.status.as_str(),
            i32::from(reminder.is_enabled),
            reminder.repeat_count,
            reminder.last_error,
            reminder.created_at,
            reminder.updated_at,
            reminder.dismissed_at,
            reminder.delivered_at,
            reminder.deleted_at,
        ],
    )?;
    Ok(())
}

pub fn update_reminder_record(conn: &Connection, reminder: &Reminder) -> rusqlite::Result<()> {
    conn.execute(
        "
        UPDATE reminders
        SET reminder_type = ?2,
            trigger_at = ?3,
            relative_offset_minutes = ?4,
            status = ?5,
            is_enabled = ?6,
            repeat_count = ?7,
            last_error = ?8,
            updated_at = ?9,
            dismissed_at = ?10,
            delivered_at = ?11,
            deleted_at = ?12
        WHERE id = ?1
        ",
        params![
            reminder.id,
            reminder.reminder_type.as_str(),
            reminder.trigger_at,
            reminder.relative_offset_minutes,
            reminder.status.as_str(),
            i32::from(reminder.is_enabled),
            reminder.repeat_count,
            reminder.last_error,
            reminder.updated_at,
            reminder.dismissed_at,
            reminder.delivered_at,
            reminder.deleted_at,
        ],
    )?;
    Ok(())
}

pub fn select_reminder_by_id(conn: &Connection, id: &str) -> rusqlite::Result<Option<Reminder>> {
    let sql = format!("SELECT {REMINDER_COLUMNS} FROM reminders r WHERE r.id = ?1");
    conn.query_row(&sql, params![id], map_reminder_row)
        .optional()
}

pub fn select_reminders_for_task(
    conn: &Connection,
    task_id: &str,
    include_cancelled: bool,
) -> rusqlite::Result<Vec<Reminder>> {
    let filter = if include_cancelled {
        "WHERE r.task_id = ?1 AND r.deleted_at IS NULL"
    } else {
        "WHERE r.task_id = ?1 AND r.deleted_at IS NULL AND r.status != 'cancelled'"
    };
    let sql = format!(
        "SELECT {REMINDER_COLUMNS} FROM reminders r {filter} ORDER BY r.trigger_at ASC, r.created_at ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![task_id], map_reminder_row)?;
    rows.collect()
}

pub fn find_duplicate_active_reminder(
    conn: &Connection,
    task_id: &str,
    reminder_type: ReminderType,
    relative_offset_minutes: Option<i32>,
    trigger_at: &str,
    exclude_id: Option<&str>,
) -> rusqlite::Result<Option<Reminder>> {
    let exclude = exclude_id.unwrap_or("");
    let sql = match reminder_type {
        ReminderType::Absolute => format!(
            "SELECT {REMINDER_COLUMNS}
             FROM reminders r
             WHERE r.task_id = ?1
               AND r.deleted_at IS NULL
               AND r.status IN ('scheduled', 'snoozed')
               AND r.reminder_type = 'absolute'
               AND r.trigger_at = ?2
               AND r.id != ?3
             LIMIT 1"
        ),
        _ => format!(
            "SELECT {REMINDER_COLUMNS}
             FROM reminders r
             WHERE r.task_id = ?1
               AND r.deleted_at IS NULL
               AND r.status IN ('scheduled', 'snoozed')
               AND r.reminder_type = ?2
               AND COALESCE(r.relative_offset_minutes, -999999) = COALESCE(?3, -999999)
               AND r.id != ?4
             LIMIT 1"
        ),
    };

    match reminder_type {
        ReminderType::Absolute => conn
            .query_row(&sql, params![task_id, trigger_at, exclude], map_reminder_row)
            .optional(),
        _ => conn
            .query_row(
                &sql,
                params![task_id, reminder_type.as_str(), relative_offset_minutes, exclude],
                map_reminder_row,
            )
            .optional(),
    }
}

pub fn select_due_reminders(conn: &Connection, now_utc: &str) -> rusqlite::Result<Vec<Reminder>> {
    let sql = format!(
        "SELECT {REMINDER_COLUMNS}
         FROM reminders r
         INNER JOIN tasks t ON t.id = r.task_id
         WHERE r.deleted_at IS NULL
           AND r.is_enabled = 1
           AND r.status IN ('scheduled', 'snoozed')
           AND r.trigger_at <= ?1
           AND t.deleted_at IS NULL
           AND t.status = 'todo'
         ORDER BY r.trigger_at ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![now_utc], map_reminder_row)?;
    rows.collect()
}

pub fn select_upcoming_reminders(
    conn: &Connection,
    status_filter: Option<ReminderStatus>,
    search: Option<&str>,
    limit: i64,
) -> rusqlite::Result<Vec<UpcomingReminderItem>> {
    let mut sql = format!(
        "SELECT {REMINDER_COLUMNS},
                t.title,
                t.priority,
                t.due_date,
                t.due_time,
                t.project_id,
                t.is_recurring
         FROM reminders r
         INNER JOIN tasks t ON t.id = r.task_id
         WHERE r.deleted_at IS NULL
           AND t.deleted_at IS NULL"
    );

    if let Some(status) = status_filter {
        sql.push_str(&format!(" AND r.status = '{}'", status.as_str()));
    } else {
        sql.push_str(" AND r.status IN ('scheduled', 'snoozed', 'delivered', 'failed')");
    }

    let search_pattern = search
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{}%", s.to_lowercase()));

    if search_pattern.is_some() {
        sql.push_str(" AND LOWER(t.title) LIKE ?1");
        sql.push_str(" ORDER BY r.trigger_at ASC LIMIT ?2");
    } else {
        sql.push_str(" ORDER BY r.trigger_at ASC LIMIT ?1");
    }

    let map_item = |row: &Row<'_>| -> rusqlite::Result<UpcomingReminderItem> {
        let reminder = map_reminder_row(row)?;
        let is_rec_int: i64 = row.get(21)?;
        Ok(UpcomingReminderItem {
            reminder,
            task_title: row.get(16)?,
            task_priority: row.get(17)?,
            task_due_date: row.get(18)?,
            task_due_time: row.get(19)?,
            task_project_id: row.get(20)?,
            is_recurring: is_rec_int != 0,
        })
    };

    let mut stmt = conn.prepare(&sql)?;
    if let Some(pat) = search_pattern {
        let rows = stmt.query_map(params![pat, limit], map_item)?;
        rows.collect()
    } else {
        let rows = stmt.query_map(params![limit], map_item)?;
        rows.collect()
    }
}

pub fn cancel_active_reminders_for_task(
    conn: &Connection,
    task_id: &str,
    now_utc: &str,
) -> rusqlite::Result<usize> {
    conn.execute(
        "
        UPDATE reminders
        SET status = 'cancelled', updated_at = ?2
        WHERE task_id = ?1
          AND deleted_at IS NULL
          AND status IN ('scheduled', 'snoozed')
        ",
        params![task_id, now_utc],
    )
}

pub fn soft_delete_reminders_for_task(
    conn: &Connection,
    task_id: &str,
    now_utc: &str,
) -> rusqlite::Result<usize> {
    conn.execute(
        "
        UPDATE reminders
        SET status = CASE WHEN status IN ('scheduled', 'snoozed') THEN 'cancelled' ELSE status END,
            deleted_at = ?2,
            updated_at = ?2
        WHERE task_id = ?1 AND deleted_at IS NULL
        ",
        params![task_id, now_utc],
    )
}

pub fn delete_reminder_by_id(conn: &Connection, id: &str, now_utc: &str) -> rusqlite::Result<usize> {
    conn.execute(
        "
        UPDATE reminders
        SET status = CASE WHEN status IN ('scheduled', 'snoozed') THEN 'cancelled' ELSE status END,
            deleted_at = ?2,
            updated_at = ?2
        WHERE id = ?1 AND deleted_at IS NULL
        ",
        params![id, now_utc],
    )
}

/// Atomically claims a due reminder by transitioning `scheduled`/`snoozed` -> `delivered`.
/// Returns `Ok(true)` if this caller won the transition (preventing duplicate dispatch).
pub fn claim_and_mark_delivered(
    conn: &Connection,
    reminder_id: &str,
    delivered_at: &str,
) -> rusqlite::Result<bool> {
    let updated = conn.execute(
        "
        UPDATE reminders
        SET status = 'delivered',
            delivered_at = ?2,
            last_error = NULL,
            updated_at = ?2
        WHERE id = ?1
          AND deleted_at IS NULL
          AND is_enabled = 1
          AND status IN ('scheduled', 'snoozed')
        ",
        params![reminder_id, delivered_at],
    )?;
    Ok(updated == 1)
}

pub fn mark_reminder_failed(
    conn: &Connection,
    reminder_id: &str,
    error_message: &str,
    now_utc: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "
        UPDATE reminders
        SET status = 'failed',
            last_error = ?2,
            updated_at = ?3
        WHERE id = ?1 AND deleted_at IS NULL
        ",
        params![reminder_id, error_message, now_utc],
    )?;
    Ok(())
}

pub fn insert_notification_history(
    conn: &Connection,
    item: &NotificationHistoryItem,
) -> rusqlite::Result<()> {
    conn.execute(
        "
        INSERT INTO notification_history (
            id, reminder_id, task_id, notification_type,
            title, body, delivered_at, action_taken, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
        ",
        params![
            item.id,
            item.reminder_id,
            item.task_id,
            item.notification_type,
            item.title,
            item.body,
            item.delivered_at,
            item.action_taken,
            item.created_at,
        ],
    )?;
    Ok(())
}

pub fn update_latest_history_action(
    conn: &Connection,
    reminder_id: &str,
    action_taken: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "
        UPDATE notification_history
        SET action_taken = ?2
        WHERE id = (
            SELECT id FROM notification_history
            WHERE reminder_id = ?1
            ORDER BY delivered_at DESC
            LIMIT 1
        )
        ",
        params![reminder_id, action_taken],
    )?;
    Ok(())
}

pub fn select_notification_history(
    conn: &Connection,
    limit: i64,
    offset: i64,
    notification_type: Option<&str>,
    search: Option<&str>,
) -> rusqlite::Result<NotificationHistoryPage> {
    let mut clauses = Vec::new();
    let type_filter = notification_type
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "all")
        .map(|s| s.to_string());
    let search_filter = search
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{}%", s.to_lowercase()));

    if type_filter.is_some() {
        clauses.push("notification_type = ?1".to_string());
    }
    if search_filter.is_some() {
        let param_idx = if type_filter.is_some() { 2 } else { 1 };
        clauses.push(format!(
            "(LOWER(title) LIKE ?{param_idx} OR LOWER(body) LIKE ?{param_idx})"
        ));
    }

    let where_sql = if clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", clauses.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM notification_history {where_sql}");
    let total_count: i64 = match (&type_filter, &search_filter) {
        (Some(t), Some(s)) => conn.query_row(&count_sql, params![t, s], |r| r.get(0))?,
        (Some(t), None) => conn.query_row(&count_sql, params![t], |r| r.get(0))?,
        (None, Some(s)) => conn.query_row(&count_sql, params![s], |r| r.get(0))?,
        (None, None) => conn.query_row(&count_sql, [], |r| r.get(0))?,
    };

    let map_hist = |row: &Row<'_>| -> rusqlite::Result<NotificationHistoryItem> {
        Ok(NotificationHistoryItem {
            id: row.get(0)?,
            reminder_id: row.get(1)?,
            task_id: row.get(2)?,
            notification_type: row.get(3)?,
            title: row.get(4)?,
            body: row.get(5)?,
            delivered_at: row.get(6)?,
            action_taken: row.get(7)?,
            created_at: row.get(8)?,
        })
    };

    let select_sql = match (&type_filter, &search_filter) {
        (Some(_), Some(_)) => format!(
            "SELECT id, reminder_id, task_id, notification_type, title, body, delivered_at, action_taken, created_at
             FROM notification_history {where_sql}
             ORDER BY delivered_at DESC LIMIT ?3 OFFSET ?4"
        ),
        (Some(_), None) | (None, Some(_)) => format!(
            "SELECT id, reminder_id, task_id, notification_type, title, body, delivered_at, action_taken, created_at
             FROM notification_history {where_sql}
             ORDER BY delivered_at DESC LIMIT ?2 OFFSET ?3"
        ),
        (None, None) => format!(
            "SELECT id, reminder_id, task_id, notification_type, title, body, delivered_at, action_taken, created_at
             FROM notification_history
             ORDER BY delivered_at DESC LIMIT ?1 OFFSET ?2"
        ),
    };

    let mut stmt = conn.prepare(&select_sql)?;
    let items: Vec<NotificationHistoryItem> = match (&type_filter, &search_filter) {
        (Some(t), Some(s)) => stmt
            .query_map(params![t, s, limit, offset], map_hist)?
            .collect::<rusqlite::Result<Vec<_>>>()?,
        (Some(t), None) => stmt
            .query_map(params![t, limit, offset], map_hist)?
            .collect::<rusqlite::Result<Vec<_>>>()?,
        (None, Some(s)) => stmt
            .query_map(params![s, limit, offset], map_hist)?
            .collect::<rusqlite::Result<Vec<_>>>()?,
        (None, None) => stmt
            .query_map(params![limit, offset], map_hist)?
            .collect::<rusqlite::Result<Vec<_>>>()?,
    };

    let has_more = offset + (items.len() as i64) < total_count;
    Ok(NotificationHistoryPage {
        items,
        total_count,
        has_more,
    })
}

pub fn select_notification_settings(conn: &Connection) -> rusqlite::Result<NotificationSettings> {
    let existing = conn
        .query_row(
            "
            SELECT id, enabled, task_reminders_enabled, overdue_reminders_enabled,
                   overdue_repeat_interval_minutes, overdue_max_repeats,
                   recurring_reminders_enabled, sound_enabled,
                   default_reminder_time, default_lead_minutes,
                   show_task_details_in_notifications, missed_reminder_policy,
                   max_acceptable_lateness_minutes, quiet_hours_enabled,
                   quiet_hours_start, quiet_hours_end, quiet_hours_days_json,
                   quiet_hours_defer_until_end, notifications_paused,
                   notifications_paused_until, close_behavior, launch_on_startup,
                   updated_at
            FROM notification_settings
            WHERE id = 'default'
            ",
            [],
            |row| {
                let days_json: String = row.get(16)?;
                let quiet_hours_days: Vec<i32> =
                    serde_json::from_str(&days_json).unwrap_or_else(|_| vec![1, 2, 3, 4, 5, 6, 7]);
                let missed_policy_str: String = row.get(11)?;
                let close_behavior_str: String = row.get(20)?;
                Ok(NotificationSettings {
                    id: row.get(0)?,
                    enabled: row.get::<_, i64>(1)? != 0,
                    task_reminders_enabled: row.get::<_, i64>(2)? != 0,
                    overdue_reminders_enabled: row.get::<_, i64>(3)? != 0,
                    overdue_repeat_interval_minutes: row.get(4)?,
                    overdue_max_repeats: row.get(5)?,
                    recurring_reminders_enabled: row.get::<_, i64>(6)? != 0,
                    sound_enabled: row.get::<_, i64>(7)? != 0,
                    default_reminder_time: row.get(8)?,
                    default_lead_minutes: row.get(9)?,
                    show_task_details_in_notifications: row.get::<_, i64>(10)? != 0,
                    missed_reminder_policy: MissedReminderPolicy::from_db(&missed_policy_str),
                    max_acceptable_lateness_minutes: row.get(12)?,
                    quiet_hours_enabled: row.get::<_, i64>(13)? != 0,
                    quiet_hours_start: row.get(14)?,
                    quiet_hours_end: row.get(15)?,
                    quiet_hours_days,
                    quiet_hours_defer_until_end: row.get::<_, i64>(17)? != 0,
                    notifications_paused: row.get::<_, i64>(18)? != 0,
                    notifications_paused_until: row.get(19)?,
                    close_behavior: NotificationCloseBehavior::from_db(&close_behavior_str),
                    launch_on_startup: row.get::<_, i64>(21)? != 0,
                    updated_at: row.get(22)?,
                })
            },
        )
        .optional()?;

    match existing {
        Some(settings) => Ok(settings),
        None => {
            conn.execute(
                "INSERT OR IGNORE INTO notification_settings (id, updated_at) VALUES ('default', datetime('now'))",
                [],
            )?;
            select_notification_settings(conn)
        }
    }
}

pub fn upsert_notification_settings(
    conn: &Connection,
    settings: &NotificationSettings,
) -> rusqlite::Result<()> {
    let days_json = serde_json::to_string(&settings.quiet_hours_days)
        .unwrap_or_else(|_| "[1,2,3,4,5,6,7]".to_string());
    conn.execute(
        "
        INSERT INTO notification_settings (
            id, enabled, task_reminders_enabled, overdue_reminders_enabled,
            overdue_repeat_interval_minutes, overdue_max_repeats,
            recurring_reminders_enabled, sound_enabled,
            default_reminder_time, default_lead_minutes,
            show_task_details_in_notifications, missed_reminder_policy,
            max_acceptable_lateness_minutes, quiet_hours_enabled,
            quiet_hours_start, quiet_hours_end, quiet_hours_days_json,
            quiet_hours_defer_until_end, notifications_paused,
            notifications_paused_until, close_behavior, launch_on_startup,
            updated_at
        ) VALUES (
            ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12,
            ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23
        )
        ON CONFLICT(id) DO UPDATE SET
            enabled = excluded.enabled,
            task_reminders_enabled = excluded.task_reminders_enabled,
            overdue_reminders_enabled = excluded.overdue_reminders_enabled,
            overdue_repeat_interval_minutes = excluded.overdue_repeat_interval_minutes,
            overdue_max_repeats = excluded.overdue_max_repeats,
            recurring_reminders_enabled = excluded.recurring_reminders_enabled,
            sound_enabled = excluded.sound_enabled,
            default_reminder_time = excluded.default_reminder_time,
            default_lead_minutes = excluded.default_lead_minutes,
            show_task_details_in_notifications = excluded.show_task_details_in_notifications,
            missed_reminder_policy = excluded.missed_reminder_policy,
            max_acceptable_lateness_minutes = excluded.max_acceptable_lateness_minutes,
            quiet_hours_enabled = excluded.quiet_hours_enabled,
            quiet_hours_start = excluded.quiet_hours_start,
            quiet_hours_end = excluded.quiet_hours_end,
            quiet_hours_days_json = excluded.quiet_hours_days_json,
            quiet_hours_defer_until_end = excluded.quiet_hours_defer_until_end,
            notifications_paused = excluded.notifications_paused,
            notifications_paused_until = excluded.notifications_paused_until,
            close_behavior = excluded.close_behavior,
            launch_on_startup = excluded.launch_on_startup,
            updated_at = excluded.updated_at
        ",
        params![
            settings.id,
            i32::from(settings.enabled),
            i32::from(settings.task_reminders_enabled),
            i32::from(settings.overdue_reminders_enabled),
            settings.overdue_repeat_interval_minutes,
            settings.overdue_max_repeats,
            i32::from(settings.recurring_reminders_enabled),
            i32::from(settings.sound_enabled),
            settings.default_reminder_time,
            settings.default_lead_minutes,
            i32::from(settings.show_task_details_in_notifications),
            settings.missed_reminder_policy.as_str(),
            settings.max_acceptable_lateness_minutes,
            i32::from(settings.quiet_hours_enabled),
            settings.quiet_hours_start,
            settings.quiet_hours_end,
            days_json,
            i32::from(settings.quiet_hours_defer_until_end),
            i32::from(settings.notifications_paused),
            settings.notifications_paused_until,
            settings.close_behavior.as_str(),
            i32::from(settings.launch_on_startup),
            settings.updated_at,
        ],
    )?;
    Ok(())
}

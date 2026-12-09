use chrono::{
    DateTime, Datelike, Duration, Local, NaiveDate, NaiveDateTime, NaiveTime, SecondsFormat,
    TimeZone, Timelike, Utc,
};

use crate::models::{MissedReminderPolicy, NotificationSettings, ReminderType};

pub fn utc_now_dt() -> DateTime<Utc> {
    Utc::now()
}

pub fn format_utc_iso(dt: DateTime<Utc>) -> String {
    dt.to_rfc3339_opts(SecondsFormat::Secs, true)
}

pub fn utc_now_iso() -> String {
    format_utc_iso(utc_now_dt())
}

pub fn parse_utc_iso(raw: &str) -> Result<DateTime<Utc>, String> {
    let trimmed = raw.trim();
    DateTime::parse_from_rfc3339(trimmed)
        .map(|dt| dt.with_timezone(&Utc))
        .map_err(|_| format!("Invalid RFC3339 timestamp: \"{trimmed}\""))
}

pub fn parse_hhmm(raw: &str, field_name: &str) -> Result<NaiveTime, String> {
    let trimmed = raw.trim();
    NaiveTime::parse_from_str(trimmed, "%H:%M").map_err(|_| {
        format!("{field_name} must be a valid 24-hour HH:MM time (received \"{trimmed}\").")
    })
}

pub fn local_wall_to_utc_with_tz<Tz: TimeZone>(
    tz: &Tz,
    date: NaiveDate,
    time: NaiveTime,
) -> DateTime<Utc> {
    let naive = date.and_time(time);
    if let Some(dt) = tz.from_local_datetime(&naive).earliest() {
        return dt.with_timezone(&Utc);
    }
    if let Some(dt) = tz.from_local_datetime(&naive).latest() {
        return dt.with_timezone(&Utc);
    }
    // DST spring-forward gap fallback: advance 60 minutes until valid local time
    let shifted = naive + Duration::hours(1);
    if let Some(dt) = tz.from_local_datetime(&shifted).earliest() {
        return dt.with_timezone(&Utc);
    }
    DateTime::<Utc>::from_naive_utc_and_offset(naive, Utc)
}

pub fn local_wall_to_utc(date: NaiveDate, time: NaiveTime) -> DateTime<Utc> {
    local_wall_to_utc_with_tz(&Local, date, time)
}

pub fn normalize_absolute_trigger_at(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Absolute reminder timestamp is required.".to_string());
    }
    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        return Ok(format_utc_iso(dt.with_timezone(&Utc)));
    }
    for fmt in ["%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M"] {
        if let Ok(naive) = NaiveDateTime::parse_from_str(trimmed, fmt) {
            return Ok(format_utc_iso(local_wall_to_utc(naive.date(), naive.time())));
        }
    }
    Err("Reminder date/time must be an ISO timestamp or YYYY-MM-DD HH:MM.".to_string())
}

pub fn compute_trigger_at_with_tz<Tz: TimeZone>(
    tz: &Tz,
    reminder_type: ReminderType,
    relative_offset_minutes: Option<i32>,
    explicit_trigger_at: Option<&str>,
    due_date: Option<&str>,
    due_time: Option<&str>,
    default_reminder_time: &str,
) -> Result<(String, Option<i32>), String> {
    match reminder_type {
        ReminderType::Absolute => {
            let raw = explicit_trigger_at
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .ok_or_else(|| "Custom reminder date and time are required.".to_string())?;
            let normalized = if let Ok(dt) = DateTime::parse_from_rfc3339(raw) {
                format_utc_iso(dt.with_timezone(&Utc))
            } else {
                let mut parsed_naive = None;
                for fmt in [
                    "%Y-%m-%dT%H:%M:%S",
                    "%Y-%m-%dT%H:%M",
                    "%Y-%m-%d %H:%M:%S",
                    "%Y-%m-%d %H:%M",
                ] {
                    if let Ok(naive) = NaiveDateTime::parse_from_str(raw, fmt) {
                        parsed_naive = Some(naive);
                        break;
                    }
                }
                let naive = parsed_naive.ok_or_else(|| {
                    "Reminder date/time must be a valid ISO timestamp or YYYY-MM-DD HH:MM."
                        .to_string()
                })?;
                format_utc_iso(local_wall_to_utc_with_tz(tz, naive.date(), naive.time()))
            };
            Ok((normalized, None))
        }
        ReminderType::BeforeDue | ReminderType::AtDue | ReminderType::AfterDue | ReminderType::Overdue => {
            let date_str = due_date
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .ok_or_else(|| {
                    "Relative reminders require the task to have a due date.".to_string()
                })?;
            let date = NaiveDate::parse_from_str(date_str, "%Y-%m-%d").map_err(|_| {
                "Task due date must be a valid YYYY-MM-DD calendar date.".to_string()
            })?;

            let time = match due_time.map(str::trim).filter(|s| !s.is_empty()) {
                Some(t) => parse_hhmm(t, "Due time")?,
                None => parse_hhmm(default_reminder_time, "Default reminder time")
                    .unwrap_or_else(|_| NaiveTime::from_hms_opt(9, 0, 0).expect("09:00")),
            };

            let anchor_utc = local_wall_to_utc_with_tz(tz, date, time);

            match reminder_type {
                ReminderType::AtDue => Ok((format_utc_iso(anchor_utc), Some(0))),
                ReminderType::BeforeDue => {
                    let offset = relative_offset_minutes.ok_or_else(|| {
                        "Offset in minutes is required for a before-due reminder.".to_string()
                    })?;
                    if !(1..=525_600).contains(&offset) {
                        return Err("Reminder offset must be between 1 minute and 1 year.".to_string());
                    }
                    let trigger = anchor_utc - Duration::minutes(i64::from(offset));
                    Ok((format_utc_iso(trigger), Some(offset)))
                }
                ReminderType::AfterDue => {
                    let offset = relative_offset_minutes.ok_or_else(|| {
                        "Offset in minutes is required for an after-due reminder.".to_string()
                    })?;
                    if !(1..=525_600).contains(&offset) {
                        return Err("Reminder offset must be between 1 minute and 1 year.".to_string());
                    }
                    let trigger = anchor_utc + Duration::minutes(i64::from(offset));
                    Ok((format_utc_iso(trigger), Some(offset)))
                }
                ReminderType::Overdue => {
                    let offset = relative_offset_minutes.unwrap_or(15);
                    if !(0..=525_600).contains(&offset) {
                        return Err("Overdue offset must be between 0 minutes and 1 year.".to_string());
                    }
                    let trigger = anchor_utc + Duration::minutes(i64::from(offset));
                    Ok((format_utc_iso(trigger), Some(offset)))
                }
                ReminderType::Absolute => unreachable!(),
            }
        }
    }
}

pub fn compute_trigger_at(
    reminder_type: ReminderType,
    relative_offset_minutes: Option<i32>,
    explicit_trigger_at: Option<&str>,
    due_date: Option<&str>,
    due_time: Option<&str>,
    default_reminder_time: &str,
) -> Result<(String, Option<i32>), String> {
    compute_trigger_at_with_tz(
        &Local,
        reminder_type,
        relative_offset_minutes,
        explicit_trigger_at,
        due_date,
        due_time,
        default_reminder_time,
    )
}

pub fn is_in_quiet_hours<Tz: TimeZone>(
    now_utc: DateTime<Utc>,
    tz: &Tz,
    settings: &NotificationSettings,
) -> bool {
    if !settings.quiet_hours_enabled || settings.quiet_hours_days.is_empty() {
        return false;
    }
    let Ok(start_t) = parse_hhmm(&settings.quiet_hours_start, "Quiet hours start") else {
        return false;
    };
    let Ok(end_t) = parse_hhmm(&settings.quiet_hours_end, "Quiet hours end") else {
        return false;
    };
    if start_t == end_t {
        return false;
    }

    let local_now = now_utc.with_timezone(tz);
    let now_t = local_now.time();
    let today_iso = local_now.weekday().number_from_monday() as i32;

    if start_t < end_t {
        settings.quiet_hours_days.contains(&today_iso) && now_t >= start_t && now_t < end_t
    } else {
        // Wraps past midnight (e.g., 22:00 -> 08:00)
        if now_t >= start_t {
            settings.quiet_hours_days.contains(&today_iso)
        } else if now_t < end_t {
            let yesterday_iso = (local_now.date_naive() - Duration::days(1))
                .weekday()
                .number_from_monday() as i32;
            settings.quiet_hours_days.contains(&yesterday_iso)
        } else {
            false
        }
    }
}

pub fn next_quiet_hours_end_utc<Tz: TimeZone>(
    now_utc: DateTime<Utc>,
    tz: &Tz,
    settings: &NotificationSettings,
) -> DateTime<Utc> {
    if !is_in_quiet_hours(now_utc, tz, settings) {
        return now_utc;
    }
    let Ok(end_t) = parse_hhmm(&settings.quiet_hours_end, "Quiet hours end") else {
        return now_utc;
    };

    let local_now = now_utc.with_timezone(tz);
    let mut candidate_date = local_now.date_naive();
    if local_now.time() >= end_t {
        candidate_date += Duration::days(1);
    }

    for _ in 0..8 {
        let candidate_utc = local_wall_to_utc_with_tz(tz, candidate_date, end_t);
        if candidate_utc > now_utc && !is_in_quiet_hours(candidate_utc, tz, settings) {
            return candidate_utc;
        }
        candidate_date += Duration::days(1);
    }

    now_utc + Duration::minutes(1)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MissedDecision {
    DeliverNow,
    SkipStale,
}

pub fn evaluate_missed_reminder(
    trigger_at_utc: DateTime<Utc>,
    now_utc: DateTime<Utc>,
    policy: MissedReminderPolicy,
    max_acceptable_lateness_minutes: i32,
) -> MissedDecision {
    let lateness_minutes = (now_utc - trigger_at_utc).num_minutes();
    if lateness_minutes <= i64::from(max_acceptable_lateness_minutes.max(1)) {
        return MissedDecision::DeliverNow;
    }
    match policy {
        MissedReminderPolicy::SkipStale => MissedDecision::SkipStale,
        MissedReminderPolicy::DeliverImmediately | MissedReminderPolicy::Digest => {
            MissedDecision::DeliverNow
        }
    }
}

pub fn compute_snooze_until(now_utc: DateTime<Utc>, duration_minutes: i32) -> Result<DateTime<Utc>, String> {
    if !(1..=43_200).contains(&duration_minutes) {
        return Err("Snooze duration must be between 1 minute and 30 days.".to_string());
    }
    let rounded = now_utc
        .with_nanosecond(0)
        .unwrap_or(now_utc)
        + Duration::minutes(i64::from(duration_minutes));
    Ok(rounded)
}

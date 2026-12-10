use chrono::NaiveDate;
use rusqlite::Connection;

use crate::database::DatabaseState;
use crate::models::{ProductivitySettings, StreakHistoryResponse, StreakPeriodSummary};
use crate::services::analytics::completion_metrics::{
    effective_local_today, load_analytics_tasks, load_productivity_settings, AnalyticsServiceError,
};
use crate::services::streaks::streak_calculator::{
    compute_streak_history_from_tasks, StreakTargetEntry,
};

fn load_target_history(conn: &Connection) -> Result<Vec<StreakTargetEntry>, AnalyticsServiceError> {
    let mut stmt = conn.prepare(
        "SELECT effective_date, daily_target
         FROM streak_target_history
         ORDER BY effective_date ASC",
    )?;
    let rows = stmt.query_map([], |row| {
        let raw_date: String = row.get(0)?;
        let target: i32 = row.get(1)?;
        Ok((raw_date, target))
    })?;
    let mut entries = Vec::new();
    for row in rows {
        let (raw_date, daily_target) = row?;
        if let Ok(effective_date) = NaiveDate::parse_from_str(&raw_date, "%Y-%m-%d") {
            entries.push(StreakTargetEntry {
                effective_date,
                daily_target,
            });
        }
    }
    Ok(entries)
}

pub fn compute_streak_summary_on_conn(
    conn: &Connection,
    settings: &ProductivitySettings,
    today_override: Option<&str>,
) -> Result<StreakPeriodSummary, AnalyticsServiceError> {
    let history = get_streak_history_on_conn(conn, settings, Some(30), today_override)?;
    Ok(history.summary)
}

pub fn get_streak_history_on_conn(
    conn: &Connection,
    settings: &ProductivitySettings,
    days: Option<i64>,
    today_override: Option<&str>,
) -> Result<StreakHistoryResponse, AnalyticsServiceError> {
    let today = effective_local_today(&settings.daily_reset_time, today_override)?;
    let tasks = load_analytics_tasks(conn, settings, None)?;
    let target_history = load_target_history(conn)?;
    Ok(compute_streak_history_from_tasks(
        &tasks,
        settings,
        &target_history,
        today,
        days.unwrap_or(60),
    ))
}

pub fn get_current_streak(
    db: &DatabaseState,
    today_override: Option<&str>,
) -> Result<StreakPeriodSummary, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        compute_streak_summary_on_conn(conn, &settings, today_override)
    })
}

pub fn get_longest_streak(
    db: &DatabaseState,
    today_override: Option<&str>,
) -> Result<StreakPeriodSummary, AnalyticsServiceError> {
    get_current_streak(db, today_override)
}

pub fn get_streak_history(
    db: &DatabaseState,
    days: Option<i64>,
    today_override: Option<&str>,
) -> Result<StreakHistoryResponse, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        get_streak_history_on_conn(conn, &settings, days, today_override)
    })
}

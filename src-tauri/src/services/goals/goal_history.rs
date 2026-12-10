use rusqlite::{params, Connection, OptionalExtension};
use uuid::Uuid;

use crate::models::GoalProgressHistoryEntry;
use crate::services::analytics::completion_metrics::{utc_now_iso, AnalyticsServiceError};

pub fn select_goal_history_for_period(
    conn: &Connection,
    goal_id: &str,
    period_start: &str,
    period_end: &str,
) -> Result<Option<GoalProgressHistoryEntry>, AnalyticsServiceError> {
    let row = conn
        .query_row(
            "SELECT id, goal_id, period_start, period_end, actual_value, target_value,
                    completion_percentage, is_completed, calculated_at
             FROM goal_progress_history
             WHERE goal_id = ?1 AND period_start = ?2 AND period_end = ?3",
            params![goal_id, period_start, period_end],
            |r| {
                Ok(GoalProgressHistoryEntry {
                    id: r.get(0)?,
                    goal_id: r.get(1)?,
                    period_start: r.get(2)?,
                    period_end: r.get(3)?,
                    actual_value: r.get(4)?,
                    target_value: r.get(5)?,
                    completion_percentage: r.get(6)?,
                    is_completed: r.get::<_, i64>(7)? != 0,
                    calculated_at: r.get(8)?,
                })
            },
        )
        .optional()?;
    Ok(row)
}

pub fn upsert_goal_history_entry(
    conn: &Connection,
    goal_id: &str,
    period_start: &str,
    period_end: &str,
    actual_value: f64,
    target_value: f64,
    completion_percentage: f64,
    is_completed: bool,
) -> Result<GoalProgressHistoryEntry, AnalyticsServiceError> {
    let existing_id: Option<String> = conn
        .query_row(
            "SELECT id FROM goal_progress_history
             WHERE goal_id = ?1 AND period_start = ?2 AND period_end = ?3",
            params![goal_id, period_start, period_end],
            |r| r.get(0),
        )
        .optional()?;

    let id = existing_id.unwrap_or_else(|| Uuid::new_v4().to_string());
    let now = utc_now_iso();

    conn.execute(
        "INSERT INTO goal_progress_history (
            id, goal_id, period_start, period_end, actual_value, target_value,
            completion_percentage, is_completed, calculated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
         ON CONFLICT(goal_id, period_start, period_end) DO UPDATE SET
            actual_value = excluded.actual_value,
            target_value = excluded.target_value,
            completion_percentage = excluded.completion_percentage,
            is_completed = excluded.is_completed,
            calculated_at = excluded.calculated_at",
        params![
            id,
            goal_id,
            period_start,
            period_end,
            actual_value,
            target_value,
            completion_percentage,
            i32::from(is_completed),
            now,
        ],
    )?;

    Ok(GoalProgressHistoryEntry {
        id,
        goal_id: goal_id.to_string(),
        period_start: period_start.to_string(),
        period_end: period_end.to_string(),
        actual_value,
        target_value,
        completion_percentage,
        is_completed,
        calculated_at: now,
    })
}

pub fn select_goal_history(
    conn: &Connection,
    goal_id: &str,
    limit: i64,
) -> Result<Vec<GoalProgressHistoryEntry>, AnalyticsServiceError> {
    let mut stmt = conn.prepare(
        "SELECT id, goal_id, period_start, period_end, actual_value, target_value,
                completion_percentage, is_completed, calculated_at
         FROM goal_progress_history
         WHERE goal_id = ?1
         ORDER BY period_start DESC, period_end DESC
         LIMIT ?2",
    )?;
    let rows = stmt.query_map(params![goal_id, limit.clamp(1, 365)], |r| {
        Ok(GoalProgressHistoryEntry {
            id: r.get(0)?,
            goal_id: r.get(1)?,
            period_start: r.get(2)?,
            period_end: r.get(3)?,
            actual_value: r.get(4)?,
            target_value: r.get(5)?,
            completion_percentage: r.get(6)?,
            is_completed: r.get::<_, i64>(7)? != 0,
            calculated_at: r.get(8)?,
        })
    })?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

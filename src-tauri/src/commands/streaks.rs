use tauri::State;

use crate::database::DatabaseState;
use crate::models::{StreakHistoryResponse, StreakPeriodSummary};
use crate::services::streaks::streak_service;

#[tauri::command]
pub fn get_current_streak(
    db: State<'_, DatabaseState>,
    today_date: Option<String>,
) -> Result<StreakPeriodSummary, String> {
    streak_service::get_current_streak(db.inner(), today_date.as_deref()).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_longest_streak(
    db: State<'_, DatabaseState>,
    today_date: Option<String>,
) -> Result<StreakPeriodSummary, String> {
    streak_service::get_longest_streak(db.inner(), today_date.as_deref()).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_streak_history(
    db: State<'_, DatabaseState>,
    days: Option<i64>,
    today_date: Option<String>,
) -> Result<StreakHistoryResponse, String> {
    streak_service::get_streak_history(db.inner(), days, today_date.as_deref())
        .map_err(|e| e.to_string())
}

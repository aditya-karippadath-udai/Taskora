use tauri::State;

use crate::database::DatabaseState;
use crate::models::ProductivityInsight;
use crate::services::insights::insight_engine;

#[tauri::command]
pub fn get_productivity_insights(
    db: State<'_, DatabaseState>,
    today_date: Option<String>,
) -> Result<Vec<ProductivityInsight>, String> {
    insight_engine::get_productivity_insights(db.inner(), today_date.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn dismiss_productivity_insight(
    db: State<'_, DatabaseState>,
    insight_key: String,
    metric_fingerprint: Option<String>,
) -> Result<(), String> {
    insight_engine::dismiss_productivity_insight(
        db.inner(),
        &insight_key,
        metric_fingerprint.as_deref(),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reset_dismissed_insights(db: State<'_, DatabaseState>) -> Result<(), String> {
    insight_engine::reset_dismissed_insights(db.inner()).map_err(|e| e.to_string())
}

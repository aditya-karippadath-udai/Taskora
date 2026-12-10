use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoalProgressHistoryEntry {
    pub id: String,
    pub goal_id: String,
    pub period_start: String,
    pub period_end: String,
    pub actual_value: f64,
    pub target_value: f64,
    pub completion_percentage: f64,
    pub is_completed: bool,
    pub calculated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StreakDayStatus {
    pub date: String,
    pub completed_count: i64,
    pub target_count: i32,
    pub met_target: bool,
    pub is_working_day: bool,
    pub is_today: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StreakPeriodSummary {
    pub current_streak: i32,
    pub longest_streak: i32,
    pub longest_streak_start: Option<String>,
    pub longest_streak_end: Option<String>,
    pub current_streak_start: Option<String>,
    pub today_completed: i64,
    pub today_target: i32,
    pub today_met: bool,
    pub total_qualified_days: i32,
    pub effective_today: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StreakHistoryResponse {
    pub summary: StreakPeriodSummary,
    pub days: Vec<StreakDayStatus>,
}

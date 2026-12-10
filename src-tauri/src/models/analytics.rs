use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsDateRangeQuery {
    pub preset: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub project_id: Option<String>,
    pub granularity: Option<String>,
    pub today_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PeriodComparisonDelta {
    pub current_value: f64,
    pub previous_value: f64,
    pub delta: f64,
    pub percentage_change: Option<f64>,
    pub has_sufficient_prior_data: bool,
    pub previous_period_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductivityOverview {
    pub today_completed: i64,
    pub today_due: i64,
    pub week_completed: i64,
    pub month_completed: i64,
    pub current_streak: i32,
    pub longest_streak: i32,
    pub average_daily_completions: f64,
    pub active_goals_count: i64,
    pub completed_goals_count: i64,
    pub overdue_tasks_count: i64,
    pub total_active_tasks_count: i64,
    pub total_completed_tasks_count: i64,
    pub completion_rate_30d: f64,
    pub today_delta: Option<PeriodComparisonDelta>,
    pub week_delta: Option<PeriodComparisonDelta>,
    pub month_delta: Option<PeriodComparisonDelta>,
    pub average_delta: Option<PeriodComparisonDelta>,
    pub counting_policy_summary: String,
    pub effective_today: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompletionTrendPoint {
    pub date: String,
    pub label: String,
    pub completed_count: i64,
    pub created_count: i64,
    pub cumulative_completed: i64,
    pub net_backlog_change: i64,
    pub moving_average_7d: f64,
    pub is_current_period: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompletionTrendsResponse {
    pub start_date: String,
    pub end_date: String,
    pub granularity: String,
    pub total_completed: i64,
    pub total_created: i64,
    pub previous_period_completed: Option<i64>,
    pub has_sufficient_prior_data: bool,
    pub points: Vec<CompletionTrendPoint>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HeatmapDayCell {
    pub date: String,
    pub count: i64,
    pub level: i32,
    pub is_future: bool,
    pub weekday: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompletionHeatmapResponse {
    pub start_date: String,
    pub end_date: String,
    pub year: Option<i32>,
    pub total_completions: i64,
    pub active_days_count: i64,
    pub max_daily_count: i64,
    pub cells: Vec<HeatmapDayCell>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskCreationCompletionStats {
    pub start_date: String,
    pub end_date: String,
    pub total_created: i64,
    pub total_completed: i64,
    pub net_backlog_change: i64,
    pub completion_ratio: f64,
    pub open_backlog_count: i64,
    pub points: Vec<CompletionTrendPoint>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PriorityBucketMetric {
    pub priority: i32,
    pub label: String,
    pub color: String,
    pub active_count: i64,
    pub completed_count: i64,
    pub overdue_count: i64,
    pub total_count: i64,
    pub completion_rate: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PriorityDistributionResponse {
    pub buckets: Vec<PriorityBucketMetric>,
    pub total_active: i64,
    pub total_completed: i64,
    pub high_priority_active_count: i64,
    pub high_priority_completed_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeekdayCompletionMetric {
    pub weekday: i32,
    pub label: String,
    pub completed_count: i64,
    pub average_per_week: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SchedulingInsightsResponse {
    pub total_active_tasks: i64,
    pub tasks_with_due_date: i64,
    pub tasks_without_due_date: i64,
    pub overdue_tasks_count: i64,
    pub completed_on_time_count: i64,
    pub completed_late_count: i64,
    pub completed_without_due_date_count: i64,
    pub on_time_completion_rate: Option<f64>,
    pub most_productive_weekday: Option<String>,
    pub most_productive_weekday_count: i64,
    pub weekday_breakdown: Vec<WeekdayCompletionMetric>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EstimatedWorkloadBucket {
    pub date: String,
    pub label: String,
    pub task_count: i64,
    pub estimated_minutes: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EstimatedWorkloadResponse {
    pub total_active_estimated_minutes: i64,
    pub tasks_with_estimate_count: i64,
    pub tasks_without_estimate_count: i64,
    pub due_today_estimated_minutes: i64,
    pub overdue_estimated_minutes: i64,
    pub next_7_days_estimated_minutes: i64,
    pub upcoming_daily_workload: Vec<EstimatedWorkloadBucket>,
    pub disclaimer: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SectionProgressMetric {
    pub section_id: Option<String>,
    pub section_name: String,
    pub total_tasks: i64,
    pub completed_tasks: i64,
    pub remaining_tasks: i64,
    pub overdue_tasks: i64,
    pub completion_percentage: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectAnalyticsItem {
    pub project_id: String,
    pub project_name: String,
    pub project_color: String,
    pub project_icon: String,
    pub is_archived: bool,
    pub total_tasks: i64,
    pub completed_tasks: i64,
    pub remaining_tasks: i64,
    pub overdue_tasks: i64,
    pub completion_percentage: f64,
    pub completed_last_30_days: i64,
    pub estimated_remaining_minutes: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectAnalyticsDetail {
    pub summary: ProjectAnalyticsItem,
    pub trends: Vec<CompletionTrendPoint>,
    pub section_breakdown: Vec<SectionProgressMetric>,
    pub priority_distribution: Vec<PriorityBucketMetric>,
    pub upcoming_due_count: i64,
    pub recent_completed_count_7d: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityHistoryEntry {
    pub id: String,
    pub task_id: String,
    pub task_title: String,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub project_color: Option<String>,
    pub event_type: String,
    pub event_description: String,
    pub timestamp: String,
    pub local_date: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityHistoryPage {
    pub items: Vec<ActivityHistoryEntry>,
    pub total_count: i64,
    pub has_more: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityHistoryQuery {
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub event_type: Option<String>,
    pub project_id: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductivitySettings {
    pub id: String,
    pub first_day_of_week: i32,
    pub daily_reset_time: String,
    pub default_date_range: String,
    pub preferred_chart_type: String,
    pub count_subtasks_in_goals: bool,
    pub include_archived_projects: bool,
    pub exclude_deleted_tasks: bool,
    pub streak_daily_target: i32,
    pub streak_count_non_working_days: bool,
    pub streak_working_days: Vec<i32>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProductivitySettingsInput {
    pub first_day_of_week: Option<i32>,
    pub daily_reset_time: Option<String>,
    pub default_date_range: Option<String>,
    pub preferred_chart_type: Option<String>,
    pub count_subtasks_in_goals: Option<bool>,
    pub include_archived_projects: Option<bool>,
    pub exclude_deleted_tasks: Option<bool>,
    pub streak_daily_target: Option<i32>,
    pub streak_count_non_working_days: Option<bool>,
    pub streak_working_days: Option<Vec<i32>>,
    pub today_date: Option<String>,
}

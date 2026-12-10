use tauri::State;

use crate::database::DatabaseState;
use crate::models::{
    ActivityHistoryPage, ActivityHistoryQuery, AnalyticsDateRangeQuery, CompletionHeatmapResponse,
    CompletionTrendsResponse, EstimatedWorkloadResponse, PriorityDistributionResponse,
    ProductivityOverview, ProductivitySettings, ProjectAnalyticsDetail, ProjectAnalyticsItem,
    SchedulingInsightsResponse, TaskCreationCompletionStats, UpdateProductivitySettingsInput,
};
use crate::services::analytics::analytics_service;

#[tauri::command]
pub fn get_productivity_overview(
    db: State<'_, DatabaseState>,
    today_date: Option<String>,
) -> Result<ProductivityOverview, String> {
    analytics_service::get_productivity_overview(db.inner(), today_date.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_completion_trends(
    db: State<'_, DatabaseState>,
    query: AnalyticsDateRangeQuery,
) -> Result<CompletionTrendsResponse, String> {
    analytics_service::get_completion_trends(db.inner(), query).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_completion_heatmap(
    db: State<'_, DatabaseState>,
    year: Option<i32>,
    months: Option<i32>,
    today_date: Option<String>,
) -> Result<CompletionHeatmapResponse, String> {
    analytics_service::get_completion_heatmap(db.inner(), year, months, today_date.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_task_creation_completion_stats(
    db: State<'_, DatabaseState>,
    query: AnalyticsDateRangeQuery,
) -> Result<TaskCreationCompletionStats, String> {
    analytics_service::get_task_creation_completion_stats(db.inner(), query)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_priority_distribution(
    db: State<'_, DatabaseState>,
    project_id: Option<String>,
    today_date: Option<String>,
) -> Result<PriorityDistributionResponse, String> {
    analytics_service::get_priority_distribution(
        db.inner(),
        project_id.as_deref(),
        today_date.as_deref(),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_scheduling_insights(
    db: State<'_, DatabaseState>,
    today_date: Option<String>,
) -> Result<SchedulingInsightsResponse, String> {
    analytics_service::get_scheduling_insights(db.inner(), today_date.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_estimated_workload(
    db: State<'_, DatabaseState>,
    today_date: Option<String>,
) -> Result<EstimatedWorkloadResponse, String> {
    analytics_service::get_estimated_workload(db.inner(), today_date.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_project_analytics(
    db: State<'_, DatabaseState>,
    include_archived: Option<bool>,
    today_date: Option<String>,
) -> Result<Vec<ProjectAnalyticsItem>, String> {
    analytics_service::get_project_analytics(
        db.inner(),
        include_archived,
        today_date.as_deref(),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_project_comparison(
    db: State<'_, DatabaseState>,
    project_ids: Option<Vec<String>>,
    today_date: Option<String>,
) -> Result<Vec<ProjectAnalyticsItem>, String> {
    analytics_service::get_project_comparison(db.inner(), project_ids, today_date.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_project_analytics_detail(
    db: State<'_, DatabaseState>,
    project_id: String,
    query: AnalyticsDateRangeQuery,
) -> Result<ProjectAnalyticsDetail, String> {
    analytics_service::get_project_analytics_detail(db.inner(), &project_id, query)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_activity_history(
    db: State<'_, DatabaseState>,
    query: ActivityHistoryQuery,
) -> Result<ActivityHistoryPage, String> {
    analytics_service::get_activity_history(db.inner(), query).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_productivity_settings(
    db: State<'_, DatabaseState>,
) -> Result<ProductivitySettings, String> {
    analytics_service::get_productivity_settings(db.inner()).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_productivity_settings(
    db: State<'_, DatabaseState>,
    input: UpdateProductivitySettingsInput,
) -> Result<ProductivitySettings, String> {
    analytics_service::update_productivity_settings(db.inner(), input).map_err(|e| e.to_string())
}

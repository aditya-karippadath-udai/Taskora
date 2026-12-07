use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::models::{Project, Task};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyCompletionStat {
    pub date: String,
    pub label: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardSummary {
    pub due_today_count: i64,
    pub completed_today_count: i64,
    pub overdue_count: i64,
    pub upcoming_count: i64,
    pub completed_this_week_count: i64,
    pub completed_previous_week_count: i64,
    pub daily_completions: Vec<DailyCompletionStat>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FavoriteItemsResponse {
    pub projects: Vec<Project>,
    pub tasks: Vec<Task>,
    pub filters: Vec<SavedFilter>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskViewQuery {
    pub scope: Option<String>,
    pub project_id: Option<String>,
    pub label_id: Option<String>,
    pub status: Option<String>,
    pub priority: Option<i32>,
    pub search: Option<String>,
    pub include_completed: Option<bool>,
    pub today_date: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
    pub sort_by: Option<String>,
    pub sort_direction: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskViewPageResult {
    pub items: Vec<Task>,
    pub total_count: i64,
    pub has_more: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BulkUpdateTasksInput {
    pub task_ids: Vec<String>,
    pub priority: Option<i32>,
    pub due_date: Option<Option<String>>,
    pub project_id: Option<Option<String>>,
    pub section_id: Option<Option<String>>,
    pub add_label_ids: Option<Vec<String>>,
    pub remove_label_ids: Option<Vec<String>>,
    pub is_archived: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentSearchItem {
    pub id: String,
    pub query: String,
    pub searched_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ViewPreferences {
    pub scope_key: String,
    pub view_mode: String,
    pub sort_by: String,
    pub sort_direction: String,
    pub group_by: String,
    pub show_completed: bool,
    pub show_descriptions: bool,
    pub density: String,
    pub show_labels: bool,
    pub show_due_times: bool,
    pub visible_columns: Vec<String>,
    pub column_widths: HashMap<String, i32>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedFilter {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub filter_json: String,
    pub color: String,
    pub is_favorite: bool,
    pub position: i32,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSavedFilterInput {
    pub name: String,
    pub description: Option<String>,
    pub filter_json: String,
    pub color: Option<String>,
    pub is_favorite: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSavedFilterInput {
    pub id: String,
    pub name: Option<String>,
    pub description: Option<Option<String>>,
    pub filter_json: Option<String>,
    pub color: Option<String>,
    pub is_favorite: Option<bool>,
}

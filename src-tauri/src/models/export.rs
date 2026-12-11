use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ExportFormat {
    Json,
    Csv,
    Ical,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ExportScope {
    AllTasks,
    ActiveTasks,
    CompletedTasks,
    OverdueTasks,
    Project,
    Label,
    CustomFilter,
    DateRange,
    Projects,
    FullWorkspace,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportTasksRequest {
    pub format: ExportFormat,
    pub scope: ExportScope,
    pub project_ids: Option<Vec<String>>,
    pub label_id: Option<String>,
    pub filter_id: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
    pub include_completed: Option<bool>,
    pub include_deleted: Option<bool>,
    pub include_subtasks: Option<bool>,
    pub fields: Option<Vec<String>>,
    pub output_path: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportProjectsRequest {
    pub format: ExportFormat,
    pub project_ids: Option<Vec<String>>,
    pub include_completed: Option<bool>,
    pub include_sections: Option<bool>,
    pub output_path: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportCalendarRequest {
    pub scope: ExportScope,
    pub project_ids: Option<Vec<String>>,
    pub label_id: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
    pub include_completed: Option<bool>,
    pub include_tasks_without_due_date: Option<bool>,
    pub output_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportPreviewResult {
    pub task_count: usize,
    pub project_count: usize,
    pub section_count: usize,
    pub sample_items: Vec<serde_json::Value>,
    pub estimated_size_bytes: u64,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportResult {
    pub format: ExportFormat,
    pub file_path: Option<String>,
    pub content: Option<String>,
    pub record_count: usize,
    pub size_bytes: u64,
    pub warnings: Vec<String>,
}

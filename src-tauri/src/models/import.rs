use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ImportFormat {
    TaskoraJson,
    Csv,
    TodoistCsv,
    Ical,
}

impl ImportFormat {
    pub fn as_str(&self) -> &'static str {
        match self {
            ImportFormat::TaskoraJson => "taskora_json",
            ImportFormat::Csv => "csv",
            ImportFormat::TodoistCsv => "todoist_csv",
            ImportFormat::Ical => "ical",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "csv" => ImportFormat::Csv,
            "todoist_csv" => ImportFormat::TodoistCsv,
            "ical" => ImportFormat::Ical,
            _ => ImportFormat::TaskoraJson,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DuplicateStrategy {
    Skip,
    ImportAsNew,
    UpdateExisting,
    Merge,
    AskEach,
}

impl DuplicateStrategy {
    pub fn as_str(&self) -> &'static str {
        match self {
            DuplicateStrategy::Skip => "skip",
            DuplicateStrategy::ImportAsNew => "import_as_new",
            DuplicateStrategy::UpdateExisting => "update_existing",
            DuplicateStrategy::Merge => "merge",
            DuplicateStrategy::AskEach => "ask_each",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DuplicateAction {
    Skip,
    ImportAsNew,
    UpdateExisting,
    Merge,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ImportFieldTarget {
    Title,
    Description,
    Priority,
    DueDate,
    DueTime,
    Deadline,
    Project,
    Section,
    Labels,
    Status,
    CompletedAt,
    ParentTask,
    EstimatedDuration,
    IsFavorite,
    ExternalId,
    Ignore,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CsvColumnMapping {
    pub source_column: String,
    pub target_field: ImportFieldTarget,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportPreviewRow {
    pub row_index: usize,
    pub external_id: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub priority: i32,
    pub status: String,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub deadline: Option<String>,
    pub project_name: Option<String>,
    pub section_name: Option<String>,
    pub labels: Vec<String>,
    pub parent_row_index: Option<usize>,
    pub estimated_duration: Option<i32>,
    pub is_favorite: bool,
    pub completed_at: Option<String>,
    pub is_valid: bool,
    pub validation_error: Option<String>,
    pub warnings: Vec<String>,
    pub duplicate_of_task_id: Option<String>,
    pub duplicate_of_title: Option<String>,
    pub duplicate_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportPreviewResponse {
    pub detected_format: ImportFormat,
    pub source_filename: String,
    pub headers: Vec<String>,
    pub suggested_mapping: Vec<CsvColumnMapping>,
    pub total_rows: usize,
    pub valid_rows: usize,
    pub invalid_rows: usize,
    pub duplicate_rows: usize,
    pub projects_to_create: Vec<String>,
    pub labels_to_create: Vec<String>,
    pub rows: Vec<ImportPreviewRow>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParseImportFileInput {
    pub file_path: Option<String>,
    pub content: Option<String>,
    pub file_name: String,
    pub format_override: Option<ImportFormat>,
    pub column_mapping: Option<Vec<CsvColumnMapping>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateOverride {
    pub row_index: usize,
    pub action: DuplicateAction,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExecuteImportInput {
    pub file_path: Option<String>,
    pub content: Option<String>,
    pub file_name: String,
    pub format_override: Option<ImportFormat>,
    pub column_mapping: Option<Vec<CsvColumnMapping>>,
    pub duplicate_strategy: DuplicateStrategy,
    pub per_row_overrides: Option<Vec<DuplicateOverride>>,
    pub default_project_id: Option<String>,
    pub skip_invalid_rows: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportResult {
    pub history_id: String,
    pub format: ImportFormat,
    pub total_records: usize,
    pub imported_count: usize,
    pub updated_count: usize,
    pub skipped_count: usize,
    pub failed_count: usize,
    pub created_projects: Vec<String>,
    pub created_sections: Vec<String>,
    pub created_labels: Vec<String>,
    pub warnings: Vec<String>,
    pub errors: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportHistoryItem {
    pub id: String,
    pub source_format: ImportFormat,
    pub source_filename: String,
    pub total_records: i64,
    pub imported_count: i64,
    pub updated_count: i64,
    pub skipped_count: i64,
    pub failed_count: i64,
    pub duplicate_strategy: String,
    pub warnings: Vec<String>,
    pub created_at: String,
}

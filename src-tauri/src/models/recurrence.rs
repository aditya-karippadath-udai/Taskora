use serde::{Deserialize, Serialize};

use crate::models::reminder::ReminderTemplate;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RecurrenceFrequency {
    Daily,
    Weekly,
    Monthly,
    Yearly,
}

impl RecurrenceFrequency {
    pub fn as_str(&self) -> &'static str {
        match self {
            RecurrenceFrequency::Daily => "daily",
            RecurrenceFrequency::Weekly => "weekly",
            RecurrenceFrequency::Monthly => "monthly",
            RecurrenceFrequency::Yearly => "yearly",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "daily" => RecurrenceFrequency::Daily,
            "weekly" => RecurrenceFrequency::Weekly,
            "monthly" => RecurrenceFrequency::Monthly,
            "yearly" => RecurrenceFrequency::Yearly,
            _ => RecurrenceFrequency::Daily,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum EndCondition {
    #[default]
    Never,
    OnDate,
    AfterCount,
}

impl EndCondition {
    pub fn as_str(&self) -> &'static str {
        match self {
            EndCondition::Never => "never",
            EndCondition::OnDate => "on_date",
            EndCondition::AfterCount => "after_count",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "on_date" => EndCondition::OnDate,
            "after_count" => EndCondition::AfterCount,
            _ => EndCondition::Never,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum MonthlyPolicy {
    #[default]
    Clamp,
    Skip,
}

impl MonthlyPolicy {
    pub fn as_str(&self) -> &'static str {
        match self {
            MonthlyPolicy::Clamp => "clamp",
            MonthlyPolicy::Skip => "skip",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "skip" => MonthlyPolicy::Skip,
            _ => MonthlyPolicy::Clamp,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum RecurrenceStatus {
    #[default]
    Active,
    Paused,
    Stopped,
    Completed,
}

impl RecurrenceStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            RecurrenceStatus::Active => "active",
            RecurrenceStatus::Paused => "paused",
            RecurrenceStatus::Stopped => "stopped",
            RecurrenceStatus::Completed => "completed",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "paused" => RecurrenceStatus::Paused,
            "stopped" => RecurrenceStatus::Stopped,
            "completed" => RecurrenceStatus::Completed,
            _ => RecurrenceStatus::Active,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RecurrenceEditScope {
    ThisOccurrence,
    ThisAndFuture,
    EntireSeries,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecurrenceRule {
    pub id: String,
    pub title_template: String,
    pub description_template: Option<String>,
    pub priority: i32,
    pub project_id: Option<String>,
    pub section_id: Option<String>,
    pub due_time: Option<String>,
    pub estimated_duration: Option<i32>,
    pub is_favorite: bool,
    pub label_ids: Vec<String>,
    pub subtasks: Vec<String>,
    pub frequency: RecurrenceFrequency,
    pub interval: i32,
    pub start_date: String,
    pub end_date: Option<String>,
    pub max_occurrences: Option<i32>,
    /// Normalized ISO weekdays 1=Mon..7=Sun
    pub days_of_week: Vec<i32>,
    /// 1..=31 or -1 for last day of month
    pub day_of_month: Option<i32>,
    /// 1..=12
    pub month_of_year: Option<i32>,
    /// 1..=4 or -1 for last week
    pub week_of_month: Option<i32>,
    /// 1=Mon..7=Sun
    pub weekday_of_month: Option<i32>,
    pub monthly_policy: MonthlyPolicy,
    pub end_condition: EndCondition,
    pub timezone: String,
    pub status: RecurrenceStatus,
    pub rule_summary: String,
    pub next_occurrence_date: Option<String>,
    pub last_generated_date: Option<String>,
    pub generated_count: i32,
    pub is_active: bool,
    #[serde(default)]
    pub default_reminders: Vec<ReminderTemplate>,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskRecurrenceLink {
    pub task_id: String,
    pub recurrence_rule_id: String,
    pub occurrence_date: String,
    pub occurrence_index: i32,
    pub is_template: bool,
    pub is_skipped: bool,
    pub is_individually_modified: bool,
    pub generated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateRecurrenceRuleInput {
    pub title_template: String,
    pub description_template: Option<String>,
    pub priority: Option<i32>,
    pub project_id: Option<String>,
    pub section_id: Option<String>,
    pub due_time: Option<String>,
    pub estimated_duration: Option<i32>,
    pub is_favorite: Option<bool>,
    #[serde(default)]
    pub label_ids: Option<Vec<String>>,
    #[serde(default)]
    pub subtasks: Option<Vec<String>>,
    pub frequency: RecurrenceFrequency,
    pub interval: Option<i32>,
    pub start_date: String,
    pub end_date: Option<String>,
    pub max_occurrences: Option<i32>,
    pub days_of_week: Option<Vec<i32>>,
    pub day_of_month: Option<i32>,
    pub month_of_year: Option<i32>,
    pub week_of_month: Option<i32>,
    pub weekday_of_month: Option<i32>,
    pub monthly_policy: Option<MonthlyPolicy>,
    pub end_condition: Option<EndCondition>,
    pub timezone: Option<String>,
    #[serde(default)]
    pub default_reminders: Option<Vec<ReminderTemplate>>,
    pub window_days: Option<i32>,
    pub today_date: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateRecurrenceRuleInput {
    pub id: String,
    pub title_template: Option<String>,
    pub description_template: Option<Option<String>>,
    pub priority: Option<i32>,
    pub project_id: Option<Option<String>>,
    pub section_id: Option<Option<String>>,
    pub due_time: Option<Option<String>>,
    pub estimated_duration: Option<Option<i32>>,
    pub is_favorite: Option<bool>,
    pub label_ids: Option<Vec<String>>,
    pub frequency: Option<RecurrenceFrequency>,
    pub interval: Option<i32>,
    pub start_date: Option<String>,
    pub end_date: Option<Option<String>>,
    pub max_occurrences: Option<Option<i32>>,
    pub days_of_week: Option<Vec<i32>>,
    pub day_of_month: Option<Option<i32>>,
    pub month_of_year: Option<Option<i32>>,
    pub week_of_month: Option<Option<i32>>,
    pub weekday_of_month: Option<Option<i32>>,
    pub monthly_policy: Option<MonthlyPolicy>,
    pub end_condition: Option<EndCondition>,
    pub default_reminders: Option<Vec<ReminderTemplate>>,
    pub overwrite_modified: Option<bool>,
    pub today_date: Option<String>,
    pub window_days: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecurrencePreviewRequest {
    pub frequency: RecurrenceFrequency,
    pub interval: i32,
    pub start_date: String,
    pub end_date: Option<String>,
    pub max_occurrences: Option<i32>,
    pub days_of_week: Option<Vec<i32>>,
    pub day_of_month: Option<i32>,
    pub month_of_year: Option<i32>,
    pub week_of_month: Option<i32>,
    pub weekday_of_month: Option<i32>,
    pub monthly_policy: Option<MonthlyPolicy>,
    pub end_condition: Option<EndCondition>,
    pub count: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecurrencePreviewResponse {
    pub valid: bool,
    pub summary: String,
    pub policy_note: Option<String>,
    pub dates: Vec<String>,
    pub validation_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SeriesOccurrenceItem {
    pub task_id: String,
    pub title: String,
    pub status: String,
    pub scheduled_occurrence_date: String,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub occurrence_index: i32,
    pub is_skipped: bool,
    pub is_individually_modified: bool,
    pub is_overdue: bool,
    pub completed_at: Option<String>,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SeriesOccurrencesResponse {
    pub rule: RecurrenceRule,
    pub occurrences: Vec<SeriesOccurrenceItem>,
    pub total_count: i64,
    pub completed_count: i64,
    pub overdue_count: i64,
    pub future_count: i64,
    pub remaining_count: Option<i64>,
    pub previous_occurrence_date: Option<String>,
    pub next_occurrence_date: Option<String>,
    pub has_more: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EditOccurrenceInput {
    pub task_id: String,
    pub scope: RecurrenceEditScope,
    pub title: Option<String>,
    pub description: Option<Option<String>>,
    pub priority: Option<i32>,
    pub due_date: Option<Option<String>>,
    pub due_time: Option<Option<String>>,
    pub estimated_duration: Option<Option<i32>>,
    pub is_favorite: Option<bool>,
    pub project_id: Option<Option<String>>,
    pub section_id: Option<Option<String>>,
    pub label_ids: Option<Vec<String>>,
    pub overwrite_modified: Option<bool>,
    pub today_date: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteOccurrenceInput {
    pub task_id: String,
    pub scope: RecurrenceEditScope,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RescheduleOccurrenceInput {
    pub task_id: String,
    pub due_date: Option<String>,
    pub due_time: Option<Option<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerationResult {
    pub rules_processed: usize,
    pub occurrences_created: usize,
    pub created_task_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ParsedRecurrence {
    pub frequency: RecurrenceFrequency,
    pub interval: i32,
    pub start_date: String,
    pub end_date: Option<String>,
    pub max_occurrences: Option<i32>,
    pub days_of_week: Vec<i32>,
    pub day_of_month: Option<i32>,
    pub month_of_year: Option<i32>,
    pub week_of_month: Option<i32>,
    pub weekday_of_month: Option<i32>,
    pub monthly_policy: MonthlyPolicy,
    pub end_condition: EndCondition,
    pub summary: String,
    pub confidence: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateRecurrenceRuleResponse {
    pub rule: RecurrenceRule,
    pub created_tasks: Vec<crate::models::Task>,
}


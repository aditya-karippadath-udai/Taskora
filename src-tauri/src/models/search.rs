use serde::{Deserialize, Serialize};

use crate::models::{Label, Project, Section, Task};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum DateCondition {
    Today,
    Tomorrow,
    Yesterday,
    Overdue,
    OverdueMoreThanDays { days: i64 },
    ThisWeek,
    NextWeek,
    ThisMonth,
    NextMonth,
    NextDays { days: i64 },
    None,
    Exact { date: String },
    Before { date: String },
    After { date: String },
    Range { start: String, end: String },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DurationOperator {
    Eq,
    Gt,
    Gte,
    Lt,
    Lte,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DurationCondition {
    pub op: DurationOperator,
    pub minutes: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", content = "value", rename_all = "snake_case")]
pub enum SearchCondition {
    Text(String),
    Phrase(String),
    ExcludeText(String),
    Priority(i32),
    Status(String),
    DueDate(DateCondition),
    Project(String),
    Section(String),
    Label(String),
    Recurring(bool),
    HasReminder(bool),
    Favorite(bool),
    Duration(DurationCondition),
    Created(DateCondition),
    Completed(DateCondition),
    And(Vec<SearchCondition>),
    Or(Vec<SearchCondition>),
    Not(Box<SearchCondition>),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedSearchQuery {
    pub raw_query: String,
    pub normalized_query: String,
    pub is_valid: bool,
    pub error: Option<String>,
    pub warnings: Vec<String>,
    pub highlight_terms: Vec<String>,
    pub operators_detected: Vec<String>,
    pub ast: Option<SearchCondition>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchRequest {
    pub query: String,
    pub scope: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
    pub include_completed: Option<bool>,
    pub search_in_descriptions: Option<bool>,
    pub use_advanced_syntax: Option<bool>,
    pub today_date: Option<String>,
    pub save_history: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchTaskHit {
    pub task: Task,
    pub project_name: Option<String>,
    pub project_color: Option<String>,
    pub section_name: Option<String>,
    pub has_active_reminder: bool,
    pub active_reminder_count: i64,
    pub matched_fields: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchProjectHit {
    pub project: Project,
    pub matched_fields: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchSectionHit {
    pub section: Section,
    pub project_name: String,
    pub project_color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchLabelHit {
    pub label: Label,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchAllResponse {
    pub query: String,
    pub parsed: ParsedSearchQuery,
    pub tasks: Vec<SearchTaskHit>,
    pub total_tasks: i64,
    pub has_more_tasks: bool,
    pub projects: Vec<SearchProjectHit>,
    pub sections: Vec<SearchSectionHit>,
    pub labels: Vec<SearchLabelHit>,
    pub highlight_terms: Vec<String>,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchTasksPage {
    pub items: Vec<SearchTaskHit>,
    pub total_count: i64,
    pub has_more: bool,
    pub parsed: ParsedSearchQuery,
    pub highlight_terms: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchSuggestionItem {
    pub kind: String,
    pub label: String,
    pub detail: String,
    pub insert_text: String,
    pub replacement_start: usize,
    pub replacement_end: usize,
    pub color: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchHistoryEntry {
    pub id: String,
    pub query: String,
    pub searched_at: String,
    pub result_count: i64,
    pub is_saved_as_filter: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchSettings {
    pub id: String,
    pub enable_search_history: bool,
    pub default_search_scope: String,
    pub default_result_limit: i64,
    pub search_in_descriptions: bool,
    pub include_completed_in_search: bool,
    pub show_search_suggestions: bool,
    pub enable_advanced_query_syntax: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSearchSettingsInput {
    pub enable_search_history: Option<bool>,
    pub default_search_scope: Option<String>,
    pub default_result_limit: Option<i64>,
    pub search_in_descriptions: Option<bool>,
    pub include_completed_in_search: Option<bool>,
    pub show_search_suggestions: Option<bool>,
    pub enable_advanced_query_syntax: Option<bool>,
}

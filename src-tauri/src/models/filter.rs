use serde::{Deserialize, Serialize};

use crate::models::Task;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum FilterLogic {
    All,
    Any,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum FilterField {
    Keyword,
    Priority,
    Status,
    DueDate,
    Project,
    Section,
    Label,
    Recurring,
    Reminder,
    Favorite,
    Duration,
    CreatedDate,
    CompletedDate,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum FilterConditionNode {
    Condition {
        id: String,
        field: FilterField,
        operator: String,
        value: Option<serde_json::Value>,
        #[serde(default)]
        negate: bool,
    },
    Group {
        id: String,
        logic: FilterLogic,
        conditions: Vec<FilterConditionNode>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilterDefinition {
    pub version: i32,
    pub logic: FilterLogic,
    pub conditions: Vec<FilterConditionNode>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomFilter {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub icon: String,
    pub color: String,
    pub query_definition: FilterDefinition,
    pub query_version: i32,
    pub position: i32,
    pub is_favorite: bool,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateCustomFilterInput {
    pub name: String,
    pub description: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub query_definition: FilterDefinition,
    pub is_favorite: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCustomFilterInput {
    pub id: String,
    pub name: Option<String>,
    pub description: Option<Option<String>>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub query_definition: Option<FilterDefinition>,
    pub is_favorite: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilterScopeOverride {
    pub scope: Option<String>,
    pub project_id: Option<String>,
    pub label_id: Option<String>,
    pub include_completed: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewFilterInput {
    pub query_definition: FilterDefinition,
    pub scope_override: Option<FilterScopeOverride>,
    pub today_date: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExecuteCustomFilterInput {
    pub filter_id: Option<String>,
    pub query_definition: Option<FilterDefinition>,
    pub scope_override: Option<FilterScopeOverride>,
    pub today_date: Option<String>,
    pub sort_by: Option<String>,
    pub sort_direction: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilterValidationResult {
    pub valid: bool,
    pub errors: Vec<String>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilterPreviewResult {
    pub valid: bool,
    pub errors: Vec<String>,
    pub warnings: Vec<String>,
    pub total_count: i64,
    pub sample_tasks: Vec<Task>,
    pub is_empty: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilterExecutionPage {
    pub filter: Option<CustomFilter>,
    pub items: Vec<Task>,
    pub total_count: i64,
    pub has_more: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReorderCustomFiltersInput {
    pub ordered_ids: Vec<String>,
}

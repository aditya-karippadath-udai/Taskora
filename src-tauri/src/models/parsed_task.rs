use serde::{Deserialize, Serialize};

use crate::models::recurrence::ParsedRecurrence;
use crate::models::reminder::ReminderType;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum DateOrder {
    #[default]
    Auto,
    MonthFirst,
    DayFirst,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ParseContextInput {
    pub reference_date: Option<String>,
    pub reference_time: Option<String>,
    pub default_project_id: Option<String>,
    pub default_section_id: Option<String>,
    pub default_due_date: Option<String>,
    pub date_order: Option<DateOrder>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ParsedConfidence {
    pub title: f32,
    pub due_date: Option<f32>,
    pub due_time: Option<f32>,
    pub deadline: Option<f32>,
    pub priority: Option<f32>,
    pub project: Option<f32>,
    pub section: Option<f32>,
    pub labels: Option<f32>,
    pub duration: Option<f32>,
    pub favorite: Option<f32>,
    #[serde(default)]
    pub recurrence: Option<f32>,
    #[serde(default)]
    pub reminders: Option<f32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ParsedReminder {
    pub reminder_type: ReminderType,
    pub relative_offset_minutes: Option<i32>,
    pub trigger_at: Option<String>,
    pub label: String,
    pub confidence: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectCandidate {
    pub id: String,
    pub name: String,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SectionCandidate {
    pub id: String,
    pub project_id: String,
    pub project_name: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LabelCandidate {
    pub id: String,
    pub name: String,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ParsedTask {
    pub original_text: String,
    pub title: String,
    pub description: Option<String>,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub deadline: Option<String>,
    pub priority: Option<i32>,
    pub project_id: Option<String>,
    pub section_id: Option<String>,
    pub label_ids: Vec<String>,
    pub estimated_duration: Option<i32>,
    pub is_favorite: bool,
    pub subtasks: Vec<String>,
    pub confidence: ParsedConfidence,
    pub warnings: Vec<String>,
    pub unresolved_expressions: Vec<String>,
    pub project_candidates: Vec<ProjectCandidate>,
    pub section_candidates: Vec<SectionCandidate>,
    pub resolved_project_name: Option<String>,
    pub resolved_section_name: Option<String>,
    pub resolved_labels: Vec<LabelCandidate>,
    #[serde(default)]
    pub recurrence: Option<ParsedRecurrence>,
    #[serde(default)]
    pub reminders: Vec<ParsedReminder>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NaturalLanguageUpdateChange {
    pub field: String,
    pub label: String,
    pub previous_value: Option<String>,
    pub next_value: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NaturalLanguageUpdatePreview {
    pub task_id: String,
    pub original_text: String,
    pub proposed_title: Option<String>,
    pub proposed_description: Option<Option<String>>,
    pub proposed_priority: Option<i32>,
    pub proposed_due_date: Option<Option<String>>,
    pub proposed_due_time: Option<Option<String>>,
    pub proposed_deadline: Option<Option<String>>,
    pub proposed_estimated_duration: Option<Option<i32>>,
    pub proposed_is_favorite: Option<bool>,
    pub proposed_project_id: Option<Option<String>>,
    pub proposed_section_id: Option<Option<String>>,
    pub add_label_ids: Vec<String>,
    pub remove_label_ids: Vec<String>,
    pub changes: Vec<NaturalLanguageUpdateChange>,
    pub warnings: Vec<String>,
    pub unresolved_expressions: Vec<String>,
    pub project_candidates: Vec<ProjectCandidate>,
    pub section_candidates: Vec<SectionCandidate>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplyNaturalLanguageUpdateInput {
    pub task_id: String,
    pub title: Option<String>,
    pub description: Option<Option<String>>,
    pub priority: Option<i32>,
    pub due_date: Option<Option<String>>,
    pub due_time: Option<Option<String>>,
    pub deadline: Option<Option<String>>,
    pub estimated_duration: Option<Option<i32>>,
    pub is_favorite: Option<bool>,
    pub project_id: Option<Option<String>>,
    pub section_id: Option<Option<String>>,
    pub label_ids: Option<Vec<String>>,
}

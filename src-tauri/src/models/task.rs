use serde::{Deserialize, Serialize};

use crate::models::reminder::ReminderTemplate;
use crate::models::Label;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TaskStatus {
    Todo,
    Completed,
}

impl TaskStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            TaskStatus::Todo => "todo",
            TaskStatus::Completed => "completed",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "completed" => TaskStatus::Completed,
            _ => TaskStatus::Todo,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    pub description: Option<String>,
    pub priority: i32,
    pub status: TaskStatus,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub deadline: Option<String>,
    pub estimated_duration: Option<i32>,
    pub actual_duration: i32,
    pub parent_task_id: Option<String>,
    pub project_id: Option<String>,
    pub section_id: Option<String>,
    pub position: i32,
    pub is_favorite: bool,
    pub is_archived: bool,
    pub created_at: String,
    pub updated_at: String,
    pub completed_at: Option<String>,
    pub deleted_at: Option<String>,
    #[serde(default)]
    pub recurrence_rule_id: Option<String>,
    #[serde(default)]
    pub occurrence_date: Option<String>,
    #[serde(default)]
    pub is_recurring: bool,
    #[serde(default)]
    pub recurrence_summary: Option<String>,
    #[serde(default)]
    pub is_recurrence_modified: bool,
    pub subtask_count: i64,
    pub completed_subtask_count: i64,
    #[serde(default)]
    pub labels: Vec<Label>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTaskInput {
    pub title: String,
    pub description: Option<String>,
    pub priority: Option<i32>,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub deadline: Option<String>,
    pub estimated_duration: Option<i32>,
    pub is_favorite: Option<bool>,
    pub parent_task_id: Option<String>,
    pub project_id: Option<String>,
    pub section_id: Option<String>,
    pub subtasks: Option<Vec<String>>,
    #[serde(default)]
    pub label_ids: Option<Vec<String>>,
    #[serde(default)]
    pub reminders: Option<Vec<ReminderTemplate>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTaskInput {
    pub id: String,
    pub title: Option<String>,
    pub description: Option<Option<String>>,
    pub priority: Option<i32>,
    pub due_date: Option<Option<String>>,
    pub due_time: Option<Option<String>>,
    pub deadline: Option<Option<String>>,
    pub estimated_duration: Option<Option<i32>>,
    pub is_favorite: Option<bool>,
    pub parent_task_id: Option<Option<String>>,
    pub project_id: Option<Option<String>>,
    pub section_id: Option<Option<String>>,
    pub label_ids: Option<Vec<String>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSubtaskInput {
    pub parent_task_id: String,
    pub title: String,
    pub description: Option<String>,
    pub priority: Option<i32>,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSubtaskInput {
    pub id: String,
    pub title: Option<String>,
    pub description: Option<Option<String>>,
    pub priority: Option<i32>,
    pub due_date: Option<Option<String>>,
    pub due_time: Option<Option<String>>,
    pub is_favorite: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReorderTasksInput {
    pub task_ids: Vec<String>,
    pub parent_task_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskActivity {
    pub id: String,
    pub task_id: String,
    pub event_type: String,
    pub event_description: String,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TodayTasksResponse {
    pub overdue: Vec<Task>,
    pub due_today: Vec<Task>,
    pub completed_today: Vec<Task>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchTasksResponse {
    pub todo: Vec<Task>,
    pub completed: Vec<Task>,
}

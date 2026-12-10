use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GoalType {
    Daily,
    Weekly,
    Monthly,
    Project,
    CompletionRate,
}

impl GoalType {
    pub fn as_str(&self) -> &'static str {
        match self {
            GoalType::Daily => "daily",
            GoalType::Weekly => "weekly",
            GoalType::Monthly => "monthly",
            GoalType::Project => "project",
            GoalType::CompletionRate => "completion_rate",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "weekly" => GoalType::Weekly,
            "monthly" => GoalType::Monthly,
            "project" => GoalType::Project,
            "completion_rate" => GoalType::CompletionRate,
            _ => GoalType::Daily,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GoalMetricType {
    TasksCompleted,
    TasksCreated,
    ProjectCompletion,
    CompletionRate,
}

impl GoalMetricType {
    pub fn as_str(&self) -> &'static str {
        match self {
            GoalMetricType::TasksCompleted => "tasks_completed",
            GoalMetricType::TasksCreated => "tasks_created",
            GoalMetricType::ProjectCompletion => "project_completion",
            GoalMetricType::CompletionRate => "completion_rate",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "tasks_created" => GoalMetricType::TasksCreated,
            "project_completion" => GoalMetricType::ProjectCompletion,
            "completion_rate" => GoalMetricType::CompletionRate,
            _ => GoalMetricType::TasksCompleted,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GoalStatus {
    InProgress,
    Completed,
    AtRisk,
    Missed,
    Paused,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductivityGoal {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub goal_type: GoalType,
    pub metric_type: GoalMetricType,
    pub target_value: f64,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub project_color: Option<String>,
    pub start_date: String,
    pub end_date: Option<String>,
    pub is_active: bool,
    pub is_paused: bool,
    pub position: i32,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoalWithProgress {
    pub goal: ProductivityGoal,
    pub period_start: String,
    pub period_end: String,
    pub actual_value: f64,
    pub target_value: f64,
    pub completion_percentage: f64,
    pub remaining_value: f64,
    pub status: GoalStatus,
    pub is_completed: bool,
    pub period_label: String,
    pub explanation: String,
    pub calculated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateGoalInput {
    pub name: String,
    pub description: Option<String>,
    pub goal_type: GoalType,
    pub metric_type: GoalMetricType,
    pub target_value: f64,
    pub project_id: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub today_date: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateGoalInput {
    pub id: String,
    pub name: Option<String>,
    pub description: Option<Option<String>>,
    pub goal_type: Option<GoalType>,
    pub metric_type: Option<GoalMetricType>,
    pub target_value: Option<f64>,
    pub project_id: Option<Option<String>>,
    pub start_date: Option<String>,
    pub end_date: Option<Option<String>>,
    pub is_active: Option<bool>,
    pub is_paused: Option<bool>,
    pub today_date: Option<String>,
}

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ReminderType {
    Absolute,
    BeforeDue,
    AtDue,
    AfterDue,
    Overdue,
}

impl ReminderType {
    pub fn as_str(&self) -> &'static str {
        match self {
            ReminderType::Absolute => "absolute",
            ReminderType::BeforeDue => "before_due",
            ReminderType::AtDue => "at_due",
            ReminderType::AfterDue => "after_due",
            ReminderType::Overdue => "overdue",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "absolute" => ReminderType::Absolute,
            "before_due" => ReminderType::BeforeDue,
            "at_due" => ReminderType::AtDue,
            "after_due" => ReminderType::AfterDue,
            "overdue" => ReminderType::Overdue,
            _ => ReminderType::BeforeDue,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ReminderStatus {
    Scheduled,
    Delivered,
    Dismissed,
    Snoozed,
    Cancelled,
    Failed,
}

impl ReminderStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            ReminderStatus::Scheduled => "scheduled",
            ReminderStatus::Delivered => "delivered",
            ReminderStatus::Dismissed => "dismissed",
            ReminderStatus::Snoozed => "snoozed",
            ReminderStatus::Cancelled => "cancelled",
            ReminderStatus::Failed => "failed",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "delivered" => ReminderStatus::Delivered,
            "dismissed" => ReminderStatus::Dismissed,
            "snoozed" => ReminderStatus::Snoozed,
            "cancelled" => ReminderStatus::Cancelled,
            "failed" => ReminderStatus::Failed,
            _ => ReminderStatus::Scheduled,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ReminderTemplate {
    pub reminder_type: ReminderType,
    pub relative_offset_minutes: Option<i32>,
    pub trigger_at: Option<String>,
    #[serde(default = "default_true")]
    pub is_enabled: bool,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Reminder {
    pub id: String,
    pub task_id: String,
    pub recurrence_rule_id: Option<String>,
    pub occurrence_date: Option<String>,
    pub reminder_type: ReminderType,
    pub trigger_at: String,
    pub relative_offset_minutes: Option<i32>,
    pub status: ReminderStatus,
    pub is_enabled: bool,
    pub repeat_count: i32,
    pub last_error: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub dismissed_at: Option<String>,
    pub delivered_at: Option<String>,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpcomingReminderItem {
    pub reminder: Reminder,
    pub task_title: String,
    pub task_priority: i32,
    pub task_due_date: Option<String>,
    pub task_due_time: Option<String>,
    pub task_project_id: Option<String>,
    pub is_recurring: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateReminderInput {
    pub task_id: String,
    pub reminder_type: ReminderType,
    pub trigger_at: Option<String>,
    pub relative_offset_minutes: Option<i32>,
    pub is_enabled: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateReminderInput {
    pub id: String,
    pub reminder_type: Option<ReminderType>,
    pub trigger_at: Option<Option<String>>,
    pub relative_offset_minutes: Option<Option<i32>>,
    pub is_enabled: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SnoozeReminderInput {
    pub id: String,
    pub duration_minutes: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpcomingRemindersQuery {
    pub status: Option<ReminderStatus>,
    pub search: Option<String>,
    pub limit: Option<i64>,
}

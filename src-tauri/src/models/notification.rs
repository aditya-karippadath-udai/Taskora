use serde::{Deserialize, Serialize};

use crate::models::reminder::{Reminder, ReminderType};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum MissedReminderPolicy {
    #[default]
    DeliverImmediately,
    SkipStale,
    Digest,
}

impl MissedReminderPolicy {
    pub fn as_str(&self) -> &'static str {
        match self {
            MissedReminderPolicy::DeliverImmediately => "deliver_immediately",
            MissedReminderPolicy::SkipStale => "skip_stale",
            MissedReminderPolicy::Digest => "digest",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "skip_stale" => MissedReminderPolicy::SkipStale,
            "digest" => MissedReminderPolicy::Digest,
            _ => MissedReminderPolicy::DeliverImmediately,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum NotificationCloseBehavior {
    Exit,
    #[default]
    MinimizeToTray,
}

impl NotificationCloseBehavior {
    pub fn as_str(&self) -> &'static str {
        match self {
            NotificationCloseBehavior::Exit => "exit",
            NotificationCloseBehavior::MinimizeToTray => "minimize_to_tray",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "exit" => NotificationCloseBehavior::Exit,
            _ => NotificationCloseBehavior::MinimizeToTray,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationSettings {
    pub id: String,
    pub enabled: bool,
    pub task_reminders_enabled: bool,
    pub overdue_reminders_enabled: bool,
    pub overdue_repeat_interval_minutes: i32,
    pub overdue_max_repeats: i32,
    pub recurring_reminders_enabled: bool,
    pub sound_enabled: bool,
    pub default_reminder_time: String,
    pub default_lead_minutes: i32,
    pub show_task_details_in_notifications: bool,
    pub missed_reminder_policy: MissedReminderPolicy,
    pub max_acceptable_lateness_minutes: i32,
    pub quiet_hours_enabled: bool,
    pub quiet_hours_start: String,
    pub quiet_hours_end: String,
    pub quiet_hours_days: Vec<i32>,
    pub quiet_hours_defer_until_end: bool,
    pub notifications_paused: bool,
    pub notifications_paused_until: Option<String>,
    pub close_behavior: NotificationCloseBehavior,
    pub launch_on_startup: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct UpdateNotificationSettingsInput {
    pub enabled: Option<bool>,
    pub task_reminders_enabled: Option<bool>,
    pub overdue_reminders_enabled: Option<bool>,
    pub overdue_repeat_interval_minutes: Option<i32>,
    pub overdue_max_repeats: Option<i32>,
    pub recurring_reminders_enabled: Option<bool>,
    pub sound_enabled: Option<bool>,
    pub default_reminder_time: Option<String>,
    pub default_lead_minutes: Option<i32>,
    pub show_task_details_in_notifications: Option<bool>,
    pub missed_reminder_policy: Option<MissedReminderPolicy>,
    pub max_acceptable_lateness_minutes: Option<i32>,
    pub quiet_hours_enabled: Option<bool>,
    pub quiet_hours_start: Option<String>,
    pub quiet_hours_end: Option<String>,
    pub quiet_hours_days: Option<Vec<i32>>,
    pub quiet_hours_defer_until_end: Option<bool>,
    pub notifications_paused: Option<bool>,
    pub notifications_paused_until: Option<Option<String>>,
    pub close_behavior: Option<NotificationCloseBehavior>,
    pub launch_on_startup: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationHistoryItem {
    pub id: String,
    pub reminder_id: Option<String>,
    pub task_id: String,
    pub notification_type: String,
    pub title: String,
    pub body: String,
    pub delivered_at: String,
    pub action_taken: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationHistoryPage {
    pub items: Vec<NotificationHistoryItem>,
    pub total_count: i64,
    pub has_more: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationHistoryQuery {
    pub limit: Option<i64>,
    pub offset: Option<i64>,
    pub notification_type: Option<String>,
    pub search: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NotificationActionType {
    OpenTask,
    CompleteTask,
    Snooze5m,
    Snooze15m,
    Snooze1h,
    Dismiss,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationActionInput {
    pub reminder_id: String,
    pub task_id: String,
    pub action: NotificationActionType,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TriggeredReminderEvent {
    pub reminder: Reminder,
    pub task_id: String,
    pub task_title: String,
    pub notification_title: String,
    pub notification_body: String,
    pub notification_type: ReminderType,
    pub delivered_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchResult {
    pub delivered_count: usize,
    pub deferred_count: usize,
    pub skipped_stale_count: usize,
    pub failed_count: usize,
    pub events: Vec<TriggeredReminderEvent>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationPermissionStatus {
    pub granted: bool,
    pub state: String,
    pub platform: String,
    pub supports_action_buttons: bool,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutostartStatus {
    pub supported: bool,
    pub enabled: bool,
    pub platform: String,
    pub mechanism: String,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopCapabilities {
    pub platform: String,
    pub tray_supported: bool,
    pub close_to_tray_supported: bool,
    pub autostart_supported: bool,
    pub native_notification_actions_supported: bool,
    pub single_instance_supported: bool,
    pub notes: Vec<String>,
}

use crate::database::queries::{reminder_queries, task_queries};
use crate::database::DatabaseState;
use crate::models::{
    NotificationActionInput, NotificationActionType, SnoozeReminderInput, Task,
};
use crate::services::recurrence::recurrence_manager;
use crate::services::reminders::reminder_manager;
use crate::services::task_service::{self, TaskServiceError};

pub fn handle_notification_action(
    db: &DatabaseState,
    input: NotificationActionInput,
) -> Result<Option<Task>, TaskServiceError> {
    let (task, reminder_belongs_to_task) = db.with_connection(|conn| {
        let reminder = reminder_queries::select_reminder_by_id(conn, &input.reminder_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Reminder not found.".to_string()))?;
        if reminder.deleted_at.is_some() {
            return Err(TaskServiceError::NotFound("Reminder not found.".to_string()));
        }
        if reminder.task_id != input.task_id {
            return Err(TaskServiceError::Validation(
                "Notification action task ID does not match reminder.".to_string(),
            ));
        }
        let task = task_queries::select_task_by_id(conn, &input.task_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;
        if task.deleted_at.is_some() {
            return Err(TaskServiceError::NotFound("Task has been deleted.".to_string()));
        }
        Ok::<(Task, bool), TaskServiceError>((task, true))
    })?;

    if !reminder_belongs_to_task {
        return Err(TaskServiceError::Validation(
            "Invalid notification action payload.".to_string(),
        ));
    }

    match input.action {
        NotificationActionType::OpenTask => {
            db.with_connection(|conn| {
                reminder_queries::update_latest_history_action(
                    conn,
                    &input.reminder_id,
                    "opened",
                )?;
                Ok::<(), TaskServiceError>(())
            })?;
            Ok(Some(task))
        }
        NotificationActionType::CompleteTask => {
            let completed = if task.is_recurring {
                recurrence_manager::complete_occurrence(db, &task.id, None)?
            } else {
                task_service::complete_task(db, &task.id)?
            };
            db.with_connection(|conn| {
                reminder_queries::update_latest_history_action(
                    conn,
                    &input.reminder_id,
                    "completed",
                )?;
                Ok::<(), TaskServiceError>(())
            })?;
            Ok(Some(completed))
        }
        NotificationActionType::Snooze5m => {
            reminder_manager::snooze_reminder(
                db,
                SnoozeReminderInput {
                    id: input.reminder_id,
                    duration_minutes: 5,
                },
            )?;
            Ok(Some(task))
        }
        NotificationActionType::Snooze15m => {
            reminder_manager::snooze_reminder(
                db,
                SnoozeReminderInput {
                    id: input.reminder_id,
                    duration_minutes: 15,
                },
            )?;
            Ok(Some(task))
        }
        NotificationActionType::Snooze1h => {
            reminder_manager::snooze_reminder(
                db,
                SnoozeReminderInput {
                    id: input.reminder_id,
                    duration_minutes: 60,
                },
            )?;
            Ok(Some(task))
        }
        NotificationActionType::Dismiss => {
            reminder_manager::dismiss_reminder(db, &input.reminder_id)?;
            Ok(Some(task))
        }
    }
}

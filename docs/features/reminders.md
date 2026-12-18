# Reminders & Notifications

Taskora runs a **centralized 30-second Tokio scheduler** in the Rust backend that dispatches native desktop notifications on both **Linux (`libnotify`)** and **Windows (WinRT)** without requiring any cloud push service.

## Reminder Types

| Type | Behavior |
| :--- | :--- |
| **`before_due`** | Triggers a relative number of minutes before a task's due date/time |
| **`at_due`** | Triggers at the exact due date/time |
| **`after_due`** | Triggers a relative number of minutes after due time |
| **`overdue`** | Repeats for overdue tasks based on `overdue_repeat_interval_minutes` and `overdue_max_repeats` |
| **`absolute`** | Triggers at an explicit timestamp |

## Recurring Task Reminders

Recurrence rules store `default_reminders` templates. Whenever a new occurrence is generated:

- Taskora creates linked reminder rows automatically.
- Completing an occurrence cancels its pending reminders.
- Rescheduling an occurrence recalculates relative reminder timestamps cleanly.
- Skipping or deleting an occurrence soft-deletes its reminders.

## Notification Controls & Quiet Hours

Configure everything under **Settings → Notifications** (`notification_settings` table):

- **Master & Category Toggles:** Enable/disable all notifications, task reminders, overdue reminders, recurring reminders, sound, and task detail previews.
- **Defaults:** Default reminder time (`09:00`) and lead minutes (`15`).
- **Quiet Hours:** Custom start/end window (`22:00`–`08:00`), active weekday selection, and optional deferral until quiet hours end.
- **Missed Reminder Policy:** Choose how reminders missed while the app was closed are handled (`deliver_immediately`, `skip_stale`, or `digest`) with configurable max acceptable lateness (default `720` minutes).
- **Pause / Resume:** Temporarily mute all notifications globally (`pause_all_notifications` / `resume_all_notifications`).
- **Snooze & Dismiss:** Snooze delivered reminders (e.g., `5m`, `15m`, `1h`) or dismiss directly from the **Notification Center** or native notification action.
- **Notification History:** Every delivered notification is logged in `notification_history` with its action taken.

## Related Pages

- [Desktop Integration](/features/desktop-integration)
- [Troubleshooting Notifications](/troubleshooting/notifications)
- [Recurring Tasks](/features/recurring-tasks)

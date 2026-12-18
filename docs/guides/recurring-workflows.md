# Recurring Workflows Guide

Taskora models recurring tasks using explicit recurrence rules (`recurrence_rules`) that generate **individual task rows** over a **30-day rolling horizon**. This guide explains how to design reliable recurring workflows and avoid surprises when editing or skipping occurrences.

## 1. How Taskora Stores Recurrences

Instead of resetting one task row over and over, Taskora keeps each occurrence as its own task linked to a rule via `task_recurrence` with uniqueness constraints:

- `UNIQUE(recurrence_rule_id, occurrence_date)`
- `UNIQUE(recurrence_rule_id, occurrence_index)`

This design gives you:

- Accurate completion history in **Completed** and **Productivity Analytics**
- Independent notes, due times, or reminders on a single occurrence
- Idempotent generation — completed and skipped dates stay recorded so repeated generation passes never duplicate or recreate them

## 2. Create a Recurring Task

You can create a recurring task in two ways:

- **Natural Language in Quick Add** (<kbd>Ctrl</kbd>+<kbd>N</kbd>):
  - `Standup notes every weekday at 9am`
  - `Pay rent every month on the 1st`
  - `Backup audit every 2 weeks`
  - `Renew domain every year`
- **Recurrence Controls in the Task Editor**:
  - Choose frequency (`daily`, `weekly`, `monthly`, `yearly`)
  - Set `interval` (e.g., every `2` weeks, every `3` months)
  - Pick days of the week (for weekly rules) or day/weekday of month (for monthly rules)
  - Choose an end condition: `never`, `on_date`, or `after_count`

## 3. Handle Month-End & Leap Years Predictably

For monthly rules on the 29th, 30th, or 31st (or yearly rules on Feb 29), pick the **Monthly Policy** that fits your workflow:

| Policy | Behavior in Shorter Months | Good For |
| :--- | :--- | :--- |
| **`clamp`** (default) | Moves the occurrence to the last valid day of the month (e.g., Feb 28/29 or Apr 30) | Rent, bills, monthly reports |
| **`skip`** | Skips months that do not contain that calendar day | Tasks that strictly apply only on the 31st |

## 4. Choose the Right Edit Scope

When editing a recurring occurrence, choose how broadly the change applies:

- **`this_occurrence`** — Modify only this single date (e.g., moving Tuesday's workout to Wednesday). It is flagged `is_individually_modified` so future rule updates don't overwrite it unintentionally.
- **`this_and_future`** — Update this occurrence and future ones from this point onward while preserving past history.
- **`entire_series`** — Apply the change across the whole recurrence rule.

## 5. Pause, Skip, Reschedule, or Stop

- **Skip**: Marks a single occurrence as skipped without deleting the series or breaking future dates.
- **Reschedule**: Moves one occurrence to a different date while leaving the underlying cadence intact.
- **Pause / Resume**: Temporarily stops generating new occurrences while you are away, then resumes later.
- **Stop**: Ends the series permanently while preserving completed history.

## 6. Attach Default Reminders to a Series

When a recurrence rule has default reminders (`default_reminders_json`), newly generated occurrences automatically receive matching reminder rows linked to both `task_id` and `recurrence_rule_id`.

## Related Pages

- [Recurring Tasks](/features/recurring-tasks)
- [Reminders & Notifications](/features/reminders)
- [Scheduling Guide](/guides/scheduling)

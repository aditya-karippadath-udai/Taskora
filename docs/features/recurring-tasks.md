# Recurring Tasks

Taskora models recurring tasks using **individual materialized task rows** linked to a parent rule (`recurrence_rules` + `task_recurrence`). Every generated date is a real task you can complete, edit, reschedule, skip, or attach subtasks and reminders to without corrupting the rest of the series.

<img src="/assets/taskora-recurrence-flow.svg" alt="Taskora Recurrence 30-Day Rolling Horizon Lifecycle" />

## Supported Frequencies & Patterns

| Frequency | Options | Examples |
| :--- | :--- | :--- |
| **Daily** | Interval `1–3650` days | Every day, every 10 days |
| **Weekly** | Interval + ISO weekdays (`1`=Mon .. `7`=Sun) | Every weekday, every 2 weeks on Mon/Fri |
| **Monthly** | Day of month (`1–31` or `-1` last day) or Nth weekday (`week_of_month` `1–4` or `-1`) | 1st of every month, last Friday of every month |
| **Yearly** | Month (`1–12`) + day or Nth weekday | Every year on Dec 15, every Feb 29 |

## End Conditions

- **`never`:** Open-ended series generated inside a **30-day rolling horizon** (`DEFAULT_ROLLING_WINDOW_DAYS = 30`).
- **`on_date`:** Stops after the configured `YYYY-MM-DD` end date.
- **`after_count`:** Stops after `1–1000` occurrences.

## Short-Month & Leap-Year Policies

When a rule targets a date that doesn't exist in a shorter month or non-leap year (for example, the 31st in February or Feb 29 in 2025):

- **`clamp` (default):** Clamps to the last valid day of that month (`2026-01-31` → `2026-02-28` → `2026-03-31`, `2024-02-29` → `2025-02-28`).
- **`skip`:** Skips invalid months/years entirely (`2026-01-31` → `2026-03-31`, `2024-02-29` → `2028-02-29`).

## Idempotency, Completion, Skipping & Rescheduling

SQLite enforces `UNIQUE(recurrence_rule_id, occurrence_date)` and `UNIQUE(recurrence_rule_id, occurrence_index)` on `task_recurrence`:

- **Repeated Generation:** Running `generate_due_occurrences` multiple times for the same window creates **0 duplicates**.
- **Completing:** Marks the occurrence `completed`, cancels its pending reminders, keeps it in history, and advances the 30-day rolling horizon.
- **Skipping:** Sets `is_skipped = 1` and archives/soft-deletes the task so it is **excluded from Trash** and **never recreated** during future generation passes.
- **Rescheduling:** Changes `due_date`/`due_time` while preserving the original `occurrence_date` for idempotency, marks `is_individually_modified = 1`, and recalculates relative reminders.

## Edit & Delete Scopes

- **`this_occurrence`:** Updates or soft-deletes only the selected task and marks it individually modified.
- **`this_and_future`:** Splits the series cleanly at the anchor date into a closed earlier rule and a new active rule moving forward.
- **`entire_series`:** Propagates changes across uncompleted occurrences (optionally preserving individually modified items unless `overwrite_modified: true`). Deleting an entire series preserves completed historical occurrences.

## Series Lifecycle Controls

- **Pause / Resume** (`pause_series` / `resume_series`)
- **Stop** (`stop_series` with optional deletion of future uncompleted tasks)
- **Live Date Preview** (`preview_recurrence_dates`)

## Related Pages

- [Recurring Workflows Guide](/guides/recurring-workflows)
- [Reminders & Notifications](/features/reminders)
- [Database Schema](/development/database)

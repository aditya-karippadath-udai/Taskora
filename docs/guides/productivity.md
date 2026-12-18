# Productivity Habits Guide

Taskora's analytics, goals, and streaks live inside the **Productivity** section (`/productivity`) and run entirely on local SQLite data — no cloud scoring or external tracking.

## 1. Set Up Your Productivity Preferences

Before reading trends or streaks, align **Productivity Settings** with your real schedule:

- **First day of week**: Choose Monday (`1`) through Sunday (`7`) so weekly charts match your calendar.
- **Daily reset time**: Defaults to `00:00` (local midnight).
- **Default date range**: `7d`, `30d`, `90d`, `6m`, or `12m`.
- **Count subtasks in goals**: Disabled by default (`0`) so breaking a task into five subtasks does not artificially inflate your completion count.
- **Working days & non-working day streak rule**: Pick which weekdays count as working days and whether weekends preserve your streak.

## 2. Choose Sustainable Goals

Open **Productivity → Goals** (`/productivity/goals`) and create a small set of measurable targets:

| Goal Type | Supported Metrics | Example |
| :--- | :--- | :--- |
| **Daily** | `tasks_completed`, `tasks_created`, `completion_rate` | Complete 3 meaningful tasks per day |
| **Weekly** | `tasks_completed`, `tasks_created`, `completion_rate` | Complete 18 tasks each week |
| **Monthly** | `tasks_completed`, `tasks_created`, `completion_rate` | Finish 75 planned tasks per month |
| **Project** | `project_completion` | Reach 100% completion on `Thesis Draft` |
| **Completion Rate** | `completion_rate` | Maintain an 80% completion rate on planned tasks |

Taskora records `goal_progress_history` per period so past progress remains intact even if you later change a goal's target.

## 3. Understand DST-Safe Streaks

Your daily completion streak compares completed tasks against your `streak_daily_target`. Whenever you adjust that target, Taskora writes a snapshot to `streak_target_history` keyed by `effective_date` so changing today's target never rewrites past weeks' streak history.

## 4. Review Your Weekly Rhythm

Once a week, spend 10 minutes across the four Productivity views:

1. **Overview** (`/productivity`) — Check completion trends, the GitHub-style activity heatmap, backlog balance (created vs. completed), and priority distribution.
2. **Project Analytics** (`/productivity/projects`) — Spot projects that are stalling or accumulating overdue tasks.
3. **Goals** (`/productivity/goals`) — Pause or adjust unrealistic goals rather than letting them turn into noise.
4. **Activity & History** (`/productivity/activity`) — Review the chronological event log of completed and updated work.

## 5. Act on Insights (or Dismiss Them)

Taskora surfaces local, rule-based insights (such as rising overdue volume or uneven workload). Dismiss any insight you have already acknowledged; Taskora records it in `insight_dismissals` keyed by metric fingerprint so it stays quiet unless conditions change materially.

## Related Pages

- [Productivity Analytics](/features/productivity-analytics)
- [Scheduling Guide](/guides/scheduling)
- [Task Management Guide](/guides/task-management)

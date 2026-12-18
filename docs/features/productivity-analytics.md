# Productivity Analytics

Taskora computes all analytics locally from SQLite using indexed queries and visualizes them with **Recharts** under **Productivity** (`/productivity`).

## Available Analytics Views

| Page | Route | What It Shows |
| :--- | :--- | :--- |
| **Overview** | `/productivity` | KPI summary, period deltas, velocity trends, GitHub-style completion heatmap, priority distribution, workload buckets, insights |
| **Goals** | `/productivity/goals` | Daily, weekly, monthly, project completion, and completion-rate goals with pause/resume/duplicate/reset controls |
| **Activity & History** | `/productivity/activity` | Paginated chronological `task_activity` feed |
| **Project Analytics** | `/productivity/projects` | Cross-project comparisons, section progress metrics, and per-project detail breakdown |

## Core Metrics & Features

- **Completion Trends:** Track completed vs. created tasks across `7d`, `30d`, `90d`, `6m`, and `12m` ranges using bar, line, or area charts.
- **Completion Heatmap:** GitHub-style daily intensity grid built strictly on local calendar dates.
- **Backlog & Scheduling Insights:** On-time vs. overdue patterns, weekday completion distributions, and estimated workload buckets.
- **DST-Safe Streaks:** Current and longest streaks computed over local calendar days, with `streak_target_history` snapshots so changing your daily target does not rewrite past streak evaluations.
- **Dismissible Insights:** Actionable local insights stored with metric fingerprints in `insight_dismissals` (and resettable anytime via `reset_dismissed_insights`).

## Productivity Settings

Stored in `productivity_settings`:

- First day of week (`1`–`7`)
- Daily reset time (`HH:MM`, default `00:00`)
- Default date range (`7d`, `30d`, `90d`, `6m`, `12m`)
- Preferred chart type (`bar`, `line`, `area`)
- `count_subtasks_in_goals` (off by default to prevent double-counting)
- `include_archived_projects` and `exclude_deleted_tasks`
- Streak daily target, working days (`[1,2,3,4,5]`), and non-working-day policy

## Related Pages

- [Productivity Habits Guide](/guides/productivity)
- [Subtasks](/features/subtasks)
- [Database Schema](/development/database)

# Scheduling Guide

Taskora separates **when you plan to work on a task** (`due_date` / `due_time`) from **hard external cutoffs** (`deadline`), making it easy to build realistic daily plans.

## 1. Due Dates vs. Deadlines

| Field | Purpose |
| :--- | :--- |
| **Due Date & Due Time** | When you intend to do or finish the task; drives **Today**, **Upcoming**, and calendar placement |
| **Deadline** | A fixed external cutoff that should remain visible even if you reschedule the work day |
| **Estimated Duration** | Expected effort in minutes; helps gauge workload in analytics and avoid overbooking |

Setting both lets you plan comfortably: for example, a tax filing task might have a **deadline** of April 15 and a **due date** of April 5 so you start early.

## 2. Plan with Today & Upcoming

- **Today** (<kbd>Ctrl</kbd>+<kbd>2</kbd>) collects overdue items and everything due today. Start each morning here and decide what truly fits.
- **Upcoming** (<kbd>Ctrl</kbd>+<kbd>3</kbd>) switches between agenda and **Daily / Weekly / Monthly Calendar** views built on local dates.
- Drag tasks directly onto another date cell in the Calendar view to reschedule them without opening the editor.

## 3. Keep Anytime Actionable

Tasks without a due date remain in **Anytime**. During weekly planning, skim Anytime to pull a small, realistic batch into **Upcoming** for the coming week.

## 4. Pair Schedules with Reminders

Use reminders sparingly so notifications keep their signal:

- **At due time** (`at_due`) for meetings, calls, or time-sensitive errands.
- **Before due** (`before_due`, e.g., `15m` or `30m`) for preparation time.
- **Absolute** reminders when you want a nudge at a specific date/time independent of the due date.
- **Overdue** follow-ups (configurable repeat interval and max repeats) only for tasks you truly cannot drop.

Configure **Quiet Hours** in **Settings → Notifications** to defer non-urgent alerts outside working hours (for example, `22:00` to `08:00`).

## 5. Natural-Language Scheduling Tips

In Quick Add (<kbd>Ctrl</kbd>+<kbd>N</kbd>), you can write dates and times naturally:

- `today`, `tomorrow`, `next monday`, `in 3 days`
- `at 9:30`, `at 2pm`, `14:00`
- `deadline friday`
- `45m`, `1h30m`, `2h`

If a phrase is vague or ambiguous, Taskora warns you before saving so you never schedule a task on the wrong day by accident.

## 6. Daily & Weekly Rescheduling Routine

1. Clear overdue items first — either complete them, reschedule them to a specific day, or delete them.
2. Check **Estimated Workload** in **Productivity Overview** to make sure your planned minutes fit your available time.
3. Use `InlineViewFilterBar` inside **Today** or **Upcoming** to focus on `P1`/`P2` items first.

## Related Pages

- [Views & Calendar](/features/views)
- [Natural Language Input](/features/natural-language-input)
- [Reminders & Notifications](/features/reminders)
- [Recurring Workflows Guide](/guides/recurring-workflows)

# Tasks

Tasks are the core building block of Taskora. Every task is stored in the local `tasks` SQLite table with UUID primary keys, strict field validation, UTC audit timestamps, and an activity log in `task_activity`.

## Task Fields

| Field | Format / Range | Notes |
| :--- | :--- | :--- |
| **Title** | Required, 1–500 chars | Indexed in SQLite FTS5 (`tasks_fts`) |
| **Description** | Optional text | Indexed in FTS5; searchable with `search_in_descriptions` |
| **Priority** | `1` (Urgent) to `4` (Low) | Displayed as `P1`, `P2`, `P3`, `P4` |
| **Status** | `todo` / `completed` | Tracks `completed_at` timestamp |
| **Due Date** | `YYYY-MM-DD` (optional) | Local calendar date |
| **Due Time** | `HH:MM` 24-hour (optional) | Used by reminders and calendar scheduling |
| **Deadline** | `YYYY-MM-DD` (optional) | Separate target completion date |
| **Estimated Duration** | `1–10,080` minutes | Used for workload analytics and `duration:` search |
| **Favorite** | Boolean | Appears in the Favorites view |
| **Project / Section** | Optional references | Section must belong to the selected project |
| **Labels** | Zero or more labels | Stored in `task_labels` |
| **Recurrence** | Optional rule link | Links to `recurrence_rules` and `task_recurrence` |

## Creating & Editing Tasks

- **Quick Add (`Ctrl+N`):** Creates a task rapidly with contextual defaults (for example, opening Quick Add inside Today or a Project pre-fills that date or project).
- **Detailed Task Editor / Details Panel:** Edit title, description, priority, due date/time, deadline, duration, project, section, labels, subtasks, and reminders.
- **Natural-Language Update:** Parse inline edits on an existing task and preview changes before applying them.

## Completing, Reopening & Deleting

- **Complete / Reopen:** Marks a task `completed` (setting `completed_at` and cancelling pending reminders) or reopens it back to `todo`.
- **Soft Delete (Trash):** Moving a task to Trash sets `deleted_at` and propagates across its subtask tree while soft-deleting associated reminders.
- **Restore:** Restores a task tree from Trash with its metadata intact.
- **Permanent Delete:** Permanently removes the task and cascades dependent rows (`task_activity`, `task_labels`, `reminders`, and subtasks).
- **Undo / Redo:** Supports up to **50 operation-based undo/redo steps** (`Ctrl+Z` / `Ctrl+Shift+Z`) with conflict detection against newer external edits.

## Bulk Actions, Ordering & Duplication

- **Manual Reordering:** Drag and drop tasks via **dnd-kit** to persist custom `position` order.
- **Bulk Action Toolbar:** Select multiple tasks to bulk complete, bulk update (priority, due date, project), or bulk move to Trash.
- **Duplication:** Clone a task cleanly including its metadata.
- **Activity History:** Every task records creation, updates, rescheduling, completion, skipping, and deletion events in `task_activity`.

## Sorting, Grouping & Density

Use the **Page Customization Popover** in task views to configure persisted per-view preferences (`view_preferences` table):

- **View Mode:** List, Board (Kanban), or Table
- **Sort By:** Manual, due date, priority, created date, or title (ascending/descending)
- **Group By:** None, project, priority, or date
- **Display Toggles:** Show completed, show descriptions, show labels, show due times, and comfortable/compact density

## Related Pages

- [Subtasks](/features/subtasks)
- [Natural Language Input](/features/natural-language-input)
- [Task Management Guide](/guides/task-management)

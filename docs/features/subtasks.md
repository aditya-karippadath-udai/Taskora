# Subtasks

Taskora supports **hierarchical nested subtasks (3+ nesting levels)** stored directly in the `tasks` table using self-referencing `parent_task_id` links with `ON DELETE CASCADE`.

## Key Capabilities

- **Multi-Level Nesting:** Attach subtasks to any task, and nest sub-subtasks inside subtasks (3+ levels deep).
- **Automatic Scope Inheritance:** When creating a subtask without explicitly setting `project_id` or `section_id`, it automatically inherits its parent task's project and section.
- **Cycle Prevention:** The Rust backend (`validate_parent_relationship`) walks ancestor chains before saving and rejects circular parent assignments or self-parenting.
- **Progress Tracking:** Parent tasks expose `subtask_count` and `completed_subtask_count` directly from SQLite.
- **Reordering:** Reorder sibling subtasks via `reorder_tasks` scoped by `parent_task_id`.

## Cascading Behavior

| Action on Parent | Subtask Behavior |
| :--- | :--- |
| **Soft Delete (Move to Trash)** | Entire descendant tree is soft-deleted together, along with reminders. Trash displays only the top-level deleted ancestor so the list stays uncluttered. |
| **Restore** | Restores the parent and descendant tree cleanly. |
| **Permanent Delete** | Cascades deletion across all nested subtasks via SQLite foreign key constraints. |
| **Move to Project / Section** | Updates descendant scopes consistently across the subtree. |

## Subtasks in Analytics & Goals

To avoid double-counting progress, Taskora provides a configurable setting in **Productivity Settings** (`count_subtasks_in_goals`, **off by default**). When disabled, completion goals count top-level tasks only.

## Related Pages

- [Tasks](/features/tasks)
- [Recurring Tasks](/features/recurring-tasks)
- [Productivity Analytics](/features/productivity-analytics)

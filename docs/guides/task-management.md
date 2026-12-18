# Task Management Guide

This guide walks through a practical, repeatable workflow for capturing, organizing, updating, and completing tasks in Taskora without losing track of details.

## 1. Capture Everything Immediately

Whenever a new idea, obligation, or follow-up comes to mind, press <kbd>Ctrl</kbd>+<kbd>N</kbd> to open **Quick Add**.

- **Simple capture**: Type a short, action-oriented title (for example, `Send invoice to Alex`) and press <kbd>Enter</kbd>. It lands straight in your **Inbox** so you stay focused.
- **Rich capture**: Include scheduling, priority, project, section, labels, or recurrence inline:

  ```text
  Review Q2 security audit tomorrow at 10am p1 #Engineering /Reviews @urgent 45m
  ```

- If Taskora detects multiple matching projects, sections, labels, or an ambiguous date phrase, it prompts you to confirm before saving.

See [Natural Language Input](/features/natural-language-input) for the full syntax reference.

## 2. Triage Your Inbox Regularly

Treat **Inbox** as a temporary intake tray rather than a permanent backlog:

1. Open **Inbox** (<kbd>Ctrl</kbd>+<kbd>1</kbd> or via the sidebar).
2. Review each task and click it to open the **Details Panel** on the right.
3. Decide what happens next:
   - **Actionable today** → Set the due date to today (shows in **Today**).
   - **Actionable on a specific date** → Schedule it for a future day (shows in **Upcoming**).
   - **No fixed date yet** → Move it to the relevant [project](/features/projects) and leave it unscheduled (shows in **Anytime**).
   - **Large effort** → Break it into nested [subtasks](/features/subtasks).
   - **No longer needed** → Soft-delete it to Trash.

## 3. Use Priorities Consistently

Taskora provides four priority levels (`P1` through `P4`, stored as integers `1`–`4`):

| Level | Label | Suggested Meaning |
| :--- | :--- | :--- |
| `P1` | Urgent | Critical work that must be handled immediately |
| `P2` | High | Important deliverables with near-term impact |
| `P3` | Medium | Normal planned tasks |
| `P4` | Normal / Low | Routine tasks, ideas, or low-urgency items (default) |

Keep `P1` rare so **Today** and custom filters remain trustworthy.

## 4. Break Down Complex Work

Open any task in the Details Panel to add subtasks. Taskora supports 3+ nesting levels with cycle prevention, so you can structure work cleanly:

- `Launch v1.0 release`
  - `Run final test checklist`
  - `Draft release notes`
    - `Highlight breaking changes`
    - `Verify download links`

Because parent tasks and subtasks are tracked separately, productivity analytics default to avoiding double-counting when measuring completed tasks.

## 5. Edit Multiple Tasks Quickly

When reorganizing a backlog or weekly plan, use multi-select and the **Bulk Action Toolbar** to:

- Complete multiple tasks at once
- Update priority, due date, project, or section in bulk
- Soft-delete a batch of obsolete tasks

If you move, edit, or delete tasks by mistake, press <kbd>Ctrl</kbd>+<kbd>Z</kbd> to undo (or <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> to redo). Taskora maintains a 50-step operation-based Undo/Redo history.

## 6. Review Completed & Trash Views

- Use **Completed** to verify finished work or reopen a task you accidentally checked off.
- Use **Trash** (inside the Completed & Trash workspace) to **restore** soft-deleted tasks (including their subtask trees) or **permanently delete** them when you are ready.

## Related Pages

- [Tasks](/features/tasks)
- [Subtasks](/features/subtasks)
- [Keyboard Shortcuts](/features/keyboard-shortcuts)
- [Scheduling Guide](/guides/scheduling)

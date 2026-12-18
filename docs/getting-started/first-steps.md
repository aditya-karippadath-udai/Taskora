# First Steps

Welcome to Taskora! This walkthrough covers the core workflows you will use every day.

## 1. Create Your First Task

Press `Ctrl+N` anywhere in the app to open **Quick Add** (contextual to the view you are currently in).

You can either fill in fields manually or type a natural-language phrase:

```text
Prepare sprint slides tomorrow at 10am p2 #Work
```

Press **Enter** to save. Taskora validates the task in Rust and stores it atomically in SQLite.

## 2. Complete & Reopen Tasks

- Click the circular checkbox next to any task (or focus the task and press `Space`) to mark it complete.
- Completed tasks are preserved in **Completed** (`/completed`) and contribute to your analytics and streaks.
- You can reopen a completed task anytime to return it to your active list.

## 3. Set Due Dates, Times & Priorities

Focus a task and use single-key shortcuts (when not typing inside an input) or open the **Details Panel**:

- Press `D` to set or update a due date.
- Press `P` to choose a priority:
  - **P1 (Urgent):** Critical work requiring immediate attention
  - **P2 (High):** Important tasks for today or this week
  - **P3 (Medium):** Standard planned tasks
  - **P4 (Low / Default):** Routine or backlog items
- Press `F` to mark a task as a favorite.

## 4. Create a Project

1. Click **+** next to **Projects** in the sidebar (or navigate to `/projects`).
2. Choose a name, color, icon, and default view (`List`, `Board`, or `Table`).
3. Optionally start from one of Taskora's **6 built-in workflow templates**:
   - Software Development
   - Study Plan
   - Personal Goals
   - Work Management
   - Research Project
   - Custom Empty Project
4. Add collapsible **Sections** inside the project to group stages or milestones.

## 5. Organize with Labels

1. Open **Labels** (`/labels`) to create reusable tags with custom colors and descriptions.
2. Focus a task and press `L` (or edit in the Details Panel) to assign one or more labels.
3. Click any label to view all matching tasks across projects.

## 6. Navigate Workspace Views

Use the sidebar, **Command Palette** (`Ctrl+K`), or direct navigation shortcuts:

| Shortcut | View | Purpose |
| :--- | :--- | :--- |
| `Ctrl+1` | **Inbox** | Unassigned tasks awaiting triage |
| `Ctrl+2` | **Today** | Overdue items, tasks due today, and today's completions |
| `Ctrl+3` | **Upcoming** | Future tasks & Daily/Weekly/Monthly Calendar |
| `Ctrl+4` | **Anytime** | Active tasks without urgent date filtering |
| `Ctrl+F` | **Global Search** | FTS5 search with operators & autocomplete |
| `Ctrl+,` | **Settings** | Theme, shortcuts, notifications, window & diagnostics |

## Related Pages

- [Tasks](/features/tasks)
- [Natural Language Input](/features/natural-language-input)
- [Keyboard Shortcuts](/features/keyboard-shortcuts)

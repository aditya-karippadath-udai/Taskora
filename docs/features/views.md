# Views & Calendar

Taskora provides specialized workspace views alongside switchable **List**, **Board (Kanban)**, and **Table** layouts so you can plan the way you prefer.

## Built-In Workspace Views

| View | Route | Purpose |
| :--- | :--- | :--- |
| **Dashboard** | `/` | Summary overview of workspace activity and quick access |
| **Inbox** | `/inbox` | Active tasks not yet assigned to a project |
| **Today** | `/today` | Grouped into **Overdue**, **Due Today**, and **Completed Today** |
| **Upcoming** | `/upcoming` | Future scheduled tasks plus integrated **Daily / Weekly / Monthly Calendar** |
| **Anytime** | `/anytime` | Active unblocked tasks ready to work on anytime |
| **Completed & Trash** | `/completed` | Completed task history and soft-deleted Trash with Restore / Permanent Delete |
| **Projects** | `/projects` | Projects directory, templates, archived projects, and project details (`/projects/:projectId`) |
| **Labels** | `/labels` | Global label directory and label-filtered task lists (`/labels/:labelId`) |
| **Favorites** | `/favorites` | Starred tasks, favorite projects, and favorite filters |
| **Filters** | `/filters` | Saved custom filters and nested `AND`/`OR` filter builder (`/filters/:filterId`) |
| **Search** | `/search` | Full-text FTS5 search with operators, history, and suggestions |

## Productivity & Data Routes

- **Productivity Overview** (`/productivity`), **Goals** (`/productivity/goals`), **Activity & History** (`/productivity/activity`), and **Project Analytics** (`/productivity/projects`)
- **Backup & Restore** (`/data-management`), **Import** (`/data-management/import`), and **Export** (`/data-management/export`)
- **Settings** (`/settings`)

Secondary routes are code-split with `React.lazy` for fast desktop startup.

## List, Board & Table Layouts

Inside supported task views and project pages, switch layouts anytime:

- **List View:** Clean hierarchical view with inline completion, drag-and-drop reordering, and expandable subtasks.
- **Board View (Kanban):** Column-based workflow grouped by project sections using **dnd-kit** drag-and-drop.
- **Table View:** Structured grid with resizable columns (`column_widths_json`) and configurable visible columns (`task`, `priority`, `status`, `dueDate`, `project`, `section`, `labels`, `createdAt`).

## Integrated Calendar (Upcoming)

Inside **Upcoming** (`/upcoming`), switch between:

- **Daily** calendar schedule
- **Weekly** calendar overview
- **Monthly** calendar grid

Drag tasks directly onto calendar dates to reschedule them locally using strict local `YYYY-MM-DD` date handling.

## Related Pages

- [Projects](/features/projects)
- [Scheduling Guide](/guides/scheduling)
- [Keyboard Shortcuts](/features/keyboard-shortcuts)

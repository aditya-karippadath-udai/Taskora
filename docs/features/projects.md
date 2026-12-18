# Projects

Projects group related tasks, sections, and workflows into focused workspaces. Every project supports custom colors, Lucide icons, favorites, archiving, progress statistics, and switchable **List**, **Board (Kanban)**, and **Table** layouts.

## Built-In Workflow Templates

When creating a project, you can start from scratch or pick one of **6 built-in templates** seeded in SQLite (`project_templates`):

| Template | Default View | Sections |
| :--- | :--- | :--- |
| **Software Development** | Board | Planning, Backlog, In Progress, Testing, Completed |
| **Study Plan** | List | To Learn, Learning, Practice, Revision, Completed |
| **Personal Goals** | List | Not Started, In Progress, Completed |
| **Work Management** | Board | Backlog, In Review, Active, Done |
| **Research Project** | List | Literature Review, Methodology, Experiments, Drafting, Completed |
| **Custom Empty Project** | List | _(none)_ |

You can also **save any existing project as a custom template** (`save_project_as_template`) and delete user-created templates (`delete_project_template`).

## Organizing & Managing Projects

- **Editing:** Rename projects, update descriptions, change colors/icons, toggle **Favorite**, or change default view (`list`, `board`, `table`).
- **Sidebar Reordering:** Drag projects in the live sidebar to save custom ordering (`reorder_projects`).
- **Recent Access Tracking:** Taskora tracks `last_accessed_at` so recently visited projects surface quickly.
- **Duplication:** Clone a project's structure cleanly (`duplicate_project`).
- **Archiving & Restoring:** Archive completed projects to keep your sidebar focused without losing history.

## Safe Project Deletion Modes

When deleting a project, Taskora supports two explicit modes (`DeleteProjectMode`):

- **`move_to_inbox`:** Soft-deletes the project while preserving its tasks by moving them safely to **Inbox**.
- **`soft_delete_tasks`:** Soft-deletes both the project and its tasks together into Trash.

Undo (`Ctrl+Z`) can also restore a deleted project and its task relationships.

## Project Progress & Statistics

Each project calculates live statistics (`get_project_statistics`) and has a dedicated **Project Analytics** view (`/productivity/projects`) showing section progress, completion breakdown, and overdue counts.

## Related Pages

- [Sections](/features/sections)
- [Views & Calendar](/features/views)
- [Project Management Guide](/guides/project-management)

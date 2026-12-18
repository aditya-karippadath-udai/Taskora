# Project Management Guide

Projects, sections, templates, and labels work together in Taskora to keep multi-step work organized across personal, study, and engineering workflows.

## 1. Choose the Right Container

- Use a **Project** for an ongoing area of responsibility or a goal with multiple tasks (for example, `Website Redesign`, `Home Maintenance`, or `Rust Study Plan`).
- Use **Sections** inside a project to represent workflow stages (`Backlog`, `In Progress`, `Review`, `Done`) or sub-topics (`Frontend`, `Backend`, `Testing`).
- Use **Labels** for cross-cutting attributes that span multiple projects (for example, `@waiting`, `@quick-win`, `@deep-work`, or `@meeting`).

## 2. Start from a Built-In Template

Instead of recreating the same board columns every time, create a new project from one of Taskora's **6 built-in templates**:

- **Software Development** (`board`): *Planning → Backlog → In Progress → Testing → Completed*
- **Study Plan** (`list`): *To Learn → Learning → Practice → Revision → Completed*
- **Personal Goals** (`list`): *Not Started → In Progress → Completed*
- **Work Management** (`board`): *Backlog → In Review → Active → Done*
- **Research Project** (`list`): *Literature Review → Methodology → Experiments → Drafting → Completed*
- **Custom Empty Project** (`list`): Clean canvas with no sections

You can also save any existing project as a custom reusable template from the project menu.

## 3. Pick the Best View Mode

Each project supports three view modes saved per project:

| View Mode | Best For |
| :--- | :--- |
| **List View** | Focused sequential work, checklists, and reading subtasks inline |
| **Board View (Kanban)** | Moving tasks across workflow stages by dragging cards between sections |
| **Table View** | Comparing priorities, statuses, due dates, labels, and projects across many rows with resizable columns |

Use the **Page Customization** popover to tune sorting, grouping, density (`comfortable` / `compact`), completed-task visibility, and visible table columns.

## 4. Organize Your Sidebar

- Star high-frequency projects as **Favorites** so they appear near the top of the sidebar.
- Drag and drop projects to reorder them into the sequence that matches your workflow.
- Drag the sidebar border to resize it to your preferred width.
- Collapse secondary sections when you want a cleaner workspace.

## 5. Clone, Archive, or Delete Projects Cleanly

When a project finishes or repeats for a new cycle:

- **Duplicate** it to reuse the structure without losing the original record.
- **Archive** it to clear the sidebar while keeping its history intact and searchable in analytics (when archived projects are included).
- **Delete** it with your choice of safe handling:
  - `move_to_inbox` — Keep the tasks by transferring them to **Inbox**.
  - `soft_delete_tasks` — Move the project's tasks to **Trash** so they can still be restored if needed.

## 6. Combine Labels and Custom Filters

To monitor work across several projects at once, open **Filters** (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>) and build a saved filter. For example:

- Active `P1` and `P2` tasks across all projects that are overdue or due within the next 3 days.
- Tasks tagged `@waiting` that have no recent updates.

Pin your most useful filters as favorites for instant sidebar access.

## Related Pages

- [Projects](/features/projects)
- [Sections](/features/sections)
- [Labels](/features/labels)
- [Search & Custom Filters](/features/search-and-filters)

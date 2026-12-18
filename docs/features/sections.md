# Sections

Sections divide a project into clear stages, categories, or milestones (for example, *Planning*, *In Progress*, *Testing*, and *Completed*).

## Capabilities

- **Project-Scoped Organization:** Every section belongs to a single parent project (`sections.project_id` with `ON DELETE CASCADE`).
- **Collapsible Groups:** Toggle collapse/expand per section; state is persisted in SQLite (`is_collapsed`).
- **Drag-and-Drop Reordering:** Reorder sections within a project (`reorder_sections`) and move tasks between sections (`move_task_to_section`) in both **List** and **Board (Kanban)** views.
- **Kanban Columns:** In **Board View**, each section renders automatically as a Kanban column.
- **Search Integration:** Sections are searchable directly via Global Search (`search_sections`) and the `section:` search operator.

## Rules & Integrity

- A task can only be assigned to a section if the task also belongs to that section's parent project. Rust validates this on every task create, update, and recurrence rule edit (`validate_project_and_section_scope`).
- Moving a task to a different project without specifying a matching section automatically clears the previous `section_id`.

## Related Pages

- [Projects](/features/projects)
- [Views & Calendar](/features/views)
- [Search & Custom Filters](/features/search-and-filters)

# Taskora — Local-First Desktop Task Management

Taskora is a standalone, local-first desktop productivity and task management workspace built for **Ubuntu Linux**, **Windows 10**, and **Windows 11**.

---

## Implemented Phases

### Phase 1: Project Foundation & Design System
- Three-section desktop workspace (`Sidebar`, `TopBar` + main viewport, collapsible/expandable `DetailsPanel`)
- Dark and light themes with OS system theme synchronization and persisted preferences
- Reusable shadcn/Radix UI library (`Button`, `Dialog`, `ConfirmDialog`, `DropdownMenu`, `ContextMenu`, `Select`, `Switch`, `Tabs`, `Tooltip`, `Toaster`)
- Keyboard shortcuts (`Ctrl+K`, `Ctrl+N`, `Ctrl+1`, `Ctrl+2`, `Ctrl+3`, `Ctrl+,`, `Escape`)
- Tauri v2 desktop configuration with OS-agnostic `app_data_dir()` resolution and window state persistence

### Phase 2: Core Task Management & SQLite Persistence
- **SQLite Schema & Migrations (`src-tauri/src/database/migrations.rs`)**:
  - `tasks` table with UUID primary keys, priority (`1–4`), scheduling (`due_date`, `due_time`, `deadline`), duration tracking, `parent_task_id`, `position`, favorite/archive flags, UTC timestamps, soft-delete (`deleted_at`), and indexed columns.
  - `task_activity` table recording creation, edits, priority/due-date changes, completion, reopening, soft deletion, and restoration events.
- **Rust Backend Commands (`src-tauri/src/commands/task_commands.rs`)**:
  - Full transactional CRUD, soft-delete/restore tree propagation, permanent deletion, completion/reopening, hierarchical subtasks (3+ nesting levels) with circular relationship prevention, task duplication, manual drag-and-drop position persistence, and debounced search.
- **Frontend Views & Organization**:
  - **Inbox**, **Today** (Overdue, Due Today, Completed Today), **Anytime** (unscheduled), **Upcoming**, and **Completed & Trash** (grouped by date, with Restore & Delete Forever).
  - **Quick Add (`Ctrl+N`)** with rapid multi-task entry, **Detailed Task Editor**, **Right Details Panel** with inline editing, nested subtasks, and activity history, plus **dnd-kit** drag-and-drop reordering, sorting, grouping, and priority filters.

### Phase 3: Projects, Sections & Advanced Organization
- **SQLite Migration v3 (`src-tauri/src/database/migrations.rs`)**:
  - Added `projects`, `sections`, `labels`, `task_labels`, and `project_templates` tables with foreign keys, cascade cleanup, unique indexes, and 6 built-in workflow templates.
- **Rust Backend Commands (`src-tauri/src/commands/`)**:
  - `project_commands.rs`, `section_commands.rs`, `label_commands.rs`, and `template_commands.rs` supporting full Project CRUD, archiving/restore, project duplication (cloning sections, tasks, subtasks, and labels), Option A (`move_to_inbox`) & Option B (`soft_delete_tasks`) project deletion, section reordering, project statistics, and global label management.
- **Project Views & Organization**:
  - **List View** with collapsible sections and cross-section drag-and-drop, **Board View** (Kanban columns), and **Table View** with sortable headers and column toggles.
  - **Project Details** (`/projects/:projectId`), **Projects Directory** (`/projects`), **Labels Workspace** (`/labels`), **Favorites** (`/favorites`), **Filters** (`/filters`), **Live Sidebar** with project reordering & context menus, and extended **Global Search (`Ctrl+K`)**.

---

## Development & Test Commands

### Frontend & Unit/Integration Tests
```bash
npm install
npm run dev          # Start Vite dev server on http://localhost:3000
npm test             # Run Vitest unit & integration test suite
npm run lint         # TypeScript strict check (tsc --noEmit)
npm run format:check # Prettier formatting check
npm run build        # Production Vite build
```

### Tauri v2 Desktop & Rust Tests (Ubuntu Linux & Windows 10/11)

Ensure the [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/) are installed on your host machine:

```bash
# Run Rust SQLite unit & integration tests
cd src-tauri && cargo test

# Run Tauri desktop app in development mode
npx @tauri-apps/cli dev

# Build production desktop bundles (.deb / .AppImage / .msi / .exe)
npx @tauri-apps/cli build
```

SQLite stores `taskora.db` inside the OS-specific application data directory (XDG data dir on Linux, `%APPDATA%` on Windows) without hardcoded paths.

# Changelog

Summary of implemented milestones at version **`0.1.0`**. See the [GitHub repository history](https://github.com/aditya-karippadath-udai/Taskora/commits/main) for commit-level details.

## `0.1.0` — Initial Complete Desktop Build

### Documentation & CI/CD
- Added **VitePress documentation portal** under `docs/` covering Getting Started, all 14 Features, 6 User Guides, 8 Development references, Troubleshooting, FAQ, Roadmap, Changelog, and Privacy.
- Added GitHub Pages deployment workflow (`.github/workflows/deploy-docs.yml`).
- Added 5 static & animated GitHub-safe SVG architecture and workflow diagrams (`docs/assets/` and `docs/public/assets/`).
- Configured parallel GitHub Actions builds (`.github/workflows/build-release.yml`) for **Ubuntu 22.04 (`.deb`)** and **Windows (`windows-latest`, NSIS `.exe`)** with SHA-256 checksums and tag-triggered releases.
- Fixed Windows Rolldown native binding handling and Rust recurrence horizon regression tests.

### Phases 1 – 11 Implemented Features

- **Phase 1 — Foundation & Design System**: Tauri v2 desktop shell, three-pane workspace, dark/light themes, Radix UI primitives, core keyboard shortcuts, OS-agnostic `app_data_dir()` database resolution.
- **Phase 2 — Core Tasks (`schema v2`)**: `tasks` and `task_activity` tables, transactional CRUD, soft-delete/restore trees, 3+ subtask nesting levels with cycle prevention, Inbox/Today/Anytime/Upcoming/Completed & Trash views, Quick Add (`Ctrl+N`), drag-and-drop.
- **Phase 3 — Projects, Sections & Labels (`schema v3`)**: `projects`, `sections`, `labels`, `task_labels`, and 6 built-in `project_templates`; List, Kanban Board, and Table views; cloning, archiving, and safe project deletion modes.
- **Phase 4 — Navigation & Advanced Views (`schema v4`)**: Composite query indexes, `recent_searches`, `view_preferences`, `saved_filters`, bulk actions, and Daily/Weekly/Monthly Calendar with drag-and-drop rescheduling.
- **Phase 5 — Natural Language Input**: Deterministic offline parser for dates, times, deadlines, priorities, durations, projects, sections, labels, subtasks, and ambiguity confirmation.
- **Phase 6 — Recurring Tasks (`schema v5`)**: `recurrence_rules` and `task_recurrence` tables, independent occurrence rows, 30-day rolling horizon, `clamp`/`skip` policies, and `this_occurrence` / `this_and_future` / `entire_series` edit scopes.
- **Phase 7 — Reminders & Desktop Integration (`schema v6`)**: `reminders`, `notification_history`, `notification_settings`, 30-second background polling scheduler, quiet hours, snooze, system tray, single-instance lock, and autostart (`--minimized`).
- **Phase 8 — Search & Custom Filters (`schema v7`)**: `tasks_fts` FTS5 index with sync triggers, 12 query operators, boolean `AND`/`OR`/`NOT`, autocomplete, `custom_filters` nested group builder, and legacy filter migration.
- **Phase 9 — Productivity Analytics & Goals (`schema v8`)**: `productivity_goals`, `goal_progress_history`, `productivity_settings`, `streak_target_history`, `insight_dismissals`, trends, heatmaps, DST-safe streaks, and non-double-counting subtask policy.
- **Phase 10 — Backup, Import & Export (`schema v9`)**: Online WAL-safe SQLite backups, portable `.taskora-backup` ZIP archives with optional Argon2id + AES-256-GCM encryption, scheduled auto-backups, atomic restore with rollback, pre-migration safety snapshots, and JSON / CSV / Todoist CSV / `.ics` portability.
- **Phase 11 — Desktop Polish (`schema v10`)**: `desktop_window_preferences`, `window_geometry`, `keyboard_shortcuts`, `diagnostic_logs`, `PRAGMA wal_checkpoint(TRUNCATE)` on exit, multi-monitor geometry rescue, Command Palette (`Ctrl+K`), 50-step Undo/Redo, Notification Center, `React.lazy` routes, redacted diagnostics, and strict `http://`/`https://` URL validation.

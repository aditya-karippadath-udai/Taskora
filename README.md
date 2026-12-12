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

### Phase 4: Main Navigation & Advanced Task Views
- **SQLite Migration v4 (`src-tauri/src/database/migrations.rs`)**:
  - Added `last_accessed_at` on `projects`, 5 composite/view query indexes on `tasks`, plus `recent_searches`, `view_preferences`, and `saved_filters` tables.
- **Rust Backend Commands (`src-tauri/src/commands/workspace_commands.rs`, `task_commands.rs`)**:
  - Paginated view queries (`get_task_view_data`, `get_completed_tasks_by_date`), dashboard metrics & 7-day completion stats (`get_dashboard_summary`), bulk actions (`bulk_complete_tasks`, `bulk_update_tasks`, `bulk_delete_tasks`), recent search history, scoped view preferences, and saved filter CRUD.
- **Navigation, Views, Calendar & Shortcuts**:
  - **Sidebar**: `Inbox` (`Ctrl+1`), `Today` (`Ctrl+2`), `Upcoming` (`Ctrl+3`), `Anytime` (`Ctrl+4`), `Completed`, `Favorites` (projects + filters), `Projects` (draggable + context menu), `Labels` (colors + counts), `Filters` (saved custom views), `Settings`, collapsed tooltips, and customizable section visibility.
  - **Multi-View Task Workspaces**: Reusable **List**, **Board** (collapsible columns by status/priority/due date/project + cross-column drag), and **Table** (sortable + toggleable + draggable column width resizing) views with `PageCustomizationPopover` (density, descriptions, labels, due times), `BulkActionToolbar`, and windowed rendering for large task lists.
  - **Calendar & Pages**: Local-date **Daily / Weekly / Monthly Calendar** with drag-and-drop rescheduling inside **Upcoming**, enhanced **Dashboard**, **Today** (Overdue, All-Day, Scheduled, Completed), **Anytime**, **Completed & Trash**, **Favorites**, and **Saved Filters**.
  - **Search & Keyboard Navigation**: Persistent recent search history + Up/Down/Enter navigation in `GlobalSearchModal`, plus `Enter` (open focused task) and `Space` (complete/reopen focused task).

### Phase 5: Natural Language Task Creation
- **Modular Offline Parser in Rust (`src-tauri/src/services/natural_language/`) & Web Parity (`src/features/tasks/services/webNaturalLanguageParser.ts`)**:
  - Deterministic, rule-based local parsing with zero AI/LLM or internet dependencies (`date_parser`, `time_parser`, `priority_parser`, `duration_parser`, `project_parser`, `label_parser`, `title_extractor`, `confidence`, reference snapshot caching with automatic invalidation on project/section/label changes).
- **Supported Natural-Language Expressions**:
  - **Dates**: `today`, `tomorrow`, `day after tomorrow`, `in N days/weeks/months`, weekdays (`Monday`–`Sunday`, `this <weekday>`, `next <weekday>`, `coming <weekday>`), calendar dates (`December 20`, `20 Dec`, `2026-12-20`, locale-aware `DD/MM/YYYY` or `MM/DD/YYYY`), deadlines (`by December 20`, `before 2026-12-20`), and date ranges (`between Dec 10 and Dec 15`, stored as start due date + description note).
  - **Week Rule**: `next <weekday>` resolves to the next Monday–Sunday week; `this <weekday>` resolves within the current Monday–Sunday week (moving forward if already passed); bare `<weekday>` resolves to the next upcoming occurrence.
  - **Times**: 12-hour (`5 PM`, `5:30 PM`), 24-hour (`09:00`, `14:30`), `noon`, `midnight`, relative offsets (`in 2 hours`), and vague phrase warnings (`in the morning`, `tonight` flagged without inventing clock times).
  - **Priority & Duration**: `urgent` / `critical` / `P1`, `high priority` / `P2` / explicit `mark it as important`, `normal` / `medium priority` / `P3`, `low priority` / `P4` (while preserving ordinary title words like `"Fix important authentication bug"`), plus durations (`for 30 minutes`, `for 2 hours`, `for 1h 30m`).
  - **Projects, Sections, Labels, Subtasks & Favorites**: Case-insensitive and multi-word matching (`under Work project`, `in Code Review section`, `tag as Study`, `#dev`, `add the urgent label`, `description: ...`, `subtasks: ...`, `mark as favorite`), with multi-match disambiguation candidates and warnings instead of auto-creating missing projects or labels.
- **Tauri Backend Commands (`src-tauri/src/commands/natural_language.rs`)**:
  - `parse_natural_language_task`, `preview_natural_language_task`, `resolve_natural_language_references`, `preview_natural_language_update`, and `apply_natural_language_update` (reusing existing `task_service` validation and SQLite transactions).
- **UI Integration**:
  - Upgraded **Quick Add (`Ctrl+N`)** with **Natural Language** and **Traditional** modes, live editable preview (`NaturalLanguagePreviewCard`), candidate selectors, warnings, `Enter` to parse, `Ctrl+Enter` to create, and context preservation across **Inbox**, **Today**, **Upcoming**, **Anytime**, **Projects**, **Calendar**, **Full Task Form**, and **Task Details Smart Update** diff confirmation.

### Phase 6: Recurring Tasks & Advanced Scheduling
- **SQLite Migration v5 (`src-tauri/src/database/migrations.rs`)**:
  - Added `recurrence_rules` and `task_recurrence` tables (with `recurrence_rule_id`, `occurrence_date`, `is_recurring`, and `is_individually_modified` metadata) so every recurring instance is an independent task row linked to its series rule, preserving completed history and offline consistency.
- **Rust Recurrence Engine (`src-tauri/src/services/recurrence/`) & Web Parity (`src/features/recurrence/`)**:
  - **Core Modules**: `rule_validator`, `date_calculator`, `rule_parser`, `occurrence_generator`, `scheduler`, and `recurrence_manager` (mirrored on web by `recurrenceDateCalculator`, `recurrenceRuleParser`, and `webRecurrenceStorage`).
  - **Supported Patterns**: Daily (`every day`, `every N days`), Weekly (`every Monday, Wednesday, and Friday`, `every weekday`, `every weekend`, `every 2 weeks`), Monthly (`day_of_month`, last day `-1`, or Nth weekday `first Monday` / `last Friday`), Yearly (`December 15`, `February 29`), and explicit **End Conditions** (`never`, `on_date`, `after_count`).
  - **Short-Month & Leap-Year Policy (`MonthlyPolicy`)**: Explicit `clamp` (default: clamp `31st`/`Feb 29` to the last day of shorter/non-leap months) or `skip` (skip months/years without that calendar day) with real-time preview notes.
  - **Idempotent Rolling Window Generation**: Generates upcoming occurrences up to a 30-day rolling horizon on startup, window focus, completion, and skip without creating duplicates or regenerating skipped instances.
- **Tauri Backend Commands (`src-tauri/src/commands/recurrence.rs`)**:
  - `create_recurrence_rule`, `update_recurrence_rule`, `get_recurrence_rule`, `list_recurrence_rules`, `preview_recurrence_dates`, `generate_recurrence_occurrences`, `get_series_occurrences`, `complete_recurrence_occurrence`, `edit_recurrence_occurrence`, `delete_recurrence_occurrence`, `pause_recurrence_series`, `resume_recurrence_series`, `stop_recurrence_series`, `skip_recurrence_occurrence`, and `reschedule_recurrence_occurrence`.
- **Natural-Language Recurrence & UI**:
  - Extended local NL parsing (`"Study Java every day"`, `"Exercise every Monday, Wednesday, and Friday"`, `"Pay rent on the 1st day of every month"`, `"Practice coding every weekday"`, `"Back up important files every 3 months"`, `"Renew a subscription every year on December 15"`, plus `until ...` / `for N times`).
  - Integrated `RecurrenceConfigPanel`, `RecurringActionScopeDialog` (`this_occurrence`, `this_and_future`, `entire_series`), `RescheduleOccurrenceDialog`, `StopSeriesDialog`, subtle repeat badges across List/Board/Table views, and the **Recurrence Series** panel in **Task Details** (completed/remaining stats, overdue indicators, Edit Series, Reschedule, Skip, Pause/Resume, and Stop).

### Phase 7: Reminders & Desktop Integration
- **SQLite Migration v6 (`src-tauri/src/database/migrations.rs`)**:
  - Added `reminders`, `notification_history`, and singleton `notification_settings` tables (plus `default_reminders_json` on `recurrence_rules`) with indexed trigger lookups (`idx_reminders_due`, `idx_reminders_task`, `idx_notification_history_delivered`).
- **Rust Reminder Engine (`src-tauri/src/services/reminders/`) & Web Parity (`src/features/reminders/`)**:
  - **Core Modules**: `calculator`, `reminder_manager`, `dispatcher`, `actions`, and a centralized 30-second background `scheduler` running in Tokio (mirrored on web by `webReminderHelpers`, `webReminderStorage`, and `NotificationActionHost`).
  - **Reminder Types & Lifecycle**: Supports `before_due`, `at_due`, `after_due`, `overdue`, and `absolute` custom timestamps; anchors date-only tasks to `defaultReminderTime` (`09:00`); recalculates relative reminders on task/occurrence rescheduling while preserving absolute reminders; cancels pending reminders on completion/skip/stop; soft-deletes and purges with tasks; and snoozes single-row in place (`5m`, `15m`, `1h`).
  - **Quiet Hours, Missed Policies & Privacy**: Enforces overnight quiet-hour spans and active weekday filters with optional deferral to quiet-hours end, quick temporary pause/resume with automatic expiration, `deliver_immediately` / `skip_stale` / `digest` missed-reminder policies, configurable overdue repeat caps, and `showTaskDetailsInNotifications` privacy mode.
- **Tauri v2 Desktop Integration (`src-tauri/src/desktop/`)**:
  - **System Tray & Close-to-Tray**: Tray menu (`Show Taskora`, `Quick Add Task`, `Today's Tasks`, `Settings`, `Quit`) with configurable `minimize_to_tray` or `exit` close behavior.
  - **Single-Instance & Autostart**: Prevents duplicate running instances (`tauri-plugin-single-instance`), focuses the existing window on relaunch, and provides opt-in OS startup integration (`tauri-plugin-autostart` via XDG/systemd on Linux and Windows Registry on Windows).
  - **Platform Notes**: Native OS notifications use `libnotify`/XDG notification portals on Ubuntu Linux 24.04 (GNOME/Wayland/AppIndicator) and WinRT Toast notifications on Windows 10/11, backed consistently by Taskora's interactive in-app `NotificationActionHost` (`Open`, `Complete`, `Snooze 5m/15m/1h`, `Dismiss`).
- **Tauri Backend Commands (`src-tauri/src/commands/reminders.rs`)**:
  - `create_reminder`, `update_reminder`, `delete_reminder`, `list_task_reminders`, `list_upcoming_reminders`, `snooze_reminder`, `dismiss_reminder`, `list_notification_history`, `dispatch_due_reminders`, `handle_notification_action`, `pause_all_notifications`, `resume_all_notifications`, `get_notification_settings`, `update_notification_settings`, `request_notification_permission`, `test_notification`, `minimize_to_tray`, `restore_main_window`, `set_autostart`, `get_autostart_status`, and `get_desktop_capabilities`.
- **Natural-Language Reminders & Settings UI**:
  - Parses explicit reminders (`"Remind me at 9 AM tomorrow..."`, `"remind me 10 minutes before"`, `"remind me one day before"`, `"remind me again in 15 minutes"`) while warning on vague phrases (`"remind me earlier"`) and preserving plain titles (`"Remind me to buy groceries"`).
  - Full `ReminderConfigSection` inside Quick Add, Task Form, Task Details, and Recurrence Series Editor, plus live **General (Tray/Autostart/Capabilities)** and **Notifications (Controls/Quiet Hours/Upcoming/History)** tabs in Settings.

### Phase 8: Advanced Search & Custom Filters
- **SQLite Migration v7 (`src-tauri/src/database/migrations.rs`)**:
  - Added `custom_filters` (structured JSON `query_definition`, `query_version`, `icon`, `color`, `position`, `is_favorite`, `deleted_at`), singleton `search_settings`, `result_count` & `is_saved_as_filter` columns on `recent_searches`, 5 performance indexes on `tasks`, and `tasks_fts` FTS5 virtual table with automatic insert/update/delete synchronization triggers (plus automatic migration of legacy `saved_filters`).
- **Rust Search & Filter Engine (`src-tauri/src/services/search/`, `src-tauri/src/services/filters/`) & Web Parity (`src/features/search/`, `src/features/filters/`)**:
  - **Structured Query Language**: Supports plain keywords, partial/case-insensitive matching, multi-term AND, quoted phrases (`"code review"`), negative exclusions (`-archived`), boolean `AND`/`OR`/`NOT` with parentheses, and 12 operators: `priority:p1..p4`, `status:active|completed|overdue|archived`, `due:today|tomorrow|yesterday|overdue|overdue>Nd|thisweek|nextweek|thismonth|nextmonth|next7days|none|YYYY-MM-DD|<...|>...|..`, `project:`, `section:`, `label:`, `recurring:`, `has:reminder|no-reminder`, `favorite:`, `duration:>30m|<2h|>=90m`, `created:`, and `completed:`.
  - **Parameterized SQL & Scale Optimization**: Compiles validated ASTs and custom filter trees strictly to parameterized SQL (`?1`, `?2`, ...), leverages `tasks_fts` with `LIKE` fallback, uses batch label hydration (no N+1 queries), and caps/paginates results cleanly across 10,000+ tasks.
- **Tauri Backend Commands (`src-tauri/src/commands/search.rs`, `src-tauri/src/commands/filters.rs`)**:
  - `search_all`, `search_tasks`, `validate_search_query`, `get_search_suggestions`, `get_search_history`, `save_search_history`, `delete_search_history_entry`, `clear_search_history`, `mark_search_saved_as_filter`, `get_search_settings`, `update_search_settings`, `list_custom_filters`, `get_custom_filter`, `create_custom_filter`, `update_custom_filter`, `delete_custom_filter`, `restore_custom_filter`, `duplicate_custom_filter`, `reorder_custom_filters`, `validate_filter_definition`, `preview_custom_filter`, and `execute_custom_filter`.
- **UI, Views & Shortcuts**:
  - Upgraded **Global Search (`Ctrl+K`)** with operator autocomplete (`Tab`/`ArrowUp`/`ArrowDown`/`Enter`), categorized result tabs (`All`, `Tasks`, `Projects`, `Sections`, `Labels`, `Filters`, `Settings`), safe highlighted matches, persistent history, `Ctrl+Enter` full results page (`/search`), and `Ctrl+S` save-as-filter conversion.
  - **Custom Filter Builder (`Ctrl+Shift+F`)** with nested `AND`/`OR` condition groups across all 13 fields, live preview, custom icons/colors, soft-delete/restore (without deleting tasks), and duplicate/reorder/favorite controls in **Filters (`/filters`)**, **Sidebar**, and **Favorites**.
  - **Inline View Filtering (`InlineViewFilterBar`)** integrated across **Inbox**, **Today**, **Upcoming**, **Anytime**, **Completed**, **Projects**, **Labels**, and **Favorites**, plus a dedicated **Search & Filters** tab in **Settings**.

### Phase 9: Productivity Analytics & Goals
- **SQLite Migration v8 (`src-tauri/src/database/migrations.rs`)**:
  - Added `productivity_goals`, `goal_progress_history` (closed-period snapshot preservation), `productivity_settings` (week start, rollover hour, default chart/range, subtask & archive counting policies, daily streak target & working-days schedule), `streak_target_history`, and `insight_dismissals`, plus completion/project/activity performance indexes.
- **Rust Analytics, Goals, Streaks & Insights Engines (`src-tauri/src/services/analytics/`, `goals/`, `streaks/`, `insights/`) & Web Parity (`src/features/productivity/services/webAnalyticsStorage.ts`)**:
  - **Completion & Velocity Metrics**: Uses completion timestamps (`completed_at`, never `updated_at`) converted to local calendar dates, suppresses prior-period deltas when baseline history is insufficient, supports `7d` / `30d` / `90d` / `6m` / `12m` / `custom` ranges with auto/daily/weekly/monthly aggregation and 7-day rolling averages, GitHub-style daily completion heatmaps (`3m` / `12m` / year), Created vs Completed backlog balance, P1–P4 priority breakdown, on-time vs late scheduling insights, and open estimated workload (explicitly derived from task `estimatedDuration` only—no timers or actual time tracking).
  - **Accuracy & Non-Double-Counting Policies**: Excludes recurring templates while counting completed individual occurrences; enforces non-double-counting subtask policy (top-level tasks only when `countSubtasksInGoals` is off, leaf tasks only when on); reflects reopened and soft-deleted/restored tasks immediately.
  - **Goals & Preserved Snapshots**: Supports `daily`, `weekly`, `monthly`, `project`, and `completion_rate` goals plus 7 one-click templates (`Daily 5 Tasks`, `Daily 10 Tasks`, `Weekly 30 Tasks`, `Weekly 50 Tasks`, `Monthly 100 Tasks`, `Complete a Project`, `Maintain 80% Completion Rate`), live active periods (never marked missed early), and preserved historical snapshots when goals are edited later.
  - **DST-Safe Streaks & Deterministic Insights**: Evaluates daily streaks from the earliest Taskora activity date without breaking yesterday's streak while today is in progress, stores target changes in `streak_target_history` so past streaks are never rewritten, and generates threshold-gated deterministic insights with dismiss/restore controls.
- **Tauri Backend Commands (`src-tauri/src/commands/analytics.rs`, `goals.rs`, `streaks.rs`, `insights.rs`)**:
  - Exposes 30 commands for overview metrics, completion trends, heatmaps, task balance, priority distribution, scheduling insights, estimated workload, project analytics/comparison/details, paginated activity history, settings, goal CRUD/history/pause/resume/duplicate/reset, streak history, and deterministic insights.
- **UI Integration**:
  - Added **Productivity** navigation group (**Overview** `/productivity`, **Goals** `/productivity/goals`, **Activity** `/productivity/activity`, **Project Analytics** `/productivity/projects`), embeddable `ProjectAnalyticsSection` in **Project Details**, and the **Productivity** settings tab.

### Phase 10: Backup, Import & Export
- **SQLite Migration v9 (`src-tauri/src/database/migrations.rs`, `connection.rs`)**:
  - Added `backup_settings`, `backup_history`, `import_history`, and `app_preferences` tables plus automatic pre-migration SQLite snapshots inside `run_migrations` and WAL-safe `backup_online_to_file`, `verify_sqlite_file_integrity`, and `replace_database_safely` (explicit connection release & WAL/SHM cleanup for Windows and Linux portability).
- **Portable `.taskora-backup` Format (`src-tauri/src/services/backup/`, `restore/`)**:
  - Standard ZIP archive containing `manifest.json` (app/schema version, platform, backup type, encryption algorithm, file sizes, SHA-256 map), `checksums.json`, `database.sqlite` (or `database.sqlite.enc`), and for full/safety backups `metadata/app-settings.json` (or `.enc`) plus `attachments/index.json`.
  - **Encryption & Security**: Optional password encryption uses **Argon2id + AES-256-GCM** on desktop (with WebCrypto PBKDF2-SHA256 + AES-256-GCM in browser parity). Passwords are never stored anywhere in Taskora; a forgotten password cannot be recovered. Archive reading strictly rejects `..`, absolute paths, drive prefixes, and symlinks.
  - **Automatic & Scheduled Backups**: Background Tokio scheduler runs while Taskora is open or minimized to the system tray and catches up missed backups on next launch, followed by retention cleanup (`keep_5`, `keep_10`, `keep_20`, `keep_30`, `keep_all`) that never deletes the last remaining valid backup.
  - **Safe Atomic Restore**: Inspects integrity/checksums/schema compatibility, rejects future schemas cleanly, requires explicit confirmation, automatically creates a pre-restore safety snapshot, swaps databases under lock with automatic rollback on failure, and migrates older schemas forward.
- **Export & Import Engines (`src-tauri/src/services/export/`, `import/`)**:
  - **Export Formats**: **Taskora JSON** (filtered tasks, project bundles, or full logical workspace), **CSV** (RFC 4180 escaping with human-readable project, section, and label names plus customizable field selection), and **iCalendar (`.ics`)** (RFC 5545 `VEVENT` with `UID`, all-day vs timed durations, priority mapping, and warnings for unscheduled tasks).
  - **Import Formats & Conflict Handling**: Auto-detects **Taskora JSON**, **Generic CSV** (interactive column mapping), **Todoist CSV** (inverted priority `4→P1`, `INDENT` parent-child linking, sections, `@labels`, recurring warnings), and **iCalendar (`.ics`)** (folded lines, escaped text, RRULE warnings). Supports preview validation, missing project/section/label creation, duplicate strategies (`skip`, `import_as_new`, `update_existing`, `merge`, `ask_each`), and transactional rollback.
- **Tauri Backend Commands & UI**:
  - Registered 28 commands in `commands/{backup, restore, export, import}.rs`, dedicated workspaces (`/data-management`, `/data-management/import`, `/data-management/export`), and **Settings → Data & Storage** tabs (**Backup & Restore**, **Import**, **Export**, **Diagnostics**).

### Phase 11: Advanced Desktop Features & Polish
- **SQLite Migration v10 (`src-tauri/src/database/migrations.rs`, `services/desktop/window_manager.rs`)**:
  - Added `desktop_window_preferences`, `window_geometry`, `keyboard_shortcuts`, and `diagnostic_logs` tables plus clean WAL checkpointing (`PRAGMA wal_checkpoint(TRUNCATE)`) on application exit.
- **Desktop Window Management, Tray & Lifecycle**:
  - Persists and restores window geometry across launches with multi-monitor bounds validation (`validate_geometry_against_monitors`), rescuing windows whose previous monitor is disconnected or off-screen.
  - Supports `rememberWindowPosition`, `startMaximized`, `startMinimized`, `minimizeToTray`, `closeToTray`, `confirmBeforeExit`, `--minimized` startup launch, single-instance route focus, and tray quick navigation (`Open Taskora`, `Quick Add Task`, `Inbox`, `Today's Tasks`, `Upcoming Tasks`, `Pause/Resume Notifications`, `Settings`, `Exit`).
- **Command Palette (`Ctrl+K`), Global Search (`Ctrl+F`) & Customizable Shortcuts**:
  - Added unified `CommandPaletteModal` (`Ctrl+K`) alongside dedicated `GlobalSearchModal` (`Ctrl+F`) with centralized `useKeyboardShortcuts` dispatch and `useShortcutStore` customizable bindings (blocking OS-reserved combinations and duplicate conflicts).
- **Operation-Based Undo & Redo (`src/features/undo/`)**:
  - Bounded 50-entry inverse-operation Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`) for task create/update/complete/reopen/delete/restore/move/reorder, label toggling, and project create/update/delete, with `updatedAt` conflict detection and interactive toast `Undo` actions.
- **Contextual Quick Add, History, Notification Center & Appearance Polish**:
  - Route-aware Quick Add defaults (`Inbox`, `Today`, `Project`, `Label`) with explicit confirmation when natural-language parsing reports warnings, unresolved expressions, or ambiguous candidates.
  - Top bar history Back/Forward navigation (`useNavigationStore`), live Notification Center dropdown, drag-resizable sidebar (`220px–340px`), zero-flash startup theme/appearance script in `index.html`, configurable density/row spacing/font size/reduced motion, `React.lazy` route splitting, redacted diagnostic reports/logs, and strict `http://`/`https://` external URL validation.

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

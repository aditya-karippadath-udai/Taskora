# Database (SQLite)

Taskora stores all application state locally in a single SQLite database managed by **`rusqlite` v0.32** (compiled with `bundled` SQLite and the `backup` API).

## File Location

The database path is resolved dynamically via Tauri's `app_data_dir()` for identifier `com.taskora.desktop`:

- **Ubuntu Linux**: `~/.local/share/com.taskora.desktop/taskora.db` (or `$XDG_DATA_HOME/com.taskora.desktop/taskora.db`)
- **Windows 10 / 11**: `%APPDATA%\com.taskora.desktop\taskora.db`

Pre-migration safety snapshots are written to `<app_data_dir>/backups/safety-pre-migration-v<version>-<timestamp>.sqlite`.

## Runtime Pragmas

Every connection opened or recovered by `DatabaseState::configure_and_migrate` applies:

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
```

On application shutdown, `DatabaseState::flush_for_exit()` runs:

```sql
PRAGMA wal_checkpoint(TRUNCATE);
```

This folds pending write-ahead log frames cleanly back into `taskora.db`.

## Schema Migrations (`v1` – `v10`)

Migrations live in `src-tauri/src/database/migrations.rs` (`CURRENT_SCHEMA_VERSION = 10`). When upgrading an existing file-backed database (`current_version > 0 && current_version < CURRENT_SCHEMA_VERSION`), Taskora automatically takes a consistent SQLite online backup snapshot before running transactions.

| Version | Migration Name | Tables / Objects Introduced |
| :---: | :--- | :--- |
| Meta | Bootstrap | `_foundation_meta`, `_schema_migrations` |
| `v1` | `phase_1_foundation` | Sets initial schema version metadata |
| `v2` | `phase_2_core_tasks` | `tasks`, `task_activity` + core indexes |
| `v3` | `phase_3_projects_sections_labels` | `projects`, `sections`, `labels`, `task_labels`, `project_templates` (seeded with 6 built-in templates) |
| `v4` | `phase_4_navigation_views_preferences` | Adds `projects.last_accessed_at`, composite task indexes, `recent_searches`, `view_preferences`, `saved_filters` |
| `v5` | `phase_6_recurring_tasks` | `recurrence_rules`, `task_recurrence` (unique `(recurrence_rule_id, occurrence_date)` & `occurrence_index`), adds recurrence columns on `tasks` |
| `v6` | `phase_7_reminders_desktop` | `reminders` (partial unique active index), `notification_history`, `notification_settings`, adds `recurrence_rules.default_reminders_json` |
| `v7` | `phase_8_search_and_custom_filters` | `custom_filters`, `search_settings`, `tasks_fts` (FTS5 virtual table + insert/update/delete sync triggers), migrates legacy `saved_filters` into `custom_filters` |
| `v8` | `phase_9_productivity_analytics_and_goals` | `productivity_goals`, `goal_progress_history`, `productivity_settings`, `streak_target_history`, `insight_dismissals` |
| `v9` | `phase_10_backup_import_export` | `backup_settings`, `backup_history`, `import_history`, `app_preferences` |
| `v10` | `phase_11_desktop_polish` | `desktop_window_preferences`, `window_geometry`, `keyboard_shortcuts`, `diagnostic_logs` + `idx_tasks_deleted_status_due` |

## Full-Text Search (FTS5) Sync

Taskora keeps `tasks_fts(task_id UNINDEXED, title, description)` synchronized automatically via three triggers:

- **`tasks_fts_ai`** (`AFTER INSERT` when `NEW.deleted_at IS NULL`) — indexes new active tasks.
- **`tasks_fts_ad`** (`AFTER DELETE`) — removes deleted rows from the FTS index.
- **`tasks_fts_au`** (`AFTER UPDATE`) — deletes the old entry and re-inserts only if `NEW.deleted_at IS NULL` (automatically hiding soft-deleted tasks from FTS searches).

## Safe Backup & Atomic Restore

- **Online Backup (`backup_online_to_file`)** — Streams database pages via `rusqlite::backup::Backup` in 256-page steps with progress reporting, then runs `PRAGMA integrity_check;` on the snapshot.
- **Atomic Restore (`replace_database_safely`)** — Checkpoints WAL, drops the live `Connection` handle to release OS file locks, deletes stale `-wal` and `-shm` files, swaps the file, reopens, migrates compatible schemas, verifies `PRAGMA integrity_check;`, and rolls back from the safety copy if any step fails.

## Related Pages

- [Backend (Rust)](/development/backend)
- [Backup & Restore](/features/backup-and-restore)
- [Database Issues](/troubleshooting/database)

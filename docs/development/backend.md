# Backend Architecture (Rust)

The desktop backend lives in `src-tauri/` and compiles as `taskora_lib` (staticlib, cdylib, rlib) plus the desktop executable. It is written in **Rust (2021 edition)** on **Tauri v2**.

## Key Crates (`src-tauri/Cargo.toml`)

| Crate | Version | Purpose |
| :--- | :--- | :--- |
| `tauri` | `2` (`tray-icon`, `image-png`) | Desktop windowing, IPC, system tray |
| `tauri-plugin-window-state` | `2` | Native window state support |
| `tauri-plugin-notification` | `2` | Native Linux (`libnotify`) & Windows (WinRT) alerts |
| `tauri-plugin-autostart` | `2` | Launch-at-login (`--minimized`) |
| `tauri-plugin-single-instance` | `2` | Prevents duplicate instances & forwards deep routes |
| `tauri-plugin-dialog` | `2` | OS file/folder open & save pickers |
| `rusqlite` | `0.32` (`bundled`, `backup`) | Embedded SQLite engine & online backup API |
| `serde` / `serde_json` | `1` | Typed IPC & JSON serialization |
| `thiserror` | `2` | Structured error enums |
| `uuid` | `1` (`v4`) | Entity primary keys |
| `chrono` | `0.4` (`clock`, `serde`) | UTC & local calendar date/time calculations |
| `zip` | `2.2` (`deflate`) | Portable `.taskora-backup` archive packaging |
| `sha2` / `hex` | `0.10` / `0.4` | Integrity checksums |
| `csv` | `1.3` | RFC 4180 CSV & Todoist CSV parsing/export |
| `aes-gcm` / `argon2` / `rand` / `base64` | `0.10` / `0.5` / `0.8` / `0.22` | Optional authenticated backup encryption |

## Module Layout (`src-tauri/src/`)

- **`commands/`** — Thin Tauri IPC adapters (25 command modules + `mod.rs`) that extract managed state and delegate to services.
- **`database/`** — `DatabaseState` (`Mutex<Option<Connection>>`), WAL configuration, online backup API, safe file replacement with rollback, and migrations `v1`–`v10`.
- **`models/`** — Shared Rust DTOs, request/response structs, and enums serialized via `serde`.
- **`services/`** — Core domain logic organized into 15 subdirectories and 6 top-level service modules:
  - `task_service.rs`, `project_service.rs`, `label_service.rs`, `workspace_service.rs`, `system_service.rs`
  - `natural_language/` — Deterministic offline parser for dates, times, priorities, durations, references, subtasks, recurrence, and reminders
  - `recurrence/` — Rule persistence, date math, and 30-day rolling horizon `occurrence_generator`
  - `reminders/` — Reminder CRUD, quiet hours, snooze/dismiss, notification dispatcher, and polling scheduler
  - `search/` — Parameterized query parser, validator, FTS5 execution, and suggestions
  - `filters/` — Saved nested `AND`/`OR` filter builder & executor
  - `analytics/`, `goals/`, `streaks/`, `insights/` — Local metrics, goal snapshots, DST-safe streaks, and rule-based insights
  - `backup/`, `restore/`, `export/`, `import/` — Online SQLite backups, Argon2id + AES-256-GCM encryption, atomic restore, and JSON/CSV/Todoist/ICS portability
  - `desktop/` — System tray setup, single-instance routing, multi-monitor window geometry rescue, close-to-tray, and graceful exit
  - `diagnostics/` — Redacted local diagnostic logs, health checks, and strict external URL opening
- **`utils/`** — OS-agnostic `app_data_dir()` path resolution (`resolve_app_data_dir`, `resolve_database_path`).

## Background Schedulers

Both schedulers run on dedicated `std::thread::spawn` threads controlled by an `Arc<AtomicBool>` stop flag so they shut down cleanly on exit:

- **Reminder Scheduler (`services/reminders/scheduler.rs`)** — Runs an immediate startup pass for missed-reminder recovery, then wakes every `1s` to check the stop flag and dispatches due reminders every **30 seconds**.
- **Backup Scheduler (`services/backup/backup_scheduler.rs`)** — Performs a missed-backup check **3 seconds** after startup, then evaluates scheduled backups every **60 seconds** and cleans up old archives according to the retention policy.

Using polling threads instead of per-reminder OS timers prevents duplicate timers and handles laptop suspend/resume and clock jumps cleanly.

## Error Handling & Safety

- `DatabaseState::with_connection` guards exclusive SQLite access behind a `Mutex<Option<Connection>>`, returning structured `DatabaseError` variants (`Sqlite`, `LockPoisoned`, `Unavailable`, `IntegrityFailed`, `Io`).
- During restore, `replace_database_safely` explicitly drops the active SQLite connection handle before swapping files (essential for Windows file locking), removes stale `-wal`/`-shm` sidecars, verifies `PRAGMA integrity_check;`, and rolls back to a safety snapshot on failure.

## Related Pages

- [Database (SQLite)](/development/database)
- [Tauri Commands](/development/commands)
- [Architecture](/development/architecture)
- [Testing & CI/CD](/development/testing)

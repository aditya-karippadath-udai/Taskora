# Architecture

Taskora is an **offline-first, local-first desktop application** powered by **Tauri v2**. All persistent state lives in a local SQLite database managed exclusively by the Rust backend; the React frontend communicates with it through typed Tauri IPC commands.

## Layered System Architecture

![Taskora Layered System Architecture](/assets/taskora-architecture.svg)

Taskora is organized into three primary layers:

1. **Frontend UI Layer (`src/`)** — React 19, TypeScript, Tailwind CSS v4, Radix UI primitives, Zustand stores, React Router DOM v7, `@dnd-kit`, and Recharts.
2. **Tauri v2 Bridge (`src-tauri/src/commands/` & `capabilities/`)** — Strongly typed IPC command handlers, permission capabilities, single-instance lock, window state, system tray, native dialog, notification, and autostart plugins.
3. **Rust Backend & Storage Layer (`src-tauri/src/{services,database,models}/`)** — Domain business logic, deterministic offline natural-language parser, recurrence horizon generator, query compiler, encrypted backup engine, background polling threads, and SQLite (`rusqlite` with `bundled` + `backup`) in WAL mode.

## Live Task Lifecycle & Data Flow

![Taskora Live Task Lifecycle and Data Flow](/assets/taskora-live-workflow.svg)

For a typical task creation via Quick Add (<kbd>Ctrl</kbd>+<kbd>N</kbd>):

1. The user enters natural-language text (e.g., `Write docs tomorrow 10am p1 #Taskora`).
2. The frontend invokes `parse_natural_language_task` / `preview_natural_language_task` over Tauri IPC.
3. The Rust NL parser resolves dates, times, priorities, durations, projects, sections, labels, recurrence, and reminders deterministically offline (flagging ambiguous matches for user confirmation).
4. Once confirmed, `create_task` writes the task, labels, activity log entry, and any recurrence/reminder records inside a SQLite transaction.
5. SQLite triggers automatically synchronize the `tasks_fts` FTS5 virtual table.
6. The centralized 30-second reminder polling thread picks up due reminders and delivers native desktop notifications.
7. The React UI updates state and records the operation in the 50-step Undo/Redo stack.

## Startup & Shutdown Lifecycle

On startup (`src-tauri/src/lib.rs`):

1. Registers Tauri plugins: `single-instance`, `window-state`, `notification`, `dialog`, and `autostart` (with `--minimized`).
2. Resolves the OS application data directory (`com.taskora.desktop`) and opens `taskora.db`.
3. Applies WAL mode, `foreign_keys = ON`, `busy_timeout = 5000`, and runs pending schema migrations (`v1`–`v10`). Existing file-backed databases receive an automatic pre-migration safety snapshot first.
4. Generates due recurring task occurrences across the 30-day rolling horizon.
5. Loads notification settings and applies saved startup window geometry (respecting `--minimized` and rescuing off-screen multi-monitor bounds).
6. Records an initialization log entry in `diagnostic_logs`.
7. Sets up the system tray icon and menu.
8. Starts two lightweight background polling threads:
   - **Reminder scheduler** (`std::thread::spawn`, checks immediately on startup, then every 30 seconds).
   - **Backup scheduler** (`std::thread::spawn`, checks after a 3-second startup delay, then every 60 seconds).

On exit (`RunEvent::Exit`):

- `window_manager::perform_graceful_shutdown` stops background schedulers and calls `DatabaseState::flush_for_exit()`, which runs `PRAGMA wal_checkpoint(TRUNCATE);` so all WAL frames are flushed cleanly into `taskora.db`.

## Repository Layout

```text
taskora/
├── .github/workflows/
│   ├── build-release.yml          # Linux (.deb), Windows (.exe) & GitHub Releases
│   └── deploy-docs.yml            # VitePress GitHub Pages deployment
├── docs/                          # VitePress documentation site & SVG assets
├── src/                           # React 19 + TypeScript + Tailwind v4 frontend
│   ├── app/                       # Router (lazy-loaded secondary routes) & providers
│   ├── components/                # Layout shell, Command Palette, UI primitives
│   ├── config/                    # Keyboard shortcut defaults & validation
│   ├── features/                  # 21 domain feature modules
│   └── stores/                    # 10 Zustand client state stores
└── src-tauri/                     # Rust + Tauri v2 desktop backend
    ├── capabilities/default.json  # Tauri v2 permission manifest
    ├── icons/                     # Desktop application icons
    ├── src/
    │   ├── commands/              # 25 IPC command modules
    │   ├── database/              # WAL connection manager & v1–v10 migrations
    │   ├── models/                # Strongly typed Rust DTOs & domain structs
    │   ├── services/              # Core domain services & schedulers
    │   └── utils/                 # OS path resolution & helpers
    ├── Cargo.toml                 # Rust dependencies
    └── tauri.conf.json            # Tauri v2 app & bundle configuration
```

## Related Pages

- [Frontend](/development/frontend)
- [Backend (Rust)](/development/backend)
- [Database (SQLite)](/development/database)
- [Tauri Commands](/development/commands)

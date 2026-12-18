# Privacy & Local Storage

Taskora is designed from the ground up to keep your personal tasks, projects, schedules, and analytics strictly on your own computer.

## Zero Cloud, Zero Accounts, Zero Telemetry

- **No accounts or sign-in**: Open Taskora and start working immediately.
- **No cloud sync servers**: Taskora never uploads your tasks, projects, reminders, or settings to any remote server.
- **No analytics or telemetry**: No usage tracking, crash reporters, or third-party trackers are embedded in the desktop application.
- **Offline natural-language parsing**: Quick Add parsing runs 100% locally in Rust (and browser-side mirror code in web dev mode) — no text is sent to any external API.

## Where Your Data Lives

Taskora resolves its data folder through Tauri's OS-standard `app_data_dir()` for identifier `com.taskora.desktop`:

| Operating System | Local Database Path |
| :--- | :--- |
| **Ubuntu Linux** | `~/.local/share/com.taskora.desktop/taskora.db` (or `$XDG_DATA_HOME/com.taskora.desktop/taskora.db`) |
| **Windows 10 / 11** | `%APPDATA%\com.taskora.desktop\taskora.db` |

Additional local artifacts inside that directory:

- `backups/` — Pre-migration safety snapshots (`safety-pre-migration-v*.sqlite`) and default local `.taskora-backup` archives.
- `taskora.db-wal` / `taskora.db-shm` — Temporary SQLite WAL sidecar files flushed back into `taskora.db` on clean exit (`PRAGMA wal_checkpoint(TRUNCATE);`).

## Encrypted Backups

When you supply a password while creating a `.taskora-backup` archive on desktop:

- Key derivation uses **Argon2id**.
- Archive encryption uses **AES-256-GCM** (authenticated encryption).
- Passwords are **never saved** to SQLite, settings, or logs.
- If you lose the password, Taskora cannot recover the archive contents.

## Redacted Diagnostics & Safe External Links

- Local diagnostic events are stored in the `diagnostic_logs` table inside `taskora.db` and never leave your machine unless you explicitly click **Export Diagnostic Bundle** to share with a maintainer.
- Sensitive details are redacted when recording diagnostics.
- External links opened via `open_external_url` are strictly validated to allow only `http://` and `https://` URLs.

## Removing All Taskora Data

To completely erase all local data:

1. Close Taskora (exit completely from the system tray).
2. Delete the `com.taskora.desktop` data directory listed above (plus any custom backup folders you configured).
3. Uninstall the `.deb` package (`sudo apt remove taskora`) or Windows NSIS app from **Settings → Apps**.

## Related Pages

- [Backup & Restore](/features/backup-and-restore)
- [Database (SQLite)](/development/database)
- [FAQ](/faq)

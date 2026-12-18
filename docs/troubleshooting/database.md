# Database Issues

Taskora stores everything in a local SQLite database (`taskora.db`) in WAL mode. Use this guide if you encounter locking, migration, or restore issues.

## Locate Your Database & Safety Backups

- **Ubuntu Linux**: `~/.local/share/com.taskora.desktop/` (or `$XDG_DATA_HOME/com.taskora.desktop/`)
- **Windows 10 / 11**: `%APPDATA%\com.taskora.desktop\`

Inside that directory you will find:

- `taskora.db` — Primary SQLite database
- `taskora.db-wal` / `taskora.db-shm` — Write-ahead log sidecar files (present while running)
- `backups/` — Automatic pre-migration snapshots (`safety-pre-migration-v*.sqlite`) and local backups

You can open this folder directly inside Taskora via **Settings → Diagnostics → Open Data Directory**.

## "Database Temporarily Unavailable" or Lock Errors

- Make sure only one Taskora process is running (check your system tray or process list).
- Do not edit or move `taskora.db` with an external SQLite browser while Taskora is open.
- On clean exit, Taskora runs `PRAGMA wal_checkpoint(TRUNCATE);` to fold WAL changes back into `taskora.db`. If Taskora was force-killed, relaunching it normally recovers the WAL log automatically.

## Restore Fails or Says Checksum Mismatch

1. **Encrypted archive password**: Verify you entered the exact password used when creating the `.taskora-backup`. Passwords are never stored and cannot be recovered.
2. **Corrupted or truncated file**: Re-copy the archive from your backup destination and click **Verify Backup** inside **Data Management → Backup & Restore**.
3. **Automatic rollback**: When a restore fails after swapping files, Taskora automatically restores the safety snapshot taken right before the swap so your prior data remains intact.

## Schema Upgrade Recovery

Whenever Taskora detects an older schema version (`v1`–`v9`), it creates a consistent snapshot under `backups/safety-pre-migration-v<version>-<timestamp>.sqlite` before applying migrations. If an upgrade is ever interrupted, keep a copy of both `taskora.db` and the safety snapshot before troubleshooting.

## Export Diagnostics

Before opening a bug report, run **Settings → Diagnostics → Run Checks** and optionally export a redacted diagnostic bundle. Taskora never includes your backup passwords in diagnostic logs.

## Related Pages

- [Backup & Restore](/features/backup-and-restore)
- [Database (SQLite)](/development/database)
- [Privacy & Local Storage](/privacy)

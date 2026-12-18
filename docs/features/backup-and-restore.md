# Backup & Restore

Because Taskora is 100% local-first, robust backups and data portability are first-class features under **Data Management** (`/data-management`).

## Portable `.taskora-backup` Archives

Taskora creates ZIP-based `.taskora-backup` archives containing:

- A WAL-safe online SQLite database snapshot (produced with SQLite's online `Backup` API)
- A manifest (`backup_manifest`) with schema version, app version, platform, and **SHA-256 checksum**
- Optional **Argon2id + AES-256-GCM encryption** when you set a backup password

::: warning Backup Passwords
Taskora never stores your encryption password. If you lose the password for an encrypted `.taskora-backup` archive, the backup cannot be decrypted or recovered.
:::

## Scheduled Automatic Backups

Configure automated backups under **Backup Settings** (`backup_settings`):

- **Frequency:** `daily`, `weekly`, or `monthly` at a preferred local time
- **Destination Directory:** Custom local folder
- **Retention Policy:** `keep_5`, `keep_10`, `keep_20`, `keep_30`, or `keep_all`
- **Safety Backups:** Automatic pre-migration SQLite snapshot whenever upgrading an existing file-backed database to a newer schema version (`backups/safety-pre-migration-v*.sqlite`)

## Safe Atomic Restore

When restoring a backup (`validate_restore_backup` → `get_restore_preview` → `restore_backup`):

1. Validates checksum, archive paths (path-traversal protection), schema compatibility, and password if encrypted.
2. Takes a safety snapshot of your current live database.
3. Exclusively locks and closes the active SQLite connection handle (essential on Windows file locking), removes stale `-wal`/`-shm` sidecars, swaps the file, runs migrations if needed, and executes `PRAGMA integrity_check`.
4. Automatically rolls back to the safety snapshot if anything fails during reopening or integrity verification.

## Import & Export Formats

| Format | Import | Export | Notes |
| :--- | :---: | :---: | :--- |
| **Taskora JSON** | Yes | Yes | Full structured export & preview |
| **CSV (RFC 4180)** | Yes | Yes | Supports custom column mapping on import |
| **Todoist CSV** | Yes | — | Built-in Todoist CSV migration support |
| **iCalendar (`.ics`)** | Yes | Yes | Calendar interoperability |

Imports provide format detection, row-level preview, configurable duplicate strategies, warnings, and history persisted in `import_history`.

## Related Pages

- [Backups & Portability Guide](/guides/backups)
- [Privacy & Local Storage](/privacy)
- [Troubleshooting Database Issues](/troubleshooting/database)

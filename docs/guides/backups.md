# Backups & Portability Guide

Because Taskora stores everything locally on your computer with zero cloud sync, a reliable backup habit protects your workspace against hardware failure, OS reinstalls, or accidental changes.

## 1. Create a Manual Backup

1. Open **Data Management → Backup & Restore** (`/data-management`).
2. Click **Create Backup**.
3. Optionally enter a custom name, notes, and a **password** to encrypt the archive.
4. Choose a destination folder (consider an external drive or a personal encrypted cloud-synced folder if you want off-device copies).

Taskora uses SQLite's online backup API (`WAL`-safe), computes a **SHA-256 checksum**, verifies `PRAGMA integrity_check;`, and packages a portable `.taskora-backup` ZIP archive.

## 2. Protect Backups with Encryption

On the desktop app, setting a backup password encrypts the archive using **Argon2id** key derivation and **AES-256-GCM** authenticated encryption.

::: warning Save your backup password safely
Taskora never stores your backup password. If you lose the password, an encrypted `.taskora-backup` archive **cannot** be recovered.
:::

## 3. Turn On Automatic Scheduled Backups

In **Backup & Restore → Settings**, configure:

- **Auto-backup enabled**: Turns on Taskora's background scheduler (checks on startup after a brief delay and every 60 seconds thereafter).
- **Frequency**: `daily`, `weekly`, or `monthly`
- **Preferred time**: Local clock time for scheduled runs (default `02:00`)
- **Destination directory**: Where automatic `.taskora-backup` files are written
- **Retention policy**: `keep_5`, `keep_10`, `keep_20`, `keep_30`, or `keep_all`
- **Pre-migration backups**: Enabled by default so Taskora snapshots `taskora.db` into `backups/safety-pre-migration-v*.sqlite` before upgrading schema versions.

## 4. Restore Safely (With Automatic Rollback)

Before overwriting your active workspace, Taskora:

1. Validates the `.taskora-backup` archive structure, checksum, and encryption (if enabled).
2. Shows a **Restore Preview** with record counts and metadata (schema version, app version, platform, timestamp).
3. Creates a safety backup of your current database.
4. Drops the live SQLite handle (critical for Windows file locks), cleans stale `-wal`/`-shm` sidecars, swaps the database file, runs `PRAGMA integrity_check;`, and rolls back automatically to the safety copy if anything fails.

## 5. Migrate Data with Import & Export

Taskora supports standard portable formats under **Data Management → Import** (`/data-management/import`) and **Export** (`/data-management/export`):

| Format | Direction | Best For |
| :--- | :--- | :--- |
| **`.taskora-backup`** | Backup / Restore | Full lossless backup & moving Taskora between Linux and Windows |
| **Taskora JSON** | Import / Export | Programmatic inspection, scripting, and full structured exports |
| **CSV (RFC 4180)** | Import / Export | Spreadsheets and bulk review |
| **Todoist CSV** | Import | Migrating existing projects and tasks from Todoist |
| **iCalendar (`.ics`)** | Import / Export | Sharing or viewing scheduled tasks in calendar apps |

During import, Taskora detects the format automatically, displays a preview with duplicate-handling options, and logs the run in `import_history`.

## 6. Recommended 3-2-1 Routine

- Keep your live `taskora.db` on your primary machine.
- Keep **weekly automatic backups** (`keep_10` or `keep_20`) in a separate local directory.
- Periodically copy an **encrypted `.taskora-backup`** to a second physical drive or off-machine location.

## Related Pages

- [Backup & Restore](/features/backup-and-restore)
- [Privacy & Local Storage](/privacy)
- [Database Issues](/troubleshooting/database)

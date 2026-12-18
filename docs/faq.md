# Frequently Asked Questions (FAQ)

## Is Taskora free to use?

Taskora is developed as an open-source desktop project on GitHub (`aditya-karippadath-udai/Taskora`).

::: info Licensing Note
No `LICENSE` file is currently committed in the repository root. If you intend to redistribute, fork commercially, or bundle Taskora, please verify licensing terms with the repository maintainer first.
:::

## Does Taskora require an account or internet connection?

No. Taskora is **100% offline-first**. There are no user accounts, cloud servers, sync subscriptions, or analytics telemetry.

## Where is my data stored?

All tasks, projects, recurrences, reminders, analytics, settings, and diagnostic logs live in a single local SQLite file (`taskora.db`) resolved via Tauri's `app_data_dir()`:

- **Ubuntu Linux**: `~/.local/share/com.taskora.desktop/taskora.db` (or `$XDG_DATA_HOME/com.taskora.desktop/taskora.db`)
- **Windows 10 / 11**: `%APPDATA%\com.taskora.desktop\taskora.db`

## Which operating systems are supported?

- **Ubuntu Linux** (`.deb` installer built and tested on Ubuntu 22.04 / compatible Debian-based distributions)
- **Windows 10 / 11** (NSIS `.exe` installer built on `windows-latest`)

## Can I move my data between Linux and Windows?

Yes. Create a portable **`.taskora-backup`** archive (optionally password-encrypted with Argon2id + AES-256-GCM) in **Data Management → Backup & Restore**, copy it to the other computer, and restore it there. You can also export/import **Taskora JSON**, **CSV**, and **iCalendar (`.ics`)** files.

## What happens if I forget my encrypted backup password?

Taskora never stores or transmits backup passwords. An encrypted `.taskora-backup` file **cannot be decrypted or recovered** without the original password.

## Can Taskora import tasks from Todoist?

Yes. Taskora includes built-in **Todoist CSV** format detection, preview, duplicate handling, and import history logging under **Data Management → Import**.

## Does Taskora use SQLx or rusqlite?

Taskora's Rust backend uses **`rusqlite` v0.32** compiled with the `bundled` SQLite engine and `backup` API, configured in WAL mode.

## Where should I report bugs or suggest features?

Open an issue on [GitHub Issues](https://github.com/aditya-karippadath-udai/Taskora/issues). For technical bugs, include your OS, Taskora version (`0.1.0`), reproduction steps, and (if helpful) a redacted diagnostic bundle exported from **Settings → Diagnostics**.

## How can I contribute?

See the [Contributing Guide](/development/contributing) for repository conventions, setup instructions, and testing commands.

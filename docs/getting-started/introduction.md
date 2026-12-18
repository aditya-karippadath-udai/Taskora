# Introduction to Taskora

**Plan Better. Do More.**

Taskora is a modern, local-first desktop task management and productivity application built for **Ubuntu Linux** (and compatible Linux distributions) and **Windows 10/11**. Inspired by Todoist's clarity and speed, Taskora runs completely offline with zero cloud accounts, zero sync servers, and zero telemetry.

## Why Use Taskora?

- **100% Local-First & Offline:** Every task, project, label, recurrence rule, reminder, search index, analytics history, and window preference is stored in a local SQLite database (`taskora.db`).
- **Native Desktop Performance:** Powered by **Tauri v2** and **Rust**, Taskora uses the operating system's native webview (WebKitGTK on Linux, WebView2 on Windows) instead of bundling a separate browser engine.
- **Complete Workflow Coverage:** Capture ideas quickly via natural language, organize deeply with projects, sections, labels, and nested subtasks, switch between List, Board, Table, and Calendar views, and track momentum with analytics and goals.
- **Data Ownership & Portability:** Create encrypted `.taskora-backup` archives, run automated scheduled backups, and import/export via JSON, RFC 4180 CSV, Todoist CSV, or `.ics` calendars.

## Architecture at a Glance

<img src="/assets/taskora-architecture.svg" alt="Taskora Layered System Architecture" />

All database reads, writes, search queries, recurrence calculations, and encryption operations happen in Rust behind typed Tauri v2 IPC commands. The React 19 frontend never touches the filesystem or SQLite directly.

## Main Capabilities

| Domain | Highlights |
| :--- | :--- |
| **Core Tasks** | Priorities `P1`–`P4`, due dates/times, deadlines, durations, favorites, 3+ subtask nesting levels, soft-delete Trash |
| **Organization** | Projects, collapsible sections, 6 built-in templates, multi-label tagging, Favorites |
| **Views & Planning** | Dashboard, Inbox, Today, Upcoming (Daily/Weekly/Monthly Calendar), Anytime, Completed & Trash, List / Board / Table |
| **Automation** | Offline natural-language parser, 30-day rolling recurrence engine, 30-second reminder scheduler |
| **Discovery** | SQLite FTS5 search, 12 query operators, boolean `AND`/`OR`/`NOT`, saved nested custom filters |
| **Insights** | Completion trends, heatmaps, workload buckets, DST-safe streaks, daily/weekly/monthly/project goals |
| **Safety & Desktop** | Argon2id + AES-256-GCM backups, atomic restore, Command Palette (`Ctrl+K`), 50-step Undo/Redo, tray & autostart |

## Supported Platforms

- **Ubuntu Linux (22.04 / 24.04+)** and compatible Debian-based distributions (`x86_64`, `.deb` package)
- **Windows 10 / 11** (`x64`, NSIS `.exe` installer)

## Next Steps

- Check [System Requirements](/getting-started/system-requirements)
- Follow the [Installation Guide](/getting-started/installation)
- Take a quick tour in [First Steps](/getting-started/first-steps)

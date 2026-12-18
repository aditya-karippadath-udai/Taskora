<div align="center">

<img src="./docs/assets/taskora-hero-live.svg" alt="Taskora — Local-First Offline Desktop Task & Productivity Workspace" width="100%" />

# Taskora

**Local-First, Offline Desktop Task & Productivity Workspace**

Built for **Ubuntu Linux** and **Windows 10 / 11** with Tauri v2, Rust, React 19, TypeScript, and SQLite.

<p>
  <img src="https://img.shields.io/badge/Version-0.1.0-6366F1?style=for-the-badge&logo=semver&logoColor=white" alt="Version 0.1.0" />
  <img src="https://img.shields.io/badge/Platform-Ubuntu%20%7C%20Windows%2010%2F11-0EA5E9?style=for-the-badge&logo=linux&logoColor=white" alt="Ubuntu and Windows 10/11" />
  <img src="https://img.shields.io/badge/Installers-.deb%20%7C%20.exe%20(NSIS)-10B981?style=for-the-badge&logo=debian&logoColor=white" alt="Installers .deb and .exe" />
  <img src="https://img.shields.io/badge/Offline--First-100%25%20Local%20SQLite-14B8A6?style=for-the-badge&logo=sqlite&logoColor=white" alt="100% Local SQLite" />
</p>

<p>
  <img src="https://img.shields.io/badge/Tauri-v2-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Rust-Stable-EA580C?style=flat-square&logo=rust&logoColor=white" alt="Rust Stable" />
  <img src="https://img.shields.io/badge/React-19-2563EB?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8-7C3AED?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Zustand-5-78350F?style=flat-square" alt="Zustand 5" />
  <img src="https://img.shields.io/badge/CI%2FCD-GitHub%20Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white" alt="GitHub Actions CI/CD" />
</p>

<p>
  <a href="https://aditya-karippadath-udai.github.io/Taskora/">
    <img src="https://img.shields.io/badge/Documentation-Read%20the%20Docs-2563EB?style=for-the-badge&logo=vitepress&logoColor=white" alt="Taskora Documentation" />
  </a>
</p>

<p>
  <strong>📚 Documentation:</strong>
  <a href="https://aditya-karippadath-udai.github.io/Taskora/">aditya-karippadath-udai.github.io/Taskora</a>
  &nbsp;•&nbsp;
  <a href="https://aditya-karippadath-udai.github.io/Taskora/getting-started/installation">Installation</a>
  &nbsp;•&nbsp;
  <a href="https://aditya-karippadath-udai.github.io/Taskora/features/tasks">Features</a>
  &nbsp;•&nbsp;
  <a href="https://aditya-karippadath-udai.github.io/Taskora/development/architecture">Architecture</a>
</p>

</div>

---

## Table of Contents

- [Overview & Features](#overview--features)
- [Architecture & How It Works](#architecture--how-it-works)
- [Tech Stack & Repository Layout](#tech-stack--repository-layout)
- [Prerequisites](#prerequisites)
  - [Ubuntu Linux (22.04 / 24.04+)](#ubuntu-linux-2204--2404)
  - [Windows 10 / 11](#windows-10--11)
- [Quick Start (Development)](#quick-start-development)
- [How to Build Installers (`.deb` & `.exe`)](#how-to-build-installers-deb--exe)
  - [Build Ubuntu `.deb` Package](#build-ubuntu-deb-package)
  - [Build Windows `.exe` (NSIS) Installer](#build-windows-exe-nsis-installer)
- [Automated CI/CD & GitHub Releases](#automated-cicd--github-releases)
- [Scripts & Testing Reference](#scripts--testing-reference)
- [Data Storage & Privacy](#data-storage--privacy)
- [Troubleshooting](#troubleshooting)
- [Detailed Phase-by-Phase Engineering Summary](#detailed-phase-by-phase-engineering-summary)

---

## Overview & Features

Taskora is a standalone, offline-only desktop task management application inspired by Todoist. All tasks, projects, recurrences, reminders, analytics, backups, and desktop window preferences live strictly in a local SQLite database with zero cloud dependencies or accounts.

| Area                            | Capabilities                                                                                                                                                                                                         |
| :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Core Tasks & Views**          | Inbox, Today, Upcoming (Daily/Weekly/Monthly Calendar), Anytime, Completed & Trash, List / Kanban Board / Resizable Table views, 3+ subtask nesting levels, bulk actions, drag-and-drop                              |
| **Projects, Sections & Labels** | Color-coded projects, collapsible sections, 6 workflow templates, project cloning, multi-label tagging, favorites                                                                                                    |
| **Natural Language Creation**   | Deterministic offline Rust parser for dates, times, deadlines, priorities (`P1`–`P4` / `urgent`), durations, projects, sections, labels, subtasks, recurrence, and reminders                                         |
| **Recurring Tasks**             | Individual occurrence rows linked to rules (`daily`, `weekly`, `monthly`, `yearly`, `N` days/weeks/months), 30-day rolling horizon, short-month/leap-year policies, `this` / `this & future` / `entire series` edits |
| **Reminders & Tray**            | Centralized 30s scheduler, native Linux (`libnotify`) & Windows (WinRT) notifications, quiet hours, snooze (`5m`/`15m`/`1h`), pause/resume, Notification Center, single-instance focus, autostart (`--minimized`)    |
| **Search & Custom Filters**     | SQLite FTS5 search, 12 query operators (`priority:`, `due:`, `project:`, `label:`, `duration:`, boolean `AND`/`OR`/`NOT`), autocomplete, saved nested `AND`/`OR` filter builder                                      |
| **Analytics & Goals**           | Completion trends, GitHub-style heatmaps, backlog balance, DST-safe streaks with historical target snapshots, daily/weekly/monthly/project goals                                                                     |
| **Backup, Import & Export**     | Portable `.taskora-backup` ZIP archives with optional Argon2id + AES-256-GCM encryption, scheduled auto-backups, safe atomic restore, JSON / RFC 4180 CSV / Todoist CSV / `.ics` import & export                     |
| **Desktop Polish**              | Command Palette (`Ctrl+K`), Search (`Ctrl+F`), customizable shortcuts, 50-step operation-based Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`), multi-monitor window bounds rescue, redacted local diagnostics                 |

---

## Architecture & How It Works

### Layered System Architecture (Static SVG)

<p align="center">
  <img src="./docs/assets/taskora-architecture.svg" alt="Taskora Layered System Architecture" width="100%" />
</p>

### Live Task Lifecycle & Data Flow (Animated SVG)

Follows a real task from natural-language Quick Add (`Ctrl+N`) through offline Rust parsing, typed Tauri v2 IPC, atomic SQLite WAL transactions, FTS5 trigger sync, the 30-second Tokio reminder scheduler, and reactive React 19 UI updates:

<p align="center">
  <img src="./docs/assets/taskora-live-workflow.svg" alt="Taskora Live Task Lifecycle and Data Flow" width="100%" />
</p>

### Live Recurrence 30-Day Rolling Horizon (Animated SVG)

Every recurring occurrence is stored as an independent task row keyed by `UNIQUE(recurrence_rule_id, occurrence_date)`. Completed and skipped dates remain persisted so repeated generation passes never duplicate or recreate them:

<p align="center">
  <img src="./docs/assets/taskora-recurrence-flow.svg" alt="Taskora Recurrence 30-Day Rolling Horizon Lifecycle" width="100%" />
</p>

---

## Tech Stack & Repository Layout

```text
taskora/
├── .github/workflows/
│   └── build-release.yml          # GitHub Actions CI/CD for Linux (.deb), Windows (.exe) & Releases
├── docs/assets/                   # Static & live animated SVG architecture / workflow diagrams
├── src/                           # React 19 + TypeScript + Tailwind CSS v4 + Zustand frontend
│   ├── app/                       # Router (lazy-loaded secondary routes) & providers
│   ├── components/                # Layout (AppShell, Sidebar, TopBar, CommandPalette) & UI primitives
│   ├── config/                    # Keyboard shortcut definitions & validation
│   ├── features/                  # Modular domain features (tasks, projects, search, productivity, data-management, desktop, undo)
│   └── stores/                    # Zustand state stores
├── src-tauri/                     # Rust + Tauri v2 desktop backend
│   ├── capabilities/default.json  # Tauri v2 window/notification/autostart/dialog permissions
│   ├── icons/                     # App icons (32x32.png, 128x128.png, 128x128@2x.png, icon.ico)
│   ├── src/
│   │   ├── commands/              # Tauri IPC command handlers
│   │   ├── database/              # SQLite WAL connection, v1–v10 migrations & clean exit checkpointing
│   │   ├── models/                # Strongly typed Rust DTOs & domain structs
│   │   └── services/              # Business logic (tasks, NL parser, recurrence, reminders, search, analytics, backup, desktop)
│   ├── Cargo.toml                 # Rust manifest & dependencies (rusqlite bundled, aes-gcm, argon2, etc.)
│   └── tauri.conf.json            # Tauri v2 app metadata, build hooks & bundle configuration
├── package.json                   # Frontend dependencies & scripts (including "tauri": "tauri")
└── package-lock.json              # npm lockfile used by npm ci & GitHub Actions cache
```

---

## Prerequisites

### Ubuntu Linux (22.04 / 24.04+)

1. **System libraries required by Tauri v2 & WebKitGTK:**

   ```bash
   sudo apt-get update
   sudo apt-get install -y --no-install-recommends \
     build-essential \
     curl \
     wget \
     file \
     pkg-config \
     libssl-dev \
     libgtk-3-dev \
     libayatana-appindicator3-dev \
     librsvg2-dev \
     patchelf \
     libwebkit2gtk-4.1-dev \
     libxdo-dev
   ```

2. **Node.js 22+ & npm:**

   ```bash
   # Verify Node.js and npm
   node -v   # >= 22.x recommended
   npm -v
   ```

3. **Rust stable toolchain (`rustup`):**

   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   source "$HOME/.cargo/env"
   rustup default stable
   rustup target add x86_64-unknown-linux-gnu
   rustup component add rustfmt
   ```

### Windows 10 / 11

1. **Microsoft C++ Build Tools (MSVC):**
   - Install **Visual Studio Build Tools** (or Visual Studio) with the **Desktop development with C++** workload (MSVC v143+ x64/x86 build tools and Windows 10/11 SDK).
2. **WebView2 Runtime:**
   - Preinstalled on Windows 11 and modern Windows 10; if missing, install the [Microsoft Edge WebView2 Evergreen Bootstrapper](https://developer.microsoft.com/en-us/microsoft-edge/webview2/).
3. **Node.js 22+ & Rust (`x86_64-pc-windows-msvc`):**
   - Install Node.js 22 LTS and `rustup-init.exe` from [rustup.rs](https://rustup.rs/).

---

## Quick Start (Development)

1. **Clone the repository and install npm dependencies:**

   ```bash
   git clone <your-repo-url>
   cd taskora
   npm ci
   ```

2. **Start the full Tauri desktop app in dev mode (with hot-reloading Vite frontend):**

   ```bash
   npm run tauri dev
   ```

   _(Or run `npm run dev` to launch only the Vite frontend at `http://localhost:3000` in browser mode.)_

---

## How to Build Installers (`.deb` & `.exe`)

### Build Ubuntu `.deb` Package

Run these commands from the repository root on **Ubuntu Linux**:

1. **Install dependencies (first time only):**

   ```bash
   npm ci
   ```

2. **(Recommended) Run validation checks before packaging:**

   ```bash
   npm run lint
   npm test
   npm run build
   cd src-tauri && cargo check --all-targets && cargo test && cd ..
   ```

3. **Build the `.deb` installer:**

   ```bash
   npm run tauri build -- --bundles deb
   ```

   Tauri will automatically run `npm run build` (compiling Vite into `dist/`), compile the Rust binary in release mode (`--release`), and package the Debian archive.

4. **Locate the generated `.deb` file:**

   ```text
   src-tauri/target/release/bundle/deb/Taskora_0.1.0_amd64.deb
   ```

   _(Verify the output filename with `ls -lh src-tauri/target/release/bundle/deb/`.)_

5. **Inspect, install, or uninstall locally on Ubuntu:**

   ```bash
   # Inspect package metadata & dependencies
   dpkg-deb --info src-tauri/target/release/bundle/deb/Taskora_*_amd64.deb

   # Install the .deb package (resolves runtime dependencies automatically)
   sudo apt install ./src-tauri/target/release/bundle/deb/Taskora_*_amd64.deb

   # Launch Taskora from terminal or desktop app launcher
   taskora

   # Uninstall when needed
   sudo apt remove taskora
   ```

   > **Tip — Clean rebuild:** If you change icons, `tauri.conf.json`, or Rust compiler flags and want a fresh bundle, remove `src-tauri/target/release/bundle/` and re-run `npm run tauri build -- --bundles deb`.

---

### Build Windows `.exe` (NSIS) Installer

Run these commands from the repository root in **PowerShell** on **Windows 10 / 11** (with MSVC Build Tools installed):

1. **Install dependencies:**

   ```powershell
   npm ci
   ```

2. **(Optional) Validate frontend and Rust tests:**

   ```powershell
   npm run lint
   npm test
   npm run build
   Push-Location src-tauri
   cargo check --all-targets
   cargo test
   Pop-Location
   ```

3. **Build the Windows NSIS `.exe` installer:**

   ```powershell
   npm run tauri build -- --bundles nsis
   ```

   Tauri automatically downloads/invokes NSIS on first run if not already cached and builds the installer under:

   ```text
   src-tauri\target\release\bundle\nsis\Taskora_0.1.0_x64-setup.exe
   ```

> **Cross-compilation note:** Tauri v2 desktop bundles should be built natively on each target OS (Ubuntu for `.deb`, Windows for `.exe`) because WebKitGTK and MSVC/NSIS rely on native OS toolchains. GitHub Actions automates both native builds in parallel.

---

## Automated CI/CD & GitHub Releases

The repository includes [`.github/workflows/build-release.yml`](.github/workflows/build-release.yml), which builds and verifies Taskora automatically on GitHub-hosted `ubuntu-22.04` and `windows-latest` runners:

<p align="center">
  <img src="./docs/assets/taskora-cicd-pipeline.svg" alt="Taskora GitHub Actions CI/CD Build and Release Pipeline" width="100%" />
</p>

- **Triggers:**
  - Every `push` to any branch (validates + uploads `.deb` and `.exe` artifacts; does **not** create a release).
  - Every `pull_request` targeting `main` (runs with read-only `contents: read` permissions).
  - Manual execution via **Actions → Build & Release Taskora → Run workflow** (`workflow_dispatch`).
  - Version tags matching `v*` (builds both platforms, waits for both to pass, and creates a GitHub Release).
- **Caching:** Uses `actions/setup-node@v4` (`cache: 'npm'`) for npm dependencies and `Swatinem/rust-cache@v2` (`workspaces: src-tauri`) with OS-isolated keys (`linux-x64-v1` / `windows-x64-v1`) for Cargo registry, git deps, and `target/` artifacts.
- **Artifacts:** Uploads `taskora-linux-deb` (`.deb`) and `taskora-windows-exe` (`.exe`) with 30-day retention and prints filename, byte size, and SHA-256 checksums in the workflow summary.

### Publishing a Versioned Release

1. Update the version consistently in **all three** files (for example, `1.0.0`):
   - `package.json` (`"version"`)
   - `src-tauri/tauri.conf.json` (`"version"`)
   - `src-tauri/Cargo.toml` (`version = "..."`)
2. Commit and push to `main`:
   ```bash
   git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml
   git commit -m "chore: bump version to 1.0.0"
   git push origin main
   ```
3. Create and push an annotated `v*` tag:
   ```bash
   git tag -a v1.0.0 -m "Release v1.0.0"
   git push origin v1.0.0
   ```
4. Once both `build-linux` and `build-windows` succeed, the `release` job uses `softprops/action-gh-release@v2` (with `contents: write` scoped strictly to the release job) to publish **Taskora v1.0.0** with auto-generated release notes and both installers attached.

---

## Scripts & Testing Reference

| Command                                     | Purpose                                                                           |
| :------------------------------------------ | :-------------------------------------------------------------------------------- |
| `npm run dev`                               | Start Vite frontend dev server on `http://localhost:3000`                         |
| `npm run build`                             | Build production frontend assets into `dist/`                                     |
| `npm run lint`                              | Run strict TypeScript type check (`tsc --noEmit`)                                 |
| `npm run lint:eslint`                       | Run ESLint _(informational in CI while pre-existing hooks findings are resolved)_ |
| `npm run format:check`                      | Check formatting with Prettier                                                    |
| `npm run format:write`                      | Format files with Prettier                                                        |
| `npm test`                                  | Run Vitest frontend & storage parity suite                                        |
| `npm run tauri dev`                         | Launch Tauri v2 desktop app in development mode                                   |
| `npm run tauri build -- --bundles deb`      | Build Ubuntu `.deb` package                                                       |
| `npm run tauri build -- --bundles nsis`     | Build Windows `.exe` NSIS installer                                               |
| `cd src-tauri && cargo check --all-targets` | Check Rust backend compilation                                                    |
| `cd src-tauri && cargo test`                | Run Rust unit & SQLite integration tests                                          |
| `npm run docs:dev`                          | Start VitePress documentation dev server with hot reload                          |
| `npm run docs:build`                        | Build static documentation site into `docs/.vitepress/dist/`                      |
| `npm run docs:preview`                      | Preview the built documentation site locally                                      |

---

## Data Storage & Privacy

- **Zero Cloud & Zero Telemetry:** Taskora operates 100% offline. No accounts, sync servers, or analytics telemetry are used.
- **SQLite Location:** `taskora.db` is resolved dynamically via Tauri's `app_data_dir()` (`com.taskora.desktop`):
  - **Ubuntu Linux:** `~/.local/share/com.taskora.desktop/taskora.db` (or `$XDG_DATA_HOME/com.taskora.desktop/taskora.db`)
  - **Windows 10 / 11:** `%APPDATA%\com.taskora.desktop\taskora.db`
- **Encrypted Backups:** Optional backup password protection uses **Argon2id + AES-256-GCM** on desktop. Passwords are never stored; lost passwords cannot be recovered.
- **Clean WAL Exit:** On exit, Taskora executes `PRAGMA wal_checkpoint(TRUNCATE)` so SQLite state is flushed cleanly to the main database file.

---

## Troubleshooting

- **Clean dependency installation:** Use `npm ci` (never `--legacy-peer-deps`) so peer dependencies such as `react-is` (required by `recharts`) are installed cleanly.
- **Ubuntu build fails looking for `webkit2gtk-4.1` or `ayatana-appindicator3`:** Re-run the `apt-get install` command in [Prerequisites](#ubuntu-linux-2204--2404). Note that Tauri v2 targets `libwebkit2gtk-4.1-dev` (not `4.0`).
- **Ubuntu GNOME system tray icon does not appear:** Modern GNOME hides legacy AppIndicator tray icons unless the **AppIndicator and KStatusNotifierItem Support** GNOME Shell extension is enabled (`gnome-shell-extension-appindicator`).
- **Windows build fails with `link.exe` not found or SQLite C compile errors:** Ensure **Desktop development with C++** (MSVC x64) is installed and run from a fresh terminal (or _x64 Native Tools Command Prompt for VS_).
- **Windows SmartScreen prompt on `.exe`:** Release builds produced by CI are currently unsigned until a code-signing certificate is configured; click _More info → Run anyway_ for personal/local testing.

---

<details>
<summary><strong>Detailed Phase-by-Phase Engineering Summary (Phases 1–11)</strong></summary>

### Phase 1: Project Foundation & Design System

- Three-section desktop workspace (`Sidebar`, `TopBar` + main viewport, collapsible/expandable `DetailsPanel`)
- Dark and light themes with OS system theme synchronization and persisted preferences
- Reusable shadcn/Radix UI library (`Button`, `Dialog`, `ConfirmDialog`, `DropdownMenu`, `ContextMenu`, `Select`, `Switch`, `Tabs`, `Tooltip`, `Toaster`)
- Keyboard shortcuts (`Ctrl+K`, `Ctrl+N`, `Ctrl+1`, `Ctrl+2`, `Ctrl+3`, `Ctrl+,`, `Escape`)
- Tauri v2 desktop configuration with OS-agnostic `app_data_dir()` resolution and window state persistence

### Phase 2: Core Task Management & SQLite Persistence

- **SQLite Schema & Migrations (`src-tauri/src/database/migrations.rs`)**: `tasks` table with UUID primary keys, priority (`1–4`), scheduling (`due_date`, `due_time`, `deadline`), duration tracking, `parent_task_id`, `position`, favorite/archive flags, UTC timestamps, soft-delete (`deleted_at`), and `task_activity` history.
- **Rust Backend (`src-tauri/src/commands/task_commands.rs`)**: Transactional CRUD, soft-delete/restore tree propagation, permanent deletion, completion/reopening, hierarchical subtasks (3+ nesting levels) with cycle prevention, task duplication, manual drag-and-drop position persistence, and search.
- **Frontend Views**: **Inbox**, **Today**, **Anytime**, **Upcoming**, and **Completed & Trash**, **Quick Add (`Ctrl+N`)**, **Detailed Task Editor**, **Right Details Panel**, and **dnd-kit** drag-and-drop reordering.

### Phase 3: Projects, Sections & Advanced Organization

- **SQLite Migration v3**: Added `projects`, `sections`, `labels`, `task_labels`, and `project_templates` tables with foreign keys, cascade cleanup, unique indexes, and 6 built-in workflow templates.
- **Rust Backend**: Full Project CRUD, archiving/restore, project duplication, `move_to_inbox` / `soft_delete_tasks` deletion modes, section reordering, project statistics, and global label management.
- **Project Views**: **List View**, **Board View** (Kanban), **Table View**, **Projects Directory**, **Labels Workspace**, **Favorites**, **Filters**, and **Live Sidebar** reordering.

### Phase 4: Main Navigation & Advanced Task Views

- **SQLite Migration v4**: Added `last_accessed_at` on `projects`, 5 composite/view query indexes on `tasks`, plus `recent_searches`, `view_preferences`, and `saved_filters` tables.
- **Views & Calendar**: Paginated view queries, bulk actions, local-date **Daily / Weekly / Monthly Calendar** with drag-and-drop rescheduling inside **Upcoming**, `PageCustomizationPopover`, and `BulkActionToolbar`.

### Phase 5: Natural Language Task Creation

- **Modular Offline Parser (`src-tauri/src/services/natural_language/` & `webNaturalLanguageParser.ts`)**: Deterministic local parsing for dates, week rules, 12h/24h times, vague phrase warnings, priorities, durations, projects, sections, labels, subtasks, and favorites with multi-match disambiguation.

### Phase 6: Recurring Tasks & Advanced Scheduling

- **SQLite Migration v5**: Added `recurrence_rules` and `task_recurrence` tables so every recurring instance is an independent task row linked to its rule.
- **Recurrence Engine**: Daily/weekly/monthly/yearly intervals, end conditions, `clamp`/`skip` short-month and leap-year policies, 30-day rolling horizon generation, and `this_occurrence` / `this_and_future` / `entire_series` edit scopes.

### Phase 7: Reminders & Desktop Integration

- **SQLite Migration v6**: Added `reminders`, `notification_history`, and `notification_settings` tables plus a centralized 30s Tokio scheduler.
- **Desktop Integration**: `before_due` / `at_due` / `after_due` / `overdue` / `absolute` reminders, quiet hours, snooze (`5m`/`15m`/`1h`), system tray, close-to-tray, `tauri-plugin-single-instance`, and `tauri-plugin-autostart`.

### Phase 8: Advanced Search & Custom Filters

- **SQLite Migration v7**: Added `custom_filters`, `search_settings`, and `tasks_fts` FTS5 virtual table with sync triggers.
- **Search & Filter Builder**: Parameterized query compiler with 12 operators, boolean `AND`/`OR`/`NOT`, autocomplete in Global Search, nested filter group builder (`Ctrl+Shift+F`), and `InlineViewFilterBar`.

### Phase 9: Productivity Analytics & Goals

- **SQLite Migration v8**: Added `productivity_goals`, `goal_progress_history`, `productivity_settings`, `streak_target_history`, and `insight_dismissals`.
- **Analytics Engine**: Velocity trends, heatmaps, backlog balance, priority distribution, on-time insights, non-double-counting subtask policy, DST-safe streaks, and goal snapshot preservation.

### Phase 10: Backup, Import & Export

- **SQLite Migration v9**: Added `backup_settings`, `backup_history`, `import_history`, `app_preferences`, pre-migration snapshots, and WAL-safe online backup/restore.
- **Portable `.taskora-backup` & Portability**: Argon2id + AES-256-GCM encryption, path-traversal protection, scheduled auto-backups, atomic restore, and JSON / CSV / Todoist CSV / `.ics` import & export.

### Phase 11: Advanced Desktop Features & Polish

- **SQLite Migration v10**: Added `desktop_window_preferences`, `window_geometry`, `keyboard_shortcuts`, and `diagnostic_logs` tables plus `PRAGMA wal_checkpoint(TRUNCATE)` on clean exit.
- **Polish**: Multi-monitor window geometry rescue, `--minimized` + tray quick navigation, Command Palette (`Ctrl+K`), Global Search (`Ctrl+F`), customizable shortcuts, 50-step operation-based Undo/Redo (`Ctrl+Z`/`Ctrl+Shift+Z`), contextual Quick Add with ambiguity confirmation, navigation history Back/Forward, Notification Center dropdown, drag-resizable sidebar, zero-flash startup script, `React.lazy` routes, redacted diagnostics, and strict `http://`/`https://` URL validation.

</details>

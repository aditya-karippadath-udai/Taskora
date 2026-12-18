# Roadmap

This page distinguishes between what is **already implemented today (`v0.1.0`)** and **potential future directions** that are planned or under consideration. Planned items are not yet implemented in the repository.

## Currently Implemented (`v0.1.0`)

All core desktop modules (Phases 1–11) are implemented in the repository:

- Core task CRUD, 3+ subtask nesting levels with cycle prevention, bulk actions, drag-and-drop, Completed & Trash views
- Projects, collapsible sections, 6 built-in workflow templates, project cloning/archiving, labels, favorites, List / Board / Table views
- Local-date Daily / Weekly / Monthly Calendar inside Upcoming with drag-and-drop rescheduling
- Deterministic offline natural-language parser with ambiguity disambiguation and NL updates
- Recurring tasks with `daily`/`weekly`/`monthly`/`yearly` rules, 30-day rolling horizon, `clamp`/`skip` policies, and edit scopes (`this_occurrence`, `this_and_future`, `entire_series`)
- Reminders, quiet hours, snooze, missed-reminder policies, system tray, single-instance focus, and autostart (`--minimized`)
- SQLite FTS5 search with 12 query operators, boolean expressions, autocomplete, and nested `AND`/`OR` saved custom filters
- Productivity overview, completion heatmaps, DST-safe streaks with historical target snapshots, goals, and dismissible rule-based insights
- Portable `.taskora-backup` ZIP archives with optional Argon2id + AES-256-GCM encryption, scheduled auto-backups, atomic restore with rollback, and JSON / CSV / Todoist CSV / `.ics` import & export
- Command Palette (`Ctrl+K`), Global Search (`Ctrl+F`), customizable shortcuts, 50-step Undo/Redo, multi-monitor window geometry rescue, redacted diagnostics, and automated GitHub Actions builds for Ubuntu (`.deb`) and Windows (`.exe`)
- VitePress documentation portal & GitHub Pages workflow

## Planned / Under Consideration (Not Yet Implemented)

The items below are ideas for future releases and do not exist in the codebase yet:

- **Code Signing for Installers** — Signing Windows `.exe` binaries to eliminate SmartScreen warnings on first launch.
- **Additional Linux Packaging Formats** — Evaluating AppImage or Flatpak builds alongside the existing `.deb` package.
- **macOS Support** — Validating and packaging native macOS builds once a macOS CI runner and signing pipeline are configured.
- **Optional License Selection** — Committing a formal `LICENSE` file once the maintainer chooses license terms.
- **ESLint Cleanup Pass** — Resolving remaining pre-existing hooks lint findings so `npm run lint:eslint` can transition from informational to blocking in CI.
- **Enhanced Accessibility & Keyboard Navigation** — Broader screen-reader annotations and keyboard-only workflows across Board and Calendar views.

Have a suggestion? Open a feature request on [GitHub Issues](https://github.com/aditya-karippadath-udai/Taskora/issues).

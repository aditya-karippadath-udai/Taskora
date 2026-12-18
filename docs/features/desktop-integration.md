# Desktop Integration

Taskora integrates natively with **Ubuntu Linux** and **Windows 10/11** through Tauri v2 plugins and custom Rust lifecycle managers (`src-tauri/src/services/desktop/` and `diagnostics/`).

## System Tray & Close Behavior

- **Tray Icon:** Shows Taskora in the system tray with quick navigation and notification pause/enabled status.
- **Close-to-Tray:** Configurable via `desktop_window_preferences` (`close_to_tray`, enabled by default) and `minimize_to_tray`.
- **Graceful Exit:** Quitting runs `PRAGMA wal_checkpoint(TRUNCATE)` so SQLite WAL frames are flushed cleanly to `taskora.db`.

## Single-Instance & Launch on Startup

- **Single Instance (`tauri-plugin-single-instance`):** Launching Taskora while it is already running focuses the existing window and forwards optional navigation arguments (`tray://navigate`) instead of opening a second process.
- **Autostart (`tauri-plugin-autostart`):** Toggle launch on system startup; passes `--minimized` so Taskora starts quietly in the tray when `start_minimized` is enabled.

## Window Geometry & Multi-Monitor Rescue

- Saves window position, size, and maximized state in `window_geometry`.
- On startup (or when a monitor is disconnected), Taskora clamps dimensions safely and rescues off-screen coordinates back onto a connected primary monitor.
- Drag-resizable sidebar width is persisted across sessions.

## Navigation, Undo & Command Palette

- **Command Palette (`Ctrl+K`):** Jump to views, projects, or actions rapidly.
- **Back / Forward Navigation History:** Move smoothly across visited routes.
- **50-Step Operation-Based Undo/Redo:** Covers task creation, updates, completion, deletion, label toggles, and project deletion with conflict checks.

## Local Diagnostics & Safe External Links

- **Health & Diagnostic Checks:** Inspect runtime info, DB schema integrity, and diagnostic logs under **Settings** (`get_app_diagnostics`, `run_diagnostic_checks`).
- **Redacted Diagnostic Bundles:** Export diagnostics (`export_diagnostic_bundle`) with sensitive secrets automatically redacted.
- **Strict External URL Validation:** External links validate strictly to `http://` or `https://` schemes and reject dangerous schemes or shell characters before opening.

## Related Pages

- [Reminders & Notifications](/features/reminders)
- [Keyboard Shortcuts](/features/keyboard-shortcuts)
- [Troubleshooting Notifications & Tray](/troubleshooting/notifications)

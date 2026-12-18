# Common Issues

Quick answers for everyday issues when using Taskora.

## Window Opens Off-Screen After Disconnecting a Monitor

Taskora saves window bounds in `window_geometry` and automatically runs multi-monitor geometry rescue at startup. If a window still appears partially off-screen after changing display scaling or disconnecting a monitor:

1. Focus Taskora from the taskbar/dock or system tray.
2. Press <kbd>Win</kbd>+<kbd>↑</kbd> (Windows) or <kbd>Super</kbd>+<kbd>↑</kbd> / <kbd>Alt</kbd>+<kbd>F10</kbd> (Ubuntu) to maximize it onto the active display.
3. Resize the window once so fresh bounds are captured.

## A Keyboard Shortcut Doesn't Trigger

- Verify focus is not inside a text input or dialog where single-key editing takes priority.
- Open **Settings → Shortcuts** to check whether the shortcut was customized or conflicts with an OS-reserved combination (Taskora flags reserved combos in `src/config/shortcuts.ts`).
- Note that global system-wide hotkeys outside Taskora are not currently registered; shortcuts operate when the Taskora window is focused.

## Natural-Language Input Creates an Unexpected Task Title or Date

- Review the live preview chips below Quick Add (<kbd>Ctrl</kbd>+<kbd>N</kbd>) before pressing <kbd>Enter</kbd>.
- If multiple projects, sections, or labels share a similar name, Taskora pauses to let you disambiguate instead of guessing.
- Vague time phrases produce a warning rather than silently assigning an arbitrary timestamp.

## A Recurring Occurrence Disappeared or Won't Regenerate

That is usually intentional: Taskora tracks completed and skipped occurrences in `task_recurrence` so repeated generation passes never recreate work you already completed or skipped. Open **Completed** to inspect or reopen a completed occurrence, or edit the recurrence series to check its end condition (`on_date` / `after_count`) and status (`active` / `paused` / `stopped`).

## Search Returns Fewer Results Than Expected

- Open **Search Settings** and check whether **Include completed tasks in search** and **Search in descriptions** match what you expect.
- Remember that soft-deleted tasks in Trash are automatically removed from the `tasks_fts` FTS5 index by SQLite triggers.
- Complex queries are validated up to **12 nesting levels** and **80 conditions**.

## Still Stuck?

1. Run **Settings → Diagnostics → Run Checks**.
2. Export a redacted diagnostic bundle if you plan to file an issue.
3. Report the issue on [GitHub Issues](https://github.com/aditya-karippadath-udai/Taskora/issues) with your OS, Taskora version (`0.1.0`), and reproduction steps.

## Related Pages

- [Installation Issues](/troubleshooting/installation)
- [Database Issues](/troubleshooting/database)
- [Notifications & Tray](/troubleshooting/notifications)
- [FAQ](/faq)

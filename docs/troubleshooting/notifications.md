# Notifications & Tray Issues

Troubleshooting steps for desktop reminders, quiet hours, autostart, and system tray icons on Linux and Windows.

## Ubuntu / GNOME System Tray Icon Is Missing

Modern GNOME desktops hide legacy AppIndicator tray icons by default. To display Taskora's tray icon:

1. Install and enable the **AppIndicator and KStatusNotifierItem Support** GNOME Shell extension (`gnome-shell-extension-appindicator`).
2. Restart GNOME Shell (or log out and back in).
3. Relaunch Taskora.

If you prefer not to use the tray, disable **Close to tray** in **Settings → Desktop / Window** so clicking the close button exits Taskora directly.

## Reminders Are Not Firing

Walk through these checks in order:

1. **Global & Task Toggles**: In **Settings → Notifications**, verify **Enable notifications** and **Task reminders** are turned on.
2. **Paused State**: Check whether notifications are temporarily paused (from the tray menu or Notification Center).
3. **Quiet Hours**: If **Quiet hours** is active, alerts are deferred until quiet hours end.
4. **Test Notification**: Click **Send Test Notification** in **Settings → Notifications** to confirm OS-level delivery works (`libnotify` on Linux, WinRT Toast on Windows).
5. **OS Do Not Disturb / Permissions**: Confirm your desktop environment or Windows Focus Assist / Notifications settings allow alerts from Taskora.
6. **App Running State**: Taskora dispatches reminders via an in-process 30-second background thread. If Taskora is fully exited rather than minimized to the tray, missed reminders are handled according to your **Missed Reminder Policy** (`deliver_immediately`, `skip_stale`, or `digest`) the next time Taskora starts.

## Duplicate or Unexpected Startup Window with Autostart

Taskora registers autostart with the **`--minimized`** argument so it starts quietly in the system tray at login. If your desktop environment does not show tray icons, use `taskora` or the application launcher to bring the main window forward (single-instance mode focuses the running instance).

## Related Pages

- [Reminders & Notifications](/features/reminders)
- [Desktop Integration](/features/desktop-integration)
- [Common Issues](/troubleshooting/common-issues)

use crate::models::DesktopCapabilities;

pub fn current_os_name() -> &'static str {
    if cfg!(target_os = "linux") {
        "linux"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "unknown"
    }
}

pub fn current_platform_capabilities() -> DesktopCapabilities {
    if cfg!(target_os = "linux") {
        DesktopCapabilities {
            platform: "Ubuntu / Linux".to_string(),
            tray_supported: true,
            close_to_tray_supported: true,
            autostart_supported: true,
            native_notification_actions_supported: false,
            single_instance_supported: true,
            notes: vec![
                "Ubuntu GNOME 24.04 displays system tray icons when AppIndicator support is active; otherwise window minimize/restore remains accessible via the taskbar.".to_string(),
                "Desktop notifications use libnotify via tauri-plugin-notification; interactive Complete/Snooze/Open controls render in Taskora's reminder host.".to_string(),
                "Launch on startup writes a per-user XDG .desktop entry without elevated privileges.".to_string(),
            ],
        }
    } else if cfg!(target_os = "windows") {
        DesktopCapabilities {
            platform: "Windows 10 / 11".to_string(),
            tray_supported: true,
            close_to_tray_supported: true,
            autostart_supported: true,
            native_notification_actions_supported: false,
            single_instance_supported: true,
            notes: vec![
                "Notifications use Windows Toast notifications via tauri-plugin-notification and respect Windows Focus Assist / Do Not Disturb.".to_string(),
                "Interactive Complete/Snooze/Open controls render in Taskora's reminder host alongside native Windows alerts.".to_string(),
                "Launch on startup registers a per-user HKCU Run entry without Administrator privileges.".to_string(),
            ],
        }
    } else {
        DesktopCapabilities {
            platform: "Desktop".to_string(),
            tray_supported: true,
            close_to_tray_supported: true,
            autostart_supported: true,
            native_notification_actions_supported: false,
            single_instance_supported: true,
            notes: vec![
                "Cross-platform Tauri v2 desktop integration enabled.".to_string(),
            ],
        }
    }
}

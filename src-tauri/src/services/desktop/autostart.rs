use tauri::AppHandle;
use tauri_plugin_autostart::ManagerExt;

use crate::database::DatabaseState;
use crate::models::{AutostartStatus, UpdateNotificationSettingsInput};
use crate::services::desktop::platform;
use crate::services::reminders::reminder_manager;
use crate::services::task_service::TaskServiceError;

fn autostart_mechanism_label() -> &'static str {
    if cfg!(target_os = "linux") {
        "Per-user XDG Autostart (~/.config/autostart)"
    } else if cfg!(target_os = "windows") {
        "Per-user Registry Run Key (HKCU)"
    } else if cfg!(target_os = "macos") {
        "Per-user LaunchAgent"
    } else {
        "OS Autostart"
    }
}

pub fn get_autostart_status(
    app: &AppHandle,
    db: &DatabaseState,
) -> Result<AutostartStatus, TaskServiceError> {
    let caps = platform::current_platform_capabilities();
    let db_enabled = reminder_manager::get_notification_settings(db)?.launch_on_startup;

    match app.autolaunch().is_enabled() {
        Ok(os_enabled) => Ok(AutostartStatus {
            supported: true,
            enabled: os_enabled,
            platform: caps.platform,
            mechanism: autostart_mechanism_label().to_string(),
            note: if os_enabled != db_enabled {
                Some("Autostart preference synced with OS startup configuration.".to_string())
            } else {
                None
            },
        }),
        Err(err) => Ok(AutostartStatus {
            supported: false,
            enabled: db_enabled,
            platform: caps.platform,
            mechanism: autostart_mechanism_label().to_string(),
            note: Some(format!("OS autostart unavailable in current environment: {err}")),
        }),
    }
}

pub fn set_autostart(
    app: &AppHandle,
    db: &DatabaseState,
    enabled: bool,
) -> Result<AutostartStatus, TaskServiceError> {
    let caps = platform::current_platform_capabilities();
    let os_result = if enabled {
        let already = app.autolaunch().is_enabled().unwrap_or(false);
        if already {
            Ok(())
        } else {
            app.autolaunch().enable()
        }
    } else {
        let currently = app.autolaunch().is_enabled().unwrap_or(false);
        if currently {
            app.autolaunch().disable()
        } else {
            Ok(())
        }
    };

    if let Err(err) = os_result {
        return Err(TaskServiceError::Validation(format!(
            "Could not update OS startup preference ({}): {err}",
            autostart_mechanism_label()
        )));
    }

    reminder_manager::update_notification_settings(
        db,
        UpdateNotificationSettingsInput {
            launch_on_startup: Some(enabled),
            ..Default::default()
        },
    )?;

    let verified = app.autolaunch().is_enabled().unwrap_or(enabled);
    Ok(AutostartStatus {
        supported: true,
        enabled: verified,
        platform: caps.platform,
        mechanism: autostart_mechanism_label().to_string(),
        note: None,
    })
}

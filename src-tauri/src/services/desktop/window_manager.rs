use chrono::Utc;
use rusqlite::{params, OptionalExtension};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Position, Runtime, Size, WebviewWindow};

use crate::database::{DatabaseError, DatabaseState};
use crate::models::{
    NotificationCloseBehavior, SaveWindowGeometryInput, SavedWindowGeometry,
    UpdateNotificationSettingsInput, UpdateWindowPreferencesInput, WindowPreferences,
};
use crate::services::desktop::tray::{self, AppTrayState};
use crate::services::reminders::reminder_manager;

pub const MIN_WINDOW_WIDTH: u32 = 720;
pub const MIN_WINDOW_HEIGHT: u32 = 520;
pub const DEFAULT_WINDOW_WIDTH: u32 = 1280;
pub const DEFAULT_WINDOW_HEIGHT: u32 = 820;
pub const MAX_WINDOW_WIDTH: u32 = 7680;
pub const MAX_WINDOW_HEIGHT: u32 = 4320;
const MIN_VISIBLE_OVERLAP_PX: i32 = 140;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MonitorBounds {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub is_primary: bool,
}

pub fn clamp_dimensions(width: u32, height: u32, max_w: Option<u32>, max_h: Option<u32>) -> (u32, u32) {
    let cap_w = max_w.unwrap_or(MAX_WINDOW_WIDTH).clamp(MIN_WINDOW_WIDTH, MAX_WINDOW_WIDTH);
    let cap_h = max_h.unwrap_or(MAX_WINDOW_HEIGHT).clamp(MIN_WINDOW_HEIGHT, MAX_WINDOW_HEIGHT);
    (
        width.clamp(MIN_WINDOW_WIDTH, cap_w),
        height.clamp(MIN_WINDOW_HEIGHT, cap_h),
    )
}

/// Validates saved window geometry against currently connected displays.
/// Rescues off-screen or disconnected-monitor positions onto a visible monitor safely.
pub fn validate_geometry_against_monitors(
    candidate: &SavedWindowGeometry,
    monitors: &[MonitorBounds],
) -> SavedWindowGeometry {
    if monitors.is_empty() {
        let (width, height) = clamp_dimensions(candidate.width, candidate.height, None, None);
        return SavedWindowGeometry {
            x: candidate.x.max(0),
            y: candidate.y.max(0),
            width,
            height,
            is_maximized: candidate.is_maximized,
            monitor_name: candidate.monitor_name.clone(),
            updated_at: candidate.updated_at.clone(),
        };
    }

    let primary = monitors
        .iter()
        .find(|m| m.is_primary)
        .copied()
        .unwrap_or(monitors[0]);

    let (mut width, mut height) = clamp_dimensions(candidate.width, candidate.height, None, None);
    let mut x = candidate.x;
    let mut y = candidate.y;

    let mut matched_monitor: Option<MonitorBounds> = None;
    for monitor in monitors {
        let mon_right = monitor.x.saturating_add(monitor.width as i32);
        let mon_bottom = monitor.y.saturating_add(monitor.height as i32);
        let win_right = x.saturating_add(width as i32);
        let win_bottom = y.saturating_add(height as i32);

        let overlap_w = win_right.min(mon_right) - x.max(monitor.x);
        let overlap_h = win_bottom.min(mon_bottom) - y.max(monitor.y);

        // Titlebar top must also be reasonably accessible
        let top_visible = y >= monitor.y.saturating_sub(24) && y <= mon_bottom - 80;
        if overlap_w >= MIN_VISIBLE_OVERLAP_PX && overlap_h >= MIN_VISIBLE_OVERLAP_PX && top_visible {
            matched_monitor = Some(*monitor);
            break;
        }
    }

    let target_monitor = matched_monitor.unwrap_or(primary);
    let (clamped_w, clamped_h) = clamp_dimensions(
        width,
        height,
        Some(target_monitor.width),
        Some(target_monitor.height),
    );
    width = clamped_w;
    height = clamped_h;

    if matched_monitor.is_none() {
        let offset_x = ((target_monitor.width as i32 - width as i32) / 2).max(0);
        let offset_y = ((target_monitor.height as i32 - height as i32) / 2).max(0);
        x = target_monitor.x.saturating_add(offset_x);
        y = target_monitor.y.saturating_add(offset_y);
    }

    SavedWindowGeometry {
        x,
        y,
        width,
        height,
        is_maximized: candidate.is_maximized,
        monitor_name: candidate.monitor_name.clone(),
        updated_at: candidate.updated_at.clone(),
    }
}

pub fn get_window_preferences(db: &DatabaseState) -> Result<WindowPreferences, DatabaseError> {
    db.with_connection(|conn| {
        let existing = conn
            .query_row(
                "SELECT id, start_maximized, minimize_to_tray, close_to_tray,
                        remember_window_position, start_minimized, confirm_before_exit, updated_at
                 FROM desktop_window_preferences
                 WHERE id = 'default'",
                [],
                |row| {
                    Ok(WindowPreferences {
                        id: row.get(0)?,
                        start_maximized: row.get::<_, i64>(1)? != 0,
                        minimize_to_tray: row.get::<_, i64>(2)? != 0,
                        close_to_tray: row.get::<_, i64>(3)? != 0,
                        remember_window_position: row.get::<_, i64>(4)? != 0,
                        start_minimized: row.get::<_, i64>(5)? != 0,
                        confirm_before_exit: row.get::<_, i64>(6)? != 0,
                        updated_at: row.get(7)?,
                    })
                },
            )
            .optional()?;

        if let Some(prefs) = existing {
            return Ok(prefs);
        }

        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT OR IGNORE INTO desktop_window_preferences (id, updated_at) VALUES ('default', ?1)",
            params![now],
        )?;
        Ok(WindowPreferences {
            id: "default".to_string(),
            start_maximized: false,
            minimize_to_tray: false,
            close_to_tray: true,
            remember_window_position: true,
            start_minimized: false,
            confirm_before_exit: false,
            updated_at: now,
        })
    })
}

pub fn update_window_preferences(
    db: &DatabaseState,
    input: UpdateWindowPreferencesInput,
) -> Result<WindowPreferences, DatabaseError> {
    let current = get_window_preferences(db)?;
    let now = Utc::now().to_rfc3339();

    let next = WindowPreferences {
        id: "default".to_string(),
        start_maximized: input.start_maximized.unwrap_or(current.start_maximized),
        minimize_to_tray: input.minimize_to_tray.unwrap_or(current.minimize_to_tray),
        close_to_tray: input.close_to_tray.unwrap_or(current.close_to_tray),
        remember_window_position: input
            .remember_window_position
            .unwrap_or(current.remember_window_position),
        start_minimized: input.start_minimized.unwrap_or(current.start_minimized),
        confirm_before_exit: input.confirm_before_exit.unwrap_or(current.confirm_before_exit),
        updated_at: now.clone(),
    };

    db.with_connection::<_, _, DatabaseError>(|conn| {
        conn.execute(
            "INSERT INTO desktop_window_preferences (
                id, start_maximized, minimize_to_tray, close_to_tray,
                remember_window_position, start_minimized, confirm_before_exit, updated_at
             ) VALUES ('default', ?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(id) DO UPDATE SET
                start_maximized = excluded.start_maximized,
                minimize_to_tray = excluded.minimize_to_tray,
                close_to_tray = excluded.close_to_tray,
                remember_window_position = excluded.remember_window_position,
                start_minimized = excluded.start_minimized,
                confirm_before_exit = excluded.confirm_before_exit,
                updated_at = excluded.updated_at",
            params![
                i64::from(next.start_maximized),
                i64::from(next.minimize_to_tray),
                i64::from(next.close_to_tray),
                i64::from(next.remember_window_position),
                i64::from(next.start_minimized),
                i64::from(next.confirm_before_exit),
                now,
            ],
        )?;
        Ok(())
    })?;

    if let Some(close_to_tray) = input.close_to_tray {
        let _ = reminder_manager::update_notification_settings(
            db,
            UpdateNotificationSettingsInput {
                close_behavior: Some(if close_to_tray {
                    NotificationCloseBehavior::MinimizeToTray
                } else {
                    NotificationCloseBehavior::Exit
                }),
                ..Default::default()
            },
        );
    }

    Ok(next)
}

pub fn get_saved_window_geometry(db: &DatabaseState) -> Result<Option<SavedWindowGeometry>, DatabaseError> {
    db.with_connection(|conn| {
        conn.query_row(
            "SELECT x, y, width, height, is_maximized, monitor_name, updated_at
             FROM window_geometry
             WHERE id = 'main'",
            [],
            |row| {
                Ok(SavedWindowGeometry {
                    x: row.get(0)?,
                    y: row.get(1)?,
                    width: row.get::<_, i64>(2)?.max(MIN_WINDOW_WIDTH as i64) as u32,
                    height: row.get::<_, i64>(3)?.max(MIN_WINDOW_HEIGHT as i64) as u32,
                    is_maximized: row.get::<_, i64>(4)? != 0,
                    monitor_name: row.get(5)?,
                    updated_at: row.get(6)?,
                })
            },
        )
        .optional()
        .map_err(DatabaseError::from)
    })
}

pub fn save_window_geometry(
    db: &DatabaseState,
    input: SaveWindowGeometryInput,
) -> Result<SavedWindowGeometry, DatabaseError> {
    let (width, height) = clamp_dimensions(input.width, input.height, None, None);
    let now = Utc::now().to_rfc3339();
    db.with_connection(|conn| {
        conn.execute(
            "INSERT INTO window_geometry (id, x, y, width, height, is_maximized, monitor_name, updated_at)
             VALUES ('main', ?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(id) DO UPDATE SET
                x = excluded.x,
                y = excluded.y,
                width = excluded.width,
                height = excluded.height,
                is_maximized = excluded.is_maximized,
                monitor_name = excluded.monitor_name,
                updated_at = excluded.updated_at",
            params![
                input.x,
                input.y,
                width as i64,
                height as i64,
                i64::from(input.is_maximized),
                input.monitor_name,
                now,
            ],
        )?;
        Ok(SavedWindowGeometry {
            x: input.x,
            y: input.y,
            width,
            height,
            is_maximized: input.is_maximized,
            monitor_name: input.monitor_name,
            updated_at: now,
        })
    })
}

pub fn capture_window_geometry<R: Runtime>(
    window: &WebviewWindow<R>,
    db: &DatabaseState,
) -> Result<(), DatabaseError> {
    let prefs = get_window_preferences(db)?;
    if !prefs.remember_window_position {
        return Ok(());
    }
    let is_maximized = window.is_maximized().unwrap_or(false);
    let position = window.outer_position().unwrap_or(PhysicalPosition::new(80, 60));
    let size = window
        .inner_size()
        .unwrap_or(PhysicalSize::new(DEFAULT_WINDOW_WIDTH, DEFAULT_WINDOW_HEIGHT));
    let monitor_name = window
        .current_monitor()
        .ok()
        .flatten()
        .and_then(|m| m.name().cloned());

    // Avoid storing minimized/tiny taskbar coordinates (e.g. -32000 on Windows)
    if position.x < -16000 || position.y < -16000 {
        return Ok(());
    }
    if size.width < 320 || size.height < 240 {
        return Ok(());
    }

    let _ = save_window_geometry(
        db,
        SaveWindowGeometryInput {
            x: position.x,
            y: position.y,
            width: size.width,
            height: size.height,
            is_maximized,
            monitor_name,
        },
    )?;
    Ok(())
}

pub fn apply_startup_window_state<R: Runtime>(
    app: &AppHandle<R>,
    db: &DatabaseState,
    launched_minimized_flag: bool,
) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    let prefs = get_window_preferences(db).unwrap_or(WindowPreferences {
        id: "default".to_string(),
        start_maximized: false,
        minimize_to_tray: false,
        close_to_tray: true,
        remember_window_position: true,
        start_minimized: false,
        confirm_before_exit: false,
        updated_at: Utc::now().to_rfc3339(),
    });

    if prefs.remember_window_position {
        if let Ok(Some(saved)) = get_saved_window_geometry(db) {
            let monitors = collect_monitor_bounds(&window);
            let validated = validate_geometry_against_monitors(&saved, &monitors);
            let _ = window.set_size(Size::Physical(PhysicalSize::new(
                validated.width,
                validated.height,
            )));
            let _ = window.set_position(Position::Physical(PhysicalPosition::new(
                validated.x,
                validated.y,
            )));
            if validated.is_maximized || prefs.start_maximized {
                let _ = window.maximize();
            }
        } else if prefs.start_maximized {
            let _ = window.maximize();
        }
    } else if prefs.start_maximized {
        let _ = window.maximize();
    }

    if launched_minimized_flag || prefs.start_minimized {
        if prefs.minimize_to_tray || prefs.close_to_tray {
            let _ = window.hide();
        } else {
            let _ = window.minimize();
        }
    } else {
        let _ = window.show();
    }
}

fn collect_monitor_bounds<R: Runtime>(window: &WebviewWindow<R>) -> Vec<MonitorBounds> {
    let primary_name = window
        .primary_monitor()
        .ok()
        .flatten()
        .and_then(|m| m.name().cloned());

    let Ok(monitors) = window.available_monitors() else {
        return Vec::new();
    };

    monitors
        .into_iter()
        .enumerate()
        .map(|(idx, m)| {
            let pos = m.position();
            let size = m.size();
            let is_primary = match (&primary_name, m.name()) {
                (Some(p), Some(n)) => p == n,
                _ => idx == 0,
            };
            MonitorBounds {
                x: pos.x,
                y: pos.y,
                width: size.width,
                height: size.height,
                is_primary,
            }
        })
        .collect()
}

pub fn handle_window_minimize<R: Runtime>(app: &AppHandle<R>, db: &DatabaseState) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window not found".to_string())?;
    let prefs = get_window_preferences(db).map_err(|e| e.to_string())?;
    if prefs.minimize_to_tray {
        window.hide().map_err(|e| e.to_string())?;
    } else {
        window.minimize().map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn handle_window_toggle_maximize<R: Runtime>(app: &AppHandle<R>) -> Result<bool, String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window not found".to_string())?;
    let maximized = window.is_maximized().unwrap_or(false);
    if maximized {
        window.unmaximize().map_err(|e| e.to_string())?;
        Ok(false)
    } else {
        window.maximize().map_err(|e| e.to_string())?;
        Ok(true)
    }
}

pub fn handle_close_requested<R: Runtime>(
    window: &tauri::Window<R>,
    api: &tauri::WindowEvent,
) {
    let tauri::WindowEvent::CloseRequested { api: close_api, .. } = api else {
        return;
    };

    let app_handle = window.app_handle();
    if let Some(tray_state) = app_handle.try_state::<AppTrayState<R>>() {
        if tray_state.is_exiting() {
            return;
        }
    }

    if let Some(db) = app_handle.try_state::<DatabaseState>() {
        if let Some(webview_window) = app_handle.get_webview_window("main") {
            let _ = capture_window_geometry(&webview_window, db.inner());
        }

        let prefs = get_window_preferences(db.inner()).ok();
        let notif_close = reminder_manager::get_notification_settings(db.inner())
            .map(|s| s.close_behavior == NotificationCloseBehavior::MinimizeToTray)
            .unwrap_or(true);

        let should_tray = prefs.as_ref().map(|p| p.close_to_tray).unwrap_or(notif_close);
        if should_tray {
            close_api.prevent_close();
            let _ = window.hide();
            return;
        }

        if prefs.as_ref().map(|p| p.confirm_before_exit).unwrap_or(false) {
            close_api.prevent_close();
            let _ = app_handle.emit("desktop://confirm-exit", ());
        }
    }
}

pub fn parse_single_instance_route(args: &[String]) -> Option<String> {
    const ALLOWED_PREFIXES: &[&str] = &[
        "/",
        "/inbox",
        "/today",
        "/upcoming",
        "/anytime",
        "/completed",
        "/projects",
        "/labels",
        "/favorites",
        "/filters",
        "/search",
        "/settings",
        "/productivity",
        "/data-management",
    ];

    for arg in args.iter().skip(1) {
        let candidate = if let Some(rest) = arg.strip_prefix("--route=") {
            Some(rest.trim())
        } else if let Some(rest) = arg.strip_prefix("taskora://") {
            Some(rest.trim())
        } else {
            None
        };

        if let Some(raw) = candidate {
            let normalized = if raw.starts_with('/') {
                raw.to_string()
            } else {
                format!("/{raw}")
            };
            if ALLOWED_PREFIXES
                .iter()
                .any(|prefix| normalized == *prefix || normalized.starts_with(&format!("{prefix}/")))
            {
                return Some(normalized);
            }
        }
    }
    None
}

pub fn perform_graceful_shutdown<R: Runtime>(app: &AppHandle<R>) {
    if let Some(tray_state) = app.try_state::<AppTrayState<R>>() {
        tray_state.mark_exiting();
    }
    if let Some(scheduler) = app.try_state::<crate::services::reminders::scheduler::ReminderSchedulerHandle>() {
        scheduler.stop();
    }
    if let Some(backup_scheduler) =
        app.try_state::<crate::services::backup::backup_scheduler::BackupSchedulerHandle>()
    {
        backup_scheduler.stop();
    }
    if let Some(db) = app.try_state::<DatabaseState>() {
        if let Some(window) = app.get_webview_window("main") {
            let _ = capture_window_geometry(&window, db.inner());
        }
        db.flush_for_exit();
    }
}

pub fn exit_application_cleanly<R: Runtime>(app: &AppHandle<R>) {
    perform_graceful_shutdown(app);
    tray::sync_tray_pause_label(app, false);
    app.exit(0);
}

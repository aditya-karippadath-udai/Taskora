use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Runtime};

use crate::database::DatabaseState;
use crate::services::reminders::reminder_manager;
use crate::services::task_service::TaskServiceError;

pub const TRAY_ID: &str = "taskora-main-tray";

pub struct AppTrayState<R: Runtime> {
    pause_item: Mutex<Option<MenuItem<R>>>,
    should_exit: AtomicBool,
}

impl<R: Runtime> AppTrayState<R> {
    pub fn new() -> Self {
        Self {
            pause_item: Mutex::new(None),
            should_exit: AtomicBool::new(false),
        }
    }

    pub fn set_pause_item(&self, item: MenuItem<R>) {
        if let Ok(mut guard) = self.pause_item.lock() {
            *guard = Some(item);
        }
    }

    pub fn set_paused_label(&self, paused: bool) {
        if let Ok(guard) = self.pause_item.lock() {
            if let Some(ref item) = *guard {
                let label = if paused {
                    "Resume Notifications"
                } else {
                    "Pause Notifications"
                };
                let _ = item.set_text(label);
            }
        }
    }

    pub fn mark_exiting(&self) {
        self.should_exit.store(true, Ordering::SeqCst);
    }

    pub fn is_exiting(&self) -> bool {
        self.should_exit.load(Ordering::SeqCst)
    }
}

pub fn restore_main_window<R: Runtime>(app: &AppHandle<R>) -> Result<(), TaskServiceError> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| TaskServiceError::NotFound("Main application window not found.".to_string()))?;
    let _ = window.unminimize();
    window
        .show()
        .map_err(|err| TaskServiceError::Validation(format!("Failed to show window: {err}")))?;
    let _ = window.set_focus();
    Ok(())
}

pub fn minimize_to_tray<R: Runtime>(app: &AppHandle<R>) -> Result<(), TaskServiceError> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| TaskServiceError::NotFound("Main application window not found.".to_string()))?;
    window
        .hide()
        .map_err(|err| TaskServiceError::Validation(format!("Failed to hide window to tray: {err}")))?;
    Ok(())
}

pub fn sync_tray_pause_label<R: Runtime>(app: &AppHandle<R>, paused: bool) {
    if let Some(tray_state) = app.try_state::<AppTrayState<R>>() {
        tray_state.set_paused_label(paused);
    }
}

pub fn setup_tray(app: &AppHandle, initial_paused: bool, notifications_enabled: bool) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "tray_open", "Open Taskora", true, None::<&str>)?;
    let quick_add_item =
        MenuItem::with_id(app, "tray_quick_add", "Quick Add Task", true, None::<&str>)?;
    let inbox_item = MenuItem::with_id(app, "tray_inbox", "Inbox", true, None::<&str>)?;
    let today_item = MenuItem::with_id(app, "tray_today", "Today's Tasks", true, None::<&str>)?;
    let upcoming_item =
        MenuItem::with_id(app, "tray_upcoming", "Upcoming Tasks", true, None::<&str>)?;
    let pause_label = if initial_paused {
        "Resume Notifications"
    } else {
        "Pause Notifications"
    };
    let pause_item = MenuItem::with_id(
        app,
        "tray_toggle_pause",
        pause_label,
        notifications_enabled,
        None::<&str>,
    )?;
    let settings_item = MenuItem::with_id(app, "tray_settings", "Settings", true, None::<&str>)?;
    let exit_item = MenuItem::with_id(app, "tray_exit", "Exit", true, None::<&str>)?;

    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let sep3 = PredefinedMenuItem::separator(app)?;

    let menu = Menu::with_items(
        app,
        &[
            &open_item,
            &quick_add_item,
            &sep1,
            &inbox_item,
            &today_item,
            &upcoming_item,
            &sep2,
            &pause_item,
            &settings_item,
            &sep3,
            &exit_item,
        ],
    )?;

    if let Some(tray_state) = app.try_state::<AppTrayState<tauri::Wry>>() {
        tray_state.set_pause_item(pause_item);
    }

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("Taskora")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let _ = restore_main_window(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| match event.id.as_ref() {
            "tray_open" => {
                let _ = restore_main_window(app);
            }
            "tray_quick_add" => {
                let _ = restore_main_window(app);
                let _ = app.emit("tray://quick-add", ());
            }
            "tray_inbox" => {
                let _ = restore_main_window(app);
                let _ = app.emit("tray://navigate", "/inbox");
            }
            "tray_today" => {
                let _ = restore_main_window(app);
                let _ = app.emit("tray://navigate", "/today");
            }
            "tray_upcoming" => {
                let _ = restore_main_window(app);
                let _ = app.emit("tray://navigate", "/upcoming");
            }
            "tray_settings" => {
                let _ = restore_main_window(app);
                let _ = app.emit("tray://navigate", "/settings");
            }
            "tray_toggle_pause" => {
                if let Some(db) = app.try_state::<DatabaseState>() {
                    if let Ok(current) = reminder_manager::get_notification_settings(db.inner()) {
                        let next = if current.notifications_paused {
                            reminder_manager::resume_all_notifications(db.inner())
                        } else {
                            reminder_manager::pause_all_notifications(db.inner(), None)
                        };
                        if let Ok(updated) = next {
                            sync_tray_pause_label(app, updated.notifications_paused);
                            let _ = app.emit("reminder://updated", "settings");
                        }
                    }
                }
            }
            "tray_exit" => {
                crate::services::desktop::window_manager::exit_application_cleanly(app);
            }
            _ => {}
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    builder.build(app)?;
    Ok(())
}

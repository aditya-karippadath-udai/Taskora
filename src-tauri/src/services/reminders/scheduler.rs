use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Manager};

use crate::database::DatabaseState;
use crate::services::reminders::notification_dispatcher;

pub const DEFAULT_SCHEDULER_POLL_SECONDS: u64 = 30;

pub struct ReminderSchedulerHandle {
    stop_flag: Arc<AtomicBool>,
}

impl ReminderSchedulerHandle {
    pub fn stop(&self) {
        self.stop_flag.store(true, Ordering::SeqCst);
    }
}

impl Drop for ReminderSchedulerHandle {
    fn drop(&mut self) {
        self.stop();
    }
}

/// Starts a single centralized background polling thread for reminder evaluation & dispatch.
/// Avoids creating per-reminder OS timers and naturally survives clock/suspend jumps cleanly.
pub fn start_centralized_scheduler(app_handle: AppHandle) -> ReminderSchedulerHandle {
    let stop_flag = Arc::new(AtomicBool::new(false));
    let worker_stop = Arc::clone(&stop_flag);

    thread::spawn(move || {
        // Immediate startup pass for missed-reminder recovery
        if let Some(db) = app_handle.try_state::<DatabaseState>() {
            let _ = notification_dispatcher::dispatch_due_reminders_with_now(
                Some(&app_handle),
                db.inner(),
                None,
            );
        }

        while !worker_stop.load(Ordering::SeqCst) {
            for _ in 0..DEFAULT_SCHEDULER_POLL_SECONDS {
                if worker_stop.load(Ordering::SeqCst) {
                    return;
                }
                thread::sleep(Duration::from_secs(1));
            }

            if worker_stop.load(Ordering::SeqCst) {
                return;
            }

            if let Some(db) = app_handle.try_state::<DatabaseState>() {
                let _ = notification_dispatcher::dispatch_due_reminders_with_now(
                    Some(&app_handle),
                    db.inner(),
                    None,
                );
            }
        }
    });

    ReminderSchedulerHandle { stop_flag }
}

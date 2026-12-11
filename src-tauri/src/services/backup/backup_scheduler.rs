use chrono::{DateTime, Utc};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Manager};

use crate::database::DatabaseState;
use crate::models::{BackupType, CreateBackupInput};
use crate::services::backup::backup_manager::{cleanup_old_backups, get_backup_settings};
use crate::services::backup::backup_service;

pub struct BackupSchedulerHandle {
    stop_flag: Arc<AtomicBool>,
}

impl BackupSchedulerHandle {
    pub fn stop(&self) {
        self.stop_flag.store(true, Ordering::SeqCst);
    }
}

impl Drop for BackupSchedulerHandle {
    fn drop(&mut self) {
        self.stop();
    }
}

pub fn evaluate_and_run_scheduled_backup(
    app_handle: Option<&AppHandle>,
    db: &DatabaseState,
) -> Result<bool, String> {
    let settings = get_backup_settings(db)?;
    if !settings.auto_backup_enabled {
        return Ok(false);
    }

    let is_due = match settings.next_scheduled_backup_at.as_deref() {
        Some(ts) => DateTime::parse_from_rfc3339(ts)
            .map(|dt| dt.with_timezone(&Utc) <= Utc::now())
            .unwrap_or(true),
        None => true,
    };

    if !is_due {
        return Ok(false);
    }

    let _created = backup_service::create_backup(
        app_handle,
        db,
        CreateBackupInput {
            backup_type: BackupType::Automatic,
            destination_path: settings.destination_dir.clone(),
            custom_name: Some(format!(
                "taskora-auto-{}",
                Utc::now().format("%Y%m%d-%H%M%S")
            )),
            password: None,
            notes: Some("Scheduled automatic backup".to_string()),
        },
    )?;

    let _ = cleanup_old_backups(db);
    Ok(true)
}

pub fn start_backup_scheduler(app_handle: AppHandle) -> BackupSchedulerHandle {
    let stop_flag = Arc::new(AtomicBool::new(false));
    let worker_stop = Arc::clone(&stop_flag);

    thread::spawn(move || {
        // Missed-backup check on startup after brief delay
        thread::sleep(Duration::from_secs(3));
        if worker_stop.load(Ordering::SeqCst) {
            return;
        }
        if let Some(db) = app_handle.try_state::<DatabaseState>() {
            let _ = evaluate_and_run_scheduled_backup(Some(&app_handle), db.inner());
        }

        while !worker_stop.load(Ordering::SeqCst) {
            for _ in 0..60 {
                if worker_stop.load(Ordering::SeqCst) {
                    return;
                }
                thread::sleep(Duration::from_secs(1));
            }
            if worker_stop.load(Ordering::SeqCst) {
                return;
            }
            if let Some(db) = app_handle.try_state::<DatabaseState>() {
                let _ = evaluate_and_run_scheduled_backup(Some(&app_handle), db.inner());
            }
        }
    });

    BackupSchedulerHandle { stop_flag }
}

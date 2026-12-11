use chrono::Utc;
use std::fs;
use std::path::PathBuf;

use crate::database::DatabaseState;
use crate::models::{BackupRecord, BackupType, CreateBackupInput};
use crate::services::backup::backup_manifest::default_backup_dir_for_db;
use crate::services::backup::backup_service;

pub struct SafetyBackupArtifacts {
    pub raw_sqlite_path: PathBuf,
    pub archive_record: Option<BackupRecord>,
}

/// Creates a verified safety backup of the active database before destructive restore operations.
pub fn create_safety_backup(db: &DatabaseState) -> Result<SafetyBackupArtifacts, String> {
    let backup_dir = default_backup_dir_for_db(db.db_path());
    fs::create_dir_all(&backup_dir)
        .map_err(|e| format!("Failed creating safety backup directory: {e}"))?;

    let ts = Utc::now().format("%Y%m%d-%H%M%S");
    let raw_sqlite_path = backup_dir.join(format!("safety-pre-restore-{ts}.sqlite"));

    db.backup_online_to_file(&raw_sqlite_path, |_, _| {})
        .map_err(|e| format!("Failed creating pre-restore safety snapshot: {e}"))?;

    let archive_record = backup_service::create_backup(
        None,
        db,
        CreateBackupInput {
            backup_type: BackupType::Safety,
            destination_path: Some(backup_dir.to_string_lossy().to_string()),
            custom_name: Some(format!("safety-pre-restore-{ts}")),
            password: None,
            notes: Some("Automatic safety backup created prior to restore".to_string()),
        },
    )
    .ok();

    Ok(SafetyBackupArtifacts {
        raw_sqlite_path,
        archive_record,
    })
}

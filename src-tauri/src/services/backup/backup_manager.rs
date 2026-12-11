use chrono::Utc;
use rusqlite::params;
use std::fs;
use std::path::{Path, PathBuf};

use crate::database::migrations::CURRENT_SCHEMA_VERSION;
use crate::database::DatabaseState;
use crate::models::{
    BackupDiagnosticsInfo, BackupFrequency, BackupRecord, BackupRetentionPolicy, BackupSettings,
    BackupStatus, BackupType, CleanupBackupsResult, UpdateBackupSettingsInput,
};
use crate::services::backup::backup_manifest::default_backup_dir_for_db;

pub fn get_backup_settings(db: &DatabaseState) -> Result<BackupSettings, String> {
    let default_dir = default_backup_dir_for_db(db.db_path())
        .to_string_lossy()
        .to_string();

    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        conn.query_row(
            "SELECT id, auto_backup_enabled, frequency, preferred_time, destination_dir,
                    retention_policy, backup_before_migration, backup_before_update,
                    include_attachments, last_backup_at, last_backup_status,
                    last_backup_error, next_scheduled_backup_at, updated_at
             FROM backup_settings WHERE id = 'default'",
            [],
            |row| {
                let auto_enabled: i64 = row.get(1)?;
                let freq_str: String = row.get(2)?;
                let ret_str: String = row.get(5)?;
                let pre_mig: i64 = row.get(6)?;
                let pre_upd: i64 = row.get(7)?;
                let inc_att: i64 = row.get(8)?;
                Ok(BackupSettings {
                    id: row.get(0)?,
                    auto_backup_enabled: auto_enabled != 0,
                    frequency: BackupFrequency::from_db(&freq_str),
                    preferred_time: row.get(3)?,
                    destination_dir: row.get(4)?,
                    retention_policy: BackupRetentionPolicy::from_db(&ret_str),
                    backup_before_migration: pre_mig != 0,
                    backup_before_update: pre_upd != 0,
                    include_attachments: inc_att != 0,
                    last_backup_at: row.get(9)?,
                    last_backup_status: row.get(10)?,
                    last_backup_error: row.get(11)?,
                    next_scheduled_backup_at: row.get(12)?,
                    updated_at: row.get(13)?,
                    default_backup_dir: default_dir.clone(),
                })
            },
        )
        .map_err(crate::database::DatabaseError::Sqlite)
    })
    .map_err(|e| e.to_string())
}

pub fn update_backup_settings(
    db: &DatabaseState,
    input: UpdateBackupSettingsInput,
) -> Result<BackupSettings, String> {
    let current = get_backup_settings(db)?;
    let now = Utc::now().to_rfc3339();
    let auto_enabled = input.auto_backup_enabled.unwrap_or(current.auto_backup_enabled);
    let frequency = input.frequency.unwrap_or(current.frequency);
    let preferred_time = input
        .preferred_time
        .map(|s| s.trim().to_string())
        .filter(|s| s.len() == 5 && s.as_bytes()[2] == b':')
        .unwrap_or(current.preferred_time);
    let destination_dir = match input.destination_dir {
        Some(opt) => opt.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
        None => current.destination_dir,
    };
    let retention_policy = input.retention_policy.unwrap_or(current.retention_policy);
    let backup_before_migration = input
        .backup_before_migration
        .unwrap_or(current.backup_before_migration);
    let backup_before_update = input
        .backup_before_update
        .unwrap_or(current.backup_before_update);
    let include_attachments = input
        .include_attachments
        .unwrap_or(current.include_attachments);

    let next_scheduled = if auto_enabled {
        Some(compute_next_scheduled_iso(frequency, &preferred_time))
    } else {
        None
    };

    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        conn.execute(
            "UPDATE backup_settings
             SET auto_backup_enabled = ?1,
                 frequency = ?2,
                 preferred_time = ?3,
                 destination_dir = ?4,
                 retention_policy = ?5,
                 backup_before_migration = ?6,
                 backup_before_update = ?7,
                 include_attachments = ?8,
                 next_scheduled_backup_at = ?9,
                 updated_at = ?10
             WHERE id = 'default'",
            params![
                if auto_enabled { 1 } else { 0 },
                frequency.as_str(),
                preferred_time,
                destination_dir,
                retention_policy.as_str(),
                if backup_before_migration { 1 } else { 0 },
                if backup_before_update { 1 } else { 0 },
                if include_attachments { 1 } else { 0 },
                next_scheduled,
                now,
            ],
        )?;
        Ok(())
    })
    .map_err(|e| e.to_string())?;

    get_backup_settings(db)
}

pub fn compute_next_scheduled_iso(frequency: BackupFrequency, _preferred_time: &str) -> String {
    let now = Utc::now();
    let days = match frequency {
        BackupFrequency::Daily => 1,
        BackupFrequency::Weekly => 7,
        BackupFrequency::Monthly => 30,
    };
    (now + chrono::Duration::days(days)).to_rfc3339()
}

pub fn list_backups(db: &DatabaseState) -> Result<Vec<BackupRecord>, String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, name, file_name, file_path, backup_type, is_encrypted, size_bytes,
                    schema_version, app_version, platform, status, checksum_sha256, notes, created_at
             FROM backup_history
             ORDER BY created_at DESC",
        )?;
        let rows = stmt.query_map([], |row| {
            let file_path: String = row.get(3)?;
            let b_type: String = row.get(4)?;
            let enc: i64 = row.get(5)?;
            let status_str: String = row.get(10)?;
            Ok(BackupRecord {
                id: row.get(0)?,
                name: row.get(1)?,
                file_name: row.get(2)?,
                exists_on_disk: Path::new(&file_path).exists(),
                file_path,
                backup_type: BackupType::from_db(&b_type),
                is_encrypted: enc != 0,
                size_bytes: row.get(6)?,
                schema_version: row.get(7)?,
                app_version: row.get(8)?,
                platform: row.get(9)?,
                status: BackupStatus::from_db(&status_str),
                checksum_sha256: row.get(11)?,
                notes: row.get(12)?,
                created_at: row.get(13)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(crate::database::DatabaseError::Sqlite)
    })
    .map_err(|e| e.to_string())
}

pub fn insert_backup_record(db: &DatabaseState, record: &BackupRecord) -> Result<(), String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        conn.execute(
            "INSERT INTO backup_history (
                id, name, file_name, file_path, backup_type, is_encrypted, size_bytes,
                schema_version, app_version, platform, status, checksum_sha256, notes, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
            params![
                record.id,
                record.name,
                record.file_name,
                record.file_path,
                record.backup_type.as_str(),
                if record.is_encrypted { 1 } else { 0 },
                record.size_bytes,
                record.schema_version,
                record.app_version,
                record.platform,
                record.status.as_str(),
                record.checksum_sha256,
                record.notes,
                record.created_at,
            ],
        )?;
        Ok(())
    })
    .map_err(|e| e.to_string())
}

pub fn delete_backup(
    db: &DatabaseState,
    backup_id: &str,
    delete_file_on_disk: bool,
) -> Result<(), String> {
    let target: Option<String> = db
        .with_connection::<_, _, crate::database::DatabaseError>(|conn| {
            let path = conn
                .query_row(
                    "SELECT file_path FROM backup_history WHERE id = ?1",
                    params![backup_id],
                    |row| row.get::<_, String>(0),
                )
                .ok();
            conn.execute("DELETE FROM backup_history WHERE id = ?1", params![backup_id])?;
            Ok(path)
        })
        .map_err(|e| e.to_string())?;

    if delete_file_on_disk {
        if let Some(path_str) = target {
            let path = PathBuf::from(path_str);
            if path.exists() {
                let _ = fs::remove_file(path);
            }
        }
    }
    Ok(())
}

/// Applies the configured retention policy only after a backup succeeds and NEVER deletes
/// the last remaining valid backup.
pub fn cleanup_old_backups(db: &DatabaseState) -> Result<CleanupBackupsResult, String> {
    let settings = get_backup_settings(db)?;
    let Some(max_keep) = settings.retention_policy.max_to_keep() else {
        let count = list_backups(db)?.len();
        return Ok(CleanupBackupsResult {
            deleted_count: 0,
            kept_count: count,
            freed_bytes: 0,
        });
    };

    let all = list_backups(db)?;
    let valid_existing: Vec<BackupRecord> = all
        .into_iter()
        .filter(|b| b.exists_on_disk && b.status != BackupStatus::Failed && b.status != BackupStatus::Corrupted)
        .collect();

    if valid_existing.len() <= max_keep.max(1) {
        return Ok(CleanupBackupsResult {
            deleted_count: 0,
            kept_count: valid_existing.len(),
            freed_bytes: 0,
        });
    }

    // Keep the newest `max_keep` backups (minimum 1 always preserved).
    let keep_n = max_keep.max(1);
    let to_prune = &valid_existing[keep_n..];
    let mut deleted_count = 0usize;
    let mut freed_bytes = 0u64;

    for record in to_prune {
        // Never remove manual full backups unless total non-safety exceeds limit, still safe since valid_existing[0..keep_n] stays
        let path = Path::new(&record.file_path);
        if path.exists() {
            if fs::remove_file(path).is_ok() {
                freed_bytes += record.size_bytes.max(0) as u64;
            }
        }
        let _ = delete_backup(db, &record.id, false);
        deleted_count += 1;
    }

    Ok(CleanupBackupsResult {
        deleted_count,
        kept_count: keep_n,
        freed_bytes,
    })
}

pub fn get_app_preferences_json(db: &DatabaseState) -> Result<String, String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        let mut stmt = conn.prepare("SELECT key, value_json FROM app_preferences ORDER BY key ASC")?;
        let rows = stmt.query_map([], |row| {
            let k: String = row.get(0)?;
            let v: String = row.get(1)?;
            Ok((k, v))
        })?;
        let mut map = serde_json::Map::new();
        for pair in rows {
            let (k, v) = pair?;
            let parsed = serde_json::from_str(&v).unwrap_or(serde_json::Value::String(v));
            map.insert(k, parsed);
        }
        Ok(serde_json::Value::Object(map).to_string())
    })
    .map_err(|e| e.to_string())
}

pub fn save_app_preference(db: &DatabaseState, key: &str, value_json: &str) -> Result<(), String> {
    let now = Utc::now().to_rfc3339();
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        conn.execute(
            "INSERT OR REPLACE INTO app_preferences (key, value_json, updated_at) VALUES (?1, ?2, ?3)",
            params![key, value_json, now],
        )?;
        Ok(())
    })
    .map_err(|e| e.to_string())
}

pub fn get_backup_diagnostics(db: &DatabaseState) -> Result<BackupDiagnosticsInfo, String> {
    let db_path = db.db_path().to_path_buf();
    let database_size_bytes = fs::metadata(&db_path).map(|m| m.len()).unwrap_or(0);
    let default_dir = default_backup_dir_for_db(&db_path);

    let (wal_mode, integrity_ok) = db
        .with_connection::<_, _, crate::database::DatabaseError>(|conn| {
            let mode: String = conn
                .query_row("PRAGMA journal_mode;", [], |row| row.get(0))
                .unwrap_or_else(|_| "unknown".to_string());
            let integrity: String = conn
                .query_row("PRAGMA integrity_check;", [], |row| row.get(0))
                .unwrap_or_else(|_| "error".to_string());
            Ok((mode, integrity.trim().to_lowercase() == "ok"))
        })
        .map_err(|e| e.to_string())?;

    let history = list_backups(db)?;
    let safety_records: Vec<&BackupRecord> = history
        .iter()
        .filter(|b| b.backup_type == BackupType::Safety && b.exists_on_disk)
        .collect();
    let total_backups_size_bytes: u64 = history
        .iter()
        .filter(|b| b.exists_on_disk)
        .map(|b| b.size_bytes.max(0) as u64)
        .sum();

    Ok(BackupDiagnosticsInfo {
        database_path: db_path.to_string_lossy().to_string(),
        database_size_bytes,
        wal_mode,
        schema_version: CURRENT_SCHEMA_VERSION,
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        default_backup_dir: default_dir.to_string_lossy().to_string(),
        safety_backups_count: safety_records.len(),
        total_backups_size_bytes,
        last_safety_backup_at: safety_records.first().map(|b| b.created_at.clone()),
        last_integrity_check_ok: integrity_ok,
    })
}

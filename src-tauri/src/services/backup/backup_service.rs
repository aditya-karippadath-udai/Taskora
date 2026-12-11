use chrono::Utc;
use rusqlite::params;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter};

use crate::database::migrations::CURRENT_SCHEMA_VERSION;
use crate::database::DatabaseState;
use crate::models::{
    BackupProgressEvent, BackupRecord, BackupStatus, BackupType, CreateBackupInput,
};
use crate::services::backup::backup_compression::{
    encrypt_bytes_with_password, write_backup_archive,
};
use crate::services::backup::backup_manager::{
    compute_next_scheduled_iso, get_app_preferences_json, get_backup_settings, insert_backup_record,
};
use crate::services::backup::backup_manifest::{
    build_manifest, default_backup_dir_for_db, ensure_writable_directory, sanitize_backup_filename,
    sha256_bytes, sha256_file, BACKUP_EXTENSION,
};
use crate::services::backup::backup_validator::inspect_archive;

fn emit_progress(app: Option<&AppHandle>, stage: &str, percent: u32, message: &str) {
    if let Some(handle) = app {
        let _ = handle.emit(
            "taskora://backup-progress",
            BackupProgressEvent {
                operation: "backup".to_string(),
                stage: stage.to_string(),
                percent,
                message: message.to_string(),
            },
        );
    }
}

pub fn create_backup(
    app: Option<&AppHandle>,
    db: &DatabaseState,
    input: CreateBackupInput,
) -> Result<BackupRecord, String> {
    emit_progress(app, "preparing", 5, "Preparing backup configuration...");

    let settings = get_backup_settings(db)?;
    let default_dir = settings
        .destination_dir
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| default_backup_dir_for_db(db.db_path()));

    let target_path = if let Some(raw_dest) = input.destination_path.as_deref().filter(|s| !s.trim().is_empty()) {
        let p = PathBuf::from(raw_dest.trim());
        if p.is_dir() || raw_dest.ends_with('/') || raw_dest.ends_with('\\') {
            ensure_writable_directory(&p)?;
            let base = input.custom_name.clone().unwrap_or_else(|| {
                format!(
                    "taskora-{}-{}",
                    input.backup_type.as_str(),
                    Utc::now().format("%Y%m%d-%H%M%S")
                )
            });
            p.join(sanitize_backup_filename(&base))
        } else {
            if let Some(parent) = p.parent() {
                ensure_writable_directory(parent)?;
            }
            if p.extension().and_then(|e| e.to_str()) == Some(BACKUP_EXTENSION) {
                p
            } else {
                p.with_extension(BACKUP_EXTENSION)
            }
        }
    } else {
        ensure_writable_directory(&default_dir)?;
        let base = input.custom_name.clone().unwrap_or_else(|| {
            format!(
                "taskora-{}-{}",
                input.backup_type.as_str(),
                Utc::now().format("%Y%m%d-%H%M%S")
            )
        });
        default_dir.join(sanitize_backup_filename(&base))
    };

    let password = input
        .password
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let is_encrypted = password.is_some();

    let temp_dir = std::env::temp_dir().join(format!("taskora-bk-{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&temp_dir)
        .map_err(|e| format!("Failed creating temporary backup staging directory: {e}"))?;

    let snapshot_path = temp_dir.join("database.sqlite");

    let backup_result = (|| -> Result<BackupRecord, String> {
        emit_progress(app, "snapshot", 20, "Snapshotting live SQLite database...");
        db.backup_online_to_file(&snapshot_path, |completed, total| {
            let pct = 20 + ((completed as u64 * 35) / total.max(1) as u64) as u32;
            emit_progress(app, "snapshot", pct.min(55), "Copying SQLite pages safely...");
        })
        .map_err(|e| format!("Failed creating SQLite snapshot: {e}"))?;

        let raw_db_bytes =
            fs::read(&snapshot_path).map_err(|e| format!("Failed reading SQLite snapshot: {e}"))?;

        emit_progress(app, "metadata", 60, "Collecting workspace settings & checksums...");

        let mut entries: BTreeMap<String, Vec<u8>> = BTreeMap::new();
        let mut checksums: BTreeMap<String, String> = BTreeMap::new();
        let mut file_sizes: BTreeMap<String, u64> = BTreeMap::new();

        let (db_member_name, db_payload) = if let Some(pass) = password {
            emit_progress(
                app,
                "encrypting",
                70,
                "Encrypting database snapshot with AES-256-GCM...",
            );
            (
                "database.sqlite.enc".to_string(),
                encrypt_bytes_with_password(&raw_db_bytes, pass)?,
            )
        } else {
            ("database.sqlite".to_string(), raw_db_bytes)
        };

        checksums.insert(db_member_name.clone(), sha256_bytes(&db_payload));
        file_sizes.insert(db_member_name.clone(), db_payload.len() as u64);
        entries.insert(db_member_name.clone(), db_payload);

        let mut included_categories = vec![
            "tasks".to_string(),
            "projects".to_string(),
            "sections".to_string(),
            "labels".to_string(),
            "recurrence".to_string(),
            "reminders".to_string(),
            "filters".to_string(),
            "analytics_goals".to_string(),
        ];

        if input.backup_type != BackupType::Database {
            included_categories.push("app_settings".to_string());
            let app_settings_json = get_app_preferences_json(db)?.into_bytes();
            let (settings_member, settings_bytes) = if let Some(pass) = password {
                (
                    "metadata/app-settings.json.enc".to_string(),
                    encrypt_bytes_with_password(&app_settings_json, pass)?,
                )
            } else {
                ("metadata/app-settings.json".to_string(), app_settings_json)
            };
            checksums.insert(settings_member.clone(), sha256_bytes(&settings_bytes));
            file_sizes.insert(settings_member.clone(), settings_bytes.len() as u64);
            entries.insert(settings_member, settings_bytes);

            // Include attachments placeholder index ready for future attachments
            let attachments_index = b"[]".to_vec();
            let att_member = "attachments/index.json".to_string();
            checksums.insert(att_member.clone(), sha256_bytes(&attachments_index));
            file_sizes.insert(att_member.clone(), attachments_index.len() as u64);
            entries.insert(att_member, attachments_index);
        }

        let checksums_json = serde_json::to_vec_pretty(&checksums)
            .map_err(|e| format!("Failed serializing checksums: {e}"))?;
        entries.insert("checksums.json".to_string(), checksums_json);

        let manifest = build_manifest(
            input.backup_type,
            is_encrypted,
            &db_member_name,
            included_categories,
            Vec::new(),
            file_sizes,
            checksums,
        );
        let manifest_json = serde_json::to_vec_pretty(&manifest)
            .map_err(|e| format!("Failed serializing backup manifest: {e}"))?;
        entries.insert("manifest.json".to_string(), manifest_json);

        emit_progress(app, "archiving", 82, "Compressing portable .taskora-backup archive...");
        write_backup_archive(&target_path, &entries)?;

        emit_progress(app, "verifying", 92, "Verifying archive integrity and checksums...");
        let verification = inspect_archive(&target_path, password);
        if !verification.is_valid {
            let reason = verification.errors.join("; ");
            return Err(format!("Post-write backup verification failed: {reason}"));
        }

        let archive_sha = sha256_file(&target_path)?;
        let size_bytes = fs::metadata(&target_path)
            .map(|m| m.len() as i64)
            .unwrap_or(0);
        let file_name = target_path
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "backup.taskora-backup".to_string());
        let display_name = input
            .custom_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from)
            .unwrap_or_else(|| file_name.trim_end_matches(&format!(".{BACKUP_EXTENSION}")).to_string());

        let record = BackupRecord {
            id: uuid::Uuid::new_v4().to_string(),
            name: display_name,
            file_name,
            file_path: target_path.to_string_lossy().to_string(),
            backup_type: input.backup_type,
            is_encrypted,
            size_bytes,
            schema_version: CURRENT_SCHEMA_VERSION,
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            platform: std::env::consts::OS.to_string(),
            status: BackupStatus::Validated,
            checksum_sha256: archive_sha,
            notes: input.notes.clone(),
            created_at: manifest.created_at.clone(),
            exists_on_disk: true,
        };

        insert_backup_record(db, &record)?;
        record_backup_run_status(db, true, None, &settings)?;

        emit_progress(app, "complete", 100, "Backup created and verified.");
        Ok(record)
    })();

    let _ = fs::remove_dir_all(&temp_dir);

    if let Err(ref err_msg) = backup_result {
        let _ = record_backup_run_status(db, false, Some(err_msg.clone()), &settings);
    }

    backup_result
}

pub fn verify_backup_file(
    db: &DatabaseState,
    backup_id: Option<&str>,
    file_path: &Path,
    password: Option<&str>,
) -> crate::models::BackupInspection {
    let inspection = inspect_archive(file_path, password);
    if let Some(id) = backup_id {
        let new_status = if inspection.is_valid {
            BackupStatus::Validated
        } else if inspection.needs_password {
            BackupStatus::Completed
        } else {
            BackupStatus::Corrupted
        };
        let _ = db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
            conn.execute(
                "UPDATE backup_history SET status = ?1 WHERE id = ?2",
                params![new_status.as_str(), id],
            )?;
            Ok(())
        });
    }
    inspection
}

fn record_backup_run_status(
    db: &DatabaseState,
    success: bool,
    error: Option<String>,
    settings: &crate::models::BackupSettings,
) -> Result<(), String> {
    let now = Utc::now().to_rfc3339();
    let status = if success { "completed" } else { "failed" };
    let next_scheduled = if settings.auto_backup_enabled {
        Some(compute_next_scheduled_iso(
            settings.frequency,
            &settings.preferred_time,
        ))
    } else {
        settings.next_scheduled_backup_at.clone()
    };

    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        conn.execute(
            "UPDATE backup_settings
             SET last_backup_at = ?1,
                 last_backup_status = ?2,
                 last_backup_error = ?3,
                 next_scheduled_backup_at = ?4,
                 updated_at = ?5
             WHERE id = 'default'",
            params![now, status, error, next_scheduled, now],
        )?;
        Ok(())
    })
    .map_err(|e| e.to_string())
}

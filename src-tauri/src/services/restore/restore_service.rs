use std::fs;
use std::path::Path;
use tauri::{AppHandle, Emitter};

use crate::database::DatabaseState;
use crate::models::{
    BackupCompatibility, BackupProgressEvent, RestoreBackupInput, RestoreResult,
};
use crate::services::backup::backup_compression::{
    decrypt_bytes_with_password, read_backup_archive_entries,
};
use crate::services::backup::backup_manager::save_app_preference;
use crate::services::backup::backup_validator::collect_counts_from_connection;
use crate::services::restore::restore_recovery::create_safety_backup;
use crate::services::restore::restore_validator::validate_for_restore;

fn emit_restore_progress(app: Option<&AppHandle>, stage: &str, percent: u32, message: &str) {
    if let Some(handle) = app {
        let _ = handle.emit(
            "taskora://backup-progress",
            BackupProgressEvent {
                operation: "restore".to_string(),
                stage: stage.to_string(),
                percent,
                message: message.to_string(),
            },
        );
    }
}

pub fn restore_backup(
    app: Option<&AppHandle>,
    db: &DatabaseState,
    input: RestoreBackupInput,
) -> Result<RestoreResult, String> {
    let source_path = Path::new(input.file_path.trim());
    let password = input
        .password
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    emit_restore_progress(app, "validating", 10, "Validating backup checksums and schema...");
    let inspection = validate_for_restore(source_path, password)?;
    let manifest = inspection
        .manifest
        .clone()
        .ok_or_else(|| "Missing verified backup manifest.".to_string())?;

    let entries = read_backup_archive_entries(source_path)?;
    let raw_db_entry = entries
        .get(&manifest.database_filename)
        .ok_or_else(|| "Backup database payload missing.".to_string())?;

    let sqlite_bytes = if manifest.encrypted {
        let pass = password.ok_or_else(|| "Password required for encrypted backup.".to_string())?;
        decrypt_bytes_with_password(raw_db_entry, pass)?
    } else {
        raw_db_entry.clone()
    };

    let extracted_app_settings = if input.restore_app_settings.unwrap_or(true) {
        if let Some(enc_settings) = entries.get("metadata/app-settings.json.enc") {
            let pass = password.ok_or_else(|| "Password required for encrypted settings.".to_string())?;
            decrypt_bytes_with_password(enc_settings, pass)
                .ok()
                .and_then(|b| String::from_utf8(b).ok())
        } else if let Some(plain_settings) = entries.get("metadata/app-settings.json") {
            String::from_utf8(plain_settings.clone()).ok()
        } else {
            None
        }
    } else {
        None
    };

    emit_restore_progress(
        app,
        "safety_backup",
        30,
        "Creating automatic safety backup of current database...",
    );

    let safety = if input.create_safety_backup.unwrap_or(true) {
        Some(create_safety_backup(db)?)
    } else {
        None
    };

    let safety_raw_path = safety
        .as_ref()
        .map(|s| s.raw_sqlite_path.clone())
        .unwrap_or_else(|| {
            std::env::temp_dir().join(format!("taskora-no-safety-{}.sqlite", uuid::Uuid::new_v4()))
        });

    let staging_dir = std::env::temp_dir().join(format!("taskora-restore-{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&staging_dir)
        .map_err(|e| format!("Failed creating restore staging directory: {e}"))?;
    let staged_db_path = staging_dir.join("staged.sqlite");

    let swap_outcome = (|| -> Result<(), String> {
        fs::write(&staged_db_path, &sqlite_bytes)
            .map_err(|e| format!("Failed writing staged SQLite database: {e}"))?;

        emit_restore_progress(
            app,
            "replacing",
            60,
            "Closing live database locks and swapping restored database...",
        );

        db.replace_database_safely(&safety_raw_path, |dest_db_path| {
            fs::copy(&staged_db_path, dest_db_path)
                .map(|_| ())
                .map_err(|e| format!("Failed copying restored database into place: {e}"))
        })
        .map_err(|e| format!("Restore failed (rolled back cleanly to prior state): {e}"))?;

        Ok(())
    })();

    let _ = fs::remove_dir_all(&staging_dir);
    swap_outcome?;

    emit_restore_progress(app, "finalizing", 88, "Restoring workspace preferences and counts...");

    if let Some(ref settings_json) = extracted_app_settings {
        if let Ok(serde_json::Value::Object(map)) = serde_json::from_str::<serde_json::Value>(settings_json) {
            for (k, v) in map {
                let _ = save_app_preference(db, &k, &v.to_string());
            }
        }
    }

    let restored_counts = db
        .with_connection::<_, _, crate::database::DatabaseError>(|conn| {
            collect_counts_from_connection(conn)
                .map_err(crate::database::DatabaseError::IntegrityFailed)
        })
        .map_err(|e| e.to_string())?;

    let migrated_from = if inspection.compatibility == BackupCompatibility::RequiresMigration {
        Some(manifest.schema_version)
    } else {
        None
    };

    emit_restore_progress(app, "complete", 100, "Restore complete and database verified.");

    Ok(RestoreResult {
        success: true,
        restored_from: input.file_path,
        safety_backup_path: safety
            .as_ref()
            .and_then(|s| s.archive_record.as_ref().map(|r| r.file_path.clone()))
            .or_else(|| safety.as_ref().map(|s| s.raw_sqlite_path.to_string_lossy().to_string())),
        safety_backup_id: safety
            .as_ref()
            .and_then(|s| s.archive_record.as_ref().map(|r| r.id.clone())),
        migrated_from_schema: migrated_from,
        restored_counts,
        app_settings_json: extracted_app_settings,
        warnings: inspection.warnings,
        message: "Backup restored and verified successfully.".to_string(),
    })
}

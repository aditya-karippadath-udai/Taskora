use rusqlite::Connection;
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

use crate::database::migrations::CURRENT_SCHEMA_VERSION;
use crate::models::{
    BackupCompatibility, BackupFormatManifest, BackupInspection, BackupSummaryCounts,
};
use crate::services::backup::backup_compression::{
    decrypt_bytes_with_password, read_backup_archive_entries,
};
use crate::services::backup::backup_manifest::sha256_bytes;

pub fn inspect_archive(file_path: &Path, password: Option<&str>) -> BackupInspection {
    let file_name = file_path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "unknown.taskora-backup".to_string());

    let size_bytes = fs::metadata(file_path).map(|m| m.len()).unwrap_or(0);

    let mut warnings = Vec::new();
    let mut errors = Vec::new();

    if !file_path.exists() {
        errors.push(format!("Backup file does not exist: {}", file_path.display()));
        return BackupInspection {
            file_path: file_path.to_string_lossy().to_string(),
            file_name,
            size_bytes,
            is_valid: false,
            is_encrypted: false,
            needs_password: false,
            password_valid: None,
            manifest: None,
            compatibility: BackupCompatibility::Corrupted,
            compatibility_note: "Backup file missing on disk.".to_string(),
            counts: None,
            app_settings_included: false,
            warnings,
            errors,
        };
    }

    let entries = match read_backup_archive_entries(file_path) {
        Ok(e) => e,
        Err(err) => {
            errors.push(err);
            return BackupInspection {
                file_path: file_path.to_string_lossy().to_string(),
                file_name,
                size_bytes,
                is_valid: false,
                is_encrypted: false,
                needs_password: false,
                password_valid: None,
                manifest: None,
                compatibility: BackupCompatibility::Corrupted,
                compatibility_note: "Unable to read backup archive.".to_string(),
                counts: None,
                app_settings_included: false,
                warnings,
                errors,
            };
        }
    };

    let manifest: BackupFormatManifest = match entries.get("manifest.json") {
        Some(raw) => match serde_json::from_slice(raw) {
            Ok(m) => m,
            Err(err) => {
                errors.push(format!("Invalid backup manifest.json: {err}"));
                return invalid_inspection(file_path, &file_name, size_bytes, None, warnings, errors);
            }
        },
        None => {
            errors.push("Backup archive is missing manifest.json.".to_string());
            return invalid_inspection(file_path, &file_name, size_bytes, None, warnings, errors);
        }
    };

    if manifest.application != "Taskora" {
        errors.push(format!(
            "Unsupported backup application '{}'. Expected 'Taskora'.",
            manifest.application
        ));
        return invalid_inspection(
            file_path,
            &file_name,
            size_bytes,
            Some(manifest),
            warnings,
            errors,
        );
    }

    // Verify checksums.json and manifest.checksums against archive bytes
    if let Some(checksums_raw) = entries.get("checksums.json") {
        match serde_json::from_slice::<BTreeMap<String, String>>(checksums_raw) {
            Ok(checksums_map) => {
                for (member, expected_hash) in &checksums_map {
                    match entries.get(member) {
                        Some(member_bytes) => {
                            let actual_hash = sha256_bytes(member_bytes);
                            if &actual_hash != expected_hash {
                                errors.push(format!(
                                    "Checksum mismatch for '{member}': backup may be corrupted or tampered."
                                ));
                            }
                        }
                        None => {
                            errors.push(format!("Missing archive member '{member}' listed in checksums."));
                        }
                    }
                }
            }
            Err(err) => errors.push(format!("Corrupted checksums.json: {err}")),
        }
    } else {
        warnings.push("checksums.json not present; relying on manifest checksums.".to_string());
    }

    for (member, expected_hash) in &manifest.checksums {
        match entries.get(member) {
            Some(member_bytes) => {
                let actual_hash = sha256_bytes(member_bytes);
                if &actual_hash != expected_hash {
                    errors.push(format!(
                        "Manifest checksum mismatch for '{member}'."
                    ));
                }
                if let Some(&expected_size) = manifest.file_sizes.get(member) {
                    if member_bytes.len() as u64 != expected_size {
                        errors.push(format!(
                            "File size mismatch for '{member}' (expected {expected_size}, got {}).",
                            member_bytes.len()
                        ));
                    }
                }
            }
            None => errors.push(format!("Missing required archive member '{member}'.")),
        }
    }

    if !errors.is_empty() {
        return invalid_inspection(
            file_path,
            &file_name,
            size_bytes,
            Some(manifest),
            warnings,
            errors,
        );
    }

    let db_entry_bytes = match entries.get(&manifest.database_filename) {
        Some(bytes) => bytes,
        None => {
            errors.push(format!(
                "Database entry '{}' missing from archive.",
                manifest.database_filename
            ));
            return invalid_inspection(
                file_path,
                &file_name,
                size_bytes,
                Some(manifest),
                warnings,
                errors,
            );
        }
    };

    let (compatibility, compatibility_note) = evaluate_schema_compatibility(manifest.schema_version);
    let app_settings_included = entries.contains_key("metadata/app-settings.json")
        || entries.contains_key("metadata/app-settings.json.enc");

    if manifest.encrypted {
        let Some(pass) = password.filter(|p| !p.is_empty()) else {
            return BackupInspection {
                file_path: file_path.to_string_lossy().to_string(),
                file_name,
                size_bytes,
                is_valid: true,
                is_encrypted: true,
                needs_password: true,
                password_valid: None,
                manifest: Some(manifest),
                compatibility,
                compatibility_note,
                counts: None,
                app_settings_included,
                warnings,
                errors,
            };
        };

        let decrypted_db = match decrypt_bytes_with_password(db_entry_bytes, pass) {
            Ok(bytes) => bytes,
            Err(err) => {
                errors.push(err);
                return BackupInspection {
                    file_path: file_path.to_string_lossy().to_string(),
                    file_name,
                    size_bytes,
                    is_valid: false,
                    is_encrypted: true,
                    needs_password: true,
                    password_valid: Some(false),
                    manifest: Some(manifest),
                    compatibility,
                    compatibility_note,
                    counts: None,
                    app_settings_included,
                    warnings,
                    errors,
                };
            }
        };

        match inspect_sqlite_bytes(&decrypted_db) {
            Ok(counts) => BackupInspection {
                file_path: file_path.to_string_lossy().to_string(),
                file_name,
                size_bytes,
                is_valid: compatibility != BackupCompatibility::IncompatibleFutureVersion,
                is_encrypted: true,
                needs_password: false,
                password_valid: Some(true),
                manifest: Some(manifest),
                compatibility,
                compatibility_note,
                counts: Some(counts),
                app_settings_included,
                warnings,
                errors,
            },
            Err(err) => {
                errors.push(err);
                invalid_inspection(
                    file_path,
                    &file_name,
                    size_bytes,
                    Some(manifest),
                    warnings,
                    errors,
                )
            }
        }
    } else {
        match inspect_sqlite_bytes(db_entry_bytes) {
            Ok(counts) => BackupInspection {
                file_path: file_path.to_string_lossy().to_string(),
                file_name,
                size_bytes,
                is_valid: compatibility != BackupCompatibility::IncompatibleFutureVersion,
                is_encrypted: false,
                needs_password: false,
                password_valid: None,
                manifest: Some(manifest),
                compatibility,
                compatibility_note,
                counts: Some(counts),
                app_settings_included,
                warnings,
                errors,
            },
            Err(err) => {
                errors.push(err);
                invalid_inspection(
                    file_path,
                    &file_name,
                    size_bytes,
                    Some(manifest),
                    warnings,
                    errors,
                )
            }
        }
    }
}

pub fn evaluate_schema_compatibility(schema_version: u32) -> (BackupCompatibility, String) {
    if schema_version == CURRENT_SCHEMA_VERSION {
        (
            BackupCompatibility::Compatible,
            format!("Matches current schema v{CURRENT_SCHEMA_VERSION}."),
        )
    } else if schema_version > 0 && schema_version < CURRENT_SCHEMA_VERSION {
        (
            BackupCompatibility::RequiresMigration,
            format!(
                "Created with older schema v{schema_version}. Taskora will migrate it automatically to v{CURRENT_SCHEMA_VERSION} during restore."
            ),
        )
    } else {
        (
            BackupCompatibility::IncompatibleFutureVersion,
            format!(
                "Backup uses newer schema v{schema_version}, while this version of Taskora supports up to v{CURRENT_SCHEMA_VERSION}. Please update Taskora before restoring."
            ),
        )
    }
}

pub fn inspect_sqlite_bytes(sqlite_bytes: &[u8]) -> Result<BackupSummaryCounts, String> {
    if sqlite_bytes.len() < 16 || &sqlite_bytes[..16] != b"SQLite format 3\0" {
        return Err("Extracted database file is not a valid SQLite 3 database.".to_string());
    }

    let temp_dir = std::env::temp_dir().join(format!("taskora-inspect-{}", uuid::Uuid::new_v4()));
    fs::create_dir_all(&temp_dir)
        .map_err(|e| format!("Failed creating temp inspection directory: {e}"))?;
    let temp_db = temp_dir.join("inspect.sqlite");
    let result = (|| -> Result<BackupSummaryCounts, String> {
        fs::write(&temp_db, sqlite_bytes)
            .map_err(|e| format!("Failed writing temp inspection DB: {e}"))?;
        let conn = Connection::open(&temp_db)
            .map_err(|e| format!("Failed opening backup SQLite database: {e}"))?;
        let integrity: String = conn
            .query_row("PRAGMA integrity_check;", [], |row| row.get(0))
            .map_err(|e| format!("SQLite integrity check failed: {e}"))?;
        if integrity.trim().to_lowercase() != "ok" {
            return Err(format!("SQLite integrity check returned: {integrity}"));
        }
        collect_counts_from_connection(&conn)
    })();
    let _ = fs::remove_dir_all(&temp_dir);
    result
}

pub fn collect_counts_from_connection(conn: &Connection) -> Result<BackupSummaryCounts, String> {
    let query_count = |sql: &str| -> i64 {
        conn.query_row(sql, [], |row| row.get::<_, i64>(0)).unwrap_or(0)
    };
    Ok(BackupSummaryCounts {
        total_tasks: query_count("SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL"),
        active_tasks: query_count(
            "SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status = 'todo'",
        ),
        completed_tasks: query_count(
            "SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status = 'completed'",
        ),
        deleted_tasks: query_count("SELECT COUNT(*) FROM tasks WHERE deleted_at IS NOT NULL"),
        projects: query_count("SELECT COUNT(*) FROM projects WHERE deleted_at IS NULL"),
        sections: query_count("SELECT COUNT(*) FROM sections"),
        labels: query_count("SELECT COUNT(*) FROM labels"),
        recurrence_rules: query_count(
            "SELECT COUNT(*) FROM recurrence_rules WHERE deleted_at IS NULL",
        ),
        reminders: query_count("SELECT COUNT(*) FROM reminders WHERE deleted_at IS NULL"),
        custom_filters: query_count(
            "SELECT COUNT(*) FROM custom_filters WHERE deleted_at IS NULL",
        ),
        goals: query_count("SELECT COUNT(*) FROM productivity_goals WHERE deleted_at IS NULL"),
    })
}

fn invalid_inspection(
    file_path: &Path,
    file_name: &str,
    size_bytes: u64,
    manifest: Option<BackupFormatManifest>,
    warnings: Vec<String>,
    errors: Vec<String>,
) -> BackupInspection {
    BackupInspection {
        file_path: file_path.to_string_lossy().to_string(),
        file_name: file_name.to_string(),
        size_bytes,
        is_valid: false,
        is_encrypted: manifest.as_ref().map(|m| m.encrypted).unwrap_or(false),
        needs_password: false,
        password_valid: None,
        manifest,
        compatibility: BackupCompatibility::Corrupted,
        compatibility_note: errors
            .first()
            .cloned()
            .unwrap_or_else(|| "Backup verification failed.".to_string()),
        counts: None,
        app_settings_included: false,
        warnings,
        errors,
    }
}

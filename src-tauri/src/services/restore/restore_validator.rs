use std::path::Path;

use crate::models::{BackupCompatibility, BackupInspection};
use crate::services::backup::backup_validator::inspect_archive;

pub fn validate_for_restore(
    file_path: &Path,
    password: Option<&str>,
) -> Result<BackupInspection, String> {
    let inspection = inspect_archive(file_path, password);

    if inspection.needs_password && inspection.password_valid.is_none() {
        return Err("This backup is encrypted. Please provide the backup password to continue.".to_string());
    }
    if inspection.password_valid == Some(false) {
        return Err("Incorrect backup password.".to_string());
    }
    if inspection.compatibility == BackupCompatibility::IncompatibleFutureVersion {
        return Err(inspection.compatibility_note);
    }
    if !inspection.is_valid {
        let msg = if inspection.errors.is_empty() {
            inspection.compatibility_note
        } else {
            inspection.errors.join("; ")
        };
        return Err(format!("Backup validation failed: {msg}"));
    }

    Ok(inspection)
}

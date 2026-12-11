use chrono::Utc;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};

use crate::database::migrations::CURRENT_SCHEMA_VERSION;
use crate::models::{BackupFormatManifest, BackupType};

pub const BACKUP_FORMAT_VERSION: u32 = 1;
pub const BACKUP_EXTENSION: &str = "taskora-backup";

pub fn sha256_bytes(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

pub fn sha256_file(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(|e| format!("Failed to open file for checksum: {e}"))?;
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 65536];
    loop {
        let read_bytes = file
            .read(&mut buffer)
            .map_err(|e| format!("Failed reading file for checksum: {e}"))?;
        if read_bytes == 0 {
            break;
        }
        hasher.update(&buffer[..read_bytes]);
    }
    Ok(hex::encode(hasher.finalize()))
}

pub fn default_backup_dir_for_db(db_path: &Path) -> PathBuf {
    if db_path == Path::new(":memory:") {
        std::env::temp_dir().join("taskora-backups")
    } else if let Some(parent) = db_path.parent() {
        parent.join("backups")
    } else {
        std::env::temp_dir().join("taskora-backups")
    }
}

pub fn sanitize_backup_filename(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' || c == ' ' {
                c
            } else {
                '-'
            }
        })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.').replace(' ', "-");
    if trimmed.is_empty() {
        format!("taskora-backup-{}", Utc::now().format("%Y%m%d-%H%M%S"))
    } else if trimmed.ends_with(&format!(".{BACKUP_EXTENSION}")) {
        trimmed
    } else {
        format!("{trimmed}.{BACKUP_EXTENSION}")
    }
}

pub fn ensure_writable_directory(dir: &Path) -> Result<(), String> {
    fs::create_dir_all(dir)
        .map_err(|e| format!("Cannot create backup directory {}: {e}", dir.display()))?;
    let probe = dir.join(format!(".taskora-write-probe-{}", uuid::Uuid::new_v4()));
    fs::write(&probe, b"ok")
        .map_err(|e| format!("Backup directory {} is not writable: {e}", dir.display()))?;
    let _ = fs::remove_file(&probe);
    Ok(())
}

pub fn build_manifest(
    backup_type: BackupType,
    encrypted: bool,
    database_filename: &str,
    included_categories: Vec<String>,
    attachments: Vec<String>,
    file_sizes: BTreeMap<String, u64>,
    checksums: BTreeMap<String, String>,
) -> BackupFormatManifest {
    BackupFormatManifest {
        format_version: BACKUP_FORMAT_VERSION,
        application: "Taskora".to_string(),
        application_version: env!("CARGO_PKG_VERSION").to_string(),
        schema_version: CURRENT_SCHEMA_VERSION,
        created_at: Utc::now().to_rfc3339(),
        platform: std::env::consts::OS.to_string(),
        backup_type,
        encrypted,
        encryption_algorithm: if encrypted {
            Some("argon2id-aes-256-gcm".to_string())
        } else {
            None
        },
        database_filename: database_filename.to_string(),
        included_categories,
        attachments,
        file_sizes,
        checksums,
    }
}

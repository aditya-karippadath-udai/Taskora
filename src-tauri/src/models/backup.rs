use serde::{Deserialize, Serialize};

use crate::models::backup_manifest::{BackupFormatManifest, BackupType};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BackupRetentionPolicy {
    Keep5,
    Keep10,
    Keep20,
    Keep30,
    KeepAll,
}

impl BackupRetentionPolicy {
    pub fn as_str(&self) -> &'static str {
        match self {
            BackupRetentionPolicy::Keep5 => "keep_5",
            BackupRetentionPolicy::Keep10 => "keep_10",
            BackupRetentionPolicy::Keep20 => "keep_20",
            BackupRetentionPolicy::Keep30 => "keep_30",
            BackupRetentionPolicy::KeepAll => "keep_all",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "keep_5" => BackupRetentionPolicy::Keep5,
            "keep_20" => BackupRetentionPolicy::Keep20,
            "keep_30" => BackupRetentionPolicy::Keep30,
            "keep_all" => BackupRetentionPolicy::KeepAll,
            _ => BackupRetentionPolicy::Keep10,
        }
    }

    pub fn max_to_keep(&self) -> Option<usize> {
        match self {
            BackupRetentionPolicy::Keep5 => Some(5),
            BackupRetentionPolicy::Keep10 => Some(10),
            BackupRetentionPolicy::Keep20 => Some(20),
            BackupRetentionPolicy::Keep30 => Some(30),
            BackupRetentionPolicy::KeepAll => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BackupFrequency {
    Daily,
    Weekly,
    Monthly,
}

impl BackupFrequency {
    pub fn as_str(&self) -> &'static str {
        match self {
            BackupFrequency::Daily => "daily",
            BackupFrequency::Weekly => "weekly",
            BackupFrequency::Monthly => "monthly",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "daily" => BackupFrequency::Daily,
            "monthly" => BackupFrequency::Monthly,
            _ => BackupFrequency::Weekly,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BackupStatus {
    Completed,
    Failed,
    Validated,
    Corrupted,
}

impl BackupStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            BackupStatus::Completed => "completed",
            BackupStatus::Failed => "failed",
            BackupStatus::Validated => "validated",
            BackupStatus::Corrupted => "corrupted",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "failed" => BackupStatus::Failed,
            "validated" => BackupStatus::Validated,
            "corrupted" => BackupStatus::Corrupted,
            _ => BackupStatus::Completed,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupRecord {
    pub id: String,
    pub name: String,
    pub file_name: String,
    pub file_path: String,
    pub backup_type: BackupType,
    pub is_encrypted: bool,
    pub size_bytes: i64,
    pub schema_version: u32,
    pub app_version: String,
    pub platform: String,
    pub status: BackupStatus,
    pub checksum_sha256: String,
    pub notes: Option<String>,
    pub created_at: String,
    pub exists_on_disk: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupSettings {
    pub id: String,
    pub auto_backup_enabled: bool,
    pub frequency: BackupFrequency,
    pub preferred_time: String,
    pub destination_dir: Option<String>,
    pub retention_policy: BackupRetentionPolicy,
    pub backup_before_migration: bool,
    pub backup_before_update: bool,
    pub include_attachments: bool,
    pub last_backup_at: Option<String>,
    pub last_backup_status: Option<String>,
    pub last_backup_error: Option<String>,
    pub next_scheduled_backup_at: Option<String>,
    pub updated_at: String,
    pub default_backup_dir: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateBackupSettingsInput {
    pub auto_backup_enabled: Option<bool>,
    pub frequency: Option<BackupFrequency>,
    pub preferred_time: Option<String>,
    pub destination_dir: Option<Option<String>>,
    pub retention_policy: Option<BackupRetentionPolicy>,
    pub backup_before_migration: Option<bool>,
    pub backup_before_update: Option<bool>,
    pub include_attachments: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateBackupInput {
    pub backup_type: BackupType,
    pub destination_path: Option<String>,
    pub custom_name: Option<String>,
    pub password: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupProgressEvent {
    pub operation: String,
    pub stage: String,
    pub percent: u32,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct BackupSummaryCounts {
    pub total_tasks: i64,
    pub active_tasks: i64,
    pub completed_tasks: i64,
    pub deleted_tasks: i64,
    pub projects: i64,
    pub sections: i64,
    pub labels: i64,
    pub recurrence_rules: i64,
    pub reminders: i64,
    pub custom_filters: i64,
    pub goals: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BackupCompatibility {
    Compatible,
    RequiresMigration,
    IncompatibleFutureVersion,
    Corrupted,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupInspection {
    pub file_path: String,
    pub file_name: String,
    pub size_bytes: u64,
    pub is_valid: bool,
    pub is_encrypted: bool,
    pub needs_password: bool,
    pub password_valid: Option<bool>,
    pub manifest: Option<BackupFormatManifest>,
    pub compatibility: BackupCompatibility,
    pub compatibility_note: String,
    pub counts: Option<BackupSummaryCounts>,
    pub app_settings_included: bool,
    pub warnings: Vec<String>,
    pub errors: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreBackupInput {
    pub file_path: String,
    pub password: Option<String>,
    pub create_safety_backup: Option<bool>,
    pub restore_app_settings: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreResult {
    pub success: bool,
    pub restored_from: String,
    pub safety_backup_path: Option<String>,
    pub safety_backup_id: Option<String>,
    pub migrated_from_schema: Option<u32>,
    pub restored_counts: BackupSummaryCounts,
    pub app_settings_json: Option<String>,
    pub warnings: Vec<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupDiagnosticsInfo {
    pub database_path: String,
    pub database_size_bytes: u64,
    pub wal_mode: String,
    pub schema_version: u32,
    pub app_version: String,
    pub default_backup_dir: String,
    pub safety_backups_count: usize,
    pub total_backups_size_bytes: u64,
    pub last_safety_backup_at: Option<String>,
    pub last_integrity_check_ok: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupBackupsResult {
    pub deleted_count: usize,
    pub kept_count: usize,
    pub freed_bytes: u64,
}

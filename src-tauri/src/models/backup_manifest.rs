use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BackupType {
    Full,
    Database,
    Safety,
    Automatic,
}

impl BackupType {
    pub fn as_str(&self) -> &'static str {
        match self {
            BackupType::Full => "full",
            BackupType::Database => "database",
            BackupType::Safety => "safety",
            BackupType::Automatic => "automatic",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "database" => BackupType::Database,
            "safety" => BackupType::Safety,
            "automatic" => BackupType::Automatic,
            _ => BackupType::Full,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupFormatManifest {
    pub format_version: u32,
    pub application: String,
    pub application_version: String,
    pub schema_version: u32,
    pub created_at: String,
    pub platform: String,
    pub backup_type: BackupType,
    pub encrypted: bool,
    pub encryption_algorithm: Option<String>,
    pub database_filename: String,
    pub included_categories: Vec<String>,
    pub attachments: Vec<String>,
    pub file_sizes: BTreeMap<String, u64>,
    pub checksums: BTreeMap<String, String>,
}

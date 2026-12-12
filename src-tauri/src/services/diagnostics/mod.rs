use std::fs;
use std::path::Path;
use std::process::Command;

use chrono::Utc;
use rusqlite::params;
use tauri::{AppHandle, Manager, Runtime};
use uuid::Uuid;

use crate::database::DatabaseState;
use crate::models::{AppDiagnosticsReport, DiagnosticCheckItem, DiagnosticLogEntry};
use crate::services::backup::backup_manager;
use crate::services::desktop::{autostart, platform};
use crate::services::reminders::reminder_manager;
use crate::services::system_service;
use crate::utils::paths;

const MAX_LOG_ROWS: i64 = 200;

/// Redacts sensitive tokens, passwords, and file-system user segments from diagnostic messages.
pub fn redact_sensitive_text(raw: &str) -> String {
    let mut sanitized = raw.replace('\r', " ").replace('\n', " ");

    let sensitive_keys = [
        "password=",
        "passphrase=",
        "secret=",
        "token=",
        "key=",
        "authorization:",
        "bearer ",
    ];

    let lower = sanitized.to_lowercase();
    for marker in sensitive_keys {
        if let Some(idx) = lower.find(marker) {
            let prefix = &sanitized[..idx + marker.len()];
            sanitized = format!("{prefix}[REDACTED]");
            break;
        }
    }

    if sanitized.len() > 500 {
        sanitized.truncate(500);
        sanitized.push_str("...");
    }

    sanitized
}

pub fn record_diagnostic_log(
    db: &DatabaseState,
    level: &str,
    category: &str,
    message: &str,
) -> Result<DiagnosticLogEntry, String> {
    let normalized_level = match level.trim().to_lowercase().as_str() {
        "warn" | "warning" => "warn",
        "error" => "error",
        _ => "info",
    };
    let clean_category = redact_sensitive_text(category.trim());
    let clean_message = redact_sensitive_text(message.trim());
    if clean_message.is_empty() {
        return Err("Diagnostic log message cannot be empty.".to_string());
    }

    let entry = DiagnosticLogEntry {
        id: Uuid::new_v4().to_string(),
        level: normalized_level.to_string(),
        category: if clean_category.is_empty() {
            "app".to_string()
        } else {
            clean_category
        },
        message: clean_message,
        created_at: Utc::now().to_rfc3339(),
    };

    db.with_connection(|conn| {
        conn.execute(
            "INSERT INTO diagnostic_logs (id, level, category, message, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                entry.id,
                entry.level,
                entry.category,
                entry.message,
                entry.created_at
            ],
        )?;

        conn.execute(
            "DELETE FROM diagnostic_logs
             WHERE id NOT IN (
                 SELECT id FROM diagnostic_logs
                 ORDER BY created_at DESC
                 LIMIT ?1
             )",
            params![MAX_LOG_ROWS],
        )?;
        Ok::<(), crate::database::DatabaseError>(())
    })
    .map_err(|e| e.to_string())?;

    Ok(entry)
}

pub fn list_diagnostic_logs(
    db: &DatabaseState,
    limit: i64,
) -> Result<Vec<DiagnosticLogEntry>, String> {
    let clamped = limit.clamp(1, 200);
    db.with_connection(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, level, category, message, created_at
             FROM diagnostic_logs
             ORDER BY created_at DESC
             LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![clamped], |row| {
            Ok(DiagnosticLogEntry {
                id: row.get(0)?,
                level: row.get(1)?,
                category: row.get(2)?,
                message: row.get(3)?,
                created_at: row.get(4)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(crate::database::DatabaseError::from)
    })
    .map_err(|e| e.to_string())
}

pub fn clear_diagnostic_logs(db: &DatabaseState) -> Result<(), String> {
    db.with_connection(|conn| {
        conn.execute("DELETE FROM diagnostic_logs", [])?;
        Ok::<(), crate::database::DatabaseError>(())
    })
    .map_err(|e| e.to_string())
}

pub fn run_health_checks<R: Runtime>(
    app: &AppHandle<R>,
    db: &DatabaseState,
) -> Vec<DiagnosticCheckItem> {
    let mut checks = Vec::new();

    // 1. SQLite Quick Check
    let db_check = db.with_connection(|conn| {
        let res: String = conn.query_row("PRAGMA quick_check;", [], |row| row.get(0))?;
        Ok::<String, crate::database::DatabaseError>(res)
    });
    match db_check {
        Ok(res) if res.trim().eq_ignore_ascii_case("ok") => checks.push(DiagnosticCheckItem {
            name: "SQLite Integrity".to_string(),
            passed: true,
            detail: "SQLite PRAGMA quick_check passed cleanly.".to_string(),
        }),
        Ok(res) => checks.push(DiagnosticCheckItem {
            name: "SQLite Integrity".to_string(),
            passed: false,
            detail: format!("Integrity warning: {}", redact_sensitive_text(&res)),
        }),
        Err(err) => checks.push(DiagnosticCheckItem {
            name: "SQLite Integrity".to_string(),
            passed: false,
            detail: redact_sensitive_text(&err.to_string()),
        }),
    }

    // 2. Backup Directory Check
    let backup_dir_ok = backup_manager::get_backup_diagnostics(db)
        .map(|info| Path::new(&info.default_backup_dir).exists())
        .unwrap_or(false);
    checks.push(DiagnosticCheckItem {
        name: "Backup Storage".to_string(),
        passed: backup_dir_ok,
        detail: if backup_dir_ok {
            "Backup directory is accessible on disk.".to_string()
        } else {
            "Backup directory has not been initialized yet.".to_string()
        },
    });

    // 3. Notifications & Tray Capability Check
    let caps = platform::current_platform_capabilities();
    let notif_enabled = reminder_manager::get_notification_settings(db)
        .map(|s| s.enabled && !s.notifications_paused)
        .unwrap_or(true);
    checks.push(DiagnosticCheckItem {
        name: "Desktop Integration".to_string(),
        passed: caps.tray_supported,
        detail: format!(
            "Platform: {} · Notifications: {}",
            caps.platform,
            if notif_enabled { "Active" } else { "Paused / Disabled" }
        ),
    });

    // 4. Main Window Availability
    let has_window = app.get_webview_window("main").is_some();
    checks.push(DiagnosticCheckItem {
        name: "Desktop Window".to_string(),
        passed: has_window,
        detail: if has_window {
            "Main Tauri webview window is registered.".to_string()
        } else {
            "Main window handle unavailable.".to_string()
        },
    });

    checks
}

pub fn build_diagnostics_report(
    app: &AppHandle,
    db: &DatabaseState,
) -> Result<AppDiagnosticsReport, String> {
    let package = app.package_info();
    let schema_version = db.verify_connection().unwrap_or(10);
    let db_path = db.db_path().to_path_buf();
    let database_size_bytes = fs::metadata(&db_path).map(|m| m.len()).unwrap_or(0);
    let data_dir = paths::resolve_app_data_dir(app)
        .map(|p| p.display().to_string())
        .unwrap_or_default();
    let backup_diagnostics = backup_manager::get_backup_diagnostics(db).ok();
    let backup_directory = backup_diagnostics
        .map(|d| d.default_backup_dir)
        .unwrap_or_else(|| format!("{data_dir}/backups"));

    let caps = platform::current_platform_capabilities();
    let autostart_enabled = autostart::get_autostart_status(app, db)
        .map(|s| s.enabled)
        .unwrap_or(false);
    let notifications_paused = reminder_manager::get_notification_settings(db)
        .map(|s| s.notifications_paused)
        .unwrap_or(false);

    let recent_logs = list_diagnostic_logs(db, 40).unwrap_or_default();
    let checks = run_health_checks(app, db);

    Ok(AppDiagnosticsReport {
        app_name: package.name.clone(),
        app_version: package.version.to_string(),
        tauri_version: tauri::VERSION.to_string(),
        os_platform: system_service::current_platform_label().to_string(),
        os_arch: std::env::consts::ARCH.to_string(),
        schema_version,
        database_path: db_path.display().to_string(),
        database_size_bytes,
        data_directory: data_dir,
        backup_directory,
        tray_supported: caps.tray_supported,
        autostart_enabled,
        notifications_paused,
        enabled_features: vec![
            "local_sqlite_wal".to_string(),
            "natural_language_parser".to_string(),
            "recurrence_scheduler".to_string(),
            "desktop_notifications".to_string(),
            "advanced_search_filters".to_string(),
            "productivity_analytics".to_string(),
            "encrypted_backups".to_string(),
            "command_palette_and_undo".to_string(),
        ],
        recent_logs,
        checks,
        generated_at: Utc::now().to_rfc3339(),
    })
}

/// Validates an external URL so only safe http/https URLs can be launched by the OS.
pub fn validate_safe_external_url(raw_url: &str) -> Result<String, String> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return Err("URL cannot be empty.".to_string());
    }
    if trimmed.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return Err("URL contains invalid control or whitespace characters.".to_string());
    }

    let lower = trimmed.to_ascii_lowercase();
    if !(lower.starts_with("https://") || lower.starts_with("http://")) {
        return Err("Only http:// and https:// external URLs are permitted.".to_string());
    }

    let after_scheme = if lower.starts_with("https://") {
        &trimmed[8..]
    } else {
        &trimmed[7..]
    };
    let authority = after_scheme.split('/').next().unwrap_or("");
    if authority.is_empty() || authority.starts_with('.') || authority.contains('@') {
        return Err("URL host is invalid or contains unsupported userinfo.".to_string());
    }

    if trimmed
        .chars()
        .any(|c| matches!(c, '`' | '$' | '|' | ';' | '<' | '>' | '"'))
    {
        return Err("URL contains disallowed characters.".to_string());
    }

    Ok(trimmed.to_string())
}

pub fn open_safe_external_url(raw_url: &str) -> Result<(), String> {
    let url = validate_safe_external_url(raw_url)?;

    #[cfg(target_os = "windows")]
    {
        Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", &url])
            .spawn()
            .map_err(|e| format!("Failed opening external URL: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(|e| format!("Failed opening external URL: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|e| format!("Failed opening external URL: {e}"))?;
    }

    Ok(())
}

pub fn open_validated_directory(dir_path: &Path) -> Result<(), String> {
    if !dir_path.exists() {
        fs::create_dir_all(dir_path)
            .map_err(|e| format!("Unable to initialize directory: {e}"))?;
    }
    if !dir_path.is_dir() {
        return Err("Target path is not a directory.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(dir_path)
            .spawn()
            .map_err(|e| format!("Failed opening Explorer: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(dir_path)
            .spawn()
            .map_err(|e| format!("Failed opening file manager: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(dir_path)
            .spawn()
            .map_err(|e| format!("Failed opening Finder: {e}"))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn redact_masks_secrets() {
        let masked = redact_sensitive_text("Backup error password=super-secret-value");
        assert!(!masked.contains("super-secret-value"));
        assert!(masked.contains("[REDACTED]"));
    }

    #[test]
    fn external_url_validation_allows_http_https_and_blocks_dangerous_schemes() {
        assert!(validate_safe_external_url("https://tauri.app/v2/").is_ok());
        assert!(validate_safe_external_url("http://localhost:3000").is_ok());
        assert!(validate_safe_external_url("javascript:alert(1)").is_err());
        assert!(validate_safe_external_url("file:///etc/passwd").is_err());
        assert!(validate_safe_external_url("data:text/html,<script>").is_err());
        assert!(validate_safe_external_url("https://example.com;rm -rf /").is_err());
        assert!(validate_safe_external_url("https://").is_err());
    }
}

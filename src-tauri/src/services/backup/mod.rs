pub mod backup_compression;
pub mod backup_manager;
pub mod backup_manifest;
pub mod backup_scheduler;
pub mod backup_service;
pub mod backup_validator;

#[cfg(test)]
mod tests {
    use super::backup_compression::{
        read_backup_archive_entries, validate_archive_entry_name, write_backup_archive,
    };
    use super::backup_manager::{cleanup_old_backups, list_backups, update_backup_settings};
    use super::backup_service::{create_backup, verify_backup_file};
    use super::backup_validator::inspect_archive;
    use crate::database::DatabaseState;
    use crate::models::{
        BackupCompatibility, BackupRetentionPolicy, BackupType, CreateBackupInput,
        DuplicateStrategy, ExecuteImportInput, ExportFormat, ExportScope, ExportTasksRequest,
        ImportFormat, ParseImportFileInput, RestoreBackupInput, UpdateBackupSettingsInput,
    };
    use crate::services::export::export_service::{export_all_data, export_tasks};
    use crate::services::import::import_service::{execute_import, preview_import};
    use crate::services::restore::restore_service::restore_backup;
    use std::collections::BTreeMap;
    use std::fs::{self, File};
    use std::io::Write;
    use std::path::PathBuf;
    use zip::write::SimpleFileOptions;
    use zip::{CompressionMethod, ZipWriter};

    fn temp_workspace(name: &str) -> (PathBuf, DatabaseState) {
        let dir = std::env::temp_dir()
            .join(format!("taskora-p10-test-{name}-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).expect("create temp dir");
        let db_path = dir.join("taskora.db");
        let db = DatabaseState::initialize(&db_path).expect("initialize db");
        (dir, db)
    }

    #[test]
    fn creates_verifies_encrypts_and_restores_backup_with_safety_snapshot() {
        let (dir, db) = temp_workspace("bk-restore");
        let seeded = execute_import(
            &db,
            ExecuteImportInput {
                file_path: None,
                content: Some("title,project,priority,due_date\nPrepare Q4 report,Work,p1,2026-12-15\nBuy milk,,p3,2026-12-16\n".to_string()),
                file_name: "seed.csv".to_string(),
                format_override: None,
                column_mapping: None,
                duplicate_strategy: DuplicateStrategy::Skip,
                per_row_overrides: None,
                default_project_id: None,
                skip_invalid_rows: Some(true),
            },
        )
        .expect("seed tasks");
        assert_eq!(seeded.imported_count, 2);

        let bk_dir = dir.join("backups");
        let record = create_backup(
            None,
            &db,
            CreateBackupInput {
                backup_type: BackupType::Full,
                destination_path: Some(bk_dir.to_string_lossy().to_string()),
                custom_name: Some("encrypted-checkpoint".to_string()),
                password: Some("strong-pass-123".to_string()),
                notes: Some("Pre-refactor backup".to_string()),
            },
        )
        .expect("create encrypted backup");
        assert!(record.is_encrypted);
        assert!(PathBuf::from(&record.file_path).exists());

        // Inspect without password -> needs password
        let locked = inspect_archive(PathBuf::from(&record.file_path).as_path(), None);
        assert!(locked.needs_password);
        assert_eq!(locked.password_valid, None);

        // Inspect with wrong password -> rejected cleanly
        let wrong = inspect_archive(
            PathBuf::from(&record.file_path).as_path(),
            Some("wrong-pass"),
        );
        assert!(!wrong.is_valid);
        assert_eq!(wrong.password_valid, Some(false));

        // Inspect with right password -> valid with counts
        let verified = verify_backup_file(
            &db,
            Some(&record.id),
            PathBuf::from(&record.file_path).as_path(),
            Some("strong-pass-123"),
        );
        assert!(verified.is_valid);
        assert_eq!(verified.password_valid, Some(true));
        assert_eq!(verified.counts.as_ref().map(|c| c.total_tasks), Some(2));

        // Mutate workspace after backup
        execute_import(
            &db,
            ExecuteImportInput {
                file_path: None,
                content: Some("title\nExtra post-backup task\n".to_string()),
                file_name: "extra.csv".to_string(),
                format_override: None,
                column_mapping: None,
                duplicate_strategy: DuplicateStrategy::ImportAsNew,
                per_row_overrides: None,
                default_project_id: None,
                skip_invalid_rows: Some(true),
            },
        )
        .expect("add extra task");

        // Restore encrypted backup (creates safety backup automatically)
        let restored = restore_backup(
            None,
            &db,
            RestoreBackupInput {
                file_path: record.file_path.clone(),
                password: Some("strong-pass-123".to_string()),
                create_safety_backup: Some(true),
                restore_app_settings: Some(true),
            },
        )
        .expect("restore backup");
        assert!(restored.success);
        assert_eq!(restored.restored_counts.total_tasks, 2);
        assert!(restored.safety_backup_path.is_some());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn rejects_tampered_checksums_path_traversal_and_future_schemas() {
        assert!(validate_archive_entry_name("../evil.txt").is_err());
        assert!(validate_archive_entry_name("/etc/passwd").is_err());
        assert!(validate_archive_entry_name("C:\\windows\\win.ini").is_err());
        assert!(validate_archive_entry_name("metadata/app-settings.json").is_ok());

        let (dir, db) = temp_workspace("bk-security");
        let traversal_zip = dir.join("traversal.taskora-backup");
        {
            let file = File::create(&traversal_zip).expect("create traversal zip");
            let mut writer = ZipWriter::new(file);
            let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
            writer.start_file("../escape.txt", opts).expect("add entry");
            writer.write_all(b"evil").expect("write entry");
            writer.finish().expect("finish zip");
        }
        assert!(read_backup_archive_entries(&traversal_zip).is_err());

        // Create a real backup, tamper database bytes inside ZIP, and ensure SHA-256 verification fails
        let bk_dir = dir.join("backups");
        let rec = create_backup(
            None,
            &db,
            CreateBackupInput {
                backup_type: BackupType::Database,
                destination_path: Some(bk_dir.to_string_lossy().to_string()),
                custom_name: Some("tamper-target".to_string()),
                password: None,
                notes: None,
            },
        )
        .expect("create baseline backup");

        let mut entries = read_backup_archive_entries(PathBuf::from(&rec.file_path).as_path())
            .expect("read archive entries");
        entries.insert("database.sqlite".to_string(), b"CORRUPTED_BYTES".to_vec());
        let tampered_path = dir.join("tampered.taskora-backup");
        write_backup_archive(&tampered_path, &entries).expect("write tampered archive");
        let tampered_inspection = inspect_archive(&tampered_path, None);
        assert!(!tampered_inspection.is_valid);
        assert_eq!(tampered_inspection.compatibility, BackupCompatibility::Corrupted);

        // Future schema version in manifest -> rejected as IncompatibleFutureVersion
        let mut future_entries: BTreeMap<String, Vec<u8>> =
            read_backup_archive_entries(PathBuf::from(&rec.file_path).as_path())
                .expect("read archive entries");
        let mut manifest_val: serde_json::Value =
            serde_json::from_slice(future_entries.get("manifest.json").unwrap()).unwrap();
        manifest_val["schemaVersion"] = serde_json::json!(999);
        future_entries.insert(
            "manifest.json".to_string(),
            serde_json::to_vec_pretty(&manifest_val).unwrap(),
        );
        let future_path = dir.join("future.taskora-backup");
        write_backup_archive(&future_path, &future_entries).expect("write future archive");
        let future_insp = inspect_archive(&future_path, None);
        assert!(!future_insp.is_valid);
        assert_eq!(
            future_insp.compatibility,
            BackupCompatibility::IncompatibleFutureVersion
        );

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn enforces_retention_cleanup_and_round_trips_exports_and_imports() {
        let (dir, db) = temp_workspace("exp-imp");
        let todoist_csv = "TYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,AUTHOR,RESPONSIBLE,DATE,DATE_LANG,TIMEZONE,LABELS,SECTION\nsection,Sprint 1,,,,,,,,,,\ntask,Ship release @urgent,Release checklist,4,1,,,2026-12-20,en,UTC,,Sprint 1\ntask,Write changelog,Subtask item,3,2,,,2026-12-19,en,UTC,docs,Sprint 1\n";

        let preview = preview_import(
            &db,
            ParseImportFileInput {
                file_path: None,
                content: Some(todoist_csv.to_string()),
                file_name: "Product_Launch.csv".to_string(),
                format_override: None,
                column_mapping: None,
            },
        )
        .expect("preview todoist");
        assert_eq!(preview.detected_format, ImportFormat::TodoistCsv);
        assert_eq!(preview.total_rows, 2);
        assert_eq!(preview.rows[0].priority, 1); // Todoist 4 -> Taskora P1
        assert_eq!(preview.rows[1].parent_row_index, Some(0));

        let imported = execute_import(
            &db,
            ExecuteImportInput {
                file_path: None,
                content: Some(todoist_csv.to_string()),
                file_name: "Product_Launch.csv".to_string(),
                format_override: None,
                column_mapping: None,
                duplicate_strategy: DuplicateStrategy::Skip,
                per_row_overrides: None,
                default_project_id: None,
                skip_invalid_rows: Some(true),
            },
        )
        .expect("execute todoist import");
        assert_eq!(imported.imported_count, 2);

        // Export CSV & iCalendar & Full Workspace JSON
        let csv_res = export_tasks(
            &db,
            ExportTasksRequest {
                format: ExportFormat::Csv,
                scope: ExportScope::AllTasks,
                project_ids: None,
                label_id: None,
                filter_id: None,
                date_from: None,
                date_to: None,
                include_completed: Some(true),
                include_deleted: Some(false),
                include_subtasks: Some(true),
                fields: None,
                output_path: None,
            },
        )
        .expect("export csv");
        assert_eq!(csv_res.record_count, 2);
        assert!(csv_res.content.unwrap_or_default().contains("Ship release"));

        let ics_res = export_tasks(
            &db,
            ExportTasksRequest {
                format: ExportFormat::Ical,
                scope: ExportScope::AllTasks,
                project_ids: None,
                label_id: None,
                filter_id: None,
                date_from: None,
                date_to: None,
                include_completed: Some(false),
                include_deleted: Some(false),
                include_subtasks: Some(true),
                fields: None,
                output_path: None,
            },
        )
        .expect("export ics");
        assert!(ics_res.content.unwrap_or_default().contains("BEGIN:VEVENT"));

        let full_json = export_all_data(&db, None).expect("export workspace json");
        assert_eq!(full_json.record_count, 2);

        // Retention policy Keep5 preserves latest 5 backups after creating 7
        update_backup_settings(
            &db,
            UpdateBackupSettingsInput {
                auto_backup_enabled: None,
                frequency: None,
                preferred_time: None,
                destination_dir: Some(Some(dir.join("bk").to_string_lossy().to_string())),
                retention_policy: Some(BackupRetentionPolicy::Keep5),
                backup_before_migration: None,
                backup_before_update: None,
                include_attachments: None,
            },
        )
        .expect("update retention");
        for i in 0..7 {
            create_backup(
                None,
                &db,
                CreateBackupInput {
                    backup_type: BackupType::Database,
                    destination_path: None,
                    custom_name: Some(format!("bk-{i}")),
                    password: None,
                    notes: None,
                },
            )
            .expect("create backup in retention test");
        }
        let cleanup = cleanup_old_backups(&db).expect("cleanup");
        assert_eq!(cleanup.deleted_count, 2);
        assert_eq!(cleanup.kept_count, 5);
        assert_eq!(list_backups(&db).expect("list backups").len(), 5);

        let _ = fs::remove_dir_all(&dir);
    }
}


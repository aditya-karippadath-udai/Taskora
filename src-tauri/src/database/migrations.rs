use chrono::Utc;
use rusqlite::backup::Backup;
use rusqlite::Connection;
use std::fs;
use std::path::PathBuf;

use super::connection::DatabaseError;

pub const CURRENT_SCHEMA_VERSION: u32 = 10;

pub fn run_migrations(conn: &mut Connection) -> Result<(), DatabaseError> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS _foundation_meta (
            key TEXT PRIMARY KEY NOT NULL,
            value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _schema_migrations (
            version INTEGER PRIMARY KEY NOT NULL,
            name TEXT NOT NULL,
            applied_at TEXT NOT NULL
        );
        ",
    )?;

    let current_version: u32 = conn
        .query_row(
            "SELECT COALESCE(MAX(version), 0) FROM _schema_migrations",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);

    // Automatically create a consistent pre-migration SQLite snapshot when upgrading an existing file-backed database
    if current_version > 0 && current_version < CURRENT_SCHEMA_VERSION {
        if let Some(raw_path) = conn.path() {
            if !raw_path.is_empty() && raw_path != ":memory:" {
                let db_path = PathBuf::from(raw_path);
                if let Some(parent) = db_path.parent() {
                    let backup_dir = parent.join("backups");
                    if fs::create_dir_all(&backup_dir).is_ok() {
                        let ts = Utc::now().format("%Y%m%dT%H%M%SZ");
                        let safety_path = backup_dir.join(format!(
                            "safety-pre-migration-v{current_version}-{ts}.sqlite"
                        ));
                        if let Ok(mut dst) = Connection::open(&safety_path) {
                            if let Ok(backup) = Backup::new(conn, &mut dst) {
                                let _ = backup.run_to_completion(256, std::time::Duration::from_millis(2), None);
                            }
                        }
                    }
                }
            }
        }
    }

    if current_version < 1 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            "
            INSERT OR IGNORE INTO _foundation_meta (key, value)
            VALUES ('schema_version', '1');
            INSERT OR IGNORE INTO _schema_migrations (version, name, applied_at)
            VALUES (1, 'phase_1_foundation', datetime('now'));
            ",
        )?;
        tx.commit()?;
    }

    if current_version < 2 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY NOT NULL,
                title TEXT NOT NULL,
                description TEXT,
                priority INTEGER NOT NULL DEFAULT 4 CHECK (priority BETWEEN 1 AND 4),
                status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'completed')),
                due_date TEXT,
                due_time TEXT,
                deadline TEXT,
                estimated_duration INTEGER CHECK (estimated_duration IS NULL OR estimated_duration > 0),
                actual_duration INTEGER NOT NULL DEFAULT 0 CHECK (actual_duration >= 0),
                parent_task_id TEXT REFERENCES tasks(id) ON DELETE CASCADE,
                project_id TEXT,
                section_id TEXT,
                position INTEGER NOT NULL DEFAULT 0,
                is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
                is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                completed_at TEXT,
                deleted_at TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
            CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
            CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks(priority);
            CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
            CREATE INDEX IF NOT EXISTS idx_tasks_parent_task_id ON tasks(parent_task_id);
            CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON tasks(created_at);
            CREATE INDEX IF NOT EXISTS idx_tasks_deleted_at ON tasks(deleted_at);

            CREATE TABLE IF NOT EXISTS task_activity (
                id TEXT PRIMARY KEY NOT NULL,
                task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
                event_type TEXT NOT NULL,
                event_description TEXT NOT NULL,
                timestamp TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_task_activity_task_id
                ON task_activity(task_id, timestamp DESC);

            INSERT OR REPLACE INTO _foundation_meta (key, value)
            VALUES ('schema_version', '2');

            INSERT OR IGNORE INTO _schema_migrations (version, name, applied_at)
            VALUES (2, 'phase_2_core_tasks', datetime('now'));
            ",
        )?;
        tx.commit()?;
    }

    if current_version < 3 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                description TEXT,
                icon TEXT NOT NULL DEFAULT 'folder',
                color TEXT NOT NULL DEFAULT '#3B82F6',
                is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
                is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
                view_type TEXT NOT NULL DEFAULT 'list' CHECK (view_type IN ('list', 'board', 'table')),
                position INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                completed_at TEXT,
                deleted_at TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_projects_favorite ON projects(is_favorite);
            CREATE INDEX IF NOT EXISTS idx_projects_archived ON projects(is_archived);
            CREATE INDEX IF NOT EXISTS idx_projects_position ON projects(position);
            CREATE INDEX IF NOT EXISTS idx_projects_deleted_at ON projects(deleted_at);

            CREATE TABLE IF NOT EXISTS sections (
                id TEXT PRIMARY KEY NOT NULL,
                project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                position INTEGER NOT NULL DEFAULT 0,
                is_collapsed INTEGER NOT NULL DEFAULT 0 CHECK (is_collapsed IN (0, 1)),
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_sections_project_position
                ON sections(project_id, position);

            CREATE TABLE IF NOT EXISTS labels (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL UNIQUE COLLATE NOCASE,
                color TEXT NOT NULL DEFAULT '#3B82F6',
                description TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS task_labels (
                task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
                label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
                created_at TEXT NOT NULL,
                PRIMARY KEY (task_id, label_id)
            );

            CREATE INDEX IF NOT EXISTS idx_task_labels_label_id ON task_labels(label_id);

            CREATE TABLE IF NOT EXISTS project_templates (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                description TEXT,
                icon TEXT NOT NULL DEFAULT 'folder',
                color TEXT NOT NULL DEFAULT '#3B82F6',
                view_type TEXT NOT NULL DEFAULT 'list' CHECK (view_type IN ('list', 'board', 'table')),
                sections_json TEXT NOT NULL DEFAULT '[]',
                is_builtin INTEGER NOT NULL DEFAULT 0 CHECK (is_builtin IN (0, 1)),
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_tasks_section_id ON tasks(section_id);

            INSERT OR IGNORE INTO project_templates (
                id, name, description, icon, color, view_type, sections_json, is_builtin, created_at, updated_at
            ) VALUES
                (
                    'tpl-software-dev',
                    'Software Development',
                    'Structured engineering workflow from planning through QA and release.',
                    'code',
                    '#3B82F6',
                    'board',
                    '[\"Planning\",\"Backlog\",\"In Progress\",\"Testing\",\"Completed\"]',
                    1,
                    datetime('now'),
                    datetime('now')
                ),
                (
                    'tpl-study-plan',
                    'Study Plan',
                    'Organize topics across learning, hands-on practice, and spaced revision.',
                    'book-open',
                    '#8B5CF6',
                    'list',
                    '[\"To Learn\",\"Learning\",\"Practice\",\"Revision\",\"Completed\"]',
                    1,
                    datetime('now'),
                    datetime('now')
                ),
                (
                    'tpl-personal-goals',
                    'Personal Goals',
                    'Track personal milestones and steady progress at your own pace.',
                    'target',
                    '#22C55E',
                    'list',
                    '[\"Not Started\",\"In Progress\",\"Completed\"]',
                    1,
                    datetime('now'),
                    datetime('now')
                ),
                (
                    'tpl-work-management',
                    'Work Management',
                    'Coordinate deliverables across backlog, active execution, and review.',
                    'briefcase',
                    '#F59E0B',
                    'board',
                    '[\"Backlog\",\"In Review\",\"Active\",\"Done\"]',
                    1,
                    datetime('now'),
                    datetime('now')
                ),
                (
                    'tpl-research-project',
                    'Research Project',
                    'Manage literature review, methodology, experiments, and final write-up.',
                    'microscope',
                    '#06B6D4',
                    'list',
                    '[\"Literature Review\",\"Methodology\",\"Experiments\",\"Drafting\",\"Completed\"]',
                    1,
                    datetime('now'),
                    datetime('now')
                ),
                (
                    'tpl-empty',
                    'Custom Empty Project',
                    'Start from a clean canvas with no predefined sections.',
                    'folder',
                    '#64748B',
                    'list',
                    '[]',
                    1,
                    datetime('now'),
                    datetime('now')
                );

            INSERT OR REPLACE INTO _foundation_meta (key, value)
            VALUES ('schema_version', '3');

            INSERT OR IGNORE INTO _schema_migrations (version, name, applied_at)
            VALUES (3, 'phase_3_projects_sections_labels', datetime('now'));
            ",
        )?;
        tx.commit()?;
    }

    if current_version < 4 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            "
            ALTER TABLE projects ADD COLUMN last_accessed_at TEXT;

            CREATE INDEX IF NOT EXISTS idx_tasks_updated_at ON tasks(updated_at);
            CREATE INDEX IF NOT EXISTS idx_tasks_completed_at ON tasks(completed_at);
            CREATE INDEX IF NOT EXISTS idx_tasks_due_date_status ON tasks(due_date, status, deleted_at);
            CREATE INDEX IF NOT EXISTS idx_tasks_project_section ON tasks(project_id, section_id, deleted_at);
            CREATE INDEX IF NOT EXISTS idx_projects_updated_at ON projects(updated_at);

            CREATE TABLE IF NOT EXISTS recent_searches (
                id TEXT PRIMARY KEY NOT NULL,
                query TEXT NOT NULL UNIQUE COLLATE NOCASE,
                searched_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_recent_searches_searched_at
                ON recent_searches(searched_at DESC);

            CREATE TABLE IF NOT EXISTS view_preferences (
                scope_key TEXT PRIMARY KEY NOT NULL,
                view_mode TEXT NOT NULL DEFAULT 'list' CHECK (view_mode IN ('list', 'board', 'table')),
                sort_by TEXT NOT NULL DEFAULT 'manual',
                sort_direction TEXT NOT NULL DEFAULT 'asc' CHECK (sort_direction IN ('asc', 'desc')),
                group_by TEXT NOT NULL DEFAULT 'none',
                show_completed INTEGER NOT NULL DEFAULT 1 CHECK (show_completed IN (0, 1)),
                show_descriptions INTEGER NOT NULL DEFAULT 1 CHECK (show_descriptions IN (0, 1)),
                density TEXT NOT NULL DEFAULT 'comfortable' CHECK (density IN ('comfortable', 'compact')),
                show_labels INTEGER NOT NULL DEFAULT 1 CHECK (show_labels IN (0, 1)),
                show_due_times INTEGER NOT NULL DEFAULT 1 CHECK (show_due_times IN (0, 1)),
                visible_columns_json TEXT NOT NULL DEFAULT '[\"task\",\"priority\",\"status\",\"dueDate\",\"project\",\"section\",\"labels\",\"createdAt\"]',
                column_widths_json TEXT NOT NULL DEFAULT '{}',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS saved_filters (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL UNIQUE COLLATE NOCASE,
                description TEXT,
                filter_json TEXT NOT NULL,
                color TEXT NOT NULL DEFAULT '#3B82F6',
                is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
                position INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_saved_filters_favorite
                ON saved_filters(is_favorite, position);

            INSERT OR REPLACE INTO _foundation_meta (key, value)
            VALUES ('schema_version', '4');

            INSERT OR IGNORE INTO _schema_migrations (version, name, applied_at)
            VALUES (4, 'phase_4_navigation_views_preferences', datetime('now'));
            ",
        )?;
        tx.commit()?;
    }

    if current_version < 5 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS recurrence_rules (
                id TEXT PRIMARY KEY NOT NULL,
                title_template TEXT NOT NULL,
                description_template TEXT,
                priority INTEGER NOT NULL DEFAULT 4 CHECK (priority BETWEEN 1 AND 4),
                project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
                section_id TEXT REFERENCES sections(id) ON DELETE SET NULL,
                due_time TEXT,
                estimated_duration INTEGER CHECK (estimated_duration IS NULL OR estimated_duration > 0),
                is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
                label_ids_json TEXT NOT NULL DEFAULT '[]',
                subtasks_json TEXT NOT NULL DEFAULT '[]',
                frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly', 'yearly')),
                interval INTEGER NOT NULL DEFAULT 1 CHECK (interval >= 1 AND interval <= 3650),
                start_date TEXT NOT NULL,
                end_date TEXT,
                max_occurrences INTEGER CHECK (max_occurrences IS NULL OR max_occurrences >= 1),
                days_of_week TEXT,
                day_of_month INTEGER CHECK (day_of_month IS NULL OR day_of_month = -1 OR (day_of_month BETWEEN 1 AND 31)),
                month_of_year INTEGER CHECK (month_of_year IS NULL OR (month_of_year BETWEEN 1 AND 12)),
                week_of_month INTEGER CHECK (week_of_month IS NULL OR week_of_month IN (-1, 1, 2, 3, 4)),
                weekday_of_month INTEGER CHECK (weekday_of_month IS NULL OR (weekday_of_month BETWEEN 1 AND 7)),
                monthly_policy TEXT NOT NULL DEFAULT 'clamp' CHECK (monthly_policy IN ('clamp', 'skip')),
                end_condition TEXT NOT NULL DEFAULT 'never' CHECK (end_condition IN ('never', 'on_date', 'after_count')),
                timezone TEXT NOT NULL DEFAULT 'local',
                status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'stopped', 'completed')),
                rule_summary TEXT NOT NULL DEFAULT '',
                next_occurrence_date TEXT,
                last_generated_date TEXT,
                generated_count INTEGER NOT NULL DEFAULT 0 CHECK (generated_count >= 0),
                is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                deleted_at TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_recurrence_rules_active_next
                ON recurrence_rules(is_active, status, deleted_at, next_occurrence_date);
            CREATE INDEX IF NOT EXISTS idx_recurrence_rules_project
                ON recurrence_rules(project_id, deleted_at);

            CREATE TABLE IF NOT EXISTS task_recurrence (
                task_id TEXT PRIMARY KEY NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
                recurrence_rule_id TEXT NOT NULL REFERENCES recurrence_rules(id) ON DELETE CASCADE,
                occurrence_date TEXT NOT NULL,
                occurrence_index INTEGER NOT NULL CHECK (occurrence_index >= 1),
                is_template INTEGER NOT NULL DEFAULT 0 CHECK (is_template IN (0, 1)),
                is_skipped INTEGER NOT NULL DEFAULT 0 CHECK (is_skipped IN (0, 1)),
                is_individually_modified INTEGER NOT NULL DEFAULT 0 CHECK (is_individually_modified IN (0, 1)),
                generated_at TEXT NOT NULL,
                UNIQUE(recurrence_rule_id, occurrence_date),
                UNIQUE(recurrence_rule_id, occurrence_index)
            );

            CREATE INDEX IF NOT EXISTS idx_task_recurrence_rule_date
                ON task_recurrence(recurrence_rule_id, occurrence_date);

            ALTER TABLE tasks ADD COLUMN recurrence_rule_id TEXT REFERENCES recurrence_rules(id) ON DELETE SET NULL;
            ALTER TABLE tasks ADD COLUMN occurrence_date TEXT;
            ALTER TABLE tasks ADD COLUMN is_recurring INTEGER NOT NULL DEFAULT 0 CHECK (is_recurring IN (0, 1));

            CREATE INDEX IF NOT EXISTS idx_tasks_recurrence_rule_id
                ON tasks(recurrence_rule_id, occurrence_date);

            INSERT OR REPLACE INTO _foundation_meta (key, value)
            VALUES ('schema_version', '5');

            INSERT OR IGNORE INTO _schema_migrations (version, name, applied_at)
            VALUES (5, 'phase_6_recurring_tasks', datetime('now'));
            ",
        )?;
        tx.commit()?;
    }

    if current_version < 6 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS reminders (
                id TEXT PRIMARY KEY NOT NULL,
                task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
                recurrence_rule_id TEXT REFERENCES recurrence_rules(id) ON DELETE SET NULL,
                occurrence_date TEXT,
                reminder_type TEXT NOT NULL CHECK (reminder_type IN ('absolute', 'before_due', 'at_due', 'after_due', 'overdue')),
                trigger_at TEXT NOT NULL,
                relative_offset_minutes INTEGER,
                status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'delivered', 'dismissed', 'snoozed', 'cancelled', 'failed')),
                is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1)),
                repeat_count INTEGER NOT NULL DEFAULT 0 CHECK (repeat_count >= 0),
                last_error TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                dismissed_at TEXT,
                delivered_at TEXT,
                deleted_at TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_reminders_trigger_at ON reminders(trigger_at);
            CREATE INDEX IF NOT EXISTS idx_reminders_status ON reminders(status);
            CREATE INDEX IF NOT EXISTS idx_reminders_task_id ON reminders(task_id);
            CREATE INDEX IF NOT EXISTS idx_reminders_recurrence_rule_id ON reminders(recurrence_rule_id);
            CREATE INDEX IF NOT EXISTS idx_reminders_is_enabled ON reminders(is_enabled);
            CREATE INDEX IF NOT EXISTS idx_reminders_due_lookup ON reminders(status, is_enabled, deleted_at, trigger_at);
            CREATE UNIQUE INDEX IF NOT EXISTS idx_reminders_unique_active
                ON reminders(task_id, reminder_type, COALESCE(relative_offset_minutes, -999999), trigger_at)
                WHERE deleted_at IS NULL AND status IN ('scheduled', 'snoozed');

            CREATE TABLE IF NOT EXISTS notification_history (
                id TEXT PRIMARY KEY NOT NULL,
                reminder_id TEXT REFERENCES reminders(id) ON DELETE SET NULL,
                task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
                notification_type TEXT NOT NULL,
                title TEXT NOT NULL,
                body TEXT NOT NULL,
                delivered_at TEXT NOT NULL,
                action_taken TEXT,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_notification_history_delivered
                ON notification_history(delivered_at DESC);
            CREATE INDEX IF NOT EXISTS idx_notification_history_task
                ON notification_history(task_id);

            CREATE TABLE IF NOT EXISTS notification_settings (
                id TEXT PRIMARY KEY NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
                task_reminders_enabled INTEGER NOT NULL DEFAULT 1 CHECK (task_reminders_enabled IN (0, 1)),
                overdue_reminders_enabled INTEGER NOT NULL DEFAULT 1 CHECK (overdue_reminders_enabled IN (0, 1)),
                overdue_repeat_interval_minutes INTEGER NOT NULL DEFAULT 120 CHECK (overdue_repeat_interval_minutes >= 5),
                overdue_max_repeats INTEGER NOT NULL DEFAULT 3 CHECK (overdue_max_repeats >= 0),
                recurring_reminders_enabled INTEGER NOT NULL DEFAULT 1 CHECK (recurring_reminders_enabled IN (0, 1)),
                sound_enabled INTEGER NOT NULL DEFAULT 1 CHECK (sound_enabled IN (0, 1)),
                default_reminder_time TEXT NOT NULL DEFAULT '09:00',
                default_lead_minutes INTEGER NOT NULL DEFAULT 15 CHECK (default_lead_minutes >= 0),
                show_task_details_in_notifications INTEGER NOT NULL DEFAULT 1 CHECK (show_task_details_in_notifications IN (0, 1)),
                missed_reminder_policy TEXT NOT NULL DEFAULT 'deliver_immediately' CHECK (missed_reminder_policy IN ('deliver_immediately', 'skip_stale', 'digest')),
                max_acceptable_lateness_minutes INTEGER NOT NULL DEFAULT 720 CHECK (max_acceptable_lateness_minutes >= 1),
                quiet_hours_enabled INTEGER NOT NULL DEFAULT 0 CHECK (quiet_hours_enabled IN (0, 1)),
                quiet_hours_start TEXT NOT NULL DEFAULT '22:00',
                quiet_hours_end TEXT NOT NULL DEFAULT '08:00',
                quiet_hours_days_json TEXT NOT NULL DEFAULT '[1,2,3,4,5,6,7]',
                quiet_hours_defer_until_end INTEGER NOT NULL DEFAULT 1 CHECK (quiet_hours_defer_until_end IN (0, 1)),
                notifications_paused INTEGER NOT NULL DEFAULT 0 CHECK (notifications_paused IN (0, 1)),
                notifications_paused_until TEXT,
                close_behavior TEXT NOT NULL DEFAULT 'minimize_to_tray' CHECK (close_behavior IN ('exit', 'minimize_to_tray')),
                launch_on_startup INTEGER NOT NULL DEFAULT 0 CHECK (launch_on_startup IN (0, 1)),
                updated_at TEXT NOT NULL
            );

            INSERT OR IGNORE INTO notification_settings (id, updated_at)
            VALUES ('default', datetime('now'));

            ALTER TABLE recurrence_rules ADD COLUMN default_reminders_json TEXT NOT NULL DEFAULT '[]';

            INSERT OR REPLACE INTO _foundation_meta (key, value)
            VALUES ('schema_version', '6');

            INSERT OR IGNORE INTO _schema_migrations (version, name, applied_at)
            VALUES (6, 'phase_7_reminders_desktop', datetime('now'));
            ",
        )?;
        tx.commit()?;
    }

    if current_version < 7 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            "
            ALTER TABLE recent_searches ADD COLUMN result_count INTEGER NOT NULL DEFAULT 0;
            ALTER TABLE recent_searches ADD COLUMN is_saved_as_filter INTEGER NOT NULL DEFAULT 0 CHECK (is_saved_as_filter IN (0, 1));

            CREATE TABLE IF NOT EXISTS custom_filters (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL UNIQUE COLLATE NOCASE,
                description TEXT,
                icon TEXT DEFAULT 'filter',
                color TEXT DEFAULT '#3B82F6',
                query_definition TEXT NOT NULL,
                query_version INTEGER NOT NULL DEFAULT 1,
                position INTEGER NOT NULL DEFAULT 0,
                is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                deleted_at TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_custom_filters_active_pos
                ON custom_filters(deleted_at, is_favorite, position);
            CREATE INDEX IF NOT EXISTS idx_custom_filters_deleted
                ON custom_filters(deleted_at);

            CREATE TABLE IF NOT EXISTS search_settings (
                id TEXT PRIMARY KEY NOT NULL,
                enable_search_history INTEGER NOT NULL DEFAULT 1 CHECK (enable_search_history IN (0, 1)),
                default_search_scope TEXT NOT NULL DEFAULT 'all' CHECK (default_search_scope IN ('all', 'tasks', 'projects', 'sections', 'labels')),
                default_result_limit INTEGER NOT NULL DEFAULT 50 CHECK (default_result_limit BETWEEN 5 AND 500),
                search_in_descriptions INTEGER NOT NULL DEFAULT 1 CHECK (search_in_descriptions IN (0, 1)),
                include_completed_in_search INTEGER NOT NULL DEFAULT 1 CHECK (include_completed_in_search IN (0, 1)),
                show_search_suggestions INTEGER NOT NULL DEFAULT 1 CHECK (show_search_suggestions IN (0, 1)),
                enable_advanced_query_syntax INTEGER NOT NULL DEFAULT 1 CHECK (enable_advanced_query_syntax IN (0, 1)),
                updated_at TEXT NOT NULL
            );

            INSERT OR IGNORE INTO search_settings (id, updated_at)
            VALUES ('default', datetime('now'));

            CREATE INDEX IF NOT EXISTS idx_tasks_priority_status_deleted
                ON tasks(priority, status, deleted_at);
            CREATE INDEX IF NOT EXISTS idx_tasks_created_at_deleted
                ON tasks(created_at, deleted_at);
            CREATE INDEX IF NOT EXISTS idx_tasks_is_favorite_deleted
                ON tasks(is_favorite, deleted_at);
            CREATE INDEX IF NOT EXISTS idx_tasks_is_recurring_deleted
                ON tasks(is_recurring, deleted_at);
            CREATE INDEX IF NOT EXISTS idx_tasks_estimated_duration
                ON tasks(estimated_duration, deleted_at);

            CREATE VIRTUAL TABLE IF NOT EXISTS tasks_fts USING fts5(
                task_id UNINDEXED,
                title,
                description
            );

            INSERT INTO tasks_fts (task_id, title, description)
            SELECT id, title, COALESCE(description, '')
            FROM tasks
            WHERE deleted_at IS NULL;

            CREATE TRIGGER IF NOT EXISTS tasks_fts_ai AFTER INSERT ON tasks
            WHEN NEW.deleted_at IS NULL
            BEGIN
                INSERT INTO tasks_fts (task_id, title, description)
                VALUES (NEW.id, NEW.title, COALESCE(NEW.description, ''));
            END;

            CREATE TRIGGER IF NOT EXISTS tasks_fts_ad AFTER DELETE ON tasks
            BEGIN
                DELETE FROM tasks_fts WHERE task_id = OLD.id;
            END;

            CREATE TRIGGER IF NOT EXISTS tasks_fts_au AFTER UPDATE ON tasks
            BEGIN
                DELETE FROM tasks_fts WHERE task_id = OLD.id;
                INSERT INTO tasks_fts (task_id, title, description)
                SELECT NEW.id, NEW.title, COALESCE(NEW.description, '')
                WHERE NEW.deleted_at IS NULL;
            END;

            INSERT OR REPLACE INTO _foundation_meta (key, value)
            VALUES ('schema_version', '7');

            INSERT OR IGNORE INTO _schema_migrations (version, name, applied_at)
            VALUES (7, 'phase_8_search_and_custom_filters', datetime('now'));
            ",
        )?;

        // Migrate any existing v4 saved_filters rows into custom_filters with v1 FilterDefinition JSON
        let legacy_rows: Vec<(String, String, Option<String>, String, String, i64, i32, String, String)> = {
            let mut stmt = tx.prepare(
                "SELECT id, name, description, filter_json, color, is_favorite, position, created_at, updated_at FROM saved_filters",
            )?;
            let mapped = stmt.query_map([], |row| {
                Ok((
                    row.get(0)?,
                    row.get(1)?,
                    row.get(2)?,
                    row.get(3)?,
                    row.get(4)?,
                    row.get(5)?,
                    row.get(6)?,
                    row.get(7)?,
                    row.get(8)?,
                ))
            })?;
            mapped.collect::<Result<Vec<_>, _>>()?
        };

        for (id, name, description, filter_json, color, is_favorite, position, created_at, updated_at) in legacy_rows {
            let migrated_def = convert_legacy_filter_json(&filter_json);
            tx.execute(
                "INSERT OR IGNORE INTO custom_filters (
                    id, name, description, icon, color, query_definition, query_version,
                    position, is_favorite, created_at, updated_at, deleted_at
                ) VALUES (?1, ?2, ?3, 'filter', ?4, ?5, 1, ?6, ?7, ?8, ?9, NULL)",
                rusqlite::params![
                    id,
                    name,
                    description,
                    color,
                    migrated_def,
                    position,
                    is_favorite,
                    created_at,
                    updated_at
                ],
            )?;
        }

        tx.commit()?;
    }

    if current_version < 8 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS productivity_goals (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                description TEXT,
                goal_type TEXT NOT NULL CHECK (goal_type IN ('daily', 'weekly', 'monthly', 'project', 'completion_rate')),
                metric_type TEXT NOT NULL CHECK (metric_type IN ('tasks_completed', 'tasks_created', 'project_completion', 'completion_rate')),
                target_value REAL NOT NULL CHECK (target_value > 0),
                project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
                start_date TEXT NOT NULL,
                end_date TEXT,
                is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
                is_paused INTEGER NOT NULL DEFAULT 0 CHECK (is_paused IN (0, 1)),
                position INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                deleted_at TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_productivity_goals_active
                ON productivity_goals(deleted_at, is_active, is_paused, position);
            CREATE INDEX IF NOT EXISTS idx_productivity_goals_project
                ON productivity_goals(project_id, deleted_at);

            CREATE TABLE IF NOT EXISTS goal_progress_history (
                id TEXT PRIMARY KEY NOT NULL,
                goal_id TEXT NOT NULL REFERENCES productivity_goals(id) ON DELETE CASCADE,
                period_start TEXT NOT NULL,
                period_end TEXT NOT NULL,
                actual_value REAL NOT NULL DEFAULT 0,
                target_value REAL NOT NULL,
                completion_percentage REAL NOT NULL DEFAULT 0,
                is_completed INTEGER NOT NULL DEFAULT 0 CHECK (is_completed IN (0, 1)),
                calculated_at TEXT NOT NULL,
                UNIQUE(goal_id, period_start, period_end)
            );

            CREATE INDEX IF NOT EXISTS idx_goal_progress_history_goal_period
                ON goal_progress_history(goal_id, period_start DESC, period_end DESC);

            CREATE TABLE IF NOT EXISTS productivity_settings (
                id TEXT PRIMARY KEY NOT NULL,
                first_day_of_week INTEGER NOT NULL DEFAULT 1 CHECK (first_day_of_week BETWEEN 1 AND 7),
                daily_reset_time TEXT NOT NULL DEFAULT '00:00',
                default_date_range TEXT NOT NULL DEFAULT '30d' CHECK (default_date_range IN ('7d', '30d', '90d', '6m', '12m')),
                preferred_chart_type TEXT NOT NULL DEFAULT 'bar' CHECK (preferred_chart_type IN ('bar', 'line', 'area')),
                count_subtasks_in_goals INTEGER NOT NULL DEFAULT 0 CHECK (count_subtasks_in_goals IN (0, 1)),
                include_archived_projects INTEGER NOT NULL DEFAULT 0 CHECK (include_archived_projects IN (0, 1)),
                exclude_deleted_tasks INTEGER NOT NULL DEFAULT 1 CHECK (exclude_deleted_tasks IN (0, 1)),
                streak_daily_target INTEGER NOT NULL DEFAULT 1 CHECK (streak_daily_target >= 1),
                streak_count_non_working_days INTEGER NOT NULL DEFAULT 1 CHECK (streak_count_non_working_days IN (0, 1)),
                streak_working_days_json TEXT NOT NULL DEFAULT '[1,2,3,4,5]',
                updated_at TEXT NOT NULL
            );

            INSERT OR IGNORE INTO productivity_settings (id, updated_at)
            VALUES ('default', datetime('now'));

            CREATE TABLE IF NOT EXISTS streak_target_history (
                effective_date TEXT PRIMARY KEY NOT NULL,
                daily_target INTEGER NOT NULL CHECK (daily_target >= 1),
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS insight_dismissals (
                id TEXT PRIMARY KEY NOT NULL,
                insight_key TEXT NOT NULL UNIQUE,
                metric_fingerprint TEXT NOT NULL,
                dismissed_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_insight_dismissals_key
                ON insight_dismissals(insight_key);

            CREATE INDEX IF NOT EXISTS idx_tasks_completed_deleted
                ON tasks(completed_at, deleted_at);
            CREATE INDEX IF NOT EXISTS idx_tasks_project_status_deleted
                ON tasks(project_id, status, deleted_at);
            CREATE INDEX IF NOT EXISTS idx_tasks_parent_status_deleted
                ON tasks(parent_task_id, status, deleted_at);
            CREATE INDEX IF NOT EXISTS idx_task_activity_event_timestamp
                ON task_activity(event_type, timestamp DESC);

            INSERT OR REPLACE INTO _foundation_meta (key, value)
            VALUES ('schema_version', '8');

            INSERT OR IGNORE INTO _schema_migrations (version, name, applied_at)
            VALUES (8, 'phase_9_productivity_analytics_and_goals', datetime('now'));
            ",
        )?;
        tx.commit()?;
    }

    if current_version < 9 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS backup_settings (
                id TEXT PRIMARY KEY NOT NULL,
                auto_backup_enabled INTEGER NOT NULL DEFAULT 0 CHECK (auto_backup_enabled IN (0, 1)),
                frequency TEXT NOT NULL DEFAULT 'weekly' CHECK (frequency IN ('daily', 'weekly', 'monthly')),
                preferred_time TEXT NOT NULL DEFAULT '02:00',
                destination_dir TEXT,
                retention_policy TEXT NOT NULL DEFAULT 'keep_10' CHECK (retention_policy IN ('keep_5', 'keep_10', 'keep_20', 'keep_30', 'keep_all')),
                backup_before_migration INTEGER NOT NULL DEFAULT 1 CHECK (backup_before_migration IN (0, 1)),
                backup_before_update INTEGER NOT NULL DEFAULT 1 CHECK (backup_before_update IN (0, 1)),
                include_attachments INTEGER NOT NULL DEFAULT 1 CHECK (include_attachments IN (0, 1)),
                last_backup_at TEXT,
                last_backup_status TEXT,
                last_backup_error TEXT,
                next_scheduled_backup_at TEXT,
                updated_at TEXT NOT NULL
            );

            INSERT OR IGNORE INTO backup_settings (id, updated_at)
            VALUES ('default', datetime('now'));

            CREATE TABLE IF NOT EXISTS backup_history (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                file_name TEXT NOT NULL,
                file_path TEXT NOT NULL,
                backup_type TEXT NOT NULL CHECK (backup_type IN ('full', 'database', 'safety', 'automatic')),
                is_encrypted INTEGER NOT NULL DEFAULT 0 CHECK (is_encrypted IN (0, 1)),
                size_bytes INTEGER NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
                schema_version INTEGER NOT NULL,
                app_version TEXT NOT NULL,
                platform TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'failed', 'validated', 'corrupted')),
                checksum_sha256 TEXT NOT NULL,
                notes TEXT,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_backup_history_created
                ON backup_history(created_at DESC);

            CREATE TABLE IF NOT EXISTS import_history (
                id TEXT PRIMARY KEY NOT NULL,
                source_format TEXT NOT NULL CHECK (source_format IN ('taskora_json', 'csv', 'todoist_csv', 'ical')),
                source_filename TEXT NOT NULL,
                total_records INTEGER NOT NULL DEFAULT 0,
                imported_count INTEGER NOT NULL DEFAULT 0,
                updated_count INTEGER NOT NULL DEFAULT 0,
                skipped_count INTEGER NOT NULL DEFAULT 0,
                failed_count INTEGER NOT NULL DEFAULT 0,
                duplicate_strategy TEXT NOT NULL,
                warnings_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_import_history_created
                ON import_history(created_at DESC);

            CREATE TABLE IF NOT EXISTS app_preferences (
                key TEXT PRIMARY KEY NOT NULL,
                value_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            INSERT OR REPLACE INTO _foundation_meta (key, value)
            VALUES ('schema_version', '9');

            INSERT OR IGNORE INTO _schema_migrations (version, name, applied_at)
            VALUES (9, 'phase_10_backup_import_export', datetime('now'));
            ",
        )?;
        tx.commit()?;
    }

    if current_version < 10 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS desktop_window_preferences (
                id TEXT PRIMARY KEY NOT NULL,
                start_maximized INTEGER NOT NULL DEFAULT 0 CHECK (start_maximized IN (0, 1)),
                minimize_to_tray INTEGER NOT NULL DEFAULT 0 CHECK (minimize_to_tray IN (0, 1)),
                close_to_tray INTEGER NOT NULL DEFAULT 1 CHECK (close_to_tray IN (0, 1)),
                remember_window_position INTEGER NOT NULL DEFAULT 1 CHECK (remember_window_position IN (0, 1)),
                start_minimized INTEGER NOT NULL DEFAULT 0 CHECK (start_minimized IN (0, 1)),
                confirm_before_exit INTEGER NOT NULL DEFAULT 0 CHECK (confirm_before_exit IN (0, 1)),
                updated_at TEXT NOT NULL
            );

            INSERT OR IGNORE INTO desktop_window_preferences (id, updated_at)
            VALUES ('default', datetime('now'));

            CREATE TABLE IF NOT EXISTS window_geometry (
                id TEXT PRIMARY KEY NOT NULL,
                x INTEGER NOT NULL,
                y INTEGER NOT NULL,
                width INTEGER NOT NULL CHECK (width >= 480),
                height INTEGER NOT NULL CHECK (height >= 360),
                is_maximized INTEGER NOT NULL DEFAULT 0 CHECK (is_maximized IN (0, 1)),
                monitor_name TEXT,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS keyboard_shortcuts (
                action_id TEXT PRIMARY KEY NOT NULL,
                keys_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS diagnostic_logs (
                id TEXT PRIMARY KEY NOT NULL,
                level TEXT NOT NULL CHECK (level IN ('info', 'warn', 'error')),
                category TEXT NOT NULL,
                message TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_diagnostic_logs_created
                ON diagnostic_logs(created_at DESC);

            CREATE INDEX IF NOT EXISTS idx_tasks_deleted_status_due
                ON tasks(deleted_at, status, due_date, position);

            INSERT OR REPLACE INTO _foundation_meta (key, value)
            VALUES ('schema_version', '10');

            INSERT OR IGNORE INTO _schema_migrations (version, name, applied_at)
            VALUES (10, 'phase_11_desktop_polish', datetime('now'));
            ",
        )?;
        tx.commit()?;
    }

    Ok(())
}

fn convert_legacy_filter_json(raw: &str) -> String {
    let val: serde_json::Value = serde_json::from_str(raw).unwrap_or_else(|_| serde_json::json!({}));
    let mut conditions: Vec<serde_json::Value> = Vec::new();
    let mut idx = 0usize;

    if let Some(p) = val.get("priority").and_then(|v| v.as_i64()) {
        idx += 1;
        conditions.push(serde_json::json!({
            "kind": "condition",
            "id": format!("migrated-{idx}"),
            "field": "priority",
            "operator": "is",
            "value": p,
        }));
    }
    if let Some(proj) = val.get("projectId").and_then(|v| v.as_str()) {
        idx += 1;
        conditions.push(serde_json::json!({
            "kind": "condition",
            "id": format!("migrated-{idx}"),
            "field": "project",
            "operator": "is",
            "value": proj,
        }));
    }
    if let Some(lbl) = val.get("labelId").and_then(|v| v.as_str()) {
        idx += 1;
        conditions.push(serde_json::json!({
            "kind": "condition",
            "id": format!("migrated-{idx}"),
            "field": "label",
            "operator": "contains",
            "value": lbl,
        }));
    }
    if let Some(status) = val.get("status").and_then(|v| v.as_str()) {
        if status == "todo" || status == "completed" {
            idx += 1;
            conditions.push(serde_json::json!({
                "kind": "condition",
                "id": format!("migrated-{idx}"),
                "field": "status",
                "operator": "is",
                "value": if status == "todo" { "active" } else { "completed" },
            }));
        }
    }
    if let Some(due_range) = val.get("dueRange").and_then(|v| v.as_str()) {
        let mapped_due = match due_range {
            "overdue" => Some(("is", serde_json::json!("overdue"))),
            "today" => Some(("is", serde_json::json!("today"))),
            "upcoming" => Some(("within_next_days", serde_json::json!(3650))),
            "no_date" => Some(("is_empty", serde_json::Value::Null)),
            _ => None,
        };
        if let Some((op, v)) = mapped_due {
            idx += 1;
            conditions.push(serde_json::json!({
                "kind": "condition",
                "id": format!("migrated-{idx}"),
                "field": "due_date",
                "operator": op,
                "value": v,
            }));
        }
    }
    if let Some(kw) = val.get("search").and_then(|v| v.as_str()).map(str::trim).filter(|s| !s.is_empty()) {
        idx += 1;
        conditions.push(serde_json::json!({
            "kind": "condition",
            "id": format!("migrated-{idx}"),
            "field": "keyword",
            "operator": "contains",
            "value": kw,
        }));
    }

    serde_json::json!({
        "version": 1,
        "logic": "all",
        "conditions": conditions,
    })
    .to_string()
}

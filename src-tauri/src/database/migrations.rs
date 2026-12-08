use rusqlite::Connection;

use super::connection::DatabaseError;

pub const CURRENT_SCHEMA_VERSION: u32 = 5;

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

    Ok(())
}

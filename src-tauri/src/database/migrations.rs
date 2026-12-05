use rusqlite::Connection;

use super::connection::DatabaseError;

pub const CURRENT_SCHEMA_VERSION: u32 = 2;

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

    Ok(())
}

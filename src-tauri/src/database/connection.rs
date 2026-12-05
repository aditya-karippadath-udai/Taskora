use rusqlite::Connection;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum DatabaseError {
    #[error("SQLite error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("Database connection lock poisoned")]
    LockPoisoned,
}

pub struct DatabaseState {
    connection: Mutex<Connection>,
    db_path: PathBuf,
}

impl DatabaseState {
    pub fn initialize(db_path: &Path) -> Result<Self, DatabaseError> {
        let conn = Connection::open(db_path)?;

        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;

        // Phase 1 foundation metadata table only; feature schemas arrive in Phase 2.
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS _foundation_meta (
                key TEXT PRIMARY KEY NOT NULL,
                value TEXT NOT NULL
            );
            INSERT OR IGNORE INTO _foundation_meta (key, value)
            VALUES ('schema_version', '1');
            ",
        )?;

        Ok(Self {
            connection: Mutex::new(conn),
            db_path: db_path.to_path_buf(),
        })
    }

    pub fn db_path(&self) -> &Path {
        &self.db_path
    }

    pub fn verify_connection(&self) -> Result<u32, DatabaseError> {
        let guard = self
            .connection
            .lock()
            .map_err(|_| DatabaseError::LockPoisoned)?;

        let version_str: String = guard.query_row(
            "SELECT value FROM _foundation_meta WHERE key = 'schema_version'",
            [],
            |row| row.get(0),
        )?;

        Ok(version_str.parse::<u32>().unwrap_or(1))
    }
}

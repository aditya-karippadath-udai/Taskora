use rusqlite::Connection;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use thiserror::Error;

use super::migrations;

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
        let mut conn = Connection::open(db_path)?;
        Self::configure_and_migrate(&mut conn)?;

        Ok(Self {
            connection: Mutex::new(conn),
            db_path: db_path.to_path_buf(),
        })
    }

    #[cfg(test)]
    pub fn initialize_in_memory() -> Result<Self, DatabaseError> {
        let mut conn = Connection::open_in_memory()?;
        Self::configure_and_migrate(&mut conn)?;

        Ok(Self {
            connection: Mutex::new(conn),
            db_path: PathBuf::from(":memory:"),
        })
    }

    fn configure_and_migrate(conn: &mut Connection) -> Result<(), DatabaseError> {
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.pragma_update(None, "busy_timeout", 5000)?;
        migrations::run_migrations(conn)?;
        Ok(())
    }

    pub fn db_path(&self) -> &Path {
        &self.db_path
    }

    pub fn with_connection<F, T, E>(&self, f: F) -> Result<T, E>
    where
        F: FnOnce(&mut Connection) -> Result<T, E>,
        E: From<DatabaseError>,
    {
        let mut guard = self
            .connection
            .lock()
            .map_err(|_| DatabaseError::LockPoisoned)?;
        f(&mut guard)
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

        Ok(version_str
            .parse::<u32>()
            .unwrap_or(migrations::CURRENT_SCHEMA_VERSION))
    }
}

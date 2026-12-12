use rusqlite::backup::Backup;
use rusqlite::Connection;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;
use thiserror::Error;

use super::migrations;

#[derive(Debug, Error)]
pub enum DatabaseError {
    #[error("SQLite error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("Database connection lock poisoned")]
    LockPoisoned,
    #[error("Database connection is temporarily unavailable during maintenance")]
    Unavailable,
    #[error("Database integrity verification failed: {0}")]
    IntegrityFailed(String),
    #[error("Filesystem error during database operation: {0}")]
    Io(#[from] std::io::Error),
}

pub struct DatabaseState {
    connection: Mutex<Option<Connection>>,
    db_path: PathBuf,
}

impl DatabaseState {
    pub fn initialize(db_path: &Path) -> Result<Self, DatabaseError> {
        let mut conn = Connection::open(db_path)?;
        Self::configure_and_migrate(&mut conn)?;

        Ok(Self {
            connection: Mutex::new(Some(conn)),
            db_path: db_path.to_path_buf(),
        })
    }

    #[cfg(test)]
    pub fn initialize_in_memory() -> Result<Self, DatabaseError> {
        let mut conn = Connection::open_in_memory()?;
        Self::configure_and_migrate(&mut conn)?;

        Ok(Self {
            connection: Mutex::new(Some(conn)),
            db_path: PathBuf::from(":memory:"),
        })
    }

    pub fn configure_and_migrate(conn: &mut Connection) -> Result<(), DatabaseError> {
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
        let conn = guard.as_mut().ok_or(DatabaseError::Unavailable)?;
        f(conn)
    }

    /// Creates a consistent, WAL-safe snapshot using SQLite's online backup API
    /// and verifies database integrity on the resulting snapshot.
    pub fn backup_online_to_file<F>(&self, dest_path: &Path, mut on_progress: F) -> Result<(), DatabaseError>
    where
        F: FnMut(u32, u32),
    {
        if let Some(parent) = dest_path.parent() {
            fs::create_dir_all(parent)?;
        }
        if dest_path.exists() {
            let _ = fs::remove_file(dest_path);
        }

        let guard = self
            .connection
            .lock()
            .map_err(|_| DatabaseError::LockPoisoned)?;
        let src_conn = guard.as_ref().ok_or(DatabaseError::Unavailable)?;

        let mut dst_conn = Connection::open(dest_path)?;
        {
            let backup = Backup::new(src_conn, &mut dst_conn)?;
            loop {
                let step_result = backup.step(256)?;
                let progress = backup.progress();
                let total = progress.pagecount.max(1) as u32;
                let completed = (progress.pagecount - progress.remaining).max(0) as u32;
                on_progress(completed, total);
                if matches!(step_result, rusqlite::backup::StepResult::Done) {
                    break;
                }
                std::thread::sleep(Duration::from_millis(2));
            }
        }
        drop(dst_conn);

        Self::verify_sqlite_file_integrity(dest_path)?;
        Ok(())
    }

    pub fn verify_sqlite_file_integrity(path: &Path) -> Result<(), DatabaseError> {
        let conn = Connection::open(path)?;
        let integrity: String = conn.query_row("PRAGMA integrity_check;", [], |row| row.get(0))?;
        if integrity.trim().to_lowercase() != "ok" {
            return Err(DatabaseError::IntegrityFailed(integrity));
        }
        Ok(())
    }

    /// Safely swaps the active SQLite database file while holding the exclusive lock,
    /// closing the live handle cleanly (critical on Windows), cleaning WAL/SHM sidecars,
    /// reopening, migrating compatible schemas, verifying integrity, and rolling back on error.
    pub fn replace_database_safely<F>(
        &self,
        safety_backup_path: &Path,
        swap_fn: F,
    ) -> Result<(), DatabaseError>
    where
        F: FnOnce(&Path) -> Result<(), String>,
    {
        let mut guard = self
            .connection
            .lock()
            .map_err(|_| DatabaseError::LockPoisoned)?;

        if let Some(conn) = guard.as_ref() {
            let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        }

        // Drop the active connection handle so OS file locks (especially Windows) are released.
        let prev = guard.take();
        drop(prev);

        // Remove stale WAL/SHM sidecars before swap
        let wal_path = PathBuf::from(format!("{}-wal", self.db_path.display()));
        let shm_path = PathBuf::from(format!("{}-shm", self.db_path.display()));
        let _ = fs::remove_file(&wal_path);
        let _ = fs::remove_file(&shm_path);

        let swap_outcome = swap_fn(&self.db_path);
        if let Err(err_msg) = swap_outcome {
            let _ = Self::restore_safety_file(&self.db_path, safety_backup_path, &wal_path, &shm_path);
            if let Ok(mut recovered) = Connection::open(&self.db_path) {
                let _ = Self::configure_and_migrate(&mut recovered);
                *guard = Some(recovered);
            }
            return Err(DatabaseError::IntegrityFailed(err_msg));
        }

        let reopen_res = (|| -> Result<Connection, DatabaseError> {
            let mut next_conn = Connection::open(&self.db_path)?;
            Self::configure_and_migrate(&mut next_conn)?;
            let integrity: String =
                next_conn.query_row("PRAGMA integrity_check;", [], |row| row.get(0))?;
            if integrity.trim().to_lowercase() != "ok" {
                return Err(DatabaseError::IntegrityFailed(integrity));
            }
            Ok(next_conn)
        })();

        match reopen_res {
            Ok(next_conn) => {
                *guard = Some(next_conn);
                Ok(())
            }
            Err(err) => {
                let _ = Self::restore_safety_file(&self.db_path, safety_backup_path, &wal_path, &shm_path);
                if let Ok(mut recovered) = Connection::open(&self.db_path) {
                    let _ = Self::configure_and_migrate(&mut recovered);
                    *guard = Some(recovered);
                }
                Err(err)
            }
        }
    }

    fn restore_safety_file(
        db_path: &Path,
        safety_backup_path: &Path,
        wal_path: &Path,
        shm_path: &Path,
    ) -> Result<(), std::io::Error> {
        let _ = fs::remove_file(wal_path);
        let _ = fs::remove_file(shm_path);
        if safety_backup_path.exists() {
            fs::copy(safety_backup_path, db_path)?;
        }
        Ok(())
    }

    pub fn verify_connection(&self) -> Result<u32, DatabaseError> {
        let guard = self
            .connection
            .lock()
            .map_err(|_| DatabaseError::LockPoisoned)?;
        let conn = guard.as_ref().ok_or(DatabaseError::Unavailable)?;

        let version_str: String = conn.query_row(
            "SELECT value FROM _foundation_meta WHERE key = 'schema_version'",
            [],
            |row| row.get(0),
        )?;

        Ok(version_str
            .parse::<u32>()
            .unwrap_or(migrations::CURRENT_SCHEMA_VERSION))
    }

    /// Flushes WAL frames cleanly into the main SQLite database file during application shutdown.
    pub fn flush_for_exit(&self) {
        if let Ok(guard) = self.connection.lock() {
            if let Some(conn) = guard.as_ref() {
                let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
            }
        }
    }
}

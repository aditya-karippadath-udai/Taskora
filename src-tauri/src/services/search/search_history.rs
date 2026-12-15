use chrono::Utc;
use rusqlite::{params, Connection};
use uuid::Uuid;

use crate::database::DatabaseState;
use crate::models::{SearchHistoryEntry, SearchSettings, UpdateSearchSettingsInput};

pub fn get_search_history_conn(
    conn: &Connection,
    limit: i64,
) -> rusqlite::Result<Vec<SearchHistoryEntry>> {
    let mut stmt = conn.prepare(
        "SELECT id, query, searched_at, COALESCE(result_count, 0), COALESCE(is_saved_as_filter, 0)
         FROM recent_searches
         ORDER BY searched_at DESC
         LIMIT ?1",
    )?;
    let rows = stmt.query_map(params![limit.clamp(1, 100)], |row| {
        Ok(SearchHistoryEntry {
            id: row.get(0)?,
            query: row.get(1)?,
            searched_at: row.get(2)?,
            result_count: row.get(3)?,
            is_saved_as_filter: row.get::<_, i64>(4)? != 0,
        })
    })?;
    rows.collect()
}

pub fn save_search_history_conn(
    conn: &Connection,
    query: &str,
    result_count: i64,
) -> rusqlite::Result<Vec<SearchHistoryEntry>> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return get_search_history_conn(conn, 25);
    }

    let now = Utc::now().to_rfc3339();
    let id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO recent_searches (id, query, searched_at, result_count, is_saved_as_filter)
         VALUES (?1, ?2, ?3, ?4, 0)
         ON CONFLICT(query) DO UPDATE SET
           searched_at = excluded.searched_at,
           result_count = excluded.result_count",
        params![id, trimmed, now, result_count],
    )?;
    conn.execute(
        "DELETE FROM recent_searches
         WHERE id NOT IN (
             SELECT id FROM recent_searches ORDER BY searched_at DESC LIMIT 25
         )",
        [],
    )?;

    get_search_history_conn(conn, 25)
}

pub fn delete_search_history_entry_conn(conn: &Connection, id: &str) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM recent_searches WHERE id = ?1", params![id])?;
    Ok(())
}

pub fn clear_search_history_conn(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM recent_searches", [])?;
    Ok(())
}

pub fn mark_search_saved_as_filter_conn(conn: &Connection, query: &str) -> rusqlite::Result<()> {
    let trimmed = query.trim();
    if !trimmed.is_empty() {
        conn.execute(
            "UPDATE recent_searches SET is_saved_as_filter = 1 WHERE query = ?1",
            params![trimmed],
        )?;
    }
    Ok(())
}

pub fn get_search_settings_conn(conn: &Connection) -> rusqlite::Result<SearchSettings> {
    let existing = conn.query_row(
        "SELECT id, enable_search_history, default_search_scope, default_result_limit,
                search_in_descriptions, include_completed_in_search,
                show_search_suggestions, enable_advanced_query_syntax, updated_at
         FROM search_settings
         WHERE id = 'default'",
        [],
        |row| {
            Ok(SearchSettings {
                id: row.get(0)?,
                enable_search_history: row.get::<_, i64>(1)? != 0,
                default_search_scope: row.get(2)?,
                default_result_limit: row.get(3)?,
                search_in_descriptions: row.get::<_, i64>(4)? != 0,
                include_completed_in_search: row.get::<_, i64>(5)? != 0,
                show_search_suggestions: row.get::<_, i64>(6)? != 0,
                enable_advanced_query_syntax: row.get::<_, i64>(7)? != 0,
                updated_at: row.get(8)?,
            })
        },
    );

    match existing {
        Ok(settings) => Ok(settings),
        Err(rusqlite::Error::QueryReturnedNoRows) => {
            let now = Utc::now().to_rfc3339();
            conn.execute(
                "INSERT OR IGNORE INTO search_settings (id, updated_at) VALUES ('default', ?1)",
                params![now],
            )?;
            Ok(SearchSettings {
                id: "default".to_string(),
                enable_search_history: true,
                default_search_scope: "all".to_string(),
                default_result_limit: 50,
                search_in_descriptions: true,
                include_completed_in_search: true,
                show_search_suggestions: true,
                enable_advanced_query_syntax: true,
                updated_at: now,
            })
        }
        Err(err) => Err(err),
    }
}

pub fn update_search_settings(
    db: &DatabaseState,
    input: UpdateSearchSettingsInput,
) -> Result<SearchSettings, String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        let mut settings = get_search_settings_conn(conn)?;
        if let Some(v) = input.enable_search_history {
            settings.enable_search_history = v;
        }
        if let Some(scope) = input.default_search_scope {
            let normalized = scope.trim().to_ascii_lowercase();
            if matches!(
                normalized.as_str(),
                "all" | "tasks" | "projects" | "sections" | "labels"
            ) {
                settings.default_search_scope = normalized;
            }
        }
        if let Some(limit) = input.default_result_limit {
            settings.default_result_limit = limit.clamp(5, 500);
        }
        if let Some(v) = input.search_in_descriptions {
            settings.search_in_descriptions = v;
        }
        if let Some(v) = input.include_completed_in_search {
            settings.include_completed_in_search = v;
        }
        if let Some(v) = input.show_search_suggestions {
            settings.show_search_suggestions = v;
        }
        if let Some(v) = input.enable_advanced_query_syntax {
            settings.enable_advanced_query_syntax = v;
        }
        settings.updated_at = Utc::now().to_rfc3339();

        conn.execute(
            "INSERT INTO search_settings (
                id, enable_search_history, default_search_scope, default_result_limit,
                search_in_descriptions, include_completed_in_search,
                show_search_suggestions, enable_advanced_query_syntax, updated_at
             ) VALUES ('default', ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(id) DO UPDATE SET
                enable_search_history = excluded.enable_search_history,
                default_search_scope = excluded.default_search_scope,
                default_result_limit = excluded.default_result_limit,
                search_in_descriptions = excluded.search_in_descriptions,
                include_completed_in_search = excluded.include_completed_in_search,
                show_search_suggestions = excluded.show_search_suggestions,
                enable_advanced_query_syntax = excluded.enable_advanced_query_syntax,
                updated_at = excluded.updated_at",
            params![
                i32::from(settings.enable_search_history),
                settings.default_search_scope,
                settings.default_result_limit,
                i32::from(settings.search_in_descriptions),
                i32::from(settings.include_completed_in_search),
                i32::from(settings.show_search_suggestions),
                i32::from(settings.enable_advanced_query_syntax),
                settings.updated_at,
            ],
        )?;

        Ok(settings)
    })
    .map_err(|e| format!("Failed to update search settings: {e}"))
}

pub fn get_search_history(db: &DatabaseState, limit: Option<i64>) -> Result<Vec<SearchHistoryEntry>, String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        Ok(get_search_history_conn(conn, limit.unwrap_or(25))?)
    })
    .map_err(|e| format!("Failed to load search history: {e}"))
}

pub fn save_search_history(
    db: &DatabaseState,
    query: &str,
    result_count: i64,
) -> Result<Vec<SearchHistoryEntry>, String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        Ok(save_search_history_conn(conn, query, result_count)?)
    })
    .map_err(|e| format!("Failed to save search history: {e}"))
}

pub fn delete_search_history_entry(db: &DatabaseState, id: &str) -> Result<(), String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        Ok(delete_search_history_entry_conn(conn, id)?)
    })
    .map_err(|e| format!("Failed to delete search history entry: {e}"))
}

pub fn clear_search_history(db: &DatabaseState) -> Result<(), String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        Ok(clear_search_history_conn(conn)?)
    })
    .map_err(|e| format!("Failed to clear search history: {e}"))
}

pub fn get_search_settings(db: &DatabaseState) -> Result<SearchSettings, String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        Ok(get_search_settings_conn(conn)?)
    })
    .map_err(|e| format!("Failed to load search settings: {e}"))
}

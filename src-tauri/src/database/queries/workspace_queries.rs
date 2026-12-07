use std::collections::HashMap;

use rusqlite::{params, Connection, OptionalExtension, Row};

use crate::models::{
    DailyCompletionStat, DashboardSummary, RecentSearchItem, SavedFilter, ViewPreferences,
};

pub fn select_dashboard_summary(
    conn: &Connection,
    today_local: &str,
    week_days: &[(String, String)],
    prev_week_start: &str,
    prev_week_end: &str,
) -> rusqlite::Result<DashboardSummary> {
    let due_today_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks
         WHERE deleted_at IS NULL AND parent_task_id IS NULL
           AND status = 'todo' AND due_date = ?1",
        params![today_local],
        |row| row.get(0),
    )?;

    let completed_today_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks
         WHERE deleted_at IS NULL AND parent_task_id IS NULL
           AND status = 'completed'
           AND (due_date = ?1 OR (completed_at IS NOT NULL AND date(completed_at, 'localtime') = ?1))",
        params![today_local],
        |row| row.get(0),
    )?;

    let overdue_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks
         WHERE deleted_at IS NULL AND parent_task_id IS NULL
           AND status = 'todo' AND due_date IS NOT NULL AND due_date < ?1",
        params![today_local],
        |row| row.get(0),
    )?;

    let upcoming_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks
         WHERE deleted_at IS NULL AND parent_task_id IS NULL
           AND status = 'todo' AND due_date IS NOT NULL AND due_date > ?1",
        params![today_local],
        |row| row.get(0),
    )?;

    let mut daily_completions = Vec::with_capacity(week_days.len());
    let mut completed_this_week_count: i64 = 0;

    for (day_ymd, day_label) in week_days {
        let count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM tasks
             WHERE deleted_at IS NULL AND parent_task_id IS NULL
               AND status = 'completed'
               AND completed_at IS NOT NULL
               AND date(completed_at, 'localtime') = ?1",
            params![day_ymd],
            |row| row.get(0),
        )?;
        completed_this_week_count += count;
        daily_completions.push(DailyCompletionStat {
            date: day_ymd.clone(),
            label: day_label.clone(),
            count,
        });
    }

    let completed_previous_week_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks
         WHERE deleted_at IS NULL AND parent_task_id IS NULL
           AND status = 'completed'
           AND completed_at IS NOT NULL
           AND date(completed_at, 'localtime') >= ?1
           AND date(completed_at, 'localtime') <= ?2",
        params![prev_week_start, prev_week_end],
        |row| row.get(0),
    )?;

    Ok(DashboardSummary {
        due_today_count,
        completed_today_count,
        overdue_count,
        upcoming_count,
        completed_this_week_count,
        completed_previous_week_count,
        daily_completions,
    })
}

pub fn select_recent_searches(conn: &Connection, limit: i64) -> rusqlite::Result<Vec<RecentSearchItem>> {
    let mut stmt = conn.prepare(
        "SELECT id, query, searched_at
         FROM recent_searches
         ORDER BY searched_at DESC
         LIMIT ?1",
    )?;
    let rows = stmt.query_map(params![limit], |row| {
        Ok(RecentSearchItem {
            id: row.get(0)?,
            query: row.get(1)?,
            searched_at: row.get(2)?,
        })
    })?;
    rows.collect()
}

pub fn upsert_recent_search(
    conn: &Connection,
    id: &str,
    query: &str,
    searched_at: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO recent_searches (id, query, searched_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(query) DO UPDATE SET searched_at = excluded.searched_at",
        params![id, query, searched_at],
    )?;
    conn.execute(
        "DELETE FROM recent_searches
         WHERE id NOT IN (
             SELECT id FROM recent_searches ORDER BY searched_at DESC LIMIT 12
         )",
        [],
    )?;
    Ok(())
}

pub fn clear_recent_searches(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM recent_searches", [])?;
    Ok(())
}

pub fn select_view_preferences(
    conn: &Connection,
    scope_key: &str,
) -> rusqlite::Result<Option<ViewPreferences>> {
    conn.query_row(
        "SELECT scope_key, view_mode, sort_by, sort_direction, group_by,
                show_completed, show_descriptions, density, show_labels, show_due_times,
                visible_columns_json, column_widths_json, updated_at
         FROM view_preferences
         WHERE scope_key = ?1",
        params![scope_key],
        |row| {
            let visible_json: String = row.get(10)?;
            let widths_json: String = row.get(11)?;
            let visible_columns: Vec<String> =
                serde_json::from_str(&visible_json).unwrap_or_default();
            let column_widths: HashMap<String, i32> =
                serde_json::from_str(&widths_json).unwrap_or_default();
            Ok(ViewPreferences {
                scope_key: row.get(0)?,
                view_mode: row.get(1)?,
                sort_by: row.get(2)?,
                sort_direction: row.get(3)?,
                group_by: row.get(4)?,
                show_completed: row.get::<_, i64>(5)? != 0,
                show_descriptions: row.get::<_, i64>(6)? != 0,
                density: row.get(7)?,
                show_labels: row.get::<_, i64>(8)? != 0,
                show_due_times: row.get::<_, i64>(9)? != 0,
                visible_columns,
                column_widths,
                updated_at: row.get(12)?,
            })
        },
    )
    .optional()
}

pub fn upsert_view_preferences(conn: &Connection, prefs: &ViewPreferences) -> rusqlite::Result<()> {
    let visible_json =
        serde_json::to_string(&prefs.visible_columns).unwrap_or_else(|_| "[]".to_string());
    let widths_json =
        serde_json::to_string(&prefs.column_widths).unwrap_or_else(|_| "{}".to_string());

    conn.execute(
        "INSERT INTO view_preferences (
            scope_key, view_mode, sort_by, sort_direction, group_by,
            show_completed, show_descriptions, density, show_labels, show_due_times,
            visible_columns_json, column_widths_json, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
         ON CONFLICT(scope_key) DO UPDATE SET
            view_mode = excluded.view_mode,
            sort_by = excluded.sort_by,
            sort_direction = excluded.sort_direction,
            group_by = excluded.group_by,
            show_completed = excluded.show_completed,
            show_descriptions = excluded.show_descriptions,
            density = excluded.density,
            show_labels = excluded.show_labels,
            show_due_times = excluded.show_due_times,
            visible_columns_json = excluded.visible_columns_json,
            column_widths_json = excluded.column_widths_json,
            updated_at = excluded.updated_at",
        params![
            prefs.scope_key,
            prefs.view_mode,
            prefs.sort_by,
            prefs.sort_direction,
            prefs.group_by,
            i32::from(prefs.show_completed),
            i32::from(prefs.show_descriptions),
            prefs.density,
            i32::from(prefs.show_labels),
            i32::from(prefs.show_due_times),
            visible_json,
            widths_json,
            prefs.updated_at,
        ],
    )?;
    Ok(())
}

fn map_saved_filter_row(row: &Row<'_>) -> rusqlite::Result<SavedFilter> {
    Ok(SavedFilter {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        filter_json: row.get(3)?,
        color: row.get(4)?,
        is_favorite: row.get::<_, i64>(5)? != 0,
        position: row.get(6)?,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
    })
}

pub fn select_saved_filters(conn: &Connection) -> rusqlite::Result<Vec<SavedFilter>> {
    let mut stmt = conn.prepare(
        "SELECT id, name, description, filter_json, color, is_favorite, position, created_at, updated_at
         FROM saved_filters
         ORDER BY is_favorite DESC, position ASC, created_at ASC",
    )?;
    let rows = stmt.query_map([], map_saved_filter_row)?;
    rows.collect()
}

pub fn select_favorite_filters(conn: &Connection) -> rusqlite::Result<Vec<SavedFilter>> {
    let mut stmt = conn.prepare(
        "SELECT id, name, description, filter_json, color, is_favorite, position, created_at, updated_at
         FROM saved_filters
         WHERE is_favorite = 1
         ORDER BY position ASC, created_at ASC",
    )?;
    let rows = stmt.query_map([], map_saved_filter_row)?;
    rows.collect()
}

pub fn select_saved_filter_by_id(
    conn: &Connection,
    id: &str,
) -> rusqlite::Result<Option<SavedFilter>> {
    conn.query_row(
        "SELECT id, name, description, filter_json, color, is_favorite, position, created_at, updated_at
         FROM saved_filters
         WHERE id = ?1",
        params![id],
        map_saved_filter_row,
    )
    .optional()
}

pub fn saved_filter_name_exists(
    conn: &Connection,
    name: &str,
    exclude_id: Option<&str>,
) -> rusqlite::Result<bool> {
    let count: i64 = match exclude_id {
        Some(id) => conn.query_row(
            "SELECT COUNT(*) FROM saved_filters WHERE LOWER(name) = LOWER(?1) AND id != ?2",
            params![name, id],
            |row| row.get(0),
        )?,
        None => conn.query_row(
            "SELECT COUNT(*) FROM saved_filters WHERE LOWER(name) = LOWER(?1)",
            params![name],
            |row| row.get(0),
        )?,
    };
    Ok(count > 0)
}

pub fn next_saved_filter_position(conn: &Connection) -> rusqlite::Result<i32> {
    let max_pos: Option<i32> = conn.query_row(
        "SELECT MAX(position) FROM saved_filters",
        [],
        |row| row.get(0),
    )?;
    Ok(max_pos.map(|p| p + 1).unwrap_or(0))
}

pub fn insert_saved_filter(conn: &Connection, filter: &SavedFilter) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO saved_filters (
            id, name, description, filter_json, color, is_favorite, position, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            filter.id,
            filter.name,
            filter.description,
            filter.filter_json,
            filter.color,
            i32::from(filter.is_favorite),
            filter.position,
            filter.created_at,
            filter.updated_at,
        ],
    )?;
    Ok(())
}

pub fn update_saved_filter(conn: &Connection, filter: &SavedFilter) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE saved_filters
         SET name = ?2,
             description = ?3,
             filter_json = ?4,
             color = ?5,
             is_favorite = ?6,
             position = ?7,
             updated_at = ?8
         WHERE id = ?1",
        params![
            filter.id,
            filter.name,
            filter.description,
            filter.filter_json,
            filter.color,
            i32::from(filter.is_favorite),
            filter.position,
            filter.updated_at,
        ],
    )?;
    Ok(())
}

pub fn delete_saved_filter(conn: &Connection, id: &str) -> rusqlite::Result<usize> {
    conn.execute("DELETE FROM saved_filters WHERE id = ?1", params![id])
}

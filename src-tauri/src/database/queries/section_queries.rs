use rusqlite::{params, Connection, OptionalExtension, Row};

use crate::models::Section;

pub(crate) const SECTION_SELECT_COLUMNS: &str = "
    s.id,
    s.project_id,
    s.name,
    s.position,
    s.is_collapsed,
    s.created_at,
    s.updated_at,
    (
        SELECT COUNT(*)
        FROM tasks t
        WHERE t.section_id = s.id
          AND t.deleted_at IS NULL
          AND t.parent_task_id IS NULL
          AND t.status = 'todo'
    ) AS task_count
";

pub(crate) fn map_section_row(row: &Row<'_>) -> rusqlite::Result<Section> {
    let is_collapsed_int: i64 = row.get(4)?;
    Ok(Section {
        id: row.get(0)?,
        project_id: row.get(1)?,
        name: row.get(2)?,
        position: row.get(3)?,
        is_collapsed: is_collapsed_int != 0,
        created_at: row.get(5)?,
        updated_at: row.get(6)?,
        task_count: row.get(7)?,
    })
}

pub fn next_section_position(conn: &Connection, project_id: &str) -> rusqlite::Result<i32> {
    let max_pos: Option<i32> = conn.query_row(
        "SELECT MAX(position) FROM sections WHERE project_id = ?1",
        params![project_id],
        |row| row.get(0),
    )?;
    Ok(max_pos.map(|p| p + 1).unwrap_or(0))
}

pub fn insert_section(conn: &Connection, section: &Section) -> rusqlite::Result<()> {
    conn.execute(
        "
        INSERT INTO sections (
            id, project_id, name, position, is_collapsed, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
        ",
        params![
            section.id,
            section.project_id,
            section.name,
            section.position,
            i32::from(section.is_collapsed),
            section.created_at,
            section.updated_at,
        ],
    )?;
    Ok(())
}

pub fn select_section_by_id(conn: &Connection, id: &str) -> rusqlite::Result<Option<Section>> {
    let sql = format!("SELECT {SECTION_SELECT_COLUMNS} FROM sections s WHERE s.id = ?1");
    conn.query_row(&sql, params![id], map_section_row).optional()
}

pub fn select_sections_by_project(
    conn: &Connection,
    project_id: &str,
) -> rusqlite::Result<Vec<Section>> {
    let sql = format!(
        "SELECT {SECTION_SELECT_COLUMNS}
         FROM sections s
         WHERE s.project_id = ?1
         ORDER BY s.position ASC, s.created_at ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![project_id], map_section_row)?;
    rows.collect()
}

pub fn update_section_record(conn: &Connection, section: &Section) -> rusqlite::Result<()> {
    conn.execute(
        "
        UPDATE sections
        SET name = ?2,
            is_collapsed = ?3,
            updated_at = ?4
        WHERE id = ?1
        ",
        params![
            section.id,
            section.name,
            i32::from(section.is_collapsed),
            section.updated_at,
        ],
    )?;
    Ok(())
}

pub fn clear_section_from_tasks(
    conn: &Connection,
    section_id: &str,
    updated_at: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE tasks SET section_id = NULL, updated_at = ?2 WHERE section_id = ?1",
        params![section_id, updated_at],
    )?;
    Ok(())
}

pub fn delete_section_by_id(conn: &Connection, id: &str) -> rusqlite::Result<usize> {
    conn.execute("DELETE FROM sections WHERE id = ?1", params![id])
}

pub fn reorder_sections(
    conn: &Connection,
    project_id: &str,
    section_ids: &[String],
    updated_at: &str,
) -> rusqlite::Result<()> {
    for (idx, id) in section_ids.iter().enumerate() {
        conn.execute(
            "UPDATE sections SET position = ?2, updated_at = ?3 WHERE id = ?1 AND project_id = ?4",
            params![id, idx as i32, updated_at, project_id],
        )?;
    }
    Ok(())
}

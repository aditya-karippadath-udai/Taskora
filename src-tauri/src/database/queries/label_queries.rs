use rusqlite::{params, Connection, OptionalExtension, Row};

use crate::models::Label;

pub(crate) const LABEL_SELECT_COLUMNS: &str = "
    l.id,
    l.name,
    l.color,
    l.description,
    l.created_at,
    l.updated_at,
    (
        SELECT COUNT(*)
        FROM task_labels tl
        INNER JOIN tasks t ON t.id = tl.task_id
        WHERE tl.label_id = l.id
          AND t.deleted_at IS NULL
          AND t.parent_task_id IS NULL
          AND t.status = 'todo'
    ) AS task_count
";

pub(crate) fn map_label_row(row: &Row<'_>) -> rusqlite::Result<Label> {
    Ok(Label {
        id: row.get(0)?,
        name: row.get(1)?,
        color: row.get(2)?,
        description: row.get(3)?,
        created_at: row.get(4)?,
        updated_at: row.get(5)?,
        task_count: row.get(6)?,
    })
}

pub fn insert_label(conn: &Connection, label: &Label) -> rusqlite::Result<()> {
    conn.execute(
        "
        INSERT INTO labels (id, name, color, description, created_at, updated_at)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6)
        ",
        params![
            label.id,
            label.name,
            label.color,
            label.description,
            label.created_at,
            label.updated_at,
        ],
    )?;
    Ok(())
}

pub fn select_all_labels(conn: &Connection) -> rusqlite::Result<Vec<Label>> {
    let sql = format!(
        "SELECT {LABEL_SELECT_COLUMNS}
         FROM labels l
         ORDER BY LOWER(l.name) ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_label_row)?;
    rows.collect()
}

pub fn select_label_by_id(conn: &Connection, id: &str) -> rusqlite::Result<Option<Label>> {
    let sql = format!("SELECT {LABEL_SELECT_COLUMNS} FROM labels l WHERE l.id = ?1");
    conn.query_row(&sql, params![id], map_label_row).optional()
}

pub fn label_name_exists(
    conn: &Connection,
    name: &str,
    exclude_id: Option<&str>,
) -> rusqlite::Result<bool> {
    let count: i64 = match exclude_id {
        Some(id) => conn.query_row(
            "SELECT COUNT(*) FROM labels WHERE LOWER(name) = LOWER(?1) AND id != ?2",
            params![name, id],
            |row| row.get(0),
        )?,
        None => conn.query_row(
            "SELECT COUNT(*) FROM labels WHERE LOWER(name) = LOWER(?1)",
            params![name],
            |row| row.get(0),
        )?,
    };
    Ok(count > 0)
}

pub fn update_label_record(conn: &Connection, label: &Label) -> rusqlite::Result<()> {
    conn.execute(
        "
        UPDATE labels
        SET name = ?2,
            color = ?3,
            description = ?4,
            updated_at = ?5
        WHERE id = ?1
        ",
        params![
            label.id,
            label.name,
            label.color,
            label.description,
            label.updated_at,
        ],
    )?;
    Ok(())
}

pub fn delete_label_by_id(conn: &Connection, id: &str) -> rusqlite::Result<usize> {
    conn.execute("DELETE FROM labels WHERE id = ?1", params![id])
}

pub fn assign_label_to_task(
    conn: &Connection,
    task_id: &str,
    label_id: &str,
    created_at: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "
        INSERT OR IGNORE INTO task_labels (task_id, label_id, created_at)
        VALUES (?1, ?2, ?3)
        ",
        params![task_id, label_id, created_at],
    )?;
    Ok(())
}

pub fn remove_label_from_task(
    conn: &Connection,
    task_id: &str,
    label_id: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "DELETE FROM task_labels WHERE task_id = ?1 AND label_id = ?2",
        params![task_id, label_id],
    )?;
    Ok(())
}

pub fn clear_task_labels(conn: &Connection, task_id: &str) -> rusqlite::Result<()> {
    conn.execute(
        "DELETE FROM task_labels WHERE task_id = ?1",
        params![task_id],
    )?;
    Ok(())
}

pub fn select_labels_for_task(conn: &Connection, task_id: &str) -> rusqlite::Result<Vec<Label>> {
    let sql = format!(
        "SELECT {LABEL_SELECT_COLUMNS}
         FROM labels l
         INNER JOIN task_labels tl ON tl.label_id = l.id
         WHERE tl.task_id = ?1
         ORDER BY LOWER(l.name) ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![task_id], map_label_row)?;
    rows.collect()
}

pub fn copy_task_labels(
    conn: &Connection,
    source_task_id: &str,
    target_task_id: &str,
    created_at: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "
        INSERT OR IGNORE INTO task_labels (task_id, label_id, created_at)
        SELECT ?2, label_id, ?3
        FROM task_labels
        WHERE task_id = ?1
        ",
        params![source_task_id, target_task_id, created_at],
    )?;
    Ok(())
}

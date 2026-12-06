use rusqlite::{params, Connection, OptionalExtension, Row};

use crate::models::{ProjectTemplate, ProjectViewType};

fn map_template_row(row: &Row<'_>) -> rusqlite::Result<ProjectTemplate> {
    let view_str: String = row.get(5)?;
    let sections_json: String = row.get(6)?;
    let is_builtin_int: i64 = row.get(7)?;
    let sections: Vec<String> = serde_json::from_str(&sections_json).unwrap_or_default();

    Ok(ProjectTemplate {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        icon: row.get(3)?,
        color: row.get(4)?,
        view_type: ProjectViewType::from_db(&view_str),
        sections,
        is_builtin: is_builtin_int != 0,
        created_at: row.get(8)?,
        updated_at: row.get(9)?,
    })
}

pub fn select_all_templates(conn: &Connection) -> rusqlite::Result<Vec<ProjectTemplate>> {
    let mut stmt = conn.prepare(
        "
        SELECT id, name, description, icon, color, view_type, sections_json, is_builtin, created_at, updated_at
        FROM project_templates
        ORDER BY is_builtin DESC, created_at ASC
        ",
    )?;
    let rows = stmt.query_map([], map_template_row)?;
    rows.collect()
}

pub fn select_template_by_id(
    conn: &Connection,
    id: &str,
) -> rusqlite::Result<Option<ProjectTemplate>> {
    conn.query_row(
        "
        SELECT id, name, description, icon, color, view_type, sections_json, is_builtin, created_at, updated_at
        FROM project_templates
        WHERE id = ?1
        ",
        params![id],
        map_template_row,
    )
    .optional()
}

pub fn insert_template(conn: &Connection, template: &ProjectTemplate) -> rusqlite::Result<()> {
    let sections_json = serde_json::to_string(&template.sections).unwrap_or_else(|_| "[]".into());
    conn.execute(
        "
        INSERT INTO project_templates (
            id, name, description, icon, color, view_type, sections_json, is_builtin, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
        ",
        params![
            template.id,
            template.name,
            template.description,
            template.icon,
            template.color,
            template.view_type.as_str(),
            sections_json,
            i32::from(template.is_builtin),
            template.created_at,
            template.updated_at,
        ],
    )?;
    Ok(())
}

pub fn delete_custom_template(conn: &Connection, id: &str) -> rusqlite::Result<usize> {
    conn.execute(
        "DELETE FROM project_templates WHERE id = ?1 AND is_builtin = 0",
        params![id],
    )
}

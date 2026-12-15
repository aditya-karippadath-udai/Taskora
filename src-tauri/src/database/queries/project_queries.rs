use rusqlite::{params, Connection, OptionalExtension, Row};

use crate::models::{Project, ProjectStatistics, ProjectViewType};

pub(crate) const PROJECT_SELECT_COLUMNS: &str = "
    p.id,
    p.name,
    p.description,
    p.icon,
    p.color,
    p.is_favorite,
    p.is_archived,
    p.view_type,
    p.position,
    p.created_at,
    p.updated_at,
    p.completed_at,
    p.deleted_at,
    p.last_accessed_at,
    (
        SELECT COUNT(*)
        FROM tasks t
        WHERE t.project_id = p.id
          AND t.deleted_at IS NULL
          AND t.parent_task_id IS NULL
    ) AS task_count,
    (
        SELECT COUNT(*)
        FROM tasks t
        WHERE t.project_id = p.id
          AND t.deleted_at IS NULL
          AND t.parent_task_id IS NULL
          AND t.status = 'completed'
    ) AS completed_task_count
";

pub(crate) fn map_project_row(row: &Row<'_>) -> rusqlite::Result<Project> {
    let is_fav_int: i64 = row.get(5)?;
    let is_arch_int: i64 = row.get(6)?;
    let view_type_str: String = row.get(7)?;

    Ok(Project {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        icon: row.get(3)?,
        color: row.get(4)?,
        is_favorite: is_fav_int != 0,
        is_archived: is_arch_int != 0,
        view_type: ProjectViewType::from_db(&view_type_str),
        position: row.get(8)?,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
        completed_at: row.get(11)?,
        deleted_at: row.get(12)?,
        last_accessed_at: row.get(13)?,
        task_count: row.get(14)?,
        completed_task_count: row.get(15)?,
    })
}

pub fn next_project_position(conn: &Connection) -> rusqlite::Result<i32> {
    let max_pos: Option<i32> = conn.query_row(
        "SELECT MAX(position) FROM projects WHERE deleted_at IS NULL AND is_archived = 0",
        [],
        |row| row.get(0),
    )?;
    Ok(max_pos.map(|p| p + 1).unwrap_or(0))
}

pub fn project_name_exists(
    conn: &Connection,
    name: &str,
    exclude_id: Option<&str>,
) -> rusqlite::Result<bool> {
    let count: i64 = match exclude_id {
        Some(id) => conn.query_row(
            "SELECT COUNT(*) FROM projects WHERE LOWER(name) = LOWER(?1) AND deleted_at IS NULL AND id != ?2",
            params![name, id],
            |row| row.get(0),
        )?,
        None => conn.query_row(
            "SELECT COUNT(*) FROM projects WHERE LOWER(name) = LOWER(?1) AND deleted_at IS NULL",
            params![name],
            |row| row.get(0),
        )?,
    };
    Ok(count > 0)
}

pub fn insert_project(conn: &Connection, project: &Project) -> rusqlite::Result<()> {
    conn.execute(
        "
        INSERT INTO projects (
            id, name, description, icon, color,
            is_favorite, is_archived, view_type, position,
            created_at, updated_at, completed_at, deleted_at, last_accessed_at
        ) VALUES (
            ?1, ?2, ?3, ?4, ?5,
            ?6, ?7, ?8, ?9,
            ?10, ?11, ?12, ?13, ?14
        )
        ",
        params![
            project.id,
            project.name,
            project.description,
            project.icon,
            project.color,
            i32::from(project.is_favorite),
            i32::from(project.is_archived),
            project.view_type.as_str(),
            project.position,
            project.created_at,
            project.updated_at,
            project.completed_at,
            project.deleted_at,
            project.last_accessed_at,
        ],
    )?;
    Ok(())
}

pub fn select_project_by_id(conn: &Connection, id: &str) -> rusqlite::Result<Option<Project>> {
    let sql = format!("SELECT {PROJECT_SELECT_COLUMNS} FROM projects p WHERE p.id = ?1");
    conn.query_row(&sql, params![id], map_project_row).optional()
}

pub fn select_active_projects(conn: &Connection) -> rusqlite::Result<Vec<Project>> {
    let sql = format!(
        "SELECT {PROJECT_SELECT_COLUMNS}
         FROM projects p
         WHERE p.deleted_at IS NULL AND p.is_archived = 0
         ORDER BY p.position ASC, p.created_at ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_project_row)?;
    rows.collect()
}

pub fn select_favorite_projects(conn: &Connection) -> rusqlite::Result<Vec<Project>> {
    let sql = format!(
        "SELECT {PROJECT_SELECT_COLUMNS}
         FROM projects p
         WHERE p.deleted_at IS NULL AND p.is_archived = 0 AND p.is_favorite = 1
         ORDER BY p.position ASC, p.created_at ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_project_row)?;
    rows.collect()
}

pub fn select_archived_projects(conn: &Connection) -> rusqlite::Result<Vec<Project>> {
    let sql = format!(
        "SELECT {PROJECT_SELECT_COLUMNS}
         FROM projects p
         WHERE p.deleted_at IS NULL AND p.is_archived = 1
         ORDER BY p.updated_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_project_row)?;
    rows.collect()
}

pub fn select_projects(conn: &Connection, archived: bool) -> rusqlite::Result<Vec<Project>> {
    if archived {
        select_archived_projects(conn)
    } else {
        select_active_projects(conn)
    }
}

pub fn select_recent_projects(conn: &Connection, limit: i64) -> rusqlite::Result<Vec<Project>> {
    let sql = format!(
        "SELECT {PROJECT_SELECT_COLUMNS}
         FROM projects p
         WHERE p.deleted_at IS NULL AND p.is_archived = 0
         ORDER BY COALESCE(p.last_accessed_at, p.updated_at) DESC, p.position ASC
         LIMIT ?1"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![limit], map_project_row)?;
    rows.collect()
}

pub fn touch_project_access(
    conn: &Connection,
    project_id: &str,
    accessed_at: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE projects SET last_accessed_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![project_id, accessed_at],
    )?;
    Ok(())
}

pub fn update_project_record(conn: &Connection, project: &Project) -> rusqlite::Result<()> {
    conn.execute(
        "
        UPDATE projects
        SET name = ?2,
            description = ?3,
            icon = ?4,
            color = ?5,
            is_favorite = ?6,
            is_archived = ?7,
            view_type = ?8,
            position = ?9,
            updated_at = ?10,
            completed_at = ?11,
            deleted_at = ?12
        WHERE id = ?1
        ",
        params![
            project.id,
            project.name,
            project.description,
            project.icon,
            project.color,
            i32::from(project.is_favorite),
            i32::from(project.is_archived),
            project.view_type.as_str(),
            project.position,
            project.updated_at,
            project.completed_at,
            project.deleted_at,
        ],
    )?;
    Ok(())
}

pub fn reorder_projects(
    conn: &Connection,
    project_ids: &[String],
    updated_at: &str,
) -> rusqlite::Result<()> {
    for (idx, id) in project_ids.iter().enumerate() {
        conn.execute(
            "UPDATE projects SET position = ?2, updated_at = ?3 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, idx as i32, updated_at],
        )?;
    }
    Ok(())
}

pub fn search_projects(conn: &Connection, pattern: &str) -> rusqlite::Result<Vec<Project>> {
    let like_pattern = format!("%{pattern}%");
    let sql = format!(
        "SELECT {PROJECT_SELECT_COLUMNS}
         FROM projects p
         WHERE p.deleted_at IS NULL
           AND (
             LOWER(p.name) LIKE LOWER(?1)
             OR LOWER(COALESCE(p.description, '')) LIKE LOWER(?1)
           )
         ORDER BY p.is_archived ASC, p.position ASC, p.created_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![like_pattern], map_project_row)?;
    rows.collect()
}

pub fn move_project_tasks_to_inbox(
    conn: &Connection,
    project_id: &str,
    updated_at: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "
        UPDATE tasks
        SET project_id = NULL,
            section_id = NULL,
            updated_at = ?2
        WHERE project_id = ?1
        ",
        params![project_id, updated_at],
    )?;
    Ok(())
}

pub fn soft_delete_project_tasks(
    conn: &Connection,
    project_id: &str,
    deleted_at: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "
        UPDATE tasks
        SET deleted_at = ?2,
            updated_at = ?2
        WHERE project_id = ?1 AND deleted_at IS NULL
        ",
        params![project_id, deleted_at],
    )?;
    Ok(())
}

pub fn soft_delete_project(
    conn: &Connection,
    project_id: &str,
    deleted_at: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "
        UPDATE projects
        SET deleted_at = ?2,
            is_favorite = 0,
            updated_at = ?2
        WHERE id = ?1
        ",
        params![project_id, deleted_at],
    )?;
    Ok(())
}

pub fn permanently_delete_project(conn: &Connection, project_id: &str) -> rusqlite::Result<usize> {
    conn.execute("DELETE FROM projects WHERE id = ?1", params![project_id])
}

pub fn select_project_statistics(
    conn: &Connection,
    project_id: &str,
    today_local: &str,
) -> rusqlite::Result<ProjectStatistics> {
    let total_tasks: i64 = conn.query_row(
        "
        SELECT COUNT(*)
        FROM tasks
        WHERE project_id = ?1
          AND deleted_at IS NULL
          AND parent_task_id IS NULL
        ",
        params![project_id],
        |row| row.get(0),
    )?;

    let completed_tasks: i64 = conn.query_row(
        "
        SELECT COUNT(*)
        FROM tasks
        WHERE project_id = ?1
          AND deleted_at IS NULL
          AND parent_task_id IS NULL
          AND status = 'completed'
        ",
        params![project_id],
        |row| row.get(0),
    )?;

    let overdue_tasks: i64 = conn.query_row(
        "
        SELECT COUNT(*)
        FROM tasks
        WHERE project_id = ?1
          AND deleted_at IS NULL
          AND parent_task_id IS NULL
          AND status = 'todo'
          AND due_date IS NOT NULL
          AND due_date < ?2
        ",
        params![project_id, today_local],
        |row| row.get(0),
    )?;

    let remaining_tasks = (total_tasks - completed_tasks).max(0);
    let completion_percentage = if total_tasks > 0 {
        ((completed_tasks as f64 / total_tasks as f64) * 100.0).round() as i32
    } else {
        0
    };

    Ok(ProjectStatistics {
        project_id: project_id.to_string(),
        total_tasks,
        completed_tasks,
        remaining_tasks,
        overdue_tasks,
        completion_percentage,
    })
}

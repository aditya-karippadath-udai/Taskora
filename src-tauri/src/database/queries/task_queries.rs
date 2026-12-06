use rusqlite::{params, Connection, OptionalExtension, Row};

use crate::database::queries::label_queries;
use crate::models::{Task, TaskActivity, TaskStatus};

const TASK_SELECT_COLUMNS: &str = "
    t.id,
    t.title,
    t.description,
    t.priority,
    t.status,
    t.due_date,
    t.due_time,
    t.deadline,
    t.estimated_duration,
    t.actual_duration,
    t.parent_task_id,
    t.project_id,
    t.section_id,
    t.position,
    t.is_favorite,
    t.is_archived,
    t.created_at,
    t.updated_at,
    t.completed_at,
    t.deleted_at,
    (SELECT COUNT(*) FROM tasks c WHERE c.parent_task_id = t.id AND c.deleted_at IS NULL) AS subtask_count,
    (SELECT COUNT(*) FROM tasks c WHERE c.parent_task_id = t.id AND c.deleted_at IS NULL AND c.status = 'completed') AS completed_subtask_count
";

fn map_task_row(row: &Row<'_>) -> rusqlite::Result<Task> {
    let status_str: String = row.get(4)?;
    let is_fav_int: i64 = row.get(14)?;
    let is_arch_int: i64 = row.get(15)?;

    Ok(Task {
        id: row.get(0)?,
        title: row.get(1)?,
        description: row.get(2)?,
        priority: row.get(3)?,
        status: TaskStatus::from_db(&status_str),
        due_date: row.get(5)?,
        due_time: row.get(6)?,
        deadline: row.get(7)?,
        estimated_duration: row.get(8)?,
        actual_duration: row.get(9)?,
        parent_task_id: row.get(10)?,
        project_id: row.get(11)?,
        section_id: row.get(12)?,
        position: row.get(13)?,
        is_favorite: is_fav_int != 0,
        is_archived: is_arch_int != 0,
        created_at: row.get(16)?,
        updated_at: row.get(17)?,
        completed_at: row.get(18)?,
        deleted_at: row.get(19)?,
        subtask_count: row.get(20)?,
        completed_subtask_count: row.get(21)?,
        labels: Vec::new(),
    })
}

fn attach_labels(conn: &Connection, mut tasks: Vec<Task>) -> rusqlite::Result<Vec<Task>> {
    for task in &mut tasks {
        task.labels = label_queries::select_labels_for_task(conn, &task.id)?;
    }
    Ok(tasks)
}

pub fn next_position(conn: &Connection, parent_task_id: Option<&str>) -> rusqlite::Result<i32> {
    let max_pos: Option<i32> = match parent_task_id {
        Some(parent_id) => conn.query_row(
            "SELECT MAX(position) FROM tasks WHERE parent_task_id = ?1 AND deleted_at IS NULL",
            params![parent_id],
            |row| row.get(0),
        )?,
        None => conn.query_row(
            "SELECT MAX(position) FROM tasks WHERE parent_task_id IS NULL AND deleted_at IS NULL",
            [],
            |row| row.get(0),
        )?,
    };

    Ok(max_pos.map(|p| p + 1).unwrap_or(0))
}

pub fn insert_task(conn: &Connection, task: &Task) -> rusqlite::Result<()> {
    conn.execute(
        "
        INSERT INTO tasks (
            id, title, description, priority, status,
            due_date, due_time, deadline, estimated_duration, actual_duration,
            parent_task_id, project_id, section_id, position,
            is_favorite, is_archived, created_at, updated_at, completed_at, deleted_at
        ) VALUES (
            ?1, ?2, ?3, ?4, ?5,
            ?6, ?7, ?8, ?9, ?10,
            ?11, ?12, ?13, ?14,
            ?15, ?16, ?17, ?18, ?19, ?20
        )
        ",
        params![
            task.id,
            task.title,
            task.description,
            task.priority,
            task.status.as_str(),
            task.due_date,
            task.due_time,
            task.deadline,
            task.estimated_duration,
            task.actual_duration,
            task.parent_task_id,
            task.project_id,
            task.section_id,
            task.position,
            i32::from(task.is_favorite),
            i32::from(task.is_archived),
            task.created_at,
            task.updated_at,
            task.completed_at,
            task.deleted_at,
        ],
    )?;

    Ok(())
}

pub fn select_task_by_id(conn: &Connection, id: &str) -> rusqlite::Result<Option<Task>> {
    let sql = format!("SELECT {TASK_SELECT_COLUMNS} FROM tasks t WHERE t.id = ?1");
    let maybe_task = conn.query_row(&sql, params![id], map_task_row).optional()?;
    match maybe_task {
        Some(mut task) => {
            task.labels = label_queries::select_labels_for_task(conn, &task.id)?;
            Ok(Some(task))
        }
        None => Ok(None),
    }
}

pub fn select_all_tasks(conn: &Connection) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL AND t.parent_task_id IS NULL
         ORDER BY t.position ASC, t.created_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_inbox_tasks(conn: &Connection) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND t.parent_task_id IS NULL
           AND t.project_id IS NULL
           AND t.status = 'todo'
         ORDER BY t.position ASC, t.created_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_project_tasks(conn: &Connection, project_id: &str) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND t.parent_task_id IS NULL
           AND t.project_id = ?1
         ORDER BY t.position ASC, t.created_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![project_id], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_section_tasks(conn: &Connection, section_id: &str) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND t.parent_task_id IS NULL
           AND t.section_id = ?1
         ORDER BY t.position ASC, t.created_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![section_id], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_tasks_by_label(conn: &Connection, label_id: &str) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         INNER JOIN task_labels tl ON tl.task_id = t.id
         WHERE tl.label_id = ?1
           AND t.deleted_at IS NULL
           AND t.parent_task_id IS NULL
         ORDER BY
           CASE WHEN t.status = 'todo' THEN 0 ELSE 1 END ASC,
           t.priority ASC,
           t.position ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![label_id], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_overdue_tasks(conn: &Connection, today_local: &str) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND t.parent_task_id IS NULL
           AND t.status = 'todo'
           AND t.due_date IS NOT NULL
           AND t.due_date < ?1
         ORDER BY t.due_date ASC, t.priority ASC, t.position ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![today_local], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_due_today_tasks(conn: &Connection, today_local: &str) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND t.parent_task_id IS NULL
           AND t.status = 'todo'
           AND t.due_date = ?1
         ORDER BY t.priority ASC, t.due_time ASC, t.position ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![today_local], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_completed_today_tasks(
    conn: &Connection,
    today_local: &str,
) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND t.parent_task_id IS NULL
           AND t.status = 'completed'
           AND (
             t.due_date = ?1
             OR (t.completed_at IS NOT NULL AND date(t.completed_at, 'localtime') = ?1)
           )
         ORDER BY t.completed_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![today_local], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_anytime_tasks(conn: &Connection) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND t.parent_task_id IS NULL
           AND t.status = 'todo'
           AND t.due_date IS NULL
         ORDER BY t.position ASC, t.priority ASC, t.created_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_completed_tasks(conn: &Connection) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND t.parent_task_id IS NULL
           AND t.status = 'completed'
         ORDER BY t.completed_at DESC, t.updated_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_deleted_tasks(conn: &Connection) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NOT NULL
           AND (
             t.parent_task_id IS NULL
             OR NOT EXISTS (
               SELECT 1 FROM tasks p WHERE p.id = t.parent_task_id AND p.deleted_at IS NOT NULL
             )
           )
         ORDER BY t.deleted_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_subtasks(conn: &Connection, parent_task_id: &str) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND t.parent_task_id = ?1
         ORDER BY t.position ASC, t.created_at ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![parent_task_id], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_descendant_ids(conn: &Connection, root_id: &str) -> rusqlite::Result<Vec<String>> {
    let mut stmt = conn.prepare(
        "
        WITH RECURSIVE descendants(id) AS (
            SELECT id FROM tasks WHERE parent_task_id = ?1
            UNION ALL
            SELECT t.id FROM tasks t INNER JOIN descendants d ON t.parent_task_id = d.id
        )
        SELECT id FROM descendants
        ",
    )?;
    let rows = stmt.query_map(params![root_id], |row| row.get(0))?;
    rows.collect()
}

pub fn select_ancestor_depth(conn: &Connection, start_parent_id: &str) -> rusqlite::Result<Vec<String>> {
    let mut ancestors = Vec::new();
    let mut current = Some(start_parent_id.to_string());
    let mut guard = 0;

    while let Some(id) = current {
        if guard > 64 {
            break;
        }
        guard += 1;
        ancestors.push(id.clone());
        current = conn
            .query_row(
                "SELECT parent_task_id FROM tasks WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .optional()?
            .flatten();
    }

    Ok(ancestors)
}

pub fn update_task_record(conn: &Connection, task: &Task) -> rusqlite::Result<()> {
    conn.execute(
        "
        UPDATE tasks
        SET title = ?2,
            description = ?3,
            priority = ?4,
            status = ?5,
            due_date = ?6,
            due_time = ?7,
            deadline = ?8,
            estimated_duration = ?9,
            actual_duration = ?10,
            parent_task_id = ?11,
            project_id = ?12,
            section_id = ?13,
            position = ?14,
            is_favorite = ?15,
            is_archived = ?16,
            updated_at = ?17,
            completed_at = ?18,
            deleted_at = ?19
        WHERE id = ?1
        ",
        params![
            task.id,
            task.title,
            task.description,
            task.priority,
            task.status.as_str(),
            task.due_date,
            task.due_time,
            task.deadline,
            task.estimated_duration,
            task.actual_duration,
            task.parent_task_id,
            task.project_id,
            task.section_id,
            task.position,
            i32::from(task.is_favorite),
            i32::from(task.is_archived),
            task.updated_at,
            task.completed_at,
            task.deleted_at,
        ],
    )?;

    Ok(())
}

pub fn update_tree_project_and_section(
    conn: &Connection,
    ids: &[String],
    project_id: Option<&str>,
    section_id: Option<&str>,
    updated_at: &str,
) -> rusqlite::Result<()> {
    for id in ids {
        conn.execute(
            "
            UPDATE tasks
            SET project_id = ?2,
                section_id = ?3,
                updated_at = ?4
            WHERE id = ?1
            ",
            params![id, project_id, section_id, updated_at],
        )?;
    }
    Ok(())
}

pub fn update_tree_section(
    conn: &Connection,
    ids: &[String],
    section_id: Option<&str>,
    updated_at: &str,
) -> rusqlite::Result<()> {
    for id in ids {
        conn.execute(
            "
            UPDATE tasks
            SET section_id = ?2,
                updated_at = ?3
            WHERE id = ?1
            ",
            params![id, section_id, updated_at],
        )?;
    }
    Ok(())
}

pub fn soft_delete_tree(
    conn: &Connection,
    ids: &[String],
    deleted_at: &str,
) -> rusqlite::Result<()> {
    for id in ids {
        conn.execute(
            "UPDATE tasks SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, deleted_at],
        )?;
    }
    Ok(())
}

pub fn restore_tree(
    conn: &Connection,
    ids: &[String],
    updated_at: &str,
) -> rusqlite::Result<()> {
    for id in ids {
        conn.execute(
            "UPDATE tasks SET deleted_at = NULL, updated_at = ?2 WHERE id = ?1",
            params![id, updated_at],
        )?;
    }
    Ok(())
}

pub fn permanently_delete_by_id(conn: &Connection, id: &str) -> rusqlite::Result<usize> {
    conn.execute("DELETE FROM tasks WHERE id = ?1", params![id])
}

pub fn update_positions(
    conn: &Connection,
    task_ids: &[String],
    parent_task_id: Option<&str>,
    updated_at: &str,
) -> rusqlite::Result<()> {
    for (index, id) in task_ids.iter().enumerate() {
        let pos = index as i32;
        match parent_task_id {
            Some(parent_id) => {
                conn.execute(
                    "UPDATE tasks SET position = ?2, updated_at = ?3 WHERE id = ?1 AND parent_task_id = ?4 AND deleted_at IS NULL",
                    params![id, pos, updated_at, parent_id],
                )?;
            }
            None => {
                conn.execute(
                    "UPDATE tasks SET position = ?2, updated_at = ?3 WHERE id = ?1 AND parent_task_id IS NULL AND deleted_at IS NULL",
                    params![id, pos, updated_at],
                )?;
            }
        }
    }
    Ok(())
}

pub fn search_tasks(conn: &Connection, pattern: &str) -> rusqlite::Result<Vec<Task>> {
    let like_pattern = format!("%{pattern}%");
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND (
             LOWER(t.title) LIKE LOWER(?1)
             OR LOWER(COALESCE(t.description, '')) LIKE LOWER(?1)
           )
         ORDER BY
           CASE WHEN t.status = 'todo' THEN 0 ELSE 1 END ASC,
           t.priority ASC,
           t.updated_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![like_pattern], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn insert_activity(conn: &Connection, activity: &TaskActivity) -> rusqlite::Result<()> {
    conn.execute(
        "
        INSERT INTO task_activity (id, task_id, event_type, event_description, timestamp)
        VALUES (?1, ?2, ?3, ?4, ?5)
        ",
        params![
            activity.id,
            activity.task_id,
            activity.event_type,
            activity.event_description,
            activity.timestamp,
        ],
    )?;
    Ok(())
}

pub fn select_task_activity(conn: &Connection, task_id: &str) -> rusqlite::Result<Vec<TaskActivity>> {
    let mut stmt = conn.prepare(
        "
        SELECT id, task_id, event_type, event_description, timestamp
        FROM task_activity
        WHERE task_id = ?1
        ORDER BY timestamp DESC
        ",
    )?;
    let rows = stmt.query_map(params![task_id], |row| {
        Ok(TaskActivity {
            id: row.get(0)?,
            task_id: row.get(1)?,
            event_type: row.get(2)?,
            event_description: row.get(3)?,
            timestamp: row.get(4)?,
        })
    })?;
    rows.collect()
}

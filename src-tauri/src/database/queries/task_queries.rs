use rusqlite::{params, types::ToSql, Connection, OptionalExtension, Row};

use crate::database::queries::label_queries;
use crate::models::{Task, TaskActivity, TaskStatus, TaskViewPageResult, TaskViewQuery};

pub(crate) const TASK_SELECT_COLUMNS: &str = "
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
    t.recurrence_rule_id,
    t.occurrence_date,
    t.is_recurring,
    (SELECT rr.rule_summary FROM recurrence_rules rr WHERE rr.id = t.recurrence_rule_id) AS recurrence_summary,
    COALESCE((SELECT tr.is_individually_modified FROM task_recurrence tr WHERE tr.task_id = t.id), 0) AS is_recurrence_modified,
    (SELECT COUNT(*) FROM tasks c WHERE c.parent_task_id = t.id AND c.deleted_at IS NULL) AS subtask_count,
    (SELECT COUNT(*) FROM tasks c WHERE c.parent_task_id = t.id AND c.deleted_at IS NULL AND c.status = 'completed') AS completed_subtask_count
";

pub(crate) fn map_task_row(row: &Row<'_>) -> rusqlite::Result<Task> {
    let status_str: String = row.get(4)?;
    let is_fav_int: i64 = row.get(14)?;
    let is_arch_int: i64 = row.get(15)?;
    let is_recurring_int: i64 = row.get(22)?;
    let is_recurrence_modified_int: i64 = row.get(24)?;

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
        recurrence_rule_id: row.get(20)?,
        occurrence_date: row.get(21)?,
        is_recurring: is_recurring_int != 0,
        recurrence_summary: row.get(23)?,
        is_recurrence_modified: is_recurrence_modified_int != 0,
        subtask_count: row.get(25)?,
        completed_subtask_count: row.get(26)?,
        labels: Vec::new(),
    })
}

pub(crate) fn attach_labels_batch(
    conn: &Connection,
    mut tasks: Vec<Task>,
) -> rusqlite::Result<Vec<Task>> {
    if tasks.is_empty() {
        return Ok(tasks);
    }

    let mut labels_by_task: std::collections::HashMap<String, Vec<crate::models::Label>> =
        std::collections::HashMap::with_capacity(tasks.len());

    let task_ids: Vec<String> = tasks.iter().map(|t| t.id.clone()).collect();
    for chunk in task_ids.chunks(400) {
        let placeholders = (1..=chunk.len())
            .map(|idx| format!("?{idx}"))
            .collect::<Vec<_>>()
            .join(", ");
        let sql = format!(
            "SELECT tl.task_id, l.id, l.name, l.color, l.description, l.created_at, l.updated_at, 0 AS task_count
             FROM task_labels tl
             INNER JOIN labels l ON l.id = tl.label_id
             WHERE tl.task_id IN ({placeholders})
             ORDER BY LOWER(l.name) ASC"
        );
        let refs: Vec<&dyn ToSql> = chunk.iter().map(|id| id as &dyn ToSql).collect();
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map(refs.as_slice(), |row| {
            let task_id: String = row.get(0)?;
            let label = crate::models::Label {
                id: row.get(1)?,
                name: row.get(2)?,
                color: row.get(3)?,
                description: row.get(4)?,
                created_at: row.get(5)?,
                updated_at: row.get(6)?,
                task_count: row.get(7)?,
            };
            Ok((task_id, label))
        })?;
        for row in rows {
            let (task_id, label) = row?;
            labels_by_task.entry(task_id).or_default().push(label);
        }
    }

    for task in &mut tasks {
        if let Some(labels) = labels_by_task.remove(&task.id) {
            task.labels = labels;
        }
    }

    Ok(tasks)
}

pub(crate) fn attach_labels(conn: &Connection, tasks: Vec<Task>) -> rusqlite::Result<Vec<Task>> {
    attach_labels_batch(conn, tasks)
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
            is_favorite, is_archived, created_at, updated_at, completed_at, deleted_at,
            recurrence_rule_id, occurrence_date, is_recurring
        ) VALUES (
            ?1, ?2, ?3, ?4, ?5,
            ?6, ?7, ?8, ?9, ?10,
            ?11, ?12, ?13, ?14,
            ?15, ?16, ?17, ?18, ?19, ?20,
            ?21, ?22, ?23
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
            task.recurrence_rule_id,
            task.occurrence_date,
            i32::from(task.is_recurring),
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
           AND NOT EXISTS (
             SELECT 1 FROM task_recurrence tr
             WHERE tr.task_id = t.id AND tr.is_skipped = 1
           )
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
            deleted_at = ?19,
            recurrence_rule_id = ?20,
            occurrence_date = ?21,
            is_recurring = ?22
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
            task.recurrence_rule_id,
            task.occurrence_date,
            i32::from(task.is_recurring),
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

pub fn select_tasks_by_date_range(
    conn: &Connection,
    start_date: &str,
    end_date: &str,
    include_completed: bool,
) -> rusqlite::Result<Vec<Task>> {
    let status_clause = if include_completed {
        ""
    } else {
        "AND t.status = 'todo'"
    };
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND t.parent_task_id IS NULL
           AND t.due_date IS NOT NULL
           AND t.due_date >= ?1
           AND t.due_date <= ?2
           {status_clause}
         ORDER BY t.due_date ASC, COALESCE(t.due_time, '99:99') ASC, t.priority ASC, t.position ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![start_date, end_date], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_upcoming_tasks(
    conn: &Connection,
    today_local: &str,
    limit: i64,
    offset: i64,
) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND t.parent_task_id IS NULL
           AND t.status = 'todo'
           AND t.due_date IS NOT NULL
           AND t.due_date >= ?1
         ORDER BY t.due_date ASC, COALESCE(t.due_time, '99:99') ASC, t.priority ASC, t.position ASC
         LIMIT ?2 OFFSET ?3"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![today_local, limit, offset], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_favorite_tasks(conn: &Connection) -> rusqlite::Result<Vec<Task>> {
    let sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE t.deleted_at IS NULL
           AND t.parent_task_id IS NULL
           AND t.is_favorite = 1
         ORDER BY
           CASE WHEN t.status = 'todo' THEN 0 ELSE 1 END ASC,
           t.priority ASC,
           t.position ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    attach_labels(conn, collected?)
}

pub fn select_completed_tasks_paginated(
    conn: &Connection,
    limit: i64,
    offset: i64,
    search: Option<&str>,
    start_date_local: Option<&str>,
    end_date_local: Option<&str>,
) -> rusqlite::Result<TaskViewPageResult> {
    let mut conditions = vec![
        "t.deleted_at IS NULL".to_string(),
        "t.parent_task_id IS NULL".to_string(),
        "t.status = 'completed'".to_string(),
    ];
    let mut bind_values: Vec<Box<dyn ToSql>> = Vec::new();

    if let Some(pattern) = search.map(str::trim).filter(|s| !s.is_empty()) {
        let idx = bind_values.len() + 1;
        conditions.push(format!(
            "(LOWER(t.title) LIKE LOWER(?{idx}) OR LOWER(COALESCE(t.description, '')) LIKE LOWER(?{idx}))"
        ));
        bind_values.push(Box::new(format!("%{pattern}%")));
    }

    if let Some(start_date) = start_date_local {
        let idx = bind_values.len() + 1;
        conditions.push(format!(
            "date(COALESCE(t.completed_at, t.updated_at), 'localtime') >= ?{idx}"
        ));
        bind_values.push(Box::new(start_date.to_string()));
    }

    if let Some(end_date) = end_date_local {
        let idx = bind_values.len() + 1;
        conditions.push(format!(
            "date(COALESCE(t.completed_at, t.updated_at), 'localtime') <= ?{idx}"
        ));
        bind_values.push(Box::new(end_date.to_string()));
    }

    let where_clause = conditions.join(" AND ");
    let count_sql = format!("SELECT COUNT(*) FROM tasks t WHERE {where_clause}");
    let count_refs: Vec<&dyn ToSql> = bind_values.iter().map(|b| b.as_ref()).collect();
    let total_count: i64 = conn.query_row(&count_sql, count_refs.as_slice(), |row| row.get(0))?;

    let limit_idx = bind_values.len() + 1;
    let offset_idx = bind_values.len() + 2;
    bind_values.push(Box::new(limit));
    bind_values.push(Box::new(offset));

    let data_sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE {where_clause}
         ORDER BY COALESCE(t.completed_at, t.updated_at) DESC
         LIMIT ?{limit_idx} OFFSET ?{offset_idx}"
    );
    let data_refs: Vec<&dyn ToSql> = bind_values.iter().map(|b| b.as_ref()).collect();
    let mut stmt = conn.prepare(&data_sql)?;
    let rows = stmt.query_map(data_refs.as_slice(), map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    let items = attach_labels(conn, collected?)?;
    let has_more = offset + (items.len() as i64) < total_count;

    Ok(TaskViewPageResult {
        items,
        total_count,
        has_more,
    })
}

pub fn select_task_view_data(
    conn: &Connection,
    query: &TaskViewQuery,
    today_local: &str,
) -> rusqlite::Result<TaskViewPageResult> {
    let mut conditions = vec![
        "t.deleted_at IS NULL".to_string(),
        "t.parent_task_id IS NULL".to_string(),
    ];
    let mut bind_values: Vec<Box<dyn ToSql>> = Vec::new();

    match query.scope.as_deref() {
        Some("inbox") => {
            conditions.push("t.project_id IS NULL".to_string());
        }
        Some("today") => {
            let idx = bind_values.len() + 1;
            conditions.push(format!("(t.due_date IS NOT NULL AND t.due_date <= ?{idx})"));
            bind_values.push(Box::new(today_local.to_string()));
        }
        Some("upcoming") => {
            let idx = bind_values.len() + 1;
            conditions.push(format!("(t.due_date IS NOT NULL AND t.due_date >= ?{idx})"));
            bind_values.push(Box::new(today_local.to_string()));
        }
        Some("anytime") => {
            conditions.push("t.due_date IS NULL".to_string());
            conditions.push("t.status = 'todo'".to_string());
        }
        Some("completed") => {
            conditions.push("t.status = 'completed'".to_string());
        }
        _ => {}
    }

    if let Some(ref project_id) = query.project_id {
        let idx = bind_values.len() + 1;
        conditions.push(format!("t.project_id = ?{idx}"));
        bind_values.push(Box::new(project_id.clone()));
    }

    if let Some(ref label_id) = query.label_id {
        let idx = bind_values.len() + 1;
        conditions.push(format!(
            "EXISTS (SELECT 1 FROM task_labels tl WHERE tl.task_id = t.id AND tl.label_id = ?{idx})"
        ));
        bind_values.push(Box::new(label_id.clone()));
    }

    if let Some(ref status) = query.status {
        if status == "todo" || status == "completed" {
            let idx = bind_values.len() + 1;
            conditions.push(format!("t.status = ?{idx}"));
            bind_values.push(Box::new(status.clone()));
        }
    } else if !query.include_completed.unwrap_or(true) {
        conditions.push("t.status = 'todo'".to_string());
    }

    if let Some(priority) = query.priority {
        let idx = bind_values.len() + 1;
        conditions.push(format!("t.priority = ?{idx}"));
        bind_values.push(Box::new(priority));
    }

    if let Some(pattern) = query.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let idx = bind_values.len() + 1;
        conditions.push(format!(
            "(LOWER(t.title) LIKE LOWER(?{idx}) OR LOWER(COALESCE(t.description, '')) LIKE LOWER(?{idx}))"
        ));
        bind_values.push(Box::new(format!("%{pattern}%")));
    }

    let where_clause = conditions.join(" AND ");
    let count_sql = format!("SELECT COUNT(*) FROM tasks t WHERE {where_clause}");
    let count_refs: Vec<&dyn ToSql> = bind_values.iter().map(|b| b.as_ref()).collect();
    let total_count: i64 = conn.query_row(&count_sql, count_refs.as_slice(), |row| row.get(0))?;

    let dir = match query.sort_direction.as_deref() {
        Some("desc") => "DESC",
        _ => "ASC",
    };

    let order_by = match query.sort_by.as_deref() {
        Some("due_date") => format!(
            "CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END ASC, t.due_date {dir}, COALESCE(t.due_time, '99:99') {dir}, t.priority ASC"
        ),
        Some("priority") => format!("t.priority {dir}, t.position ASC"),
        Some("created_at") => format!("t.created_at {dir}"),
        Some("updated_at") => format!("t.updated_at {dir}"),
        Some("title") => format!("LOWER(t.title) {dir}, t.position ASC"),
        Some("project") => format!(
            "CASE WHEN t.project_id IS NULL THEN 1 ELSE 0 END ASC, COALESCE((SELECT p.name FROM projects p WHERE p.id = t.project_id), '') {dir}, t.position ASC"
        ),
        Some("status") => format!("CASE WHEN t.status = 'todo' THEN 0 ELSE 1 END {dir}, t.position ASC"),
        _ => format!("t.position {dir}, t.created_at DESC"),
    };

    let limit = query.limit.unwrap_or(200).clamp(1, 1000);
    let offset = query.offset.unwrap_or(0).max(0);

    let limit_idx = bind_values.len() + 1;
    let offset_idx = bind_values.len() + 2;
    bind_values.push(Box::new(limit));
    bind_values.push(Box::new(offset));

    let data_sql = format!(
        "SELECT {TASK_SELECT_COLUMNS}
         FROM tasks t
         WHERE {where_clause}
         ORDER BY {order_by}
         LIMIT ?{limit_idx} OFFSET ?{offset_idx}"
    );
    let data_refs: Vec<&dyn ToSql> = bind_values.iter().map(|b| b.as_ref()).collect();
    let mut stmt = conn.prepare(&data_sql)?;
    let rows = stmt.query_map(data_refs.as_slice(), map_task_row)?;
    let collected: rusqlite::Result<Vec<Task>> = rows.collect();
    let items = attach_labels(conn, collected?)?;
    let has_more = offset + (items.len() as i64) < total_count;

    Ok(TaskViewPageResult {
        items,
        total_count,
        has_more,
    })
}

pub fn bulk_set_completed(
    conn: &Connection,
    task_ids: &[String],
    completed: bool,
    now: &str,
) -> rusqlite::Result<()> {
    let status = if completed { "completed" } else { "todo" };
    let completed_at = if completed { Some(now) } else { None };
    for id in task_ids {
        conn.execute(
            "UPDATE tasks SET status = ?2, completed_at = ?3, updated_at = ?4 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, status, completed_at, now],
        )?;
    }
    Ok(())
}

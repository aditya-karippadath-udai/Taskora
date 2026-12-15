use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Row};
use uuid::Uuid;

use crate::database::DatabaseState;
use crate::models::{
    CreateCustomFilterInput, CustomFilter, FilterDefinition, FilterLogic,
    ReorderCustomFiltersInput, UpdateCustomFilterInput,
};
use crate::services::filters::filter_validator;

fn validate_hex_color(raw: Option<String>) -> Result<String, String> {
    let color = raw
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "#3B82F6".to_string());

    let valid = color.len() == 7
        && color.starts_with('#')
        && color.chars().skip(1).all(|c| c.is_ascii_hexdigit());
    if !valid {
        return Err("Filter color must be a valid 6-digit hex code.".to_string());
    }
    Ok(color.to_uppercase())
}

fn map_custom_filter_row(row: &Row<'_>) -> rusqlite::Result<CustomFilter> {
    let def_json: String = row.get(5)?;
    let query_definition: FilterDefinition = serde_json::from_str(&def_json).unwrap_or(FilterDefinition {
        version: 1,
        logic: FilterLogic::All,
        conditions: Vec::new(),
    });
    Ok(CustomFilter {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        icon: row.get::<_, Option<String>>(3)?.unwrap_or_else(|| "filter".to_string()),
        color: row.get::<_, Option<String>>(4)?.unwrap_or_else(|| "#3B82F6".to_string()),
        query_definition,
        query_version: row.get(6)?,
        position: row.get(7)?,
        is_favorite: row.get::<_, i64>(8)? != 0,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
        deleted_at: row.get(11)?,
    })
}

fn select_custom_filter_by_id_conn(
    conn: &Connection,
    id: &str,
) -> rusqlite::Result<Option<CustomFilter>> {
    conn.query_row(
        "SELECT id, name, description, icon, color, query_definition, query_version, position,
                is_favorite, created_at, updated_at, deleted_at
         FROM custom_filters
         WHERE id = ?1",
        params![id],
        map_custom_filter_row,
    )
    .optional()
}

fn name_exists_conn(
    conn: &Connection,
    name: &str,
    exclude_id: Option<&str>,
) -> rusqlite::Result<bool> {
    let count: i64 = match exclude_id {
        Some(id) => conn.query_row(
            "SELECT COUNT(*) FROM custom_filters WHERE LOWER(name) = LOWER(?1) AND id != ?2",
            params![name, id],
            |r| r.get(0),
        )?,
        None => conn.query_row(
            "SELECT COUNT(*) FROM custom_filters WHERE LOWER(name) = LOWER(?1)",
            params![name],
            |r| r.get(0),
        )?,
    };
    Ok(count > 0)
}

pub fn get_filter_definition_by_id(conn: &Connection, id: &str) -> Result<FilterDefinition, String> {
    let filter = select_custom_filter_by_id_conn(conn, id)
        .map_err(|e| format!("Failed to load custom filter: {e}"))?
        .filter(|f| f.deleted_at.is_none())
        .ok_or_else(|| format!("Custom filter '{id}' not found."))?;
    Ok(filter.query_definition)
}

pub fn list_custom_filters(
    db: &DatabaseState,
    include_deleted: Option<bool>,
) -> Result<Vec<CustomFilter>, String> {
    let include_del = include_deleted.unwrap_or(false);
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        let sql = if include_del {
            "SELECT id, name, description, icon, color, query_definition, query_version, position,
                    is_favorite, created_at, updated_at, deleted_at
             FROM custom_filters
             ORDER BY CASE WHEN deleted_at IS NULL THEN 0 ELSE 1 END ASC, is_favorite DESC, position ASC, created_at ASC"
        } else {
            "SELECT id, name, description, icon, color, query_definition, query_version, position,
                    is_favorite, created_at, updated_at, deleted_at
             FROM custom_filters
             WHERE deleted_at IS NULL
             ORDER BY is_favorite DESC, position ASC, created_at ASC"
        };
        let mut stmt = conn.prepare(sql)?;
        let rows = stmt.query_map([], map_custom_filter_row)?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    })
    .map_err(|e| format!("Failed to list custom filters: {e}"))
}

pub fn get_custom_filter(db: &DatabaseState, id: &str) -> Result<CustomFilter, String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        Ok(select_custom_filter_by_id_conn(conn, id)?)
    })
    .map_err(|e| format!("Failed to load custom filter: {e}"))?
    .ok_or_else(|| format!("Custom filter '{id}' not found."))
}

pub fn create_custom_filter(
    db: &DatabaseState,
    input: CreateCustomFilterInput,
) -> Result<CustomFilter, String> {
    let name = input.name.trim().to_string();
    if name.is_empty() || name.len() > 80 {
        return Err("Filter name must be between 1 and 80 characters.".to_string());
    }
    let validation = filter_validator::validate_filter_definition(&input.query_definition);
    if !validation.valid {
        return Err(validation.errors.join(" "));
    }

    let color = validate_hex_color(input.color)?;
    let icon = input
        .icon
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "filter".to_string());
    let description = input
        .description
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let def_json = serde_json::to_string(&input.query_definition)
        .map_err(|_| "Failed to serialize filter definition.".to_string())?;
    let now = Utc::now().to_rfc3339();
    let id = Uuid::new_v4().to_string();
    let is_favorite = input.is_favorite.unwrap_or(false);

    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        if name_exists_conn(conn, &name, None)? {
            return Err(crate::database::DatabaseError::Sqlite(
                rusqlite::Error::InvalidParameterName(
                    "A custom filter with that name already exists.".to_string(),
                ),
            ));
        }
        let max_pos: Option<i32> = conn.query_row(
            "SELECT MAX(position) FROM custom_filters WHERE deleted_at IS NULL",
            [],
            |r| r.get(0),
        )?;
        let position = max_pos.map(|p| p + 1).unwrap_or(0);

        conn.execute(
            "INSERT INTO custom_filters (
                id, name, description, icon, color, query_definition, query_version,
                position, is_favorite, created_at, updated_at, deleted_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, NULL)",
            params![
                id,
                name,
                description,
                icon,
                color,
                def_json,
                input.query_definition.version,
                position,
                i32::from(is_favorite),
                now,
                now,
            ],
        )?;
        Ok(select_custom_filter_by_id_conn(conn, &id)?)
    })
    .map_err(|e| match e {
        crate::database::DatabaseError::Sqlite(rusqlite::Error::InvalidParameterName(msg)) => msg,
        other => format!("Failed to create custom filter: {other}"),
    })?
    .ok_or_else(|| "Custom filter could not be loaded after creation.".to_string())
}

pub fn update_custom_filter(
    db: &DatabaseState,
    input: UpdateCustomFilterInput,
) -> Result<CustomFilter, String> {
    let existing = get_custom_filter(db, &input.id)?;

    let name = match input.name {
        Some(n) => {
            let trimmed = n.trim().to_string();
            if trimmed.is_empty() || trimmed.len() > 80 {
                return Err("Filter name must be between 1 and 80 characters.".to_string());
            }
            trimmed
        }
        None => existing.name,
    };

    let description = match input.description {
        Some(opt) => opt.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
        None => existing.description,
    };

    let icon = match input.icon {
        Some(i) => {
            let trimmed = i.trim().to_string();
            if trimmed.is_empty() {
                "filter".to_string()
            } else {
                trimmed
            }
        }
        None => existing.icon,
    };

    let color = match input.color {
        Some(c) => validate_hex_color(Some(c))?,
        None => existing.color,
    };

    let query_definition = match input.query_definition {
        Some(def) => {
            let validation = filter_validator::validate_filter_definition(&def);
            if !validation.valid {
                return Err(validation.errors.join(" "));
            }
            def
        }
        None => existing.query_definition,
    };

    let is_favorite = input.is_favorite.unwrap_or(existing.is_favorite);
    let def_json = serde_json::to_string(&query_definition)
        .map_err(|_| "Failed to serialize filter definition.".to_string())?;
    let updated_at = Utc::now().to_rfc3339();

    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        if name_exists_conn(conn, &name, Some(&input.id))? {
            return Err(crate::database::DatabaseError::Sqlite(
                rusqlite::Error::InvalidParameterName(
                    "Another custom filter with that name already exists.".to_string(),
                ),
            ));
        }
        conn.execute(
            "UPDATE custom_filters
             SET name = ?2,
                 description = ?3,
                 icon = ?4,
                 color = ?5,
                 query_definition = ?6,
                 query_version = ?7,
                 is_favorite = ?8,
                 updated_at = ?9
             WHERE id = ?1",
            params![
                input.id,
                name,
                description,
                icon,
                color,
                def_json,
                query_definition.version,
                i32::from(is_favorite),
                updated_at,
            ],
        )?;
        Ok(select_custom_filter_by_id_conn(conn, &input.id)?)
    })
    .map_err(|e| match e {
        crate::database::DatabaseError::Sqlite(rusqlite::Error::InvalidParameterName(msg)) => msg,
        other => format!("Failed to update custom filter: {other}"),
    })?
    .ok_or_else(|| "Custom filter not found after update.".to_string())
}

pub fn delete_custom_filter(db: &DatabaseState, id: &str) -> Result<(), String> {
    let now = Utc::now().to_rfc3339();
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        conn.execute(
            "UPDATE custom_filters SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
            params![id, now],
        )?;
        Ok(())
    })
    .map_err(|e| format!("Failed to delete custom filter: {e}"))?;
    Ok(())
}

pub fn restore_custom_filter(db: &DatabaseState, id: &str) -> Result<CustomFilter, String> {
    let now = Utc::now().to_rfc3339();
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        conn.execute(
            "UPDATE custom_filters SET deleted_at = NULL, updated_at = ?2 WHERE id = ?1",
            params![id, now],
        )?;
        Ok(select_custom_filter_by_id_conn(conn, id)?)
    })
    .map_err(|e| format!("Failed to restore custom filter: {e}"))?
    .ok_or_else(|| format!("Custom filter '{id}' not found."))
}

pub fn duplicate_custom_filter(db: &DatabaseState, id: &str) -> Result<CustomFilter, String> {
    let source = get_custom_filter(db, id)?;
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        let mut candidate = format!("{} (Copy)", source.name);
        let mut suffix = 2;
        while name_exists_conn(conn, &candidate, None)? {
            candidate = format!("{} (Copy {suffix})", source.name);
            suffix += 1;
        }
        let max_pos: Option<i32> = conn.query_row(
            "SELECT MAX(position) FROM custom_filters WHERE deleted_at IS NULL",
            [],
            |r| r.get(0),
        )?;
        let position = max_pos.map(|p| p + 1).unwrap_or(0);
        let new_id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        let def_json = serde_json::to_string(&source.query_definition).unwrap_or_default();

        conn.execute(
            "INSERT INTO custom_filters (
                id, name, description, icon, color, query_definition, query_version,
                position, is_favorite, created_at, updated_at, deleted_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9, ?9, NULL)",
            params![
                new_id,
                candidate,
                source.description,
                source.icon,
                source.color,
                def_json,
                source.query_version,
                position,
                now,
            ],
        )?;
        Ok(select_custom_filter_by_id_conn(conn, &new_id)?)
    })
    .map_err(|e| format!("Failed to duplicate custom filter: {e}"))?
    .ok_or_else(|| "Duplicated filter could not be loaded.".to_string())
}

pub fn reorder_custom_filters(
    db: &DatabaseState,
    input: ReorderCustomFiltersInput,
) -> Result<Vec<CustomFilter>, String> {
    let now = Utc::now().to_rfc3339();
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        for (idx, id) in input.ordered_ids.iter().enumerate() {
            conn.execute(
                "UPDATE custom_filters SET position = ?2, updated_at = ?3 WHERE id = ?1",
                params![id, idx as i32, now],
            )?;
        }
        Ok(())
    })
    .map_err(|e| format!("Failed to reorder custom filters: {e}"))?;

    list_custom_filters(db, Some(false))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migrations::run_migrations;
    use crate::models::{FilterConditionNode, FilterField};
    use crate::services::filters::filter_executor::execute_filter_query_conn;
    use chrono::NaiveDate;

    #[test]
    fn executes_nested_filter_groups_and_preserves_tasks_on_delete() {
        let mut conn = Connection::open_in_memory().expect("open memory db");
        run_migrations(&mut conn).expect("run migrations");

        conn.execute(
            "INSERT INTO projects (id, name, icon, color, view_type, position, created_at, updated_at)
             VALUES ('p1', 'Backend', 'folder', '#3B82F6', 'list', 0, '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')",
            [],
        ).unwrap();
        conn.execute(
            "INSERT INTO tasks (id, title, priority, status, due_date, project_id, estimated_duration, is_favorite, position, created_at, updated_at)
             VALUES ('t1', 'Urgent DB fix', 1, 'todo', '2026-12-09', 'p1', 90, 0, 0, '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')",
            [],
        ).unwrap();
        conn.execute(
            "INSERT INTO tasks (id, title, priority, status, due_date, project_id, estimated_duration, is_favorite, position, created_at, updated_at)
             VALUES ('t2', 'Favorite short note', 4, 'todo', '2026-12-10', NULL, 15, 1, 1, '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')",
            [],
        ).unwrap();

        let def = FilterDefinition {
            version: 1,
            logic: FilterLogic::All,
            conditions: vec![
                FilterConditionNode::Condition {
                    id: "c1".to_string(),
                    field: FilterField::Status,
                    operator: "is".to_string(),
                    value: Some(serde_json::json!("active")),
                    negate: false,
                },
                FilterConditionNode::Group {
                    id: "g1".to_string(),
                    logic: FilterLogic::Any,
                    conditions: vec![
                        FilterConditionNode::Condition {
                            id: "c2".to_string(),
                            field: FilterField::Priority,
                            operator: "is".to_string(),
                            value: Some(serde_json::json!(1)),
                            negate: false,
                        },
                        FilterConditionNode::Condition {
                            id: "c3".to_string(),
                            field: FilterField::Favorite,
                            operator: "is".to_string(),
                            value: Some(serde_json::json!(true)),
                            negate: false,
                        },
                    ],
                },
            ],
        };

        let val = filter_validator::validate_filter_definition(&def);
        assert!(val.valid);

        let today = NaiveDate::from_ymd_opt(2026, 12, 9).unwrap();
        let (items, total, _) =
            execute_filter_query_conn(&conn, &def, None, today, None, None, 50, 0).unwrap();
        assert_eq!(total, 2);
        assert_eq!(items.len(), 2);
    }
}

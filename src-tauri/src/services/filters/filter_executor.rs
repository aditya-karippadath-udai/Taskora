use chrono::{Local, NaiveDate};
use rusqlite::Connection;

use crate::database::queries::task_queries;
use crate::database::DatabaseState;
use crate::models::{
    CustomFilter, ExecuteCustomFilterInput, FilterDefinition, FilterExecutionPage,
    FilterPreviewResult, FilterScopeOverride, PreviewFilterInput, Task,
};
use crate::services::filters::{filter_builder, filter_manager, filter_validator};
use crate::services::search::search_executor::SqlBuilder;

fn resolve_today(today_date: Option<&str>) -> Result<NaiveDate, String> {
    match today_date.map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw) => NaiveDate::parse_from_str(raw, "%Y-%m-%d")
            .map_err(|_| format!("Invalid today_date '{raw}'. Expected YYYY-MM-DD.")),
        None => Ok(Local::now().date_naive()),
    }
}

pub fn execute_filter_query_conn(
    conn: &Connection,
    def: &FilterDefinition,
    scope_override: Option<&FilterScopeOverride>,
    today: NaiveDate,
    sort_by: Option<&str>,
    sort_direction: Option<&str>,
    limit: i64,
    offset: i64,
) -> rusqlite::Result<(Vec<Task>, i64, bool)> {
    let mut builder = SqlBuilder::new();
    let where_clause = filter_builder::compile_filter_where(def, scope_override, today, &mut builder);

    let count_sql = format!("SELECT COUNT(*) FROM tasks t WHERE {where_clause}");
    let total_count: i64 = {
        let refs = builder.as_refs();
        conn.query_row(&count_sql, refs.as_slice(), |row| row.get(0))?
    };

    let dir = match sort_direction {
        Some("desc") => "DESC",
        _ => "ASC",
    };

    let order_by = match sort_by {
        Some("due_date") => format!(
            "CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END ASC, t.due_date {dir}, COALESCE(t.due_time, '99:99') {dir}, t.priority ASC"
        ),
        Some("priority") => format!("t.priority {dir}, t.position ASC"),
        Some("created_at") => format!("t.created_at {dir}"),
        Some("updated_at") => format!("t.updated_at {dir}"),
        Some("title") => format!("LOWER(t.title) {dir}, t.position ASC"),
        Some("status") => format!("CASE WHEN t.status = 'todo' THEN 0 ELSE 1 END {dir}, t.position ASC"),
        _ => "CASE WHEN t.status = 'todo' THEN 0 ELSE 1 END ASC, t.priority ASC, CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END ASC, t.due_date ASC, t.position ASC".to_string(),
    };

    let clamped_limit = limit.clamp(1, 500);
    let clamped_offset = offset.max(0);
    let limit_p = builder.push_i64(clamped_limit);
    let offset_p = builder.push_i64(clamped_offset);

    let data_sql = format!(
        "SELECT {}
         FROM tasks t
         WHERE {where_clause}
         ORDER BY {order_by}
         LIMIT {limit_p} OFFSET {offset_p}",
        task_queries::TASK_SELECT_COLUMNS
    );

    let items = {
        let refs = builder.as_refs();
        let mut stmt = conn.prepare(&data_sql)?;
        let rows = stmt.query_map(refs.as_slice(), task_queries::map_task_row)?;
        let collected: rusqlite::Result<Vec<Task>> = rows.collect();
        task_queries::attach_labels_batch(conn, collected?)?
    };

    let has_more = clamped_offset + (items.len() as i64) < total_count;
    Ok((items, total_count, has_more))
}

pub fn preview_custom_filter(
    db: &DatabaseState,
    input: PreviewFilterInput,
) -> Result<FilterPreviewResult, String> {
    let validation = filter_validator::validate_filter_definition(&input.query_definition);
    if !validation.valid {
        return Ok(FilterPreviewResult {
            valid: false,
            errors: validation.errors,
            warnings: validation.warnings,
            total_count: 0,
            sample_tasks: Vec::new(),
            is_empty: true,
        });
    }

    let today = resolve_today(input.today_date.as_deref())?;
    let limit = input.limit.unwrap_or(15).clamp(1, 100);

    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        let (sample_tasks, total_count, _) = execute_filter_query_conn(
            conn,
            &input.query_definition,
            input.scope_override.as_ref(),
            today,
            None,
            None,
            limit,
            0,
        )?;
        Ok(FilterPreviewResult {
            valid: true,
            errors: Vec::new(),
            warnings: validation.warnings,
            total_count,
            is_empty: total_count == 0,
            sample_tasks,
        })
    })
    .map_err(|e| format!("Failed to preview filter: {e}"))
}

pub fn execute_custom_filter(
    db: &DatabaseState,
    input: ExecuteCustomFilterInput,
) -> Result<FilterExecutionPage, String> {
    let today = resolve_today(input.today_date.as_deref())?;

    let (filter_meta, definition): (Option<CustomFilter>, FilterDefinition) =
        if let Some(ref filter_id) = input.filter_id {
            let filter = filter_manager::get_custom_filter(db, filter_id)?;
            let def = filter.query_definition.clone();
            (Some(filter), def)
        } else if let Some(def) = input.query_definition {
            let validation = filter_validator::validate_filter_definition(&def);
            if !validation.valid {
                return Err(validation.errors.join(" "));
            }
            (None, def)
        } else {
            return Err("Either filterId or queryDefinition must be provided.".to_string());
        };

    let limit = input.limit.unwrap_or(100).clamp(1, 500);
    let offset = input.offset.unwrap_or(0).max(0);

    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        let (items, total_count, has_more) = execute_filter_query_conn(
            conn,
            &definition,
            input.scope_override.as_ref(),
            today,
            input.sort_by.as_deref(),
            input.sort_direction.as_deref(),
            limit,
            offset,
        )?;

        Ok(FilterExecutionPage {
            filter: filter_meta,
            items,
            total_count,
            has_more,
        })
    })
    .map_err(|e| format!("Failed to execute custom filter: {e}"))
}

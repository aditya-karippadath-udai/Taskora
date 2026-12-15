use rusqlite::{params, Connection, OptionalExtension, Row};
use uuid::Uuid;

use crate::database::queries::project_queries;
use crate::database::DatabaseState;
use crate::models::{
    CreateGoalInput, GoalMetricType, GoalProgressHistoryEntry, GoalType, GoalWithProgress,
    ProductivityGoal, ProductivitySettings, UpdateGoalInput,
};
use crate::services::analytics::analytics_service::invalidate_analytics_cache;
use crate::services::analytics::completion_metrics::{
    effective_local_today, load_analytics_tasks, load_productivity_settings, parse_ymd, utc_now_iso,
    AnalyticsServiceError,
};
use crate::services::goals::{goal_history, goal_progress};

fn map_goal_row(row: &Row<'_>) -> rusqlite::Result<ProductivityGoal> {
    let goal_type_str: String = row.get(3)?;
    let metric_type_str: String = row.get(4)?;
    Ok(ProductivityGoal {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        goal_type: GoalType::from_db(&goal_type_str),
        metric_type: GoalMetricType::from_db(&metric_type_str),
        target_value: row.get(5)?,
        project_id: row.get(6)?,
        project_name: row.get(7)?,
        project_color: row.get(8)?,
        start_date: row.get(9)?,
        end_date: row.get(10)?,
        is_active: row.get::<_, i64>(11)? != 0,
        is_paused: row.get::<_, i64>(12)? != 0,
        position: row.get(13)?,
        created_at: row.get(14)?,
        updated_at: row.get(15)?,
        deleted_at: row.get(16)?,
    })
}

const GOAL_SELECT_SQL: &str = "
    SELECT g.id, g.name, g.description, g.goal_type, g.metric_type, g.target_value,
           g.project_id, p.name AS project_name, p.color AS project_color,
           g.start_date, g.end_date, g.is_active, g.is_paused, g.position,
           g.created_at, g.updated_at, g.deleted_at
    FROM productivity_goals g
    LEFT JOIN projects p ON p.id = g.project_id
";

fn select_goal_by_id(
    conn: &Connection,
    id: &str,
) -> Result<Option<ProductivityGoal>, AnalyticsServiceError> {
    let sql = format!("{GOAL_SELECT_SQL} WHERE g.id = ?1");
    Ok(conn.query_row(&sql, params![id], map_goal_row).optional()?)
}

fn select_active_goals(conn: &Connection) -> Result<Vec<ProductivityGoal>, AnalyticsServiceError> {
    let sql = format!(
        "{GOAL_SELECT_SQL}
         WHERE g.deleted_at IS NULL
         ORDER BY g.is_paused ASC, g.position ASC, g.created_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_goal_row)?;
    Ok(rows.collect::<Result<Vec<_>, _>>()?)
}

fn validate_goal_fields(
    conn: &Connection,
    name: &str,
    goal_type: GoalType,
    metric_type: GoalMetricType,
    target_value: f64,
    project_id: Option<&str>,
    start_date: &str,
    end_date: Option<&str>,
) -> Result<String, AnalyticsServiceError> {
    let trimmed = name.trim().to_string();
    if trimmed.is_empty() {
        return Err(AnalyticsServiceError::Validation(
            "Goal name cannot be empty.".to_string(),
        ));
    }
    if trimmed.chars().count() > 120 {
        return Err(AnalyticsServiceError::Validation(
            "Goal name cannot exceed 120 characters.".to_string(),
        ));
    }
    if !target_value.is_finite() || target_value <= 0.0 {
        return Err(AnalyticsServiceError::Validation(
            "Goal target must be greater than zero.".to_string(),
        ));
    }
    if (goal_type == GoalType::CompletionRate
        || metric_type == GoalMetricType::CompletionRate
        || metric_type == GoalMetricType::ProjectCompletion)
        && target_value > 100.0
    {
        return Err(AnalyticsServiceError::Validation(
            "Percentage-based goal targets cannot exceed 100%.".to_string(),
        ));
    }

    if goal_type == GoalType::Project || metric_type == GoalMetricType::ProjectCompletion {
        let pid = project_id.ok_or_else(|| {
            AnalyticsServiceError::Validation("Project goals require a target project.".to_string())
        })?;
        let proj = project_queries::select_project_by_id(conn, pid)?
            .ok_or_else(|| AnalyticsServiceError::NotFound("Selected project not found.".to_string()))?;
        if proj.deleted_at.is_some() {
            return Err(AnalyticsServiceError::Validation(
                "Cannot link a goal to a deleted project.".to_string(),
            ));
        }
    } else if let Some(pid) = project_id {
        let proj = project_queries::select_project_by_id(conn, pid)?
            .ok_or_else(|| AnalyticsServiceError::NotFound("Selected project not found.".to_string()))?;
        if proj.deleted_at.is_some() {
            return Err(AnalyticsServiceError::Validation(
                "Cannot link a goal to a deleted project.".to_string(),
            ));
        }
    }

    let start_naive = parse_ymd(start_date, "Goal start date")?;
    if let Some(end_raw) = end_date {
        let end_naive = parse_ymd(end_raw, "Goal end date")?;
        if end_naive < start_naive {
            return Err(AnalyticsServiceError::Validation(
                "Goal end date must be on or after start date.".to_string(),
            ));
        }
    }

    Ok(trimmed)
}

pub fn list_goals_with_progress_on_conn(
    conn: &Connection,
    settings: &ProductivitySettings,
    today_override: Option<&str>,
) -> Result<Vec<GoalWithProgress>, AnalyticsServiceError> {
    let today = effective_local_today(&settings.daily_reset_time, today_override)?;
    let goals = select_active_goals(conn)?;
    if goals.is_empty() {
        return Ok(Vec::new());
    }
    let tasks = load_analytics_tasks(conn, settings, None)?;
    let mut results = Vec::with_capacity(goals.len());
    for goal in &goals {
        results.push(goal_progress::evaluate_goal_with_progress(
            conn, goal, &tasks, settings, today, true,
        )?);
    }
    Ok(results)
}

pub fn create_goal(
    db: &DatabaseState,
    input: CreateGoalInput,
) -> Result<GoalWithProgress, AnalyticsServiceError> {
    let res = db.with_connection::<_, _, AnalyticsServiceError>(|conn| {
        let settings = load_productivity_settings(conn)?;
        let today = effective_local_today(&settings.daily_reset_time, input.today_date.as_deref())?;
        let today_ymd = today.format("%Y-%m-%d").to_string();

        let start_date = input
            .start_date
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from)
            .unwrap_or_else(|| today_ymd.clone());
        let end_date = input
            .end_date
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from);
        let project_id = input
            .project_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from);
        let description = input
            .description
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from);

        let name = validate_goal_fields(
            conn,
            &input.name,
            input.goal_type,
            input.metric_type,
            input.target_value,
            project_id.as_deref(),
            &start_date,
            end_date.as_deref(),
        )?;

        let max_pos: Option<i32> = conn.query_row(
            "SELECT MAX(position) FROM productivity_goals WHERE deleted_at IS NULL",
            [],
            |r| r.get(0),
        )?;
        let position = max_pos.map(|p| p + 1).unwrap_or(0);
        let id = Uuid::new_v4().to_string();
        let now = utc_now_iso();

        conn.execute(
            "INSERT INTO productivity_goals (
                id, name, description, goal_type, metric_type, target_value, project_id,
                start_date, end_date, is_active, is_paused, position, created_at, updated_at, deleted_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 1, 0, ?10, ?11, ?11, NULL)",
            params![
                id,
                name,
                description,
                input.goal_type.as_str(),
                input.metric_type.as_str(),
                input.target_value,
                project_id,
                start_date,
                end_date,
                position,
                now,
            ],
        )?;

        let created = select_goal_by_id(conn, &id)?.ok_or(AnalyticsServiceError::Database)?;
        let tasks = load_analytics_tasks(conn, &settings, None)?;
        goal_progress::evaluate_goal_with_progress(conn, &created, &tasks, &settings, today, true)
    })?;
    invalidate_analytics_cache();
    Ok(res)
}

pub fn update_goal(
    db: &DatabaseState,
    input: UpdateGoalInput,
) -> Result<GoalWithProgress, AnalyticsServiceError> {
    let res = db.with_connection::<_, _, AnalyticsServiceError>(|conn| {
        let settings = load_productivity_settings(conn)?;
        let today = effective_local_today(&settings.daily_reset_time, input.today_date.as_deref())?;
        let mut goal = select_goal_by_id(conn, &input.id)?
            .ok_or_else(|| AnalyticsServiceError::NotFound("Goal not found.".to_string()))?;
        if goal.deleted_at.is_some() {
            return Err(AnalyticsServiceError::NotFound("Goal not found.".to_string()));
        }

        if let Some(name) = input.name {
            goal.name = name;
        }
        if let Some(desc_opt) = input.description {
            goal.description = desc_opt
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(String::from);
        }
        if let Some(gt) = input.goal_type {
            goal.goal_type = gt;
        }
        if let Some(mt) = input.metric_type {
            goal.metric_type = mt;
        }
        if let Some(tv) = input.target_value {
            goal.target_value = tv;
        }
        if let Some(pid_opt) = input.project_id {
            goal.project_id = pid_opt
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(String::from);
        }
        if let Some(sd) = input.start_date {
            goal.start_date = sd.trim().to_string();
        }
        if let Some(ed_opt) = input.end_date {
            goal.end_date = ed_opt
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(String::from);
        }
        if let Some(active) = input.is_active {
            goal.is_active = active;
        }
        if let Some(paused) = input.is_paused {
            goal.is_paused = paused;
        }

        goal.name = validate_goal_fields(
            conn,
            &goal.name,
            goal.goal_type,
            goal.metric_type,
            goal.target_value,
            goal.project_id.as_deref(),
            &goal.start_date,
            goal.end_date.as_deref(),
        )?;

        let now = utc_now_iso();
        conn.execute(
            "UPDATE productivity_goals
             SET name = ?2, description = ?3, goal_type = ?4, metric_type = ?5,
                 target_value = ?6, project_id = ?7, start_date = ?8, end_date = ?9,
                 is_active = ?10, is_paused = ?11, updated_at = ?12
             WHERE id = ?1",
            params![
                goal.id,
                goal.name,
                goal.description,
                goal.goal_type.as_str(),
                goal.metric_type.as_str(),
                goal.target_value,
                goal.project_id,
                goal.start_date,
                goal.end_date,
                i32::from(goal.is_active),
                i32::from(goal.is_paused),
                now,
            ],
        )?;

        let updated = select_goal_by_id(conn, &goal.id)?.ok_or(AnalyticsServiceError::Database)?;
        let tasks = load_analytics_tasks(conn, &settings, None)?;
        goal_progress::evaluate_goal_with_progress(conn, &updated, &tasks, &settings, today, true)
    })?;
    invalidate_analytics_cache();
    Ok(res)
}

pub fn delete_goal(db: &DatabaseState, goal_id: &str) -> Result<(), AnalyticsServiceError> {
    db.with_connection::<_, _, AnalyticsServiceError>(|conn| {
        let now = utc_now_iso();
        let affected = conn.execute(
            "UPDATE productivity_goals
             SET deleted_at = ?2, is_active = 0, updated_at = ?2
             WHERE id = ?1 AND deleted_at IS NULL",
            params![goal_id, now],
        )?;
        if affected == 0 {
            return Err(AnalyticsServiceError::NotFound("Goal not found.".to_string()));
        }
        Ok(())
    })?;
    invalidate_analytics_cache();
    Ok(())
}

pub fn duplicate_goal(
    db: &DatabaseState,
    goal_id: &str,
    today_override: Option<&str>,
) -> Result<GoalWithProgress, AnalyticsServiceError> {
    let source = db.with_connection::<_, _, AnalyticsServiceError>(|conn| {
        let g = select_goal_by_id(conn, goal_id)?
            .ok_or_else(|| AnalyticsServiceError::NotFound("Goal not found.".to_string()))?;
        if g.deleted_at.is_some() {
            return Err(AnalyticsServiceError::NotFound("Goal not found.".to_string()));
        }
        Ok(g)
    })?;

    create_goal(
        db,
        CreateGoalInput {
            name: format!("{} (Copy)", source.name),
            description: source.description,
            goal_type: source.goal_type,
            metric_type: source.metric_type,
            target_value: source.target_value,
            project_id: source.project_id,
            start_date: Some(source.start_date),
            end_date: source.end_date,
            today_date: today_override.map(String::from),
        },
    )
}

pub fn pause_goal(
    db: &DatabaseState,
    goal_id: &str,
    today_override: Option<&str>,
) -> Result<GoalWithProgress, AnalyticsServiceError> {
    update_goal(
        db,
        UpdateGoalInput {
            id: goal_id.to_string(),
            name: None,
            description: None,
            goal_type: None,
            metric_type: None,
            target_value: None,
            project_id: None,
            start_date: None,
            end_date: None,
            is_active: None,
            is_paused: Some(true),
            today_date: today_override.map(String::from),
        },
    )
}

pub fn resume_goal(
    db: &DatabaseState,
    goal_id: &str,
    today_override: Option<&str>,
) -> Result<GoalWithProgress, AnalyticsServiceError> {
    update_goal(
        db,
        UpdateGoalInput {
            id: goal_id.to_string(),
            name: None,
            description: None,
            goal_type: None,
            metric_type: None,
            target_value: None,
            project_id: None,
            start_date: None,
            end_date: None,
            is_active: Some(true),
            is_paused: Some(false),
            today_date: today_override.map(String::from),
        },
    )
}

pub fn reset_goal_period(
    db: &DatabaseState,
    goal_id: &str,
    today_override: Option<&str>,
) -> Result<GoalWithProgress, AnalyticsServiceError> {
    let today_ymd = db.with_connection::<_, _, AnalyticsServiceError>(|conn| {
        let settings = load_productivity_settings(conn)?;
        let today = effective_local_today(&settings.daily_reset_time, today_override)?;
        Ok(today.format("%Y-%m-%d").to_string())
    })?;

    update_goal(
        db,
        UpdateGoalInput {
            id: goal_id.to_string(),
            name: None,
            description: None,
            goal_type: None,
            metric_type: None,
            target_value: None,
            project_id: None,
            start_date: Some(today_ymd.clone()),
            end_date: Some(None),
            is_active: Some(true),
            is_paused: Some(false),
            today_date: Some(today_ymd),
        },
    )
}

pub fn get_goals(
    db: &DatabaseState,
    today_override: Option<&str>,
) -> Result<Vec<GoalWithProgress>, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        list_goals_with_progress_on_conn(conn, &settings, today_override)
    })
}

pub fn get_goal_progress(
    db: &DatabaseState,
    goal_id: &str,
    today_override: Option<&str>,
) -> Result<GoalWithProgress, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        let today = effective_local_today(&settings.daily_reset_time, today_override)?;
        let goal = select_goal_by_id(conn, goal_id)?
            .ok_or_else(|| AnalyticsServiceError::NotFound("Goal not found.".to_string()))?;
        if goal.deleted_at.is_some() {
            return Err(AnalyticsServiceError::NotFound("Goal not found.".to_string()));
        }
        let tasks = load_analytics_tasks(conn, &settings, None)?;
        goal_progress::evaluate_goal_with_progress(conn, &goal, &tasks, &settings, today, true)
    })
}

pub fn get_goal_history(
    db: &DatabaseState,
    goal_id: &str,
    limit: Option<i64>,
) -> Result<Vec<GoalProgressHistoryEntry>, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let goal = select_goal_by_id(conn, goal_id)?
            .ok_or_else(|| AnalyticsServiceError::NotFound("Goal not found.".to_string()))?;
        if goal.deleted_at.is_some() {
            return Err(AnalyticsServiceError::NotFound("Goal not found.".to_string()));
        }
        goal_history::select_goal_history(conn, goal_id, limit.unwrap_or(30))
    })
}

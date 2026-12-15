use std::sync::atomic::{AtomicU64, Ordering};

use chrono::{Duration, NaiveDate};
use rusqlite::{types::ToSql, Connection};

use crate::database::DatabaseState;
use crate::models::{
    ActivityHistoryEntry, ActivityHistoryPage, ActivityHistoryQuery, AnalyticsDateRangeQuery,
    CompletionHeatmapResponse, CompletionTrendsResponse, EstimatedWorkloadResponse,
    PeriodComparisonDelta, PriorityDistributionResponse, ProductivityOverview,
    ProductivitySettings, ProjectAnalyticsDetail, ProjectAnalyticsItem, SchedulingInsightsResponse,
    TaskCreationCompletionStats, UpdateProductivitySettingsInput,
};
use crate::services::analytics::completion_metrics::{
    effective_local_today, load_analytics_tasks, load_productivity_settings,
    parse_timestamp_to_local_date, parse_ymd, round_one_decimal, start_of_month, start_of_week,
    update_productivity_settings as update_settings_inner, AnalyticsServiceError,
};
use crate::services::analytics::{productivity_trends, project_analytics, scheduling_metrics};
use crate::services::goals::goal_service;
use crate::services::streaks::streak_service;

pub static ANALYTICS_CACHE_VERSION: AtomicU64 = AtomicU64::new(1);

pub fn invalidate_analytics_cache() {
    ANALYTICS_CACHE_VERSION.fetch_add(1, Ordering::Relaxed);
}

fn build_delta(
    current_value: f64,
    previous_value: f64,
    has_sufficient_prior_data: bool,
    previous_period_label: &str,
) -> Option<PeriodComparisonDelta> {
    if !has_sufficient_prior_data {
        return None;
    }
    let delta = round_one_decimal(current_value - previous_value);
    let percentage_change = if previous_value > 0.0 {
        Some(round_one_decimal(((current_value - previous_value) / previous_value) * 100.0))
    } else if current_value > 0.0 {
        None
    } else {
        Some(0.0)
    };

    Some(PeriodComparisonDelta {
        current_value,
        previous_value,
        delta,
        percentage_change,
        has_sufficient_prior_data,
        previous_period_label: previous_period_label.to_string(),
    })
}

pub fn get_productivity_overview(
    db: &DatabaseState,
    today_override: Option<&str>,
) -> Result<ProductivityOverview, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        let today = effective_local_today(&settings.daily_reset_time, today_override)?;
        let today_ymd = today.format("%Y-%m-%d").to_string();
        let yesterday = today - Duration::days(1);

        let week_start = start_of_week(today, settings.first_day_of_week);
        let prev_week_start = week_start - Duration::days(7);
        let prev_week_end = week_start - Duration::days(1);

        let month_start = start_of_month(today);
        let prev_month_end = month_start - Duration::days(1);
        let prev_month_start = start_of_month(prev_month_end);

        let rolling_30_start = today - Duration::days(29);
        let prev_30_end = rolling_30_start - Duration::days(1);
        let prev_30_start = prev_30_end - Duration::days(29);

        let tasks = load_analytics_tasks(conn, &settings, None)?;

        let mut today_completed: i64 = 0;
        let mut yesterday_completed: i64 = 0;
        let mut today_due: i64 = 0;
        let mut week_completed: i64 = 0;
        let mut prev_week_completed: i64 = 0;
        let mut month_completed: i64 = 0;
        let mut prev_month_completed: i64 = 0;
        let mut rolling_30_completed: i64 = 0;
        let mut prev_30_completed: i64 = 0;
        let mut overdue_tasks_count: i64 = 0;
        let mut total_active_tasks_count: i64 = 0;
        let mut total_completed_tasks_count: i64 = 0;
        let mut earliest_activity: Option<NaiveDate> = None;

        for task in &tasks {
            if !task.is_countable(settings.count_subtasks_in_goals) {
                continue;
            }
            if let Some(created) = task.created_local_date {
                earliest_activity = Some(match earliest_activity {
                    Some(prev) => prev.min(created),
                    None => created,
                });
            }

            if task.is_completed() {
                total_completed_tasks_count += 1;
                if let Some(comp) = task.completed_local_date {
                    earliest_activity = Some(match earliest_activity {
                        Some(prev) => prev.min(comp),
                        None => comp,
                    });
                    if comp == today {
                        today_completed += 1;
                    }
                    if comp == yesterday {
                        yesterday_completed += 1;
                    }
                    if comp >= week_start && comp <= today {
                        week_completed += 1;
                    }
                    if comp >= prev_week_start && comp <= prev_week_end {
                        prev_week_completed += 1;
                    }
                    if comp >= month_start && comp <= today {
                        month_completed += 1;
                    }
                    if comp >= prev_month_start && comp <= prev_month_end {
                        prev_month_completed += 1;
                    }
                    if comp >= rolling_30_start && comp <= today {
                        rolling_30_completed += 1;
                    }
                    if comp >= prev_30_start && comp <= prev_30_end {
                        prev_30_completed += 1;
                    }
                }
            } else if task.is_active() {
                total_active_tasks_count += 1;
                if let Some(ref due) = task.due_date {
                    if due == &today_ymd {
                        today_due += 1;
                    } else if due < &today_ymd {
                        overdue_tasks_count += 1;
                    }
                }
            }
        }

        let avg_days = earliest_activity
            .map(|e| ((today - e).num_days() + 1).clamp(1, 30) as f64)
            .unwrap_or(1.0);
        let average_daily_completions = round_one_decimal(rolling_30_completed as f64 / avg_days);
        let prev_average_daily = round_one_decimal(prev_30_completed as f64 / 30.0);

        let has_prior_day = earliest_activity.map(|e| e <= yesterday).unwrap_or(false);
        let has_prior_week = earliest_activity.map(|e| e <= prev_week_end).unwrap_or(false);
        let has_prior_month = earliest_activity.map(|e| e <= prev_month_end).unwrap_or(false);
        let has_prior_30d = earliest_activity.map(|e| e <= prev_30_end).unwrap_or(false);

        let streak_summary = streak_service::compute_streak_summary_on_conn(
            conn,
            &settings,
            Some(&today_ymd),
        )
        .map_err(|e| AnalyticsServiceError::Validation(e.to_string()))?;

        let goals = goal_service::list_goals_with_progress_on_conn(conn, &settings, Some(&today_ymd))
            .map_err(|e| AnalyticsServiceError::Validation(e.to_string()))?;

        let active_goals_count = goals
            .iter()
            .filter(|g| g.goal.is_active && !g.goal.is_paused)
            .count() as i64;
        let completed_goals_count = goals.iter().filter(|g| g.is_completed).count() as i64;

        let total_30_window = rolling_30_completed + overdue_tasks_count + today_due;
        let completion_rate_30d = if total_30_window > 0 {
            round_one_decimal((rolling_30_completed as f64 / total_30_window as f64) * 100.0)
        } else if rolling_30_completed > 0 {
            100.0
        } else {
            0.0
        };

        let policy_parts = [
            if settings.count_subtasks_in_goals {
                "Leaf subtasks counted"
            } else {
                "Top-level tasks only"
            },
            if settings.include_archived_projects {
                "Includes archived projects"
            } else {
                "Excludes archived projects"
            },
            if settings.exclude_deleted_tasks {
                "Excludes deleted tasks"
            } else {
                "Includes deleted tasks"
            },
        ];

        Ok(ProductivityOverview {
            today_completed,
            today_due,
            week_completed,
            month_completed,
            current_streak: streak_summary.current_streak,
            longest_streak: streak_summary.longest_streak,
            average_daily_completions,
            active_goals_count,
            completed_goals_count,
            overdue_tasks_count,
            total_active_tasks_count,
            total_completed_tasks_count,
            completion_rate_30d,
            today_delta: build_delta(
                today_completed as f64,
                yesterday_completed as f64,
                has_prior_day,
                "vs yesterday",
            ),
            week_delta: build_delta(
                week_completed as f64,
                prev_week_completed as f64,
                has_prior_week,
                "vs previous week",
            ),
            month_delta: build_delta(
                month_completed as f64,
                prev_month_completed as f64,
                has_prior_month,
                "vs previous month",
            ),
            average_delta: build_delta(
                average_daily_completions,
                prev_average_daily,
                has_prior_30d,
                "vs prior 30 days",
            ),
            counting_policy_summary: policy_parts.join(" · "),
            effective_today: today_ymd,
        })
    })
}

pub fn get_completion_trends(
    db: &DatabaseState,
    query: AnalyticsDateRangeQuery,
) -> Result<CompletionTrendsResponse, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        productivity_trends::get_completion_trends(conn, &settings, &query)
    })
}

pub fn get_completion_heatmap(
    db: &DatabaseState,
    year: Option<i32>,
    months: Option<i32>,
    today_override: Option<&str>,
) -> Result<CompletionHeatmapResponse, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        productivity_trends::get_completion_heatmap(conn, &settings, year, months, today_override)
    })
}

pub fn get_task_creation_completion_stats(
    db: &DatabaseState,
    query: AnalyticsDateRangeQuery,
) -> Result<TaskCreationCompletionStats, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        productivity_trends::get_task_creation_completion_stats(conn, &settings, &query)
    })
}

pub fn get_priority_distribution(
    db: &DatabaseState,
    project_id: Option<&str>,
    today_override: Option<&str>,
) -> Result<PriorityDistributionResponse, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        scheduling_metrics::get_priority_distribution(conn, &settings, project_id, today_override)
    })
}

pub fn get_scheduling_insights(
    db: &DatabaseState,
    today_override: Option<&str>,
) -> Result<SchedulingInsightsResponse, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        scheduling_metrics::get_scheduling_insights(conn, &settings, today_override)
    })
}

pub fn get_estimated_workload(
    db: &DatabaseState,
    today_override: Option<&str>,
) -> Result<EstimatedWorkloadResponse, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        scheduling_metrics::get_estimated_workload(conn, &settings, today_override)
    })
}

pub fn get_project_analytics(
    db: &DatabaseState,
    include_archived: Option<bool>,
    today_override: Option<&str>,
) -> Result<Vec<ProjectAnalyticsItem>, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        project_analytics::get_project_analytics(conn, &settings, include_archived, today_override)
    })
}

pub fn get_project_comparison(
    db: &DatabaseState,
    project_ids: Option<Vec<String>>,
    today_override: Option<&str>,
) -> Result<Vec<ProjectAnalyticsItem>, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        project_analytics::get_project_comparison(
            conn,
            &settings,
            project_ids.as_deref(),
            today_override,
        )
    })
}

pub fn get_project_analytics_detail(
    db: &DatabaseState,
    project_id: &str,
    query: AnalyticsDateRangeQuery,
) -> Result<ProjectAnalyticsDetail, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let settings = load_productivity_settings(conn)?;
        project_analytics::get_project_analytics_detail(conn, &settings, project_id, &query)
    })
}

pub fn get_productivity_settings(
    db: &DatabaseState,
) -> Result<ProductivitySettings, AnalyticsServiceError> {
    db.with_connection(|conn| load_productivity_settings(conn))
}

pub fn update_productivity_settings(
    db: &DatabaseState,
    input: UpdateProductivitySettingsInput,
) -> Result<ProductivitySettings, AnalyticsServiceError> {
    let updated = update_settings_inner(db, input)?;
    invalidate_analytics_cache();
    Ok(updated)
}

pub fn get_activity_history(
    db: &DatabaseState,
    query: ActivityHistoryQuery,
) -> Result<ActivityHistoryPage, AnalyticsServiceError> {
    if let Some(ref start) = query.start_date {
        if !start.trim().is_empty() {
            parse_ymd(start, "Start date")?;
        }
    }
    if let Some(ref end) = query.end_date {
        if !end.trim().is_empty() {
            parse_ymd(end, "End date")?;
        }
    }

    db.with_connection(|conn| select_activity_history_on_conn(conn, &query))
}

fn select_activity_history_on_conn(
    conn: &Connection,
    query: &ActivityHistoryQuery,
) -> Result<ActivityHistoryPage, AnalyticsServiceError> {
    let settings = load_productivity_settings(conn)?;
    let mut conditions: Vec<String> = Vec::new();
    let mut binds: Vec<Box<dyn ToSql>> = Vec::new();

    if settings.exclude_deleted_tasks {
        conditions.push("t.deleted_at IS NULL".to_string());
    }

    if let Some(ev) = query.event_type.as_deref().map(str::trim).filter(|s| !s.is_empty() && *s != "all") {
        let idx = binds.len() + 1;
        conditions.push(format!("a.event_type = ?{idx}"));
        binds.push(Box::new(ev.to_string()));
    }

    if let Some(pid) = query.project_id.as_deref().map(str::trim).filter(|s| !s.is_empty() && *s != "all") {
        let idx = binds.len() + 1;
        conditions.push(format!("t.project_id = ?{idx}"));
        binds.push(Box::new(pid.to_string()));
    }

    if let Some(start) = query.start_date.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let idx = binds.len() + 1;
        conditions.push(format!("date(a.timestamp, 'localtime') >= ?{idx}"));
        binds.push(Box::new(start.to_string()));
    }

    if let Some(end) = query.end_date.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let idx = binds.len() + 1;
        conditions.push(format!("date(a.timestamp, 'localtime') <= ?{idx}"));
        binds.push(Box::new(end.to_string()));
    }

    let where_sql = if conditions.is_empty() {
        "1 = 1".to_string()
    } else {
        conditions.join(" AND ")
    };

    let count_sql = format!(
        "SELECT COUNT(*)
         FROM task_activity a
         INNER JOIN tasks t ON t.id = a.task_id
         WHERE {where_sql}"
    );
    let count_refs: Vec<&dyn ToSql> = binds.iter().map(|b| b.as_ref()).collect();
    let total_count: i64 = conn.query_row(&count_sql, count_refs.as_slice(), |row| row.get(0))?;

    let limit = query.limit.unwrap_or(50).clamp(1, 200);
    let offset = query.offset.unwrap_or(0).max(0);
    let limit_idx = binds.len() + 1;
    let offset_idx = binds.len() + 2;
    binds.push(Box::new(limit));
    binds.push(Box::new(offset));

    let data_sql = format!(
        "SELECT a.id, a.task_id, t.title, t.project_id, p.name, p.color,
                a.event_type, a.event_description, a.timestamp
         FROM task_activity a
         INNER JOIN tasks t ON t.id = a.task_id
         LEFT JOIN projects p ON p.id = t.project_id
         WHERE {where_sql}
         ORDER BY a.timestamp DESC
         LIMIT ?{limit_idx} OFFSET ?{offset_idx}"
    );

    let data_refs: Vec<&dyn ToSql> = binds.iter().map(|b| b.as_ref()).collect();
    let mut stmt = conn.prepare(&data_sql)?;
    let rows = stmt.query_map(data_refs.as_slice(), |row| {
        let timestamp: String = row.get(8)?;
        let local_date = parse_timestamp_to_local_date(&timestamp)
            .map(|d| d.format("%Y-%m-%d").to_string())
            .unwrap_or_else(|| timestamp.chars().take(10).collect());
        Ok(ActivityHistoryEntry {
            id: row.get(0)?,
            task_id: row.get(1)?,
            task_title: row.get(2)?,
            project_id: row.get(3)?,
            project_name: row.get(4)?,
            project_color: row.get(5)?,
            event_type: row.get(6)?,
            event_description: row.get(7)?,
            timestamp,
            local_date,
        })
    })?;

    let items: Vec<ActivityHistoryEntry> = rows.collect::<Result<Vec<_>, _>>()?;
    let has_more = offset + (items.len() as i64) < total_count;

    Ok(ActivityHistoryPage {
        items,
        total_count,
        has_more,
    })
}

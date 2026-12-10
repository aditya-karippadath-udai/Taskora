use std::collections::{HashMap, HashSet};

use chrono::{Duration, NaiveDate};
use rusqlite::{params, Connection};

use crate::database::queries::project_queries;
use crate::models::{
    AnalyticsDateRangeQuery, ProductivitySettings, Project, ProjectAnalyticsDetail,
    ProjectAnalyticsItem, SectionProgressMetric,
};
use crate::services::analytics::completion_metrics::{
    effective_local_today, load_analytics_tasks, round_one_decimal, AnalyticsServiceError,
    AnalyticsTaskRow,
};
use crate::services::analytics::productivity_trends::{
    build_trend_points_from_tasks, resolve_range,
};
use crate::services::analytics::scheduling_metrics::compute_priority_distribution_from_tasks;

fn build_project_item(
    project: &Project,
    tasks: &[&AnalyticsTaskRow],
    settings: &ProductivitySettings,
    today: NaiveDate,
) -> ProjectAnalyticsItem {
    let today_ymd = today.format("%Y-%m-%d").to_string();
    let thirty_days_ago = today - Duration::days(29);

    let mut total_tasks: i64 = 0;
    let mut completed_tasks: i64 = 0;
    let mut remaining_tasks: i64 = 0;
    let mut overdue_tasks: i64 = 0;
    let mut completed_last_30_days: i64 = 0;
    let mut estimated_remaining_minutes: i64 = 0;

    for task in tasks {
        if !task.is_countable(settings.count_subtasks_in_goals) {
            continue;
        }
        total_tasks += 1;
        if task.is_completed() {
            completed_tasks += 1;
            if let Some(d) = task.completed_local_date {
                if d >= thirty_days_ago && d <= today {
                    completed_last_30_days += 1;
                }
            }
        } else if task.is_active() {
            remaining_tasks += 1;
            if let Some(ref due) = task.due_date {
                if due < &today_ymd {
                    overdue_tasks += 1;
                }
            }
            if let Some(est) = task.estimated_duration {
                if est > 0 {
                    estimated_remaining_minutes += i64::from(est);
                }
            }
        }
    }

    let completion_percentage = if total_tasks > 0 {
        round_one_decimal((completed_tasks as f64 / total_tasks as f64) * 100.0)
    } else {
        0.0
    };

    ProjectAnalyticsItem {
        project_id: project.id.clone(),
        project_name: project.name.clone(),
        project_color: project.color.clone(),
        project_icon: project.icon.clone(),
        is_archived: project.is_archived,
        total_tasks,
        completed_tasks,
        remaining_tasks,
        overdue_tasks,
        completion_percentage,
        completed_last_30_days,
        estimated_remaining_minutes,
    }
}

fn load_visible_projects(
    conn: &Connection,
    include_archived: bool,
) -> Result<Vec<Project>, AnalyticsServiceError> {
    let mut projects = project_queries::select_projects(conn, false)?;
    if include_archived {
        let archived = project_queries::select_projects(conn, true)?;
        projects.extend(archived);
    }
    Ok(projects)
}

pub fn get_project_analytics(
    conn: &Connection,
    settings: &ProductivitySettings,
    include_archived_override: Option<bool>,
    today_override: Option<&str>,
) -> Result<Vec<ProjectAnalyticsItem>, AnalyticsServiceError> {
    let today = effective_local_today(&settings.daily_reset_time, today_override)?;
    let include_archived = include_archived_override.unwrap_or(settings.include_archived_projects);

    let mut effective_settings = settings.clone();
    effective_settings.include_archived_projects = include_archived;

    let projects = load_visible_projects(conn, include_archived)?;
    let tasks = load_analytics_tasks(conn, &effective_settings, None)?;

    let mut by_project: HashMap<String, Vec<&AnalyticsTaskRow>> = HashMap::new();
    for task in &tasks {
        if let Some(ref pid) = task.project_id {
            by_project.entry(pid.clone()).or_default().push(task);
        }
    }

    let mut items: Vec<ProjectAnalyticsItem> = projects
        .iter()
        .map(|proj| {
            let empty: Vec<&AnalyticsTaskRow> = Vec::new();
            let list = by_project.get(&proj.id).unwrap_or(&empty);
            build_project_item(proj, list, &effective_settings, today)
        })
        .collect();

    items.sort_by(|a, b| {
        b.remaining_tasks
            .cmp(&a.remaining_tasks)
            .then_with(|| b.total_tasks.cmp(&a.total_tasks))
            .then_with(|| a.project_name.to_lowercase().cmp(&b.project_name.to_lowercase()))
    });

    Ok(items)
}

pub fn get_project_comparison(
    conn: &Connection,
    settings: &ProductivitySettings,
    project_ids: Option<&[String]>,
    today_override: Option<&str>,
) -> Result<Vec<ProjectAnalyticsItem>, AnalyticsServiceError> {
    let all = get_project_analytics(conn, settings, Some(settings.include_archived_projects), today_override)?;
    match project_ids {
        Some(ids) if !ids.is_empty() => {
            let wanted: HashSet<&str> = ids.iter().map(String::as_str).collect();
            Ok(all
                .into_iter()
                .filter(|item| wanted.contains(item.project_id.as_str()))
                .collect())
        }
        _ => Ok(all),
    }
}

pub fn get_project_analytics_detail(
    conn: &Connection,
    settings: &ProductivitySettings,
    project_id: &str,
    query: &AnalyticsDateRangeQuery,
) -> Result<ProjectAnalyticsDetail, AnalyticsServiceError> {
    let project = project_queries::select_project_by_id(conn, project_id)?
        .ok_or_else(|| AnalyticsServiceError::NotFound("Project not found.".to_string()))?;
    if project.deleted_at.is_some() {
        return Err(AnalyticsServiceError::NotFound("Project not found.".to_string()));
    }

    let mut effective_settings = settings.clone();
    effective_settings.include_archived_projects = true;

    let today = effective_local_today(&effective_settings.daily_reset_time, query.today_date.as_deref())?;
    let today_ymd = today.format("%Y-%m-%d").to_string();
    let seven_days_ago = today - Duration::days(6);

    let tasks = load_analytics_tasks(conn, &effective_settings, Some(project_id))?;
    let refs: Vec<&AnalyticsTaskRow> = tasks.iter().collect();
    let summary = build_project_item(&project, &refs, &effective_settings, today);

    let (start, end, granularity) = resolve_range(query, &effective_settings, today)?;
    let (trends, _, _, _, _) =
        build_trend_points_from_tasks(&tasks, &effective_settings, start, end, &granularity, today);

    let priority_distribution =
        compute_priority_distribution_from_tasks(&tasks, &effective_settings, today).buckets;

    let mut sections: Vec<(Option<String>, String)> = Vec::new();
    {
        let mut stmt = conn.prepare(
            "SELECT id, name FROM sections WHERE project_id = ?1 ORDER BY position ASC",
        )?;
        let rows = stmt.query_map(params![project_id], |row| {
            Ok((Some(row.get::<_, String>(0)?), row.get::<_, String>(1)?))
        })?;
        for row in rows {
            sections.push(row?);
        }
    }
    sections.push((None, "No Section".to_string()));

    let mut section_breakdown = Vec::with_capacity(sections.len());
    for (sec_id, sec_name) in sections {
        let mut total = 0_i64;
        let mut comp = 0_i64;
        let mut rem = 0_i64;
        let mut overdue = 0_i64;

        for task in &tasks {
            if !task.is_countable(effective_settings.count_subtasks_in_goals) {
                continue;
            }
            if task.section_id != sec_id {
                continue;
            }
            total += 1;
            if task.is_completed() {
                comp += 1;
            } else if task.is_active() {
                rem += 1;
                if let Some(ref due) = task.due_date {
                    if due < &today_ymd {
                        overdue += 1;
                    }
                }
            }
        }

        if sec_id.is_none() && total == 0 {
            continue;
        }

        let pct = if total > 0 {
            round_one_decimal((comp as f64 / total as f64) * 100.0)
        } else {
            0.0
        };

        section_breakdown.push(SectionProgressMetric {
            section_id: sec_id,
            section_name: sec_name,
            total_tasks: total,
            completed_tasks: comp,
            remaining_tasks: rem,
            overdue_tasks: overdue,
            completion_percentage: pct,
        });
    }

    let upcoming_due_count = tasks
        .iter()
        .filter(|t| {
            t.is_countable(effective_settings.count_subtasks_in_goals)
                && t.is_active()
                && t.due_date.as_deref().map(|d| d >= today_ymd.as_str()).unwrap_or(false)
        })
        .count() as i64;

    let recent_completed_count_7d = tasks
        .iter()
        .filter(|t| {
            t.is_countable(effective_settings.count_subtasks_in_goals)
                && t.is_completed()
                && t.completed_local_date
                    .map(|d| d >= seven_days_ago && d <= today)
                    .unwrap_or(false)
        })
        .count() as i64;

    Ok(ProjectAnalyticsDetail {
        summary,
        trends,
        section_breakdown,
        priority_distribution,
        upcoming_due_count,
        recent_completed_count_7d,
    })
}

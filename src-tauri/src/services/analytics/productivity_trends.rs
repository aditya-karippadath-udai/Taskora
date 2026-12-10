use std::collections::HashMap;

use chrono::{Datelike, Duration, NaiveDate};
use rusqlite::Connection;

use crate::models::{
    AnalyticsDateRangeQuery, CompletionHeatmapResponse, CompletionTrendPoint,
    CompletionTrendsResponse, HeatmapDayCell, ProductivitySettings, TaskCreationCompletionStats,
};
use crate::services::analytics::completion_metrics::{
    effective_local_today, load_analytics_tasks, parse_ymd, round_one_decimal, start_of_week,
    AnalyticsServiceError, AnalyticsTaskRow,
};

pub fn resolve_range(
    query: &AnalyticsDateRangeQuery,
    settings: &ProductivitySettings,
    today: NaiveDate,
) -> Result<(NaiveDate, NaiveDate, String), AnalyticsServiceError> {
    let preset = query
        .preset
        .as_deref()
        .unwrap_or(settings.default_date_range.as_str())
        .to_string();

    if preset == "custom" || (query.start_date.is_some() && query.end_date.is_some()) {
        let start = match query.start_date.as_deref() {
            Some(s) => parse_ymd(s, "Start date")?,
            None => today - Duration::days(29),
        };
        let end = match query.end_date.as_deref() {
            Some(e) => parse_ymd(e, "End date")?,
            None => today,
        };
        if end < start {
            return Err(AnalyticsServiceError::Validation(
                "End date must be on or after start date.".to_string(),
            ));
        }
        let span = (end - start).num_days() + 1;
        let granularity = match query.granularity.as_deref() {
            Some("weekly") => "weekly".to_string(),
            Some("monthly") => "monthly".to_string(),
            Some("daily") => "daily".to_string(),
            _ if span > 180 => "monthly".to_string(),
            _ if span > 62 => "weekly".to_string(),
            _ => "daily".to_string(),
        };
        return Ok((start, end, granularity));
    }

    let (days_back, default_gran) = match preset.as_str() {
        "7d" => (6, "daily"),
        "30d" => (29, "daily"),
        "90d" => (89, "weekly"),
        "6m" => (182, "weekly"),
        "12m" => (364, "monthly"),
        _ => (29, "daily"),
    };

    let start = today - Duration::days(days_back);
    let granularity = match query.granularity.as_deref() {
        Some("daily") => "daily".to_string(),
        Some("weekly") => "weekly".to_string(),
        Some("monthly") => "monthly".to_string(),
        _ => default_gran.to_string(),
    };

    Ok((start, today, granularity))
}

pub fn build_trend_points_from_tasks(
    tasks: &[AnalyticsTaskRow],
    settings: &ProductivitySettings,
    start: NaiveDate,
    end: NaiveDate,
    granularity: &str,
    today: NaiveDate,
) -> (Vec<CompletionTrendPoint>, i64, i64, Option<i64>, bool) {
    let mut completed_by_day: HashMap<NaiveDate, i64> = HashMap::new();
    let mut created_by_day: HashMap<NaiveDate, i64> = HashMap::new();
    let mut earliest_activity: Option<NaiveDate> = None;

    for task in tasks {
        if !task.is_countable(settings.count_subtasks_in_goals) {
            continue;
        }
        if let Some(created) = task.created_local_date {
            *created_by_day.entry(created).or_insert(0) += 1;
            earliest_activity = Some(match earliest_activity {
                Some(prev) => prev.min(created),
                None => created,
            });
        }
        if task.is_completed() {
            if let Some(completed) = task.completed_local_date {
                *completed_by_day.entry(completed).or_insert(0) += 1;
                earliest_activity = Some(match earliest_activity {
                    Some(prev) => prev.min(completed),
                    None => completed,
                });
            }
        }
    }

    let span_days = (end - start).num_days() + 1;
    let prev_end = start - Duration::days(1);
    let prev_start = prev_end - Duration::days(span_days - 1);
    let has_sufficient_prior_data = earliest_activity
        .map(|earliest| earliest <= prev_end)
        .unwrap_or(false);

    let mut previous_period_completed: i64 = 0;
    if has_sufficient_prior_data {
        let mut cursor = prev_start;
        while cursor <= prev_end {
            previous_period_completed += completed_by_day.get(&cursor).copied().unwrap_or(0);
            cursor += Duration::days(1);
        }
    }

    let mut daily_points: Vec<CompletionTrendPoint> = Vec::with_capacity(span_days as usize);
    let mut cumulative: i64 = 0;
    let mut total_completed: i64 = 0;
    let mut total_created: i64 = 0;
    let mut rolling_window: Vec<i64> = Vec::with_capacity(span_days as usize);

    let mut day = start;
    while day <= end {
        let comp = completed_by_day.get(&day).copied().unwrap_or(0);
        let cre = created_by_day.get(&day).copied().unwrap_or(0);
        cumulative += comp;
        total_completed += comp;
        total_created += cre;
        rolling_window.push(comp);

        let idx = rolling_window.len();
        let win_start = idx.saturating_sub(7);
        let win_slice = &rolling_window[win_start..idx];
        let avg = win_slice.iter().sum::<i64>() as f64 / (win_slice.len().max(1) as f64);

        daily_points.push(CompletionTrendPoint {
            date: day.format("%Y-%m-%d").to_string(),
            label: day.format("%b %d").to_string(),
            completed_count: comp,
            created_count: cre,
            cumulative_completed: cumulative,
            net_backlog_change: cre - comp,
            moving_average_7d: round_one_decimal(avg),
            is_current_period: day == today,
        });
        day += Duration::days(1);
    }

    let points = match granularity {
        "weekly" => aggregate_weekly(&daily_points, settings.first_day_of_week, today),
        "monthly" => aggregate_monthly(&daily_points, today),
        _ => daily_points,
    };

    (
        points,
        total_completed,
        total_created,
        if has_sufficient_prior_data {
            Some(previous_period_completed)
        } else {
            None
        },
        has_sufficient_prior_data,
    )
}

fn aggregate_weekly(
    daily: &[CompletionTrendPoint],
    first_day_of_week: i32,
    today: NaiveDate,
) -> Vec<CompletionTrendPoint> {
    let mut buckets: Vec<(NaiveDate, Vec<&CompletionTrendPoint>)> = Vec::new();
    for pt in daily {
        let Ok(d) = NaiveDate::parse_from_str(&pt.date, "%Y-%m-%d") else {
            continue;
        };
        let week_start = start_of_week(d, first_day_of_week);
        if let Some((last_key, list)) = buckets.last_mut() {
            if *last_key == week_start {
                list.push(pt);
                continue;
            }
        }
        buckets.push((week_start, vec![pt]));
    }

    let today_week = start_of_week(today, first_day_of_week);
    let mut out = Vec::with_capacity(buckets.len());
    let mut cumulative: i64 = 0;
    for (week_start, items) in buckets {
        let completed_count: i64 = items.iter().map(|i| i.completed_count).sum();
        let created_count: i64 = items.iter().map(|i| i.created_count).sum();
        cumulative += completed_count;
        let avg = completed_count as f64 / (items.len().max(1) as f64);
        out.push(CompletionTrendPoint {
            date: week_start.format("%Y-%m-%d").to_string(),
            label: format!("Wk {}", week_start.format("%b %d")),
            completed_count,
            created_count,
            cumulative_completed: cumulative,
            net_backlog_change: created_count - completed_count,
            moving_average_7d: round_one_decimal(avg),
            is_current_period: week_start == today_week,
        });
    }
    out
}

fn aggregate_monthly(daily: &[CompletionTrendPoint], today: NaiveDate) -> Vec<CompletionTrendPoint> {
    let mut buckets: Vec<((i32, u32), Vec<&CompletionTrendPoint>)> = Vec::new();
    for pt in daily {
        let Ok(d) = NaiveDate::parse_from_str(&pt.date, "%Y-%m-%d") else {
            continue;
        };
        let key = (d.year(), d.month());
        if let Some((last_key, list)) = buckets.last_mut() {
            if *last_key == key {
                list.push(pt);
                continue;
            }
        }
        buckets.push((key, vec![pt]));
    }

    let today_key = (today.year(), today.month());
    let mut out = Vec::with_capacity(buckets.len());
    let mut cumulative: i64 = 0;
    for ((yr, mo), items) in buckets {
        let completed_count: i64 = items.iter().map(|i| i.completed_count).sum();
        let created_count: i64 = items.iter().map(|i| i.created_count).sum();
        cumulative += completed_count;
        let avg = completed_count as f64 / (items.len().max(1) as f64);
        let month_date = NaiveDate::from_ymd_opt(yr, mo, 1).unwrap_or(today);
        out.push(CompletionTrendPoint {
            date: month_date.format("%Y-%m-%d").to_string(),
            label: month_date.format("%b %Y").to_string(),
            completed_count,
            created_count,
            cumulative_completed: cumulative,
            net_backlog_change: created_count - completed_count,
            moving_average_7d: round_one_decimal(avg),
            is_current_period: (yr, mo) == today_key,
        });
    }
    out
}

pub fn get_completion_trends(
    conn: &Connection,
    settings: &ProductivitySettings,
    query: &AnalyticsDateRangeQuery,
) -> Result<CompletionTrendsResponse, AnalyticsServiceError> {
    let today = effective_local_today(&settings.daily_reset_time, query.today_date.as_deref())?;
    let (start, end, granularity) = resolve_range(query, settings, today)?;
    let tasks = load_analytics_tasks(conn, settings, query.project_id.as_deref())?;

    let (points, total_completed, total_created, previous_period_completed, has_sufficient_prior_data) =
        build_trend_points_from_tasks(&tasks, settings, start, end, &granularity, today);

    Ok(CompletionTrendsResponse {
        start_date: start.format("%Y-%m-%d").to_string(),
        end_date: end.format("%Y-%m-%d").to_string(),
        granularity,
        total_completed,
        total_created,
        previous_period_completed,
        has_sufficient_prior_data,
        points,
    })
}

pub fn get_completion_heatmap(
    conn: &Connection,
    settings: &ProductivitySettings,
    year: Option<i32>,
    months: Option<i32>,
    today_override: Option<&str>,
) -> Result<CompletionHeatmapResponse, AnalyticsServiceError> {
    let today = effective_local_today(&settings.daily_reset_time, today_override)?;
    let (start, end) = if let Some(yr) = year {
        let s = NaiveDate::from_ymd_opt(yr, 1, 1)
            .ok_or_else(|| AnalyticsServiceError::Validation("Invalid heatmap year.".to_string()))?;
        let e = NaiveDate::from_ymd_opt(yr, 12, 31)
            .ok_or_else(|| AnalyticsServiceError::Validation("Invalid heatmap year.".to_string()))?;
        (s, e)
    } else {
        let span = match months.unwrap_or(12) {
            3 => 89,
            6 => 182,
            _ => 364,
        };
        (today - Duration::days(span), today)
    };

    let tasks = load_analytics_tasks(conn, settings, None)?;
    let mut counts: HashMap<NaiveDate, i64> = HashMap::new();
    for task in &tasks {
        if !task.is_countable(settings.count_subtasks_in_goals) || !task.is_completed() {
            continue;
        }
        if let Some(d) = task.completed_local_date {
            if d >= start && d <= end {
                *counts.entry(d).or_insert(0) += 1;
            }
        }
    }

    let max_daily_count = counts.values().copied().max().unwrap_or(0);
    let mut total_completions: i64 = 0;
    let mut active_days_count: i64 = 0;
    let mut cells = Vec::new();

    let mut day = start;
    while day <= end {
        let is_future = day > today;
        let count = if is_future {
            0
        } else {
            counts.get(&day).copied().unwrap_or(0)
        };
        if count > 0 {
            total_completions += count;
            active_days_count += 1;
        }
        let level = if count == 0 || max_daily_count == 0 {
            0
        } else {
            let ratio = count as f64 / max_daily_count as f64;
            if ratio <= 0.25 {
                1
            } else if ratio <= 0.50 {
                2
            } else if ratio <= 0.75 {
                3
            } else {
                4
            }
        };
        cells.push(HeatmapDayCell {
            date: day.format("%Y-%m-%d").to_string(),
            count,
            level,
            is_future,
            weekday: day.weekday().number_from_monday() as i32,
        });
        day += Duration::days(1);
    }

    Ok(CompletionHeatmapResponse {
        start_date: start.format("%Y-%m-%d").to_string(),
        end_date: end.format("%Y-%m-%d").to_string(),
        year,
        total_completions,
        active_days_count,
        max_daily_count,
        cells,
    })
}

pub fn get_task_creation_completion_stats(
    conn: &Connection,
    settings: &ProductivitySettings,
    query: &AnalyticsDateRangeQuery,
) -> Result<TaskCreationCompletionStats, AnalyticsServiceError> {
    let today = effective_local_today(&settings.daily_reset_time, query.today_date.as_deref())?;
    let (start, end, granularity) = resolve_range(query, settings, today)?;
    let tasks = load_analytics_tasks(conn, settings, query.project_id.as_deref())?;

    let open_backlog_count = tasks
        .iter()
        .filter(|t| t.is_countable(settings.count_subtasks_in_goals) && t.is_active())
        .count() as i64;

    let (points, total_completed, total_created, _, _) =
        build_trend_points_from_tasks(&tasks, settings, start, end, &granularity, today);

    let completion_ratio = if total_created > 0 {
        round_one_decimal((total_completed as f64 / total_created as f64) * 100.0)
    } else if total_completed > 0 {
        100.0
    } else {
        0.0
    };

    Ok(TaskCreationCompletionStats {
        start_date: start.format("%Y-%m-%d").to_string(),
        end_date: end.format("%Y-%m-%d").to_string(),
        total_created,
        total_completed,
        net_backlog_change: total_created - total_completed,
        completion_ratio,
        open_backlog_count,
        points,
    })
}

use std::collections::HashMap;

use chrono::{Datelike, Duration, NaiveDate};
use rusqlite::Connection;

use crate::models::{
    EstimatedWorkloadBucket, EstimatedWorkloadResponse, PriorityBucketMetric,
    PriorityDistributionResponse, ProductivitySettings, SchedulingInsightsResponse,
    WeekdayCompletionMetric,
};
use crate::services::analytics::completion_metrics::{
    effective_local_today, load_analytics_tasks, round_one_decimal, AnalyticsServiceError,
    AnalyticsTaskRow,
};

fn priority_label(p: i32) -> (&'static str, &'static str) {
    match p {
        1 => ("P1 · Urgent", "#EF4444"),
        2 => ("P2 · High", "#F59E0B"),
        3 => ("P3 · Medium", "#3B82F6"),
        _ => ("P4 · Low", "#64748B"),
    }
}

pub fn compute_priority_distribution_from_tasks(
    tasks: &[AnalyticsTaskRow],
    settings: &ProductivitySettings,
    today: NaiveDate,
) -> PriorityDistributionResponse {
    let today_ymd = today.format("%Y-%m-%d").to_string();
    let mut active = [0_i64; 5];
    let mut completed = [0_i64; 5];
    let mut overdue = [0_i64; 5];

    for task in tasks {
        if !task.is_countable(settings.count_subtasks_in_goals) {
            continue;
        }
        let p = task.priority.clamp(1, 4) as usize;
        if task.is_completed() {
            completed[p] += 1;
        } else if task.is_active() {
            active[p] += 1;
            if let Some(ref due) = task.due_date {
                if due < &today_ymd {
                    overdue[p] += 1;
                }
            }
        }
    }

    let mut buckets = Vec::with_capacity(4);
    for p in 1..=4 {
        let (label, color) = priority_label(p as i32);
        let a = active[p];
        let c = completed[p];
        let total = a + c;
        let rate = if total > 0 {
            round_one_decimal((c as f64 / total as f64) * 100.0)
        } else {
            0.0
        };
        buckets.push(PriorityBucketMetric {
            priority: p as i32,
            label: label.to_string(),
            color: color.to_string(),
            active_count: a,
            completed_count: c,
            overdue_count: overdue[p],
            total_count: total,
            completion_rate: rate,
        });
    }

    let total_active = active[1..=4].iter().sum();
    let total_completed = completed[1..=4].iter().sum();
    let high_priority_active_count = active[1] + active[2];
    let high_priority_completed_count = completed[1] + completed[2];

    PriorityDistributionResponse {
        buckets,
        total_active,
        total_completed,
        high_priority_active_count,
        high_priority_completed_count,
    }
}

pub fn get_priority_distribution(
    conn: &Connection,
    settings: &ProductivitySettings,
    project_id: Option<&str>,
    today_override: Option<&str>,
) -> Result<PriorityDistributionResponse, AnalyticsServiceError> {
    let today = effective_local_today(&settings.daily_reset_time, today_override)?;
    let tasks = load_analytics_tasks(conn, settings, project_id)?;
    Ok(compute_priority_distribution_from_tasks(&tasks, settings, today))
}

pub fn get_scheduling_insights(
    conn: &Connection,
    settings: &ProductivitySettings,
    today_override: Option<&str>,
) -> Result<SchedulingInsightsResponse, AnalyticsServiceError> {
    let today = effective_local_today(&settings.daily_reset_time, today_override)?;
    let today_ymd = today.format("%Y-%m-%d").to_string();
    let tasks = load_analytics_tasks(conn, settings, None)?;

    let mut total_active_tasks: i64 = 0;
    let mut tasks_with_due_date: i64 = 0;
    let mut tasks_without_due_date: i64 = 0;
    let mut overdue_tasks_count: i64 = 0;
    let mut completed_on_time_count: i64 = 0;
    let mut completed_late_count: i64 = 0;
    let mut completed_without_due_date_count: i64 = 0;

    let mut weekday_counts = [0_i64; 8];
    let mut earliest_completion: Option<NaiveDate> = None;

    for task in &tasks {
        if !task.is_countable(settings.count_subtasks_in_goals) {
            continue;
        }
        if task.is_active() {
            total_active_tasks += 1;
            if let Some(ref due) = task.due_date {
                tasks_with_due_date += 1;
                if due < &today_ymd {
                    overdue_tasks_count += 1;
                }
            } else {
                tasks_without_due_date += 1;
            }
        } else if task.is_completed() {
            if let Some(comp_date) = task.completed_local_date {
                let wd = comp_date.weekday().number_from_monday() as usize; // 1..=7
                weekday_counts[wd] += 1;
                earliest_completion = Some(match earliest_completion {
                    Some(prev) => prev.min(comp_date),
                    None => comp_date,
                });

                if let Some(ref due_str) = task.due_date {
                    let comp_ymd = comp_date.format("%Y-%m-%d").to_string();
                    if &comp_ymd <= due_str {
                        completed_on_time_count += 1;
                    } else {
                        completed_late_count += 1;
                    }
                } else {
                    completed_without_due_date_count += 1;
                }
            }
        }
    }

    let scheduled_completed = completed_on_time_count + completed_late_count;
    let on_time_completion_rate = if scheduled_completed > 0 {
        Some(round_one_decimal(
            (completed_on_time_count as f64 / scheduled_completed as f64) * 100.0,
        ))
    } else {
        None
    };

    let weeks_observed = earliest_completion
        .map(|earliest| (((today - earliest).num_days() + 1).max(7) as f64) / 7.0)
        .unwrap_or(1.0);

    const WEEKDAY_NAMES: [&str; 7] = [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
    ];

    let mut weekday_breakdown = Vec::with_capacity(7);
    let mut best_day: Option<String> = None;
    let mut best_count: i64 = 0;

    for (idx, name) in WEEKDAY_NAMES.iter().enumerate() {
        let wd = (idx + 1) as i32;
        let count = weekday_counts[idx + 1];
        if count > best_count {
            best_count = count;
            best_day = Some((*name).to_string());
        }
        weekday_breakdown.push(WeekdayCompletionMetric {
            weekday: wd,
            label: (*name)[..3].to_string(),
            completed_count: count,
            average_per_week: round_one_decimal(count as f64 / weeks_observed),
        });
    }

    Ok(SchedulingInsightsResponse {
        total_active_tasks,
        tasks_with_due_date,
        tasks_without_due_date,
        overdue_tasks_count,
        completed_on_time_count,
        completed_late_count,
        completed_without_due_date_count,
        on_time_completion_rate,
        most_productive_weekday: best_day,
        most_productive_weekday_count: best_count,
        weekday_breakdown,
    })
}

pub fn get_estimated_workload(
    conn: &Connection,
    settings: &ProductivitySettings,
    today_override: Option<&str>,
) -> Result<EstimatedWorkloadResponse, AnalyticsServiceError> {
    let today = effective_local_today(&settings.daily_reset_time, today_override)?;
    let today_ymd = today.format("%Y-%m-%d").to_string();
    let end_7d_ymd = (today + Duration::days(6)).format("%Y-%m-%d").to_string();
    let tasks = load_analytics_tasks(conn, settings, None)?;

    let mut total_active_estimated_minutes: i64 = 0;
    let mut tasks_with_estimate_count: i64 = 0;
    let mut tasks_without_estimate_count: i64 = 0;
    let mut due_today_estimated_minutes: i64 = 0;
    let mut overdue_estimated_minutes: i64 = 0;
    let mut next_7_days_estimated_minutes: i64 = 0;
    let mut daily_map: HashMap<String, (i64, i64)> = HashMap::new();

    for task in &tasks {
        if !task.is_countable(settings.count_subtasks_in_goals) || !task.is_active() {
            continue;
        }
        match task.estimated_duration {
            Some(mins) if mins > 0 => {
                let m = i64::from(mins);
                tasks_with_estimate_count += 1;
                total_active_estimated_minutes += m;
                if let Some(ref due) = task.due_date {
                    if due == &today_ymd {
                        due_today_estimated_minutes += m;
                    } else if due < &today_ymd {
                        overdue_estimated_minutes += m;
                    }
                    if due >= &today_ymd && due <= &end_7d_ymd {
                        next_7_days_estimated_minutes += m;
                        let entry = daily_map.entry(due.clone()).or_insert((0, 0));
                        entry.0 += 1;
                        entry.1 += m;
                    }
                }
            }
            _ => {
                tasks_without_estimate_count += 1;
            }
        }
    }

    let mut upcoming_daily_workload = Vec::with_capacity(7);
    for offset in 0..7 {
        let day = today + Duration::days(offset);
        let ymd = day.format("%Y-%m-%d").to_string();
        let (task_count, estimated_minutes) = daily_map.get(&ymd).copied().unwrap_or((0, 0));
        upcoming_daily_workload.push(EstimatedWorkloadBucket {
            date: ymd,
            label: if offset == 0 {
                "Today".to_string()
            } else {
                day.format("%a %d").to_string()
            },
            task_count,
            estimated_minutes,
        });
    }

    Ok(EstimatedWorkloadResponse {
        total_active_estimated_minutes,
        tasks_with_estimate_count,
        tasks_without_estimate_count,
        due_today_estimated_minutes,
        overdue_estimated_minutes,
        next_7_days_estimated_minutes,
        upcoming_daily_workload,
        disclaimer: "Calculated strictly from estimated duration fields on open tasks. Taskora does not track actual time spent.".to_string(),
    })
}

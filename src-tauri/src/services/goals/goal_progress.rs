use chrono::{Duration, NaiveDate};
use rusqlite::Connection;

use crate::models::{
    GoalMetricType, GoalStatus, GoalType, GoalWithProgress, ProductivityGoal, ProductivitySettings,
};
use crate::services::analytics::completion_metrics::{
    end_of_month, parse_ymd, round_one_decimal, start_of_month, start_of_week, utc_now_iso,
    AnalyticsServiceError, AnalyticsTaskRow,
};
use crate::services::goals::goal_history;

pub struct ComputedPeriodWindow {
    pub start: NaiveDate,
    pub end: NaiveDate,
    pub label: String,
}

pub fn compute_goal_period(
    goal: &ProductivityGoal,
    settings: &ProductivitySettings,
    today: NaiveDate,
) -> Result<ComputedPeriodWindow, AnalyticsServiceError> {
    let start_bound = parse_ymd(&goal.start_date, "Goal start date")?;
    let end_bound = match goal.end_date.as_deref() {
        Some(raw) if !raw.trim().is_empty() => Some(parse_ymd(raw, "Goal end date")?),
        _ => None,
    };

    let anchor = match end_bound {
        Some(eb) if eb < today => eb,
        _ => today,
    };

    match goal.goal_type {
        GoalType::Daily => {
            let day = anchor.max(start_bound);
            Ok(ComputedPeriodWindow {
                start: day,
                end: day,
                label: if day == today {
                    "Today".to_string()
                } else {
                    day.format("%b %d, %Y").to_string()
                },
            })
        }
        GoalType::Weekly => {
            let mut ws = start_of_week(anchor, settings.first_day_of_week);
            let we = ws + Duration::days(6);
            if ws < start_bound && we >= start_bound {
                ws = start_bound;
            }
            Ok(ComputedPeriodWindow {
                start: ws,
                end: we,
                label: format!("{} – {}", ws.format("%b %d"), we.format("%b %d")),
            })
        }
        GoalType::Monthly => {
            let mut ms = start_of_month(anchor);
            let me = end_of_month(anchor);
            if ms < start_bound && me >= start_bound {
                ms = start_bound;
            }
            Ok(ComputedPeriodWindow {
                start: ms,
                end: me,
                label: ms.format("%B %Y").to_string(),
            })
        }
        GoalType::Project => {
            let pe = end_bound.unwrap_or(today).max(start_bound);
            Ok(ComputedPeriodWindow {
                start: start_bound,
                end: pe,
                label: match end_bound {
                    Some(eb) => format!("{} – {}", start_bound.format("%b %d"), eb.format("%b %d, %Y")),
                    None => format!("Since {}", start_bound.format("%b %d, %Y")),
                },
            })
        }
        GoalType::CompletionRate => {
            let pe = end_bound.unwrap_or(today).max(start_bound);
            Ok(ComputedPeriodWindow {
                start: start_bound,
                end: pe,
                label: match end_bound {
                    Some(eb) => format!("{} – {}", start_bound.format("%b %d"), eb.format("%b %d, %Y")),
                    None => format!("Since {}", start_bound.format("%b %d, %Y")),
                },
            })
        }
    }
}

pub fn evaluate_goal_actual(
    goal: &ProductivityGoal,
    tasks: &[AnalyticsTaskRow],
    settings: &ProductivitySettings,
    period_start: NaiveDate,
    period_end: NaiveDate,
) -> (f64, String) {
    let project_filter = goal.project_id.as_deref();
    let count_subtasks = settings.count_subtasks_in_goals;

    match goal.metric_type {
        GoalMetricType::TasksCompleted => {
            let count = tasks
                .iter()
                .filter(|t| {
                    t.is_countable(count_subtasks)
                        && project_filter.map(|p| t.project_id.as_deref() == Some(p)).unwrap_or(true)
                        && t.is_completed()
                        && t.completed_local_date
                            .map(|d| d >= period_start && d <= period_end)
                            .unwrap_or(false)
                })
                .count() as f64;
            (
                count,
                format!(
                    "{:.0} tasks completed between {} and {}",
                    count,
                    period_start.format("%Y-%m-%d"),
                    period_end.format("%Y-%m-%d")
                ),
            )
        }
        GoalMetricType::TasksCreated => {
            let count = tasks
                .iter()
                .filter(|t| {
                    t.is_countable(count_subtasks)
                        && project_filter.map(|p| t.project_id.as_deref() == Some(p)).unwrap_or(true)
                        && t.created_local_date
                            .map(|d| d >= period_start && d <= period_end)
                            .unwrap_or(false)
                })
                .count() as f64;
            (
                count,
                format!(
                    "{:.0} tasks created between {} and {}",
                    count,
                    period_start.format("%Y-%m-%d"),
                    period_end.format("%Y-%m-%d")
                ),
            )
        }
        GoalMetricType::ProjectCompletion => {
            let mut total = 0_i64;
            let mut completed = 0_i64;
            for t in tasks {
                if !t.is_countable(count_subtasks) {
                    continue;
                }
                if project_filter.map(|p| t.project_id.as_deref() == Some(p)).unwrap_or(false) {
                    total += 1;
                    if t.is_completed() {
                        completed += 1;
                    }
                }
            }
            let pct = if total > 0 {
                round_one_decimal((completed as f64 / total as f64) * 100.0)
            } else {
                0.0
            };
            (
                pct,
                format!("{completed} of {total} project tasks completed ({pct:.1}%)"),
            )
        }
        GoalMetricType::CompletionRate => {
            let start_ymd = period_start.format("%Y-%m-%d").to_string();
            let end_ymd = period_end.format("%Y-%m-%d").to_string();
            let mut completed_in_period = 0_i64;
            let mut open_due_in_period = 0_i64;
            let mut open_created_in_period = 0_i64;

            for t in tasks {
                if !t.is_countable(count_subtasks) {
                    continue;
                }
                if let Some(pf) = project_filter {
                    if t.project_id.as_deref() != Some(pf) {
                        continue;
                    }
                }
                if t.is_completed() {
                    if let Some(d) = t.completed_local_date {
                        if d >= period_start && d <= period_end {
                            completed_in_period += 1;
                        }
                    }
                } else if t.is_active() {
                    if let Some(ref due) = t.due_date {
                        if due >= &start_ymd && due <= &end_ymd {
                            open_due_in_period += 1;
                        }
                    } else if let Some(cd) = t.created_local_date {
                        if cd >= period_start && cd <= period_end {
                            open_created_in_period += 1;
                        }
                    }
                }
            }

            let open_denominator = if open_due_in_period > 0 {
                open_due_in_period
            } else {
                open_created_in_period
            };
            let total = completed_in_period + open_denominator;
            let rate = if total > 0 {
                round_one_decimal(((completed_in_period as f64 / total as f64) * 100.0).min(100.0))
            } else {
                0.0
            };
            (
                rate,
                format!(
                    "{completed_in_period} completed vs {open_denominator} remaining in period ({rate:.1}%)"
                ),
            )
        }
    }
}

pub fn evaluate_goal_with_progress(
    conn: &Connection,
    goal: &ProductivityGoal,
    tasks: &[AnalyticsTaskRow],
    settings: &ProductivitySettings,
    today: NaiveDate,
    persist_snapshot: bool,
) -> Result<GoalWithProgress, AnalyticsServiceError> {
    let window = compute_goal_period(goal, settings, today)?;
    let period_start_ymd = window.start.format("%Y-%m-%d").to_string();
    let period_end_ymd = window.end.format("%Y-%m-%d").to_string();
    let is_closed_period = window.end < today;

    // Historical closed period snapshots remain intact even if the goal target or tasks are edited later.
    if is_closed_period {
        if let Some(snapshot) = goal_history::select_goal_history_for_period(
            conn,
            &goal.id,
            &period_start_ymd,
            &period_end_ymd,
        )? {
            let status = if goal.is_paused {
                GoalStatus::Paused
            } else if snapshot.is_completed {
                GoalStatus::Completed
            } else {
                GoalStatus::Missed
            };
            let remaining_value = (snapshot.target_value - snapshot.actual_value).max(0.0);
            let explanation = format!(
                "Historical snapshot preserved for {} ({:.1} / {:.1})",
                window.label, snapshot.actual_value, snapshot.target_value
            );
            return Ok(GoalWithProgress {
                goal: goal.clone(),
                period_start: snapshot.period_start,
                period_end: snapshot.period_end,
                actual_value: snapshot.actual_value,
                target_value: snapshot.target_value,
                completion_percentage: snapshot.completion_percentage,
                remaining_value: round_one_decimal(remaining_value),
                status,
                is_completed: snapshot.is_completed,
                period_label: window.label,
                explanation,
                calculated_at: snapshot.calculated_at,
            });
        }
    }

    let (actual_value, explanation) =
        evaluate_goal_actual(goal, tasks, settings, window.start, window.end);
    let target_value = goal.target_value.max(1.0);
    let raw_pct = (actual_value / target_value) * 100.0;
    let completion_percentage = round_one_decimal(raw_pct.clamp(0.0, 100.0));
    let is_completed = actual_value >= target_value;
    let remaining_value = round_one_decimal((target_value - actual_value).max(0.0));

    let status = if goal.is_paused {
        GoalStatus::Paused
    } else if is_completed {
        GoalStatus::Completed
    } else if is_closed_period {
        GoalStatus::Missed
    } else {
        // Active period has NOT ended: never mark missed early.
        let total_days = ((window.end - window.start).num_days() + 1).max(1) as f64;
        let elapsed_days = ((today - window.start).num_days() + 1).max(1) as f64;
        let elapsed_ratio = (elapsed_days / total_days).clamp(0.0, 1.0);
        if total_days >= 3.0 && elapsed_ratio >= 0.5 && completion_percentage < (elapsed_ratio * 50.0) {
            GoalStatus::AtRisk
        } else {
            GoalStatus::InProgress
        }
    };

    let calculated_at = if persist_snapshot {
        let saved = goal_history::upsert_goal_history_entry(
            conn,
            &goal.id,
            &period_start_ymd,
            &period_end_ymd,
            actual_value,
            target_value,
            completion_percentage,
            is_completed,
        )?;
        saved.calculated_at
    } else {
        utc_now_iso()
    };

    Ok(GoalWithProgress {
        goal: goal.clone(),
        period_start: period_start_ymd,
        period_end: period_end_ymd,
        actual_value,
        target_value,
        completion_percentage,
        remaining_value,
        status,
        is_completed,
        period_label: window.label,
        explanation,
        calculated_at,
    })
}

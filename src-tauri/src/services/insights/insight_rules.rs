use chrono::Duration;
use rusqlite::Connection;

use crate::models::{
    AnalyticsDateRangeQuery, InsightSeverity, ProductivityInsight, ProductivitySettings,
};
use crate::services::analytics::completion_metrics::{effective_local_today, utc_now_iso, AnalyticsServiceError};
use crate::services::analytics::{productivity_trends, scheduling_metrics};
use crate::services::streaks::streak_service;

pub fn generate_candidate_insights(
    conn: &Connection,
    settings: &ProductivitySettings,
    today_override: Option<&str>,
) -> Result<Vec<ProductivityInsight>, AnalyticsServiceError> {
    let today = effective_local_today(&settings.daily_reset_time, today_override)?;
    let today_ymd = today.format("%Y-%m-%d").to_string();
    let now = utc_now_iso();

    let scheduling = scheduling_metrics::get_scheduling_insights(conn, settings, Some(&today_ymd))?;
    let priorities =
        scheduling_metrics::get_priority_distribution(conn, settings, None, Some(&today_ymd))?;
    let streak = streak_service::compute_streak_summary_on_conn(conn, settings, Some(&today_ymd))?;

    let start_14d = (today - Duration::days(13)).format("%Y-%m-%d").to_string();
    let balance_14d = productivity_trends::get_task_creation_completion_stats(
        conn,
        settings,
        &AnalyticsDateRangeQuery {
            preset: Some("custom".to_string()),
            start_date: Some(start_14d),
            end_date: Some(today_ymd.clone()),
            project_id: None,
            granularity: Some("daily".to_string()),
            today_date: Some(today_ymd.clone()),
        },
    )?;

    let trends_7d = productivity_trends::get_completion_trends(
        conn,
        settings,
        &AnalyticsDateRangeQuery {
            preset: Some("7d".to_string()),
            start_date: None,
            end_date: None,
            project_id: None,
            granularity: Some("daily".to_string()),
            today_date: Some(today_ymd.clone()),
        },
    )?;

    let mut insights: Vec<ProductivityInsight> = Vec::new();
    let total_completed: i64 = scheduling
        .weekday_breakdown
        .iter()
        .map(|w| w.completed_count)
        .sum();
    let active_weekdays = scheduling
        .weekday_breakdown
        .iter()
        .filter(|w| w.completed_count > 0)
        .count();

    // 1. Most productive weekday
    if total_completed >= 5 && active_weekdays >= 2 {
        if let Some(ref day_name) = scheduling.most_productive_weekday {
            let pct = ((scheduling.most_productive_weekday_count as f64 / total_completed as f64)
                * 100.0)
                .round() as i64;
            insights.push(ProductivityInsight {
                key: "most_productive_weekday".to_string(),
                category: "Cadence".to_string(),
                title: format!("{day_name} is your peak completion day"),
                summary: format!(
                    "You completed {cnt} tasks on {day_name}s, accounting for {pct}% of all recorded completions.",
                    cnt = scheduling.most_productive_weekday_count
                ),
                supporting_metric: format!(
                    "{} of {} completions ({}%)",
                    scheduling.most_productive_weekday_count, total_completed, pct
                ),
                severity: InsightSeverity::Positive,
                metric_fingerprint: format!(
                    "{day_name}:{}",
                    scheduling.most_productive_weekday_count
                ),
                generated_at: now.clone(),
            });
        }
    }

    // 2. Overdue backlog alert
    if scheduling.overdue_tasks_count >= 3 {
        let share = if scheduling.total_active_tasks > 0 {
            ((scheduling.overdue_tasks_count as f64 / scheduling.total_active_tasks as f64) * 100.0)
                .round() as i64
        } else {
            100
        };
        insights.push(ProductivityInsight {
            key: "overdue_backlog_alert".to_string(),
            category: "Scheduling".to_string(),
            title: format!("{} overdue tasks need triage", scheduling.overdue_tasks_count),
            summary: format!(
                "{}% of your open tasks have due dates before today. Rescheduling or completing top priorities will clear backlog pressure.",
                share
            ),
            supporting_metric: format!(
                "{} overdue of {} open tasks",
                scheduling.overdue_tasks_count, scheduling.total_active_tasks
            ),
            severity: InsightSeverity::Warning,
            metric_fingerprint: format!("overdue:{}", scheduling.overdue_tasks_count),
            generated_at: now.clone(),
        });
    }

    // 3. Weekly pace comparison (only when prior 7d data exists)
    if trends_7d.has_sufficient_prior_data {
        if let Some(prev) = trends_7d.previous_period_completed {
            let curr = trends_7d.total_completed;
            if curr + prev >= 4 && curr != prev {
                let diff = curr - prev;
                let (title, summary, severity) = if diff > 0 {
                    (
                        format!("Completion pace rose by {diff} tasks this week"),
                        format!(
                            "You completed {curr} tasks over the last 7 days compared to {prev} in the preceding 7-day window."
                        ),
                        InsightSeverity::Positive,
                    )
                } else {
                    (
                        format!("Completion pace dipped by {} tasks this week", diff.abs()),
                        format!(
                            "You completed {curr} tasks over the last 7 days compared to {prev} in the preceding 7-day window."
                        ),
                        InsightSeverity::Info,
                    )
                };
                insights.push(ProductivityInsight {
                    key: "weekly_pace_comparison".to_string(),
                    category: "Momentum".to_string(),
                    title,
                    summary,
                    supporting_metric: format!("{curr} vs {prev} tasks (7d)"),
                    severity,
                    metric_fingerprint: format!("7d:{curr}:{prev}"),
                    generated_at: now.clone(),
                });
            }
        }
    }

    // 4. Backlog creation vs completion balance
    if balance_14d.total_created >= 5 {
        if balance_14d.net_backlog_change >= 5 {
            insights.push(ProductivityInsight {
                key: "backlog_growth_warning".to_string(),
                category: "Workload".to_string(),
                title: format!("Open backlog grew by {} tasks in 14 days", balance_14d.net_backlog_change),
                summary: format!(
                    "You created {} tasks while completing {} over the past two weeks.",
                    balance_14d.total_created, balance_14d.total_completed
                ),
                supporting_metric: format!(
                    "{} created vs {} completed",
                    balance_14d.total_created, balance_14d.total_completed
                ),
                severity: InsightSeverity::Warning,
                metric_fingerprint: format!(
                    "net:{}:{}",
                    balance_14d.total_created, balance_14d.total_completed
                ),
                generated_at: now.clone(),
            });
        } else if balance_14d.net_backlog_change <= -3 {
            insights.push(ProductivityInsight {
                key: "backlog_shrink_positive".to_string(),
                category: "Workload".to_string(),
                title: format!(
                    "Backlog reduced by {} tasks over 14 days",
                    balance_14d.net_backlog_change.abs()
                ),
                summary: format!(
                    "Completions ({}) outpaced newly added tasks ({}) across the last 14 days.",
                    balance_14d.total_completed, balance_14d.total_created
                ),
                supporting_metric: format!(
                    "{} completed vs {} created",
                    balance_14d.total_completed, balance_14d.total_created
                ),
                severity: InsightSeverity::Positive,
                metric_fingerprint: format!(
                    "shrink:{}:{}",
                    balance_14d.total_completed, balance_14d.total_created
                ),
                generated_at: now.clone(),
            });
        }
    }

    // 5. High-priority (P1/P2) focus
    let high_total = priorities.high_priority_active_count + priorities.high_priority_completed_count;
    if high_total >= 4 {
        let high_rate = ((priorities.high_priority_completed_count as f64 / high_total as f64) * 100.0)
            .round() as i64;
        insights.push(ProductivityInsight {
            key: "high_priority_focus".to_string(),
            category: "Priorities".to_string(),
            title: format!("{high_rate}% of P1/P2 tasks completed"),
            summary: format!(
                "{} urgent and high-priority tasks are completed with {} still open.",
                priorities.high_priority_completed_count, priorities.high_priority_active_count
            ),
            supporting_metric: format!(
                "{} / {} P1+P2 completed",
                priorities.high_priority_completed_count, high_total
            ),
            severity: if high_rate >= 60 {
                InsightSeverity::Positive
            } else {
                InsightSeverity::Info
            },
            metric_fingerprint: format!(
                "p12:{}:{}",
                priorities.high_priority_completed_count, priorities.high_priority_active_count
            ),
            generated_at: now.clone(),
        });
    }

    // 6. Streak momentum
    if streak.current_streak >= 3 {
        insights.push(ProductivityInsight {
            key: "streak_momentum".to_string(),
            category: "Consistency".to_string(),
            title: format!("{}-day completion streak active", streak.current_streak),
            summary: if streak.today_met {
                format!(
                    "Today's target of {} task(s) is met, keeping your {}-day streak intact.",
                    streak.today_target, streak.current_streak
                )
            } else {
                format!(
                    "Complete {} task(s) today to extend your active {}-day streak.",
                    (i64::from(streak.today_target) - streak.today_completed).max(1),
                    streak.current_streak
                )
            },
            supporting_metric: format!(
                "Current {}d · Best {}d",
                streak.current_streak, streak.longest_streak
            ),
            severity: InsightSeverity::Positive,
            metric_fingerprint: format!("streak:{}:{}", streak.current_streak, streak.today_met),
            generated_at: now.clone(),
        });
    }

    // 7. Unscheduled active backlog
    if scheduling.total_active_tasks >= 6 {
        let unscheduled_pct = ((scheduling.tasks_without_due_date as f64
            / scheduling.total_active_tasks as f64)
            * 100.0)
            .round() as i64;
        if unscheduled_pct >= 65 {
            insights.push(ProductivityInsight {
                key: "unscheduled_backlog_ratio".to_string(),
                category: "Planning".to_string(),
                title: format!("{unscheduled_pct}% of open tasks have no due date"),
                summary: format!(
                    "{} out of {} open tasks are unscheduled. Assigning target dates improves weekly workload visibility.",
                    scheduling.tasks_without_due_date, scheduling.total_active_tasks
                ),
                supporting_metric: format!(
                    "{} unscheduled of {} open",
                    scheduling.tasks_without_due_date, scheduling.total_active_tasks
                ),
                severity: InsightSeverity::Info,
                metric_fingerprint: format!("unsched:{}", scheduling.tasks_without_due_date),
                generated_at: now,
            });
        }
    }

    Ok(insights)
}

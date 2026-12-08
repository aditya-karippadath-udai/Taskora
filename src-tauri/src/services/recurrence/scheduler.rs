use chrono::{Duration, NaiveDate};

use crate::database::queries::{recurrence_queries, task_queries};
use crate::database::DatabaseState;
use crate::models::{
    RecurrencePreviewRequest, RecurrencePreviewResponse, SeriesOccurrenceItem,
    SeriesOccurrencesResponse, TaskStatus,
};
use crate::services::recurrence::date_calculator::{
    build_policy_note, format_rule_summary, generate_occurrence_dates,
};
use crate::services::recurrence::rule_validator::validate_and_normalize_spec;
use crate::services::task_service::{self, TaskServiceError};

pub fn preview_recurrence(req: RecurrencePreviewRequest) -> RecurrencePreviewResponse {
    match validate_and_normalize_spec(
        req.frequency,
        req.interval,
        &req.start_date,
        req.end_date.as_deref(),
        req.max_occurrences,
        req.days_of_week,
        req.day_of_month,
        req.month_of_year,
        req.week_of_month,
        req.weekday_of_month,
        req.monthly_policy,
        req.end_condition,
    ) {
        Ok(spec) => {
            let count = req.count.unwrap_or(8).clamp(1, 50);
            let horizon = spec.start_date + Duration::days(365 * 10);
            let dates = generate_occurrence_dates(&spec, horizon, count)
                .into_iter()
                .map(|(_, d)| d.format("%Y-%m-%d").to_string())
                .collect();

            RecurrencePreviewResponse {
                valid: true,
                summary: format_rule_summary(&spec),
                policy_note: build_policy_note(&spec),
                dates,
                validation_error: None,
            }
        }
        Err(err) => RecurrencePreviewResponse {
            valid: false,
            summary: String::new(),
            policy_note: None,
            dates: Vec::new(),
            validation_error: Some(err),
        },
    }
}

pub fn get_series_occurrences(
    db: &DatabaseState,
    rule_id: &str,
    today_override: Option<&str>,
    limit: Option<usize>,
    offset: Option<usize>,
) -> Result<SeriesOccurrencesResponse, TaskServiceError> {
    let today_str = match today_override {
        Some(raw) => task_service::validate_date_opt(Some(raw.to_string()), "Date")?
            .unwrap_or_else(task_service::local_today_ymd),
        None => task_service::local_today_ymd(),
    };

    db.with_connection(|conn| {
        let rule = recurrence_queries::select_recurrence_rule_by_id(conn, rule_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Recurrence series not found.".to_string()))?;

        let links = recurrence_queries::select_links_for_rule(conn, rule_id)?;

        let mut all_items = Vec::with_capacity(links.len());
        let mut completed_count: i64 = 0;
        let mut overdue_count: i64 = 0;
        let mut future_count: i64 = 0;
        let mut previous_occurrence_date: Option<String> = None;
        let mut next_occurrence_date: Option<String> = None;

        for link in links {
            let Some(task) = task_queries::select_task_by_id(conn, &link.task_id)? else {
                continue;
            };

            let is_completed = task.status == TaskStatus::Completed && task.deleted_at.is_none();
            let is_active_todo =
                task.status == TaskStatus::Todo && task.deleted_at.is_none() && !link.is_skipped;
            let effective_due = task
                .due_date
                .clone()
                .unwrap_or_else(|| link.occurrence_date.clone());

            let is_overdue = is_active_todo && effective_due < today_str;

            if is_completed {
                completed_count += 1;
                if previous_occurrence_date
                    .as_deref()
                    .map(|p| link.occurrence_date.as_str() > p)
                    .unwrap_or(true)
                {
                    previous_occurrence_date = Some(link.occurrence_date.clone());
                }
            } else if is_active_todo {
                if is_overdue {
                    overdue_count += 1;
                } else {
                    future_count += 1;
                    if next_occurrence_date
                        .as_deref()
                        .map(|n| effective_due.as_str() < n)
                        .unwrap_or(true)
                    {
                        next_occurrence_date = Some(effective_due.clone());
                    }
                }
            }

            all_items.push(SeriesOccurrenceItem {
                task_id: task.id,
                title: task.title,
                status: if link.is_skipped {
                    "skipped".to_string()
                } else {
                    task.status.as_str().to_string()
                },
                scheduled_occurrence_date: link.occurrence_date,
                due_date: task.due_date,
                due_time: task.due_time,
                occurrence_index: link.occurrence_index,
                is_skipped: link.is_skipped,
                is_individually_modified: link.is_individually_modified,
                is_overdue,
                completed_at: task.completed_at,
                deleted_at: task.deleted_at,
            });
        }

        if next_occurrence_date.is_none() {
            next_occurrence_date = rule.next_occurrence_date.clone();
        }

        let remaining_count = rule
            .max_occurrences
            .map(|max| i64::from(max).saturating_sub(completed_count));

        let total_count = all_items.len() as i64;
        let off = offset.unwrap_or(0).min(all_items.len());
        let lim = limit.unwrap_or(50).clamp(1, 200);
        let end = (off + lim).min(all_items.len());
        let has_more = end < all_items.len();
        let page_items = all_items[off..end].to_vec();

        Ok(SeriesOccurrencesResponse {
            rule,
            occurrences: page_items,
            total_count,
            completed_count,
            overdue_count,
            future_count,
            remaining_count,
            previous_occurrence_date,
            next_occurrence_date,
            has_more,
        })
    })
}

pub fn refresh_rule_next_occurrence_on_conn(
    conn: &rusqlite::Connection,
    rule: &mut crate::models::RecurrenceRule,
    today: NaiveDate,
) -> Result<(), TaskServiceError> {
    let today_str = today.format("%Y-%m-%d").to_string();
    let links = recurrence_queries::select_links_for_rule(conn, &rule.id)?;
    let mut best: Option<String> = None;

    for link in links {
        if link.is_skipped {
            continue;
        }
        if let Some(task) = task_queries::select_task_by_id(conn, &link.task_id)? {
            if task.deleted_at.is_none() && task.status == TaskStatus::Todo {
                let d = task.due_date.unwrap_or(link.occurrence_date);
                if d >= today_str && best.as_deref().map(|b| d.as_str() < b).unwrap_or(true) {
                    best = Some(d);
                }
            }
        }
    }

    rule.next_occurrence_date = best;
    Ok(())
}

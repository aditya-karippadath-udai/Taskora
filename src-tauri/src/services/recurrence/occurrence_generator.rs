use chrono::{Duration, NaiveDate};
use rusqlite::Connection;

use crate::database::queries::recurrence_queries;
use crate::database::DatabaseState;
use crate::models::{
    CreateTaskInput, EndCondition, GenerationResult, RecurrenceRule, RecurrenceStatus,
    TaskRecurrenceLink,
};
use crate::services::recurrence::date_calculator::generate_occurrence_dates;
use crate::services::recurrence::rule_validator::validate_and_normalize_spec;
use crate::services::task_service::{self, TaskServiceError};

pub const DEFAULT_ROLLING_WINDOW_DAYS: i32 = 30;
const MAX_OCCURRENCES_PER_PASS: usize = 366;

pub fn rule_to_spec(
    rule: &RecurrenceRule,
) -> Result<crate::services::recurrence::rule_validator::NormalizedRuleSpec, TaskServiceError> {
    validate_and_normalize_spec(
        rule.frequency,
        rule.interval,
        &rule.start_date,
        rule.end_date.as_deref(),
        rule.max_occurrences,
        Some(rule.days_of_week.clone()),
        rule.day_of_month,
        rule.month_of_year,
        rule.week_of_month,
        rule.weekday_of_month,
        Some(rule.monthly_policy),
        Some(rule.end_condition),
    )
    .map_err(TaskServiceError::Validation)
}

pub fn generate_occurrences_for_rule_on_conn(
    conn: &Connection,
    rule: &mut RecurrenceRule,
    today: NaiveDate,
    window_days: i32,
    now: &str,
) -> Result<Vec<String>, TaskServiceError> {
    if !rule.is_active || rule.status != RecurrenceStatus::Active || rule.deleted_at.is_some() {
        return Ok(Vec::new());
    }

    let spec = rule_to_spec(rule)?;
    let clamped_window = window_days.clamp(1, 365);
    let horizon = today + Duration::days(i64::from(clamped_window));

    let max_items = match spec.end_condition {
        EndCondition::AfterCount => spec
            .max_occurrences
            .unwrap_or(1)
            .clamp(1, MAX_OCCURRENCES_PER_PASS as i32) as usize,
        _ => MAX_OCCURRENCES_PER_PASS,
    };

    let scheduled = generate_occurrence_dates(&spec, horizon, max_items);
    let mut created_ids = Vec::new();
    let mut last_date_seen = rule.last_generated_date.clone();
    let mut next_index = recurrence_queries::select_max_occurrence_index(conn, &rule.id)?;

    // Prevent generating huge backlogs if start_date was set very far in the past on an unbounded rule
    let backfill_floor = today - Duration::days(90);

    for (seq_idx, occ_date) in &scheduled {
        if spec.end_condition == EndCondition::Never && *occ_date < backfill_floor {
            continue;
        }

        let date_str = occ_date.format("%Y-%m-%d").to_string();

        // Idempotency check: skip if link already exists (active, completed, deleted, or skipped)
        if recurrence_queries::select_task_recurrence_by_rule_and_date(conn, &rule.id, &date_str)?
            .is_some()
        {
            if last_date_seen.as_deref().map(|d| date_str.as_str() > d).unwrap_or(true) {
                last_date_seen = Some(date_str);
            }
            continue;
        }

        next_index = next_index.max(*seq_idx - 1) + 1;

        let subtasks_opt = if rule.subtasks.is_empty() {
            None
        } else {
            Some(rule.subtasks.clone())
        };
        let labels_opt = if rule.label_ids.is_empty() {
            None
        } else {
            Some(rule.label_ids.clone())
        };

        let reminders_opt = if rule.default_reminders.is_empty() {
            None
        } else {
            Some(rule.default_reminders.clone())
        };

        let created = task_service::create_task_on_connection(
            conn,
            CreateTaskInput {
                title: rule.title_template.clone(),
                description: rule.description_template.clone(),
                priority: Some(rule.priority),
                due_date: Some(date_str.clone()),
                due_time: rule.due_time.clone(),
                deadline: None,
                estimated_duration: rule.estimated_duration,
                is_favorite: Some(rule.is_favorite),
                parent_task_id: None,
                project_id: rule.project_id.clone(),
                section_id: rule.section_id.clone(),
                subtasks: subtasks_opt,
                label_ids: labels_opt,
                reminders: reminders_opt,
            },
            Some(rule.id.clone()),
            Some(date_str.clone()),
            true,
            now,
        )?;

        let link = TaskRecurrenceLink {
            task_id: created.id.clone(),
            recurrence_rule_id: rule.id.clone(),
            occurrence_date: date_str.clone(),
            occurrence_index: next_index,
            is_template: false,
            is_skipped: false,
            is_individually_modified: false,
            generated_at: now.to_string(),
        };
        recurrence_queries::insert_task_recurrence_link(conn, &link)?;

        created_ids.push(created.id);
        if last_date_seen.as_deref().map(|d| date_str.as_str() > d).unwrap_or(true) {
            last_date_seen = Some(date_str);
        }
    }

    let total_links = recurrence_queries::count_rule_links(conn, &rule.id)?;
    rule.generated_count = total_links;
    rule.last_generated_date = last_date_seen;

    // Determine next upcoming scheduled occurrence >= today (or after horizon if exhausted)
    let lookahead_horizon = horizon + Duration::days(370);
    let future_candidates = generate_occurrence_dates(&spec, lookahead_horizon, 512);

    let today_str = today.format("%Y-%m-%d").to_string();
    let mut next_occ: Option<String> = None;

    for (_, cand_date) in &future_candidates {
        let cand_str = cand_date.format("%Y-%m-%d").to_string();
        if cand_str < today_str {
            continue;
        }
        if let Some(link) =
            recurrence_queries::select_task_recurrence_by_rule_and_date(conn, &rule.id, &cand_str)?
        {
            if link.is_skipped {
                continue;
            }
            if let Some(task) = crate::database::queries::task_queries::select_task_by_id(conn, &link.task_id)? {
                if task.deleted_at.is_some() || task.status == crate::models::TaskStatus::Completed {
                    continue;
                }
            }
        }
        next_occ = Some(cand_str);
        break;
    }

    rule.next_occurrence_date = next_occ.clone();

    let series_finished = match spec.end_condition {
        EndCondition::AfterCount => {
            total_links >= spec.max_occurrences.unwrap_or(1) && next_occ.is_none()
        }
        EndCondition::OnDate => {
            if let Some(end_d) = spec.end_date {
                end_d < today && next_occ.is_none()
            } else {
                false
            }
        }
        EndCondition::Never => false,
    };

    if series_finished {
        rule.status = RecurrenceStatus::Completed;
        rule.is_active = false;
    }

    rule.updated_at = now.to_string();
    recurrence_queries::update_recurrence_rule(conn, rule)?;

    Ok(created_ids)
}

pub fn generate_due_occurrences(
    db: &DatabaseState,
    today_override: Option<&str>,
    window_days: Option<i32>,
) -> Result<GenerationResult, TaskServiceError> {
    let today_str = match today_override {
        Some(raw) => task_service::validate_date_opt(Some(raw.to_string()), "Date")?
            .unwrap_or_else(task_service::local_today_ymd),
        None => task_service::local_today_ymd(),
    };
    let today = NaiveDate::parse_from_str(&today_str, "%Y-%m-%d")
        .map_err(|_| TaskServiceError::Validation("Invalid reference date.".to_string()))?;
    let window = window_days.unwrap_or(DEFAULT_ROLLING_WINDOW_DAYS);
    let now = task_service::utc_now_iso();

    db.with_connection(|conn| {
        let mut active_rules = recurrence_queries::select_recurrence_rules(conn, false)?;
        let tx = conn.transaction()?;
        let mut created_task_ids = Vec::new();
        let rules_processed = active_rules.len();

        for rule in &mut active_rules {
            let ids =
                generate_occurrences_for_rule_on_conn(&tx, rule, today, window, &now)?;
            created_task_ids.extend(ids);
        }

        tx.commit()?;

        Ok(GenerationResult {
            rules_processed,
            occurrences_created: created_task_ids.len(),
            created_task_ids,
        })
    })
}

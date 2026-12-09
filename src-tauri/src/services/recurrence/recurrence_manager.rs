use chrono::{Duration, NaiveDate};
use rusqlite::{params, Connection};
use uuid::Uuid;

use crate::database::queries::{label_queries, recurrence_queries, task_queries};
use crate::database::DatabaseState;
use crate::models::{
    CreateRecurrenceRuleInput, CreateRecurrenceRuleResponse, DeleteOccurrenceInput,
    EditOccurrenceInput, EndCondition, MonthlyPolicy, RecurrenceEditScope, RecurrenceRule,
    RecurrenceStatus, RescheduleOccurrenceInput, Task, TaskStatus, UpdateRecurrenceRuleInput,
};
use crate::services::recurrence::date_calculator::format_rule_summary;
use crate::services::recurrence::occurrence_generator::{
    generate_occurrences_for_rule_on_conn, rule_to_spec, DEFAULT_ROLLING_WINDOW_DAYS,
};
use crate::services::recurrence::rule_validator::validate_and_normalize_spec;
use crate::services::recurrence::scheduler::refresh_rule_next_occurrence_on_conn;
use crate::services::reminders::{reminder_calculator, reminder_manager};
use crate::services::task_service::{self, TaskServiceError};

fn resolve_today(today_override: Option<&str>) -> Result<NaiveDate, TaskServiceError> {
    let today_str = match today_override {
        Some(raw) => task_service::validate_date_opt(Some(raw.to_string()), "Date")?
            .unwrap_or_else(task_service::local_today_ymd),
        None => task_service::local_today_ymd(),
    };
    NaiveDate::parse_from_str(&today_str, "%Y-%m-%d")
        .map_err(|_| TaskServiceError::Validation("Invalid reference date.".to_string()))
}

fn validate_label_ids(conn: &Connection, label_ids: &[String]) -> Result<Vec<String>, TaskServiceError> {
    let mut cleaned = Vec::new();
    for raw in label_ids {
        let trimmed = raw.trim();
        if trimmed.is_empty() || cleaned.iter().any(|existing| existing == trimmed) {
            continue;
        }
        if label_queries::select_label_by_id(conn, trimmed)?.is_none() {
            return Err(TaskServiceError::NotFound("Selected label not found.".to_string()));
        }
        cleaned.push(trimmed.to_string());
    }
    Ok(cleaned)
}

pub fn create_recurrence_rule(
    db: &DatabaseState,
    input: CreateRecurrenceRuleInput,
) -> Result<CreateRecurrenceRuleResponse, TaskServiceError> {
    let title_template = task_service::validate_title(&input.title_template)?;
    let description_template = task_service::normalize_optional_text(input.description_template);
    let priority = task_service::validate_priority(input.priority.unwrap_or(4))?;
    let project_id = task_service::normalize_optional_text(input.project_id);
    let mut section_id = task_service::normalize_optional_text(input.section_id);
    if project_id.is_none() {
        section_id = None;
    }
    let due_time = task_service::validate_time_opt(input.due_time)?;
    let estimated_duration = task_service::validate_duration_opt(input.estimated_duration)?;
    let is_favorite = input.is_favorite.unwrap_or(false);
    let subtasks: Vec<String> = input
        .subtasks
        .unwrap_or_default()
        .into_iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();

    let spec = validate_and_normalize_spec(
        input.frequency,
        input.interval.unwrap_or(1),
        &input.start_date,
        input.end_date.as_deref(),
        input.max_occurrences,
        input.days_of_week,
        input.day_of_month,
        input.month_of_year,
        input.week_of_month,
        input.weekday_of_month,
        input.monthly_policy,
        input.end_condition,
    )
    .map_err(TaskServiceError::Validation)?;

    let today = resolve_today(input.today_date.as_deref())?;
    let window_days = input.window_days.unwrap_or(DEFAULT_ROLLING_WINDOW_DAYS);
    let summary = format_rule_summary(&spec);
    let timezone = task_service::normalize_optional_text(input.timezone)
        .unwrap_or_else(|| "local".to_string());
    let default_reminders = reminder_manager::sanitize_reminder_templates(input.default_reminders)?;

    db.with_connection(|conn| {
        task_service::validate_project_and_section_scope(
            conn,
            project_id.as_deref(),
            section_id.as_deref(),
        )?;
        let label_ids = validate_label_ids(conn, &input.label_ids.unwrap_or_default())?;

        let now = task_service::utc_now_iso();
        let mut rule = RecurrenceRule {
            id: Uuid::new_v4().to_string(),
            title_template,
            description_template,
            priority,
            project_id,
            section_id,
            due_time,
            estimated_duration,
            is_favorite,
            label_ids,
            subtasks,
            frequency: spec.frequency,
            interval: spec.interval,
            start_date: spec.start_date.format("%Y-%m-%d").to_string(),
            end_date: spec.end_date.map(|d| d.format("%Y-%m-%d").to_string()),
            max_occurrences: spec.max_occurrences,
            days_of_week: spec.days_of_week,
            day_of_month: spec.day_of_month,
            month_of_year: spec.month_of_year,
            week_of_month: spec.week_of_month,
            weekday_of_month: spec.weekday_of_month,
            monthly_policy: spec.monthly_policy,
            end_condition: spec.end_condition,
            timezone,
            status: RecurrenceStatus::Active,
            rule_summary: summary,
            next_occurrence_date: Some(spec.start_date.format("%Y-%m-%d").to_string()),
            last_generated_date: None,
            generated_count: 0,
            is_active: true,
            default_reminders,
            created_at: now.clone(),
            updated_at: now.clone(),
            deleted_at: None,
        };

        let tx = conn.transaction()?;
        recurrence_queries::insert_recurrence_rule(&tx, &rule)?;
        let created_ids =
            generate_occurrences_for_rule_on_conn(&tx, &mut rule, today, window_days, &now)?;

        let mut created_tasks = Vec::with_capacity(created_ids.len());
        for task_id in created_ids {
            if let Some(task) = task_queries::select_task_by_id(&tx, &task_id)? {
                created_tasks.push(task);
            }
        }

        let persisted_rule = recurrence_queries::select_recurrence_rule_by_id(&tx, &rule.id)?
            .unwrap_or(rule);
        tx.commit()?;

        Ok(CreateRecurrenceRuleResponse {
            rule: persisted_rule,
            created_tasks,
        })
    })
}

pub fn get_recurrence_rule(
    db: &DatabaseState,
    rule_id: &str,
) -> Result<RecurrenceRule, TaskServiceError> {
    db.with_connection(|conn| {
        recurrence_queries::select_recurrence_rule_by_id(conn, rule_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Recurrence series not found.".to_string()))
    })
}

pub fn list_recurrence_rules(
    db: &DatabaseState,
    include_inactive: Option<bool>,
) -> Result<Vec<RecurrenceRule>, TaskServiceError> {
    db.with_connection(|conn| {
        Ok(recurrence_queries::select_recurrence_rules(
            conn,
            include_inactive.unwrap_or(true),
        )?)
    })
}

pub fn complete_occurrence(
    db: &DatabaseState,
    task_id: &str,
    today_override: Option<&str>,
) -> Result<Task, TaskServiceError> {
    let today = resolve_today(today_override)?;
    let now = task_service::utc_now_iso();

    db.with_connection(|conn| {
        let mut task = task_queries::select_task_by_id(conn, task_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;
        if task.deleted_at.is_some() {
            return Err(TaskServiceError::Validation(
                "Cannot complete a deleted task. Restore it first.".to_string(),
            ));
        }

        let tx = conn.transaction()?;
        task.status = TaskStatus::Completed;
        task.completed_at = Some(now.clone());
        task.updated_at = now.clone();
        task_queries::update_task_record(&tx, &task)?;
        let rem_now = reminder_calculator::utc_now_iso();
        reminder_manager::cancel_pending_reminders_for_task_on_conn(&tx, &task.id, &rem_now)?;
        task_service::record_activity(
            &tx,
            &task.id,
            "completed",
            format!("Completed recurring occurrence \"{}\"", task.title),
            &now,
        )?;

        if let Some(ref rule_id) = task.recurrence_rule_id {
            if let Some(mut rule) =
                recurrence_queries::select_recurrence_rule_by_id(&tx, rule_id)?
            {
                if rule.is_active && rule.status == RecurrenceStatus::Active {
                    generate_occurrences_for_rule_on_conn(
                        &tx,
                        &mut rule,
                        today,
                        DEFAULT_ROLLING_WINDOW_DAYS,
                        &now,
                    )?;
                } else {
                    refresh_rule_next_occurrence_on_conn(&tx, &mut rule, today)?;
                    rule.updated_at = now.clone();
                    recurrence_queries::update_recurrence_rule(&tx, &rule)?;
                }
            }
        }

        let updated = task_queries::select_task_by_id(&tx, &task.id)?
            .ok_or(TaskServiceError::Database)?;
        tx.commit()?;
        Ok(updated)
    })
}

fn apply_rule_template_to_task_on_conn(
    conn: &Connection,
    task: &mut Task,
    rule: &RecurrenceRule,
    now: &str,
) -> Result<(), TaskServiceError> {
    task.title = rule.title_template.clone();
    task.description = rule.description_template.clone();
    task.priority = rule.priority;
    task.project_id = rule.project_id.clone();
    task.section_id = rule.section_id.clone();
    task.due_time = rule.due_time.clone();
    task.estimated_duration = rule.estimated_duration;
    task.is_favorite = rule.is_favorite;
    task.updated_at = now.to_string();
    task_queries::update_task_record(conn, task)?;
    task_service::sync_task_labels(conn, &task.id, &rule.label_ids, now)?;
    let rem_now = reminder_calculator::utc_now_iso();
    reminder_manager::sync_occurrence_reminders_for_task_on_conn(
        conn,
        task,
        &rule.default_reminders,
        &rem_now,
    )?;

    let descendants = task_queries::select_descendant_ids(conn, &task.id)?;
    if !descendants.is_empty() {
        task_queries::update_tree_project_and_section(
            conn,
            &descendants,
            rule.project_id.as_deref(),
            rule.section_id.as_deref(),
            now,
        )?;
    }

    Ok(())
}

pub fn update_recurrence_rule(
    db: &DatabaseState,
    input: UpdateRecurrenceRuleInput,
) -> Result<RecurrenceRule, TaskServiceError> {
    let today = resolve_today(input.today_date.as_deref())?;
    let today_str = today.format("%Y-%m-%d").to_string();
    let window_days = input.window_days.unwrap_or(DEFAULT_ROLLING_WINDOW_DAYS);
    let overwrite_modified = input.overwrite_modified.unwrap_or(false);

    db.with_connection(|conn| {
        let mut rule = recurrence_queries::select_recurrence_rule_by_id(conn, &input.id)?
            .ok_or_else(|| TaskServiceError::NotFound("Recurrence series not found.".to_string()))?;

        let prev_schedule = (
            rule.frequency,
            rule.interval,
            rule.start_date.clone(),
            rule.end_date.clone(),
            rule.max_occurrences,
            rule.days_of_week.clone(),
            rule.day_of_month,
            rule.month_of_year,
            rule.week_of_month,
            rule.weekday_of_month,
            rule.monthly_policy,
            rule.end_condition,
        );

        if let Some(title) = input.title_template {
            rule.title_template = task_service::validate_title(&title)?;
        }
        if let Some(desc_opt) = input.description_template {
            rule.description_template = task_service::normalize_optional_text(desc_opt);
        }
        if let Some(prio) = input.priority {
            rule.priority = task_service::validate_priority(prio)?;
        }
        if let Some(proj_opt) = input.project_id {
            let next_proj = task_service::normalize_optional_text(proj_opt);
            if next_proj != rule.project_id && input.section_id.is_none() {
                rule.section_id = None;
            }
            rule.project_id = next_proj;
        }
        if let Some(sec_opt) = input.section_id {
            rule.section_id = task_service::normalize_optional_text(sec_opt);
        }
        if rule.project_id.is_none() {
            rule.section_id = None;
        }
        if let Some(time_opt) = input.due_time {
            rule.due_time = task_service::validate_time_opt(time_opt)?;
        }
        if let Some(dur_opt) = input.estimated_duration {
            rule.estimated_duration = task_service::validate_duration_opt(dur_opt)?;
        }
        if let Some(fav) = input.is_favorite {
            rule.is_favorite = fav;
        }
        if let Some(ref labels) = input.label_ids {
            rule.label_ids = validate_label_ids(conn, labels)?;
        }
        if let Some(next_rem_templates) = input.default_reminders {
            rule.default_reminders =
                reminder_manager::sanitize_reminder_templates(Some(next_rem_templates))?;
        }

        let freq = input.frequency.unwrap_or(rule.frequency);
        let interval = input.interval.unwrap_or(rule.interval);
        let start_date_str = input.start_date.unwrap_or_else(|| rule.start_date.clone());
        let end_date_opt = match input.end_date {
            Some(v) => v,
            None => rule.end_date.clone(),
        };
        let max_occ_opt = match input.max_occurrences {
            Some(v) => v,
            None => rule.max_occurrences,
        };
        let days_opt = input
            .days_of_week
            .unwrap_or_else(|| rule.days_of_week.clone());
        let dom_opt = match input.day_of_month {
            Some(v) => v,
            None => rule.day_of_month,
        };
        let moy_opt = match input.month_of_year {
            Some(v) => v,
            None => rule.month_of_year,
        };
        let wom_opt = match input.week_of_month {
            Some(v) => v,
            None => rule.week_of_month,
        };
        let wdom_opt = match input.weekday_of_month {
            Some(v) => v,
            None => rule.weekday_of_month,
        };
        let policy = input.monthly_policy.unwrap_or(rule.monthly_policy);
        let end_cond = input.end_condition.unwrap_or(rule.end_condition);

        task_service::validate_project_and_section_scope(
            conn,
            rule.project_id.as_deref(),
            rule.section_id.as_deref(),
        )?;

        let spec = validate_and_normalize_spec(
            freq,
            interval,
            &start_date_str,
            end_date_opt.as_deref(),
            max_occ_opt,
            Some(days_opt),
            dom_opt,
            moy_opt,
            wom_opt,
            wdom_opt,
            Some(policy),
            Some(end_cond),
        )
        .map_err(TaskServiceError::Validation)?;

        rule.frequency = spec.frequency;
        rule.interval = spec.interval;
        rule.start_date = spec.start_date.format("%Y-%m-%d").to_string();
        rule.end_date = spec.end_date.map(|d| d.format("%Y-%m-%d").to_string());
        rule.max_occurrences = spec.max_occurrences;
        rule.days_of_week = spec.days_of_week;
        rule.day_of_month = spec.day_of_month;
        rule.month_of_year = spec.month_of_year;
        rule.week_of_month = spec.week_of_month;
        rule.weekday_of_month = spec.weekday_of_month;
        rule.monthly_policy = spec.monthly_policy;
        rule.end_condition = spec.end_condition;
        rule.rule_summary = format_rule_summary(&spec);

        let schedule_changed = (
            rule.frequency,
            rule.interval,
            rule.start_date.clone(),
            rule.end_date.clone(),
            rule.max_occurrences,
            rule.days_of_week.clone(),
            rule.day_of_month,
            rule.month_of_year,
            rule.week_of_month,
            rule.weekday_of_month,
            rule.monthly_policy,
            rule.end_condition,
        ) != prev_schedule;

        let now = task_service::utc_now_iso();
        let tx = conn.transaction()?;

        let links = recurrence_queries::select_links_for_rule(&tx, &rule.id)?;

        if schedule_changed {
            // Remove uncompleted, future (>= today) generated occurrences that haven't been
            // individually modified (unless overwrite_modified) so the updated pattern generates cleanly.
            for link in &links {
                if link.is_skipped {
                    continue;
                }
                if link.occurrence_date >= today_str
                    && (!link.is_individually_modified || overwrite_modified)
                {
                    if let Some(task) = task_queries::select_task_by_id(&tx, &link.task_id)? {
                        if task.status == TaskStatus::Todo && task.deleted_at.is_none() {
                            tx.execute(
                                "DELETE FROM tasks WHERE id = ?1",
                                params![task.id],
                            )?;
                        }
                    }
                }
            }
            if rule.status == RecurrenceStatus::Completed {
                rule.status = RecurrenceStatus::Active;
                rule.is_active = true;
            }
        } else {
            // Propagate template field updates to uncompleted active occurrences
            for link in &links {
                if link.is_skipped {
                    continue;
                }
                if link.is_individually_modified && !overwrite_modified {
                    continue;
                }
                if let Some(mut task) = task_queries::select_task_by_id(&tx, &link.task_id)? {
                    if task.status == TaskStatus::Todo && task.deleted_at.is_none() {
                        apply_rule_template_to_task_on_conn(&tx, &mut task, &rule, &now)?;
                        if overwrite_modified && link.is_individually_modified {
                            recurrence_queries::set_link_individually_modified(&tx, &task.id, false)?;
                        }
                    }
                }
            }
        }

        rule.updated_at = now.clone();
        recurrence_queries::update_recurrence_rule(&tx, &rule)?;

        if rule.is_active && rule.status == RecurrenceStatus::Active {
            generate_occurrences_for_rule_on_conn(&tx, &mut rule, today, window_days, &now)?;
        } else {
            refresh_rule_next_occurrence_on_conn(&tx, &mut rule, today)?;
            recurrence_queries::update_recurrence_rule(&tx, &rule)?;
        }

        let persisted = recurrence_queries::select_recurrence_rule_by_id(&tx, &rule.id)?
            .unwrap_or(rule);
        tx.commit()?;
        Ok(persisted)
    })
}

pub fn edit_occurrence(
    db: &DatabaseState,
    input: EditOccurrenceInput,
) -> Result<Task, TaskServiceError> {
    let today = resolve_today(input.today_date.as_deref())?;
    let overwrite_modified = input.overwrite_modified.unwrap_or(false);
    let now = task_service::utc_now_iso();

    db.with_connection(|conn| {
        let mut target_task = task_queries::select_task_by_id(conn, &input.task_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;

        let link = recurrence_queries::select_task_recurrence_by_task_id(conn, &input.task_id)?;

        // Fallback to single-task edit if not linked or explicitly ThisOccurrence
        if input.scope == RecurrenceEditScope::ThisOccurrence || link.is_none() {
            if let Some(title) = input.title {
                target_task.title = task_service::validate_title(&title)?;
            }
            if let Some(desc_opt) = input.description {
                target_task.description = task_service::normalize_optional_text(desc_opt);
            }
            if let Some(prio) = input.priority {
                target_task.priority = task_service::validate_priority(prio)?;
            }
            if let Some(due_opt) = input.due_date {
                target_task.due_date = task_service::validate_date_opt(due_opt, "Due date")?;
            }
            if let Some(time_opt) = input.due_time {
                target_task.due_time = task_service::validate_time_opt(time_opt)?;
            }
            if let Some(dur_opt) = input.estimated_duration {
                target_task.estimated_duration = task_service::validate_duration_opt(dur_opt)?;
            }
            if let Some(fav) = input.is_favorite {
                target_task.is_favorite = fav;
            }
            if let Some(proj_opt) = input.project_id {
                let next_proj = task_service::normalize_optional_text(proj_opt);
                if next_proj != target_task.project_id && input.section_id.is_none() {
                    target_task.section_id = None;
                }
                target_task.project_id = next_proj;
            }
            if let Some(sec_opt) = input.section_id {
                target_task.section_id = task_service::normalize_optional_text(sec_opt);
            }
            if target_task.project_id.is_none() {
                target_task.section_id = None;
            }
            task_service::validate_project_and_section_scope(
                conn,
                target_task.project_id.as_deref(),
                target_task.section_id.as_deref(),
            )?;

            let tx = conn.transaction()?;
            target_task.updated_at = now.clone();
            task_queries::update_task_record(&tx, &target_task)?;
            if let Some(ref labels) = input.label_ids {
                task_service::sync_task_labels(&tx, &target_task.id, labels, &now)?;
            }
            if link.is_some() {
                recurrence_queries::set_link_individually_modified(&tx, &target_task.id, true)?;
            }
            let rem_now = reminder_calculator::utc_now_iso();
            reminder_manager::recalculate_relative_reminders_for_task_on_conn(
                &tx,
                &target_task,
                &rem_now,
            )?;
            task_service::record_activity(
                &tx,
                &target_task.id,
                "updated",
                "Edited recurring occurrence",
                &now,
            )?;
            let persisted = task_queries::select_task_by_id(&tx, &target_task.id)?
                .ok_or(TaskServiceError::Database)?;
            tx.commit()?;
            return Ok(persisted);
        }

        let anchor_link = link.expect("checked is_some");
        let mut rule = recurrence_queries::select_recurrence_rule_by_id(
            conn,
            &anchor_link.recurrence_rule_id,
        )?
        .ok_or_else(|| TaskServiceError::NotFound("Recurrence series not found.".to_string()))?;

        let all_links = recurrence_queries::select_links_for_rule(conn, &rule.id)?;
        let has_earlier_occurrences = input.scope == RecurrenceEditScope::ThisAndFuture
            && all_links
                .iter()
                .any(|l| l.occurrence_date < anchor_link.occurrence_date);

        let tx = conn.transaction()?;

        if input.scope == RecurrenceEditScope::EntireSeries || !has_earlier_occurrences {
            if let Some(title) = input.title {
                rule.title_template = task_service::validate_title(&title)?;
            }
            if let Some(desc_opt) = input.description {
                rule.description_template = task_service::normalize_optional_text(desc_opt);
            }
            if let Some(prio) = input.priority {
                rule.priority = task_service::validate_priority(prio)?;
            }
            if let Some(time_opt) = input.due_time {
                rule.due_time = task_service::validate_time_opt(time_opt)?;
            }
            if let Some(dur_opt) = input.estimated_duration {
                rule.estimated_duration = task_service::validate_duration_opt(dur_opt)?;
            }
            if let Some(fav) = input.is_favorite {
                rule.is_favorite = fav;
            }
            if let Some(proj_opt) = input.project_id {
                let next_proj = task_service::normalize_optional_text(proj_opt);
                if next_proj != rule.project_id && input.section_id.is_none() {
                    rule.section_id = None;
                }
                rule.project_id = next_proj;
            }
            if let Some(sec_opt) = input.section_id {
                rule.section_id = task_service::normalize_optional_text(sec_opt);
            }
            if rule.project_id.is_none() {
                rule.section_id = None;
            }
            task_service::validate_project_and_section_scope(
                &tx,
                rule.project_id.as_deref(),
                rule.section_id.as_deref(),
            )?;
            if let Some(ref labels) = input.label_ids {
                rule.label_ids = validate_label_ids(&tx, labels)?;
            }
            rule.updated_at = now.clone();
            recurrence_queries::update_recurrence_rule(&tx, &rule)?;

            for l in &all_links {
                if l.is_skipped {
                    continue;
                }
                if input.scope == RecurrenceEditScope::ThisAndFuture
                    && l.occurrence_date < anchor_link.occurrence_date
                {
                    continue;
                }
                let is_anchor = l.task_id == anchor_link.task_id;
                if l.is_individually_modified && !overwrite_modified && !is_anchor {
                    continue;
                }
                if let Some(mut task) = task_queries::select_task_by_id(&tx, &l.task_id)? {
                    if task.status == TaskStatus::Todo && task.deleted_at.is_none() {
                        apply_rule_template_to_task_on_conn(&tx, &mut task, &rule, &now)?;
                        if (overwrite_modified || is_anchor) && l.is_individually_modified {
                            recurrence_queries::set_link_individually_modified(
                                &tx,
                                &task.id,
                                false,
                            )?;
                        }
                    }
                }
            }
        } else {
            // Split series at anchor_link.occurrence_date (`ThisAndFuture`)
            let anchor_date = NaiveDate::parse_from_str(&anchor_link.occurrence_date, "%Y-%m-%d")
                .map_err(|_| TaskServiceError::Validation("Invalid occurrence date.".to_string()))?;
            let prev_end = anchor_date - Duration::days(1);

            let earlier_count = all_links
                .iter()
                .filter(|l| l.occurrence_date < anchor_link.occurrence_date)
                .count() as i32;

            let old_max_occ = rule.max_occurrences;
            let old_end_cond = rule.end_condition;
            let old_end_date = rule.end_date.clone();

            rule.end_condition = EndCondition::OnDate;
            rule.end_date = Some(prev_end.format("%Y-%m-%d").to_string());
            rule.max_occurrences = None;
            if let Ok(old_spec) = rule_to_spec(&rule) {
                rule.rule_summary = format_rule_summary(&old_spec);
            }
            rule.status = RecurrenceStatus::Completed;
            rule.is_active = false;
            rule.generated_count = earlier_count;
            rule.updated_at = now.clone();
            refresh_rule_next_occurrence_on_conn(&tx, &mut rule, today)?;
            recurrence_queries::update_recurrence_rule(&tx, &rule)?;

            // Create new rule from anchor forward
            let mut new_rule = rule.clone();
            new_rule.id = Uuid::new_v4().to_string();
            new_rule.start_date = anchor_link.occurrence_date.clone();
            new_rule.end_condition = old_end_cond;
            new_rule.end_date = old_end_date;
            new_rule.max_occurrences = match old_end_cond {
                EndCondition::AfterCount => {
                    old_max_occ.map(|m| (m - earlier_count).max(1))
                }
                _ => None,
            };
            new_rule.status = RecurrenceStatus::Active;
            new_rule.is_active = true;
            new_rule.created_at = now.clone();
            new_rule.updated_at = now.clone();

            if let Some(title) = input.title {
                new_rule.title_template = task_service::validate_title(&title)?;
            }
            if let Some(desc_opt) = input.description {
                new_rule.description_template = task_service::normalize_optional_text(desc_opt);
            }
            if let Some(prio) = input.priority {
                new_rule.priority = task_service::validate_priority(prio)?;
            }
            if let Some(time_opt) = input.due_time {
                new_rule.due_time = task_service::validate_time_opt(time_opt)?;
            }
            if let Some(dur_opt) = input.estimated_duration {
                new_rule.estimated_duration = task_service::validate_duration_opt(dur_opt)?;
            }
            if let Some(fav) = input.is_favorite {
                new_rule.is_favorite = fav;
            }
            if let Some(proj_opt) = input.project_id {
                let next_proj = task_service::normalize_optional_text(proj_opt);
                if next_proj != new_rule.project_id && input.section_id.is_none() {
                    new_rule.section_id = None;
                }
                new_rule.project_id = next_proj;
            }
            if let Some(sec_opt) = input.section_id {
                new_rule.section_id = task_service::normalize_optional_text(sec_opt);
            }
            if new_rule.project_id.is_none() {
                new_rule.section_id = None;
            }
            task_service::validate_project_and_section_scope(
                &tx,
                new_rule.project_id.as_deref(),
                new_rule.section_id.as_deref(),
            )?;
            if let Some(ref labels) = input.label_ids {
                new_rule.label_ids = validate_label_ids(&tx, labels)?;
            }

            if let Ok(new_spec) = rule_to_spec(&new_rule) {
                new_rule.rule_summary = format_rule_summary(&new_spec);
            }
            recurrence_queries::insert_recurrence_rule(&tx, &new_rule)?;

            let mut new_index = 0;
            for l in &all_links {
                if l.occurrence_date < anchor_link.occurrence_date {
                    continue;
                }
                new_index += 1;
                recurrence_queries::reassign_link_rule(&tx, &l.task_id, &new_rule.id, new_index)?;

                if l.is_skipped {
                    continue;
                }
                let is_anchor = l.task_id == anchor_link.task_id;
                if l.is_individually_modified && !overwrite_modified && !is_anchor {
                    continue;
                }
                if let Some(mut task) = task_queries::select_task_by_id(&tx, &l.task_id)? {
                    if task.status == TaskStatus::Todo && task.deleted_at.is_none() {
                        apply_rule_template_to_task_on_conn(&tx, &mut task, &new_rule, &now)?;
                        if (overwrite_modified || is_anchor) && l.is_individually_modified {
                            recurrence_queries::set_link_individually_modified(
                                &tx,
                                &task.id,
                                false,
                            )?;
                        }
                    }
                }
            }

            new_rule.generated_count = new_index;
            generate_occurrences_for_rule_on_conn(
                &tx,
                &mut new_rule,
                today,
                DEFAULT_ROLLING_WINDOW_DAYS,
                &now,
            )?;
        }

        let persisted = task_queries::select_task_by_id(&tx, &input.task_id)?
            .ok_or(TaskServiceError::Database)?;
        tx.commit()?;
        Ok(persisted)
    })
}

pub fn delete_occurrence(
    db: &DatabaseState,
    input: DeleteOccurrenceInput,
) -> Result<(), TaskServiceError> {
    let now = task_service::utc_now_iso();

    db.with_connection(|conn| {
        let task = task_queries::select_task_by_id(conn, &input.task_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;

        let link = recurrence_queries::select_task_recurrence_by_task_id(conn, &input.task_id)?;
        if input.scope == RecurrenceEditScope::ThisOccurrence || link.is_none() {
            let mut tree = vec![task.id.clone()];
            tree.extend(task_queries::select_descendant_ids(conn, &task.id)?);
            let tx = conn.transaction()?;
            task_queries::soft_delete_tree(&tx, &tree, &now)?;
            let rem_now = reminder_calculator::utc_now_iso();
            for del_id in &tree {
                reminder_manager::soft_delete_reminders_for_task_on_conn(&tx, del_id, &rem_now)?;
            }
            task_service::record_activity(
                &tx,
                &task.id,
                "deleted",
                format!("Moved \"{}\" to Trash", task.title),
                &now,
            )?;
            tx.commit()?;
            return Ok(());
        }

        let anchor_link = link.expect("checked is_some");
        let mut rule = recurrence_queries::select_recurrence_rule_by_id(
            conn,
            &anchor_link.recurrence_rule_id,
        )?
        .ok_or_else(|| TaskServiceError::NotFound("Recurrence series not found.".to_string()))?;
        let all_links = recurrence_queries::select_links_for_rule(conn, &rule.id)?;

        let tx = conn.transaction()?;

        match input.scope {
            RecurrenceEditScope::ThisOccurrence => {}
            RecurrenceEditScope::ThisAndFuture => {
                let anchor_date =
                    NaiveDate::parse_from_str(&anchor_link.occurrence_date, "%Y-%m-%d")
                        .unwrap_or_else(|_| {
                            NaiveDate::parse_from_str(&rule.start_date, "%Y-%m-%d")
                                .expect("valid start_date")
                        });
                let earlier_exists = all_links
                    .iter()
                    .any(|l| l.occurrence_date < anchor_link.occurrence_date);

                for l in &all_links {
                    if l.occurrence_date >= anchor_link.occurrence_date {
                        if let Some(occ_task) = task_queries::select_task_by_id(&tx, &l.task_id)? {
                            if occ_task.status == TaskStatus::Todo && occ_task.deleted_at.is_none() {
                                let mut tree = vec![occ_task.id.clone()];
                                tree.extend(task_queries::select_descendant_ids(&tx, &occ_task.id)?);
                                task_queries::soft_delete_tree(&tx, &tree, &now)?;
                                let rem_now = reminder_calculator::utc_now_iso();
                                for del_id in &tree {
                                    reminder_manager::soft_delete_reminders_for_task_on_conn(
                                        &tx, del_id, &rem_now,
                                    )?;
                                }
                            }
                        }
                    }
                }

                if earlier_exists {
                    let prev_end = anchor_date - Duration::days(1);
                    rule.end_condition = EndCondition::OnDate;
                    rule.end_date = Some(prev_end.format("%Y-%m-%d").to_string());
                    rule.max_occurrences = None;
                    if let Ok(spec) = rule_to_spec(&rule) {
                        rule.rule_summary = format_rule_summary(&spec);
                    }
                    rule.status = RecurrenceStatus::Stopped;
                    rule.is_active = false;
                } else {
                    rule.status = RecurrenceStatus::Stopped;
                    rule.is_active = false;
                    rule.deleted_at = Some(now.clone());
                }
                rule.next_occurrence_date = None;
                rule.updated_at = now.clone();
                recurrence_queries::update_recurrence_rule(&tx, &rule)?;
            }
            RecurrenceEditScope::EntireSeries => {
                // Soft-delete uncompleted tasks in series while preserving completed history
                let rem_now = reminder_calculator::utc_now_iso();
                for l in &all_links {
                    if let Some(occ_task) = task_queries::select_task_by_id(&tx, &l.task_id)? {
                        if occ_task.status == TaskStatus::Todo && occ_task.deleted_at.is_none() {
                            let mut tree = vec![occ_task.id.clone()];
                            tree.extend(task_queries::select_descendant_ids(&tx, &occ_task.id)?);
                            task_queries::soft_delete_tree(&tx, &tree, &now)?;
                            for del_id in &tree {
                                reminder_manager::soft_delete_reminders_for_task_on_conn(
                                    &tx, del_id, &rem_now,
                                )?;
                            }
                        }
                    }
                }
                rule.status = RecurrenceStatus::Stopped;
                rule.is_active = false;
                rule.deleted_at = Some(now.clone());
                rule.next_occurrence_date = None;
                rule.updated_at = now.clone();
                recurrence_queries::update_recurrence_rule(&tx, &rule)?;
            }
        }

        tx.commit()?;
        Ok(())
    })
}

pub fn pause_series(db: &DatabaseState, rule_id: &str) -> Result<RecurrenceRule, TaskServiceError> {
    let now = task_service::utc_now_iso();
    db.with_connection(|conn| {
        let mut rule = recurrence_queries::select_recurrence_rule_by_id(conn, rule_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Recurrence series not found.".to_string()))?;
        rule.status = RecurrenceStatus::Paused;
        rule.is_active = false;
        rule.updated_at = now.clone();
        recurrence_queries::update_recurrence_rule(conn, &rule)?;
        Ok(rule)
    })
}

pub fn resume_series(
    db: &DatabaseState,
    rule_id: &str,
    today_override: Option<&str>,
) -> Result<RecurrenceRule, TaskServiceError> {
    let today = resolve_today(today_override)?;
    let now = task_service::utc_now_iso();
    db.with_connection(|conn| {
        let mut rule = recurrence_queries::select_recurrence_rule_by_id(conn, rule_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Recurrence series not found.".to_string()))?;
        if rule.deleted_at.is_some() {
            return Err(TaskServiceError::Validation(
                "Cannot resume a deleted recurrence series.".to_string(),
            ));
        }
        rule.status = RecurrenceStatus::Active;
        rule.is_active = true;
        rule.updated_at = now.clone();
        let tx = conn.transaction()?;
        recurrence_queries::update_recurrence_rule(&tx, &rule)?;
        generate_occurrences_for_rule_on_conn(
            &tx,
            &mut rule,
            today,
            DEFAULT_ROLLING_WINDOW_DAYS,
            &now,
        )?;
        let persisted = recurrence_queries::select_recurrence_rule_by_id(&tx, &rule.id)?
            .unwrap_or(rule);
        tx.commit()?;
        Ok(persisted)
    })
}

pub fn stop_series(
    db: &DatabaseState,
    rule_id: &str,
    delete_future_uncompleted: Option<bool>,
    today_override: Option<&str>,
) -> Result<RecurrenceRule, TaskServiceError> {
    let today = resolve_today(today_override)?;
    let today_str = today.format("%Y-%m-%d").to_string();
    let delete_future = delete_future_uncompleted.unwrap_or(false);
    let now = task_service::utc_now_iso();

    db.with_connection(|conn| {
        let mut rule = recurrence_queries::select_recurrence_rule_by_id(conn, rule_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Recurrence series not found.".to_string()))?;
        let links = recurrence_queries::select_links_for_rule(conn, &rule.id)?;

        let tx = conn.transaction()?;
        if delete_future {
            let rem_now = reminder_calculator::utc_now_iso();
            for l in &links {
                if let Some(occ_task) = task_queries::select_task_by_id(&tx, &l.task_id)? {
                    let effective_due = occ_task
                        .due_date
                        .as_deref()
                        .unwrap_or(l.occurrence_date.as_str());
                    if occ_task.status == TaskStatus::Todo
                        && occ_task.deleted_at.is_none()
                        && effective_due >= today_str.as_str()
                    {
                        let mut tree = vec![occ_task.id.clone()];
                        tree.extend(task_queries::select_descendant_ids(&tx, &occ_task.id)?);
                        task_queries::soft_delete_tree(&tx, &tree, &now)?;
                        for del_id in &tree {
                            reminder_manager::soft_delete_reminders_for_task_on_conn(
                                &tx, del_id, &rem_now,
                            )?;
                        }
                    }
                }
            }
        }

        rule.status = RecurrenceStatus::Stopped;
        rule.is_active = false;
        rule.next_occurrence_date = None;
        rule.updated_at = now.clone();
        recurrence_queries::update_recurrence_rule(&tx, &rule)?;
        tx.commit()?;
        Ok(rule)
    })
}

pub fn skip_occurrence(
    db: &DatabaseState,
    task_id: &str,
    today_override: Option<&str>,
) -> Result<(), TaskServiceError> {
    let today = resolve_today(today_override)?;
    let now = task_service::utc_now_iso();

    db.with_connection(|conn| {
        let mut task = task_queries::select_task_by_id(conn, task_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;
        let link = recurrence_queries::select_task_recurrence_by_task_id(conn, task_id)?
            .ok_or_else(|| {
                TaskServiceError::Validation("Only recurring occurrences can be skipped.".to_string())
            })?;

        let tx = conn.transaction()?;
        recurrence_queries::set_link_skipped(&tx, task_id, true)?;
        let rem_now = reminder_calculator::utc_now_iso();
        reminder_manager::soft_delete_reminders_for_task_on_conn(&tx, task_id, &rem_now)?;
        task.is_archived = true;
        task.deleted_at = Some(now.clone());
        task.updated_at = now.clone();
        task_queries::update_task_record(&tx, &task)?;
        task_service::record_activity(
            &tx,
            &task.id,
            "skipped",
            format!("Skipped occurrence for {}", link.occurrence_date),
            &now,
        )?;

        if let Some(mut rule) =
            recurrence_queries::select_recurrence_rule_by_id(&tx, &link.recurrence_rule_id)?
        {
            if rule.is_active && rule.status == RecurrenceStatus::Active {
                generate_occurrences_for_rule_on_conn(
                    &tx,
                    &mut rule,
                    today,
                    DEFAULT_ROLLING_WINDOW_DAYS,
                    &now,
                )?;
            } else {
                refresh_rule_next_occurrence_on_conn(&tx, &mut rule, today)?;
                rule.updated_at = now.clone();
                recurrence_queries::update_recurrence_rule(&tx, &rule)?;
            }
        }

        tx.commit()?;
        Ok(())
    })
}

pub fn reschedule_occurrence(
    db: &DatabaseState,
    input: RescheduleOccurrenceInput,
) -> Result<Task, TaskServiceError> {
    let next_due_date = task_service::validate_date_opt(input.due_date, "Due date")?;
    let next_due_time = match input.due_time {
        Some(opt) => Some(task_service::validate_time_opt(opt)?),
        None => None,
    };
    let now = task_service::utc_now_iso();

    db.with_connection(|conn| {
        let mut task = task_queries::select_task_by_id(conn, &input.task_id)?
            .ok_or_else(|| TaskServiceError::NotFound("Task not found.".to_string()))?;

        if let Some(due) = next_due_date {
            task.due_date = Some(due);
        }
        if let Some(time_opt) = next_due_time {
            task.due_time = time_opt;
        }
        task.updated_at = now.clone();

        let tx = conn.transaction()?;
        task_queries::update_task_record(&tx, &task)?;

        if let Some(link) = recurrence_queries::select_task_recurrence_by_task_id(&tx, &task.id)? {
            // Preserve link.occurrence_date for generator idempotency while marking modified!
            recurrence_queries::set_link_individually_modified(&tx, &task.id, true)?;
            if let Some(mut rule) =
                recurrence_queries::select_recurrence_rule_by_id(&tx, &link.recurrence_rule_id)?
            {
                let today = NaiveDate::parse_from_str(
                    &task_service::local_today_ymd(),
                    "%Y-%m-%d",
                )
                .expect("valid local today");
                refresh_rule_next_occurrence_on_conn(&tx, &mut rule, today)?;
                rule.updated_at = now.clone();
                recurrence_queries::update_recurrence_rule(&tx, &rule)?;
            }
        }

        task_service::record_activity(
            &tx,
            &task.id,
            "rescheduled",
            format!(
                "Rescheduled occurrence to {}",
                task.due_date.as_deref().unwrap_or("Unscheduled")
            ),
            &now,
        )?;

        let persisted = task_queries::select_task_by_id(&tx, &task.id)?
            .ok_or(TaskServiceError::Database)?;
        let rem_now = reminder_calculator::utc_now_iso();
        reminder_manager::recalculate_relative_reminders_for_task_on_conn(
            &tx,
            &persisted,
            &rem_now,
        )?;
        tx.commit()?;
        Ok(persisted)
    })
}

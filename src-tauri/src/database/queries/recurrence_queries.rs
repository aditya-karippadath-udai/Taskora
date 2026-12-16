use rusqlite::{params, Connection, OptionalExtension, Row};

use crate::models::{
    EndCondition, MonthlyPolicy, RecurrenceFrequency, RecurrenceRule, RecurrenceStatus,
    ReminderTemplate, TaskRecurrenceLink,
};

const RECURRENCE_RULE_COLUMNS: &str = "
    id,
    title_template,
    description_template,
    priority,
    project_id,
    section_id,
    due_time,
    estimated_duration,
    is_favorite,
    label_ids_json,
    subtasks_json,
    frequency,
    interval,
    start_date,
    end_date,
    max_occurrences,
    days_of_week,
    day_of_month,
    month_of_year,
    week_of_month,
    weekday_of_month,
    monthly_policy,
    end_condition,
    timezone,
    status,
    rule_summary,
    next_occurrence_date,
    last_generated_date,
    generated_count,
    is_active,
    default_reminders_json,
    created_at,
    updated_at,
    deleted_at
";

fn map_recurrence_rule_row(row: &Row<'_>) -> rusqlite::Result<RecurrenceRule> {
    let is_fav_int: i64 = row.get(8)?;
    let label_ids_json: String = row.get(9)?;
    let subtasks_json: String = row.get(10)?;
    let freq_str: String = row.get(11)?;
    let days_json: String = row.get::<_, Option<String>>(16)?.unwrap_or_else(|| "[]".to_string());
    let monthly_policy_str: String = row.get(21)?;
    let end_condition_str: String = row.get(22)?;
    let status_str: String = row.get(24)?;
    let is_active_int: i64 = row.get(29)?;
    let default_reminders_json: String = row.get(30)?;

    let label_ids: Vec<String> = serde_json::from_str(&label_ids_json).unwrap_or_default();
    let subtasks: Vec<String> = serde_json::from_str(&subtasks_json).unwrap_or_default();
    let days_of_week: Vec<i32> = serde_json::from_str(&days_json).unwrap_or_default();
    let default_reminders: Vec<ReminderTemplate> =
        serde_json::from_str(&default_reminders_json).unwrap_or_default();

    Ok(RecurrenceRule {
        id: row.get(0)?,
        title_template: row.get(1)?,
        description_template: row.get(2)?,
        priority: row.get(3)?,
        project_id: row.get(4)?,
        section_id: row.get(5)?,
        due_time: row.get(6)?,
        estimated_duration: row.get(7)?,
        is_favorite: is_fav_int != 0,
        label_ids,
        subtasks,
        frequency: RecurrenceFrequency::from_db(&freq_str),
        interval: row.get(12)?,
        start_date: row.get(13)?,
        end_date: row.get(14)?,
        max_occurrences: row.get(15)?,
        days_of_week,
        day_of_month: row.get(17)?,
        month_of_year: row.get(18)?,
        week_of_month: row.get(19)?,
        weekday_of_month: row.get(20)?,
        monthly_policy: MonthlyPolicy::from_db(&monthly_policy_str),
        end_condition: EndCondition::from_db(&end_condition_str),
        timezone: row.get(23)?,
        status: RecurrenceStatus::from_db(&status_str),
        rule_summary: row.get(25)?,
        next_occurrence_date: row.get(26)?,
        last_generated_date: row.get(27)?,
        generated_count: row.get(28)?,
        is_active: is_active_int != 0,
        default_reminders,
        created_at: row.get(31)?,
        updated_at: row.get(32)?,
        deleted_at: row.get(33)?,
    })
}

fn map_task_recurrence_link(row: &Row<'_>) -> rusqlite::Result<TaskRecurrenceLink> {
    let is_template_int: i64 = row.get(4)?;
    let is_skipped_int: i64 = row.get(5)?;
    let is_mod_int: i64 = row.get(6)?;

    Ok(TaskRecurrenceLink {
        task_id: row.get(0)?,
        recurrence_rule_id: row.get(1)?,
        occurrence_date: row.get(2)?,
        occurrence_index: row.get(3)?,
        is_template: is_template_int != 0,
        is_skipped: is_skipped_int != 0,
        is_individually_modified: is_mod_int != 0,
        generated_at: row.get(7)?,
    })
}

pub fn insert_recurrence_rule(conn: &Connection, rule: &RecurrenceRule) -> rusqlite::Result<()> {
    let label_ids_json = serde_json::to_string(&rule.label_ids).unwrap_or_else(|_| "[]".into());
    let subtasks_json = serde_json::to_string(&rule.subtasks).unwrap_or_else(|_| "[]".into());
    let days_json = serde_json::to_string(&rule.days_of_week).unwrap_or_else(|_| "[]".into());
    let default_reminders_json =
        serde_json::to_string(&rule.default_reminders).unwrap_or_else(|_| "[]".into());

    conn.execute(
        "
        INSERT INTO recurrence_rules (
            id, title_template, description_template, priority, project_id, section_id,
            due_time, estimated_duration, is_favorite, label_ids_json, subtasks_json,
            frequency, interval, start_date, end_date, max_occurrences,
            days_of_week, day_of_month, month_of_year, week_of_month, weekday_of_month,
            monthly_policy, end_condition, timezone, status, rule_summary,
            next_occurrence_date, last_generated_date, generated_count, is_active,
            default_reminders_json, created_at, updated_at, deleted_at
        ) VALUES (
            ?1, ?2, ?3, ?4, ?5, ?6,
            ?7, ?8, ?9, ?10, ?11,
            ?12, ?13, ?14, ?15, ?16,
            ?17, ?18, ?19, ?20, ?21,
            ?22, ?23, ?24, ?25, ?26,
            ?27, ?28, ?29, ?30,
            ?31, ?32, ?33, ?34
        )
        ",
        params![
            rule.id,
            rule.title_template,
            rule.description_template,
            rule.priority,
            rule.project_id,
            rule.section_id,
            rule.due_time,
            rule.estimated_duration,
            i32::from(rule.is_favorite),
            label_ids_json,
            subtasks_json,
            rule.frequency.as_str(),
            rule.interval,
            rule.start_date,
            rule.end_date,
            rule.max_occurrences,
            days_json,
            rule.day_of_month,
            rule.month_of_year,
            rule.week_of_month,
            rule.weekday_of_month,
            rule.monthly_policy.as_str(),
            rule.end_condition.as_str(),
            rule.timezone,
            rule.status.as_str(),
            rule.rule_summary,
            rule.next_occurrence_date,
            rule.last_generated_date,
            rule.generated_count,
            i32::from(rule.is_active),
            default_reminders_json,
            rule.created_at,
            rule.updated_at,
            rule.deleted_at,
        ],
    )?;

    Ok(())
}

pub fn update_recurrence_rule(conn: &Connection, rule: &RecurrenceRule) -> rusqlite::Result<()> {
    let label_ids_json = serde_json::to_string(&rule.label_ids).unwrap_or_else(|_| "[]".into());
    let subtasks_json = serde_json::to_string(&rule.subtasks).unwrap_or_else(|_| "[]".into());
    let days_json = serde_json::to_string(&rule.days_of_week).unwrap_or_else(|_| "[]".into());
    let default_reminders_json =
        serde_json::to_string(&rule.default_reminders).unwrap_or_else(|_| "[]".into());

    conn.execute(
        "
        UPDATE recurrence_rules
        SET title_template = ?2,
            description_template = ?3,
            priority = ?4,
            project_id = ?5,
            section_id = ?6,
            due_time = ?7,
            estimated_duration = ?8,
            is_favorite = ?9,
            label_ids_json = ?10,
            subtasks_json = ?11,
            frequency = ?12,
            interval = ?13,
            start_date = ?14,
            end_date = ?15,
            max_occurrences = ?16,
            days_of_week = ?17,
            day_of_month = ?18,
            month_of_year = ?19,
            week_of_month = ?20,
            weekday_of_month = ?21,
            monthly_policy = ?22,
            end_condition = ?23,
            timezone = ?24,
            status = ?25,
            rule_summary = ?26,
            next_occurrence_date = ?27,
            last_generated_date = ?28,
            generated_count = ?29,
            is_active = ?30,
            default_reminders_json = ?31,
            updated_at = ?32,
            deleted_at = ?33
        WHERE id = ?1
        ",
        params![
            rule.id,
            rule.title_template,
            rule.description_template,
            rule.priority,
            rule.project_id,
            rule.section_id,
            rule.due_time,
            rule.estimated_duration,
            i32::from(rule.is_favorite),
            label_ids_json,
            subtasks_json,
            rule.frequency.as_str(),
            rule.interval,
            rule.start_date,
            rule.end_date,
            rule.max_occurrences,
            days_json,
            rule.day_of_month,
            rule.month_of_year,
            rule.week_of_month,
            rule.weekday_of_month,
            rule.monthly_policy.as_str(),
            rule.end_condition.as_str(),
            rule.timezone,
            rule.status.as_str(),
            rule.rule_summary,
            rule.next_occurrence_date,
            rule.last_generated_date,
            rule.generated_count,
            i32::from(rule.is_active),
            default_reminders_json,
            rule.updated_at,
            rule.deleted_at,
        ],
    )?;

    Ok(())
}

pub fn select_recurrence_rule_by_id(
    conn: &Connection,
    id: &str,
) -> rusqlite::Result<Option<RecurrenceRule>> {
    let sql = format!("SELECT {RECURRENCE_RULE_COLUMNS} FROM recurrence_rules WHERE id = ?1");
    conn.query_row(&sql, params![id], map_recurrence_rule_row)
        .optional()
}

pub fn select_recurrence_rules(
    conn: &Connection,
    include_inactive: bool,
) -> rusqlite::Result<Vec<RecurrenceRule>> {
    let where_clause = if include_inactive {
        "WHERE deleted_at IS NULL"
    } else {
        "WHERE deleted_at IS NULL AND is_active = 1 AND status = 'active'"
    };
    let sql = format!(
        "SELECT {RECURRENCE_RULE_COLUMNS}
         FROM recurrence_rules
         {where_clause}
         ORDER BY created_at DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_recurrence_rule_row)?;
    rows.collect()
}

pub fn insert_task_recurrence_link(
    conn: &Connection,
    link: &TaskRecurrenceLink,
) -> rusqlite::Result<()> {
    conn.execute(
        "
        INSERT INTO task_recurrence (
            task_id, recurrence_rule_id, occurrence_date, occurrence_index,
            is_template, is_skipped, is_individually_modified, generated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
        ",
        params![
            link.task_id,
            link.recurrence_rule_id,
            link.occurrence_date,
            link.occurrence_index,
            i32::from(link.is_template),
            i32::from(link.is_skipped),
            i32::from(link.is_individually_modified),
            link.generated_at,
        ],
    )?;
    Ok(())
}

pub fn select_task_recurrence_by_task_id(
    conn: &Connection,
    task_id: &str,
) -> rusqlite::Result<Option<TaskRecurrenceLink>> {
    conn.query_row(
        "SELECT task_id, recurrence_rule_id, occurrence_date, occurrence_index,
                is_template, is_skipped, is_individually_modified, generated_at
         FROM task_recurrence
         WHERE task_id = ?1",
        params![task_id],
        map_task_recurrence_link,
    )
    .optional()
}

pub fn select_task_recurrence_by_rule_and_date(
    conn: &Connection,
    rule_id: &str,
    occurrence_date: &str,
) -> rusqlite::Result<Option<TaskRecurrenceLink>> {
    conn.query_row(
        "SELECT task_id, recurrence_rule_id, occurrence_date, occurrence_index,
                is_template, is_skipped, is_individually_modified, generated_at
         FROM task_recurrence
         WHERE recurrence_rule_id = ?1 AND occurrence_date = ?2",
        params![rule_id, occurrence_date],
        map_task_recurrence_link,
    )
    .optional()
}

pub fn select_links_for_rule(
    conn: &Connection,
    rule_id: &str,
) -> rusqlite::Result<Vec<TaskRecurrenceLink>> {
    let mut stmt = conn.prepare(
        "SELECT task_id, recurrence_rule_id, occurrence_date, occurrence_index,
                is_template, is_skipped, is_individually_modified, generated_at
         FROM task_recurrence
         WHERE recurrence_rule_id = ?1
         ORDER BY occurrence_date ASC, occurrence_index ASC",
    )?;
    let rows = stmt.query_map(params![rule_id], map_task_recurrence_link)?;
    rows.collect()
}

pub fn set_link_individually_modified(
    conn: &Connection,
    task_id: &str,
    modified: bool,
) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE task_recurrence SET is_individually_modified = ?2 WHERE task_id = ?1",
        params![task_id, i32::from(modified)],
    )?;
    Ok(())
}

pub fn set_link_skipped(
    conn: &Connection,
    task_id: &str,
    skipped: bool,
) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE task_recurrence SET is_skipped = ?2 WHERE task_id = ?1",
        params![task_id, i32::from(skipped)],
    )?;
    Ok(())
}

pub fn reassign_link_rule(
    conn: &Connection,
    task_id: &str,
    new_rule_id: &str,
    new_index: i32,
) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE task_recurrence
         SET recurrence_rule_id = ?2, occurrence_index = ?3
         WHERE task_id = ?1",
        params![task_id, new_rule_id, new_index],
    )?;
    conn.execute(
        "UPDATE tasks SET recurrence_rule_id = ?2 WHERE id = ?1",
        params![task_id, new_rule_id],
    )?;
    Ok(())
}

pub fn select_max_occurrence_index(conn: &Connection, rule_id: &str) -> rusqlite::Result<i32> {
    let max_idx: Option<i32> = conn.query_row(
        "SELECT MAX(occurrence_index) FROM task_recurrence WHERE recurrence_rule_id = ?1",
        params![rule_id],
        |row| row.get(0),
    )?;
    Ok(max_idx.unwrap_or(0))
}

pub fn count_rule_links(conn: &Connection, rule_id: &str) -> rusqlite::Result<i32> {
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM task_recurrence WHERE recurrence_rule_id = ?1",
        params![rule_id],
        |row| row.get(0),
    )?;
    Ok(count as i32)
}

use chrono::{DateTime, Datelike, Duration, Local, NaiveDate, NaiveTime, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use thiserror::Error;

use crate::database::{DatabaseError, DatabaseState};
use crate::models::{ProductivitySettings, UpdateProductivitySettingsInput};

#[derive(Debug, Error)]
pub enum AnalyticsServiceError {
    #[error("{0}")]
    Validation(String),
    #[error("{0}")]
    NotFound(String),
    #[error("A database error occurred while computing productivity analytics.")]
    Database,
}

impl From<DatabaseError> for AnalyticsServiceError {
    fn from(_: DatabaseError) -> Self {
        AnalyticsServiceError::Database
    }
}

impl From<rusqlite::Error> for AnalyticsServiceError {
    fn from(_: rusqlite::Error) -> Self {
        AnalyticsServiceError::Database
    }
}

#[derive(Debug, Clone)]
pub struct AnalyticsTaskRow {
    pub id: String,
    pub priority: i32,
    pub status: String,
    pub due_date: Option<String>,
    pub estimated_duration: Option<i32>,
    pub parent_task_id: Option<String>,
    pub project_id: Option<String>,
    pub section_id: Option<String>,
    pub created_local_date: Option<NaiveDate>,
    pub completed_local_date: Option<NaiveDate>,
    pub deleted_at: Option<String>,
    pub has_active_children: bool,
    pub is_template: bool,
    pub project_is_archived: bool,
}

impl AnalyticsTaskRow {
    pub fn is_completed(&self) -> bool {
        self.status == "completed" && self.completed_local_date.is_some()
    }

    pub fn is_active(&self) -> bool {
        self.status == "todo"
    }

    pub fn is_countable(&self, count_subtasks: bool) -> bool {
        if count_subtasks {
            !self.has_active_children
        } else {
            self.parent_task_id.is_none()
        }
    }
}

pub fn utc_now_iso() -> String {
    Utc::now().to_rfc3339()
}

pub fn parse_ymd(raw: &str, label: &str) -> Result<NaiveDate, AnalyticsServiceError> {
    NaiveDate::parse_from_str(raw.trim(), "%Y-%m-%d")
        .map_err(|_| AnalyticsServiceError::Validation(format!("{label} must be a valid YYYY-MM-DD date.")))
}

pub fn parse_timestamp_to_local_date(ts: &str) -> Option<NaiveDate> {
    let trimmed = ts.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        return Some(dt.with_timezone(&Local).date_naive());
    }
    if trimmed.len() >= 10 {
        if let Ok(d) = NaiveDate::parse_from_str(&trimmed[..10], "%Y-%m-%d") {
            return Some(d);
        }
    }
    None
}

pub fn effective_local_today(
    daily_reset_time: &str,
    today_override: Option<&str>,
) -> Result<NaiveDate, AnalyticsServiceError> {
    if let Some(raw) = today_override.map(str::trim).filter(|s| !s.is_empty()) {
        return parse_ymd(raw, "Today date");
    }
    let now_local = Local::now();
    let reset = NaiveTime::parse_from_str(daily_reset_time.trim(), "%H:%M")
        .unwrap_or_else(|_| NaiveTime::from_hms_opt(0, 0, 0).expect("midnight"));
    if now_local.time() < reset {
        Ok(now_local.date_naive() - Duration::days(1))
    } else {
        Ok(now_local.date_naive())
    }
}

pub fn start_of_week(date: NaiveDate, first_day_of_week: i32) -> NaiveDate {
    let current = date.weekday().number_from_monday() as i32; // 1=Mon..7=Sun
    let target = first_day_of_week.clamp(1, 7);
    let diff = (current - target + 7) % 7;
    date - Duration::days(i64::from(diff))
}

pub fn start_of_month(date: NaiveDate) -> NaiveDate {
    NaiveDate::from_ymd_opt(date.year(), date.month(), 1).unwrap_or(date)
}

pub fn end_of_month(date: NaiveDate) -> NaiveDate {
    let (next_year, next_month) = if date.month() == 12 {
        (date.year() + 1, 1)
    } else {
        (date.year(), date.month() + 1)
    };
    NaiveDate::from_ymd_opt(next_year, next_month, 1)
        .map(|d| d - Duration::days(1))
        .unwrap_or(date)
}

pub fn round_one_decimal(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}

pub fn load_productivity_settings(conn: &Connection) -> Result<ProductivitySettings, AnalyticsServiceError> {
    let existing = conn
        .query_row(
            "SELECT id, first_day_of_week, daily_reset_time, default_date_range,
                    preferred_chart_type, count_subtasks_in_goals, include_archived_projects,
                    exclude_deleted_tasks, streak_daily_target, streak_count_non_working_days,
                    streak_working_days_json, updated_at
             FROM productivity_settings
             WHERE id = 'default'",
            [],
            |row| {
                let working_json: String = row.get(10)?;
                let working_days: Vec<i32> = serde_json::from_str(&working_json)
                    .unwrap_or_else(|_| vec![1, 2, 3, 4, 5]);
                Ok(ProductivitySettings {
                    id: row.get(0)?,
                    first_day_of_week: row.get(1)?,
                    daily_reset_time: row.get(2)?,
                    default_date_range: row.get(3)?,
                    preferred_chart_type: row.get(4)?,
                    count_subtasks_in_goals: row.get::<_, i64>(5)? != 0,
                    include_archived_projects: row.get::<_, i64>(6)? != 0,
                    exclude_deleted_tasks: row.get::<_, i64>(7)? != 0,
                    streak_daily_target: row.get(8)?,
                    streak_count_non_working_days: row.get::<_, i64>(9)? != 0,
                    streak_working_days: working_days,
                    updated_at: row.get(11)?,
                })
            },
        )
        .optional()?;

    if let Some(settings) = existing {
        return Ok(settings);
    }

    let now = utc_now_iso();
    conn.execute(
        "INSERT OR IGNORE INTO productivity_settings (id, updated_at) VALUES ('default', ?1)",
        params![now],
    )?;

    Ok(ProductivitySettings {
        id: "default".to_string(),
        first_day_of_week: 1,
        daily_reset_time: "00:00".to_string(),
        default_date_range: "30d".to_string(),
        preferred_chart_type: "bar".to_string(),
        count_subtasks_in_goals: false,
        include_archived_projects: false,
        exclude_deleted_tasks: true,
        streak_daily_target: 1,
        streak_count_non_working_days: true,
        streak_working_days: vec![1, 2, 3, 4, 5],
        updated_at: now,
    })
}

pub fn update_productivity_settings(
    db: &DatabaseState,
    input: UpdateProductivitySettingsInput,
) -> Result<ProductivitySettings, AnalyticsServiceError> {
    db.with_connection(|conn| {
        let mut settings = load_productivity_settings(conn)?;
        let prev_streak_target = settings.streak_daily_target;

        if let Some(fdow) = input.first_day_of_week {
            if !(1..=7).contains(&fdow) {
                return Err(AnalyticsServiceError::Validation(
                    "First day of week must be between 1 (Monday) and 7 (Sunday).".to_string(),
                ));
            }
            settings.first_day_of_week = fdow;
        }

        if let Some(reset) = input.daily_reset_time {
            let trimmed = reset.trim().to_string();
            NaiveTime::parse_from_str(&trimmed, "%H:%M").map_err(|_| {
                AnalyticsServiceError::Validation(
                    "Daily reset time must be in 24-hour HH:MM format.".to_string(),
                )
            })?;
            settings.daily_reset_time = trimmed;
        }

        if let Some(range) = input.default_date_range {
            match range.as_str() {
                "7d" | "30d" | "90d" | "6m" | "12m" => settings.default_date_range = range,
                _ => {
                    return Err(AnalyticsServiceError::Validation(
                        "Default date range must be 7d, 30d, 90d, 6m, or 12m.".to_string(),
                    ))
                }
            }
        }

        if let Some(chart) = input.preferred_chart_type {
            match chart.as_str() {
                "bar" | "line" | "area" => settings.preferred_chart_type = chart,
                _ => {
                    return Err(AnalyticsServiceError::Validation(
                        "Preferred chart type must be bar, line, or area.".to_string(),
                    ))
                }
            }
        }

        if let Some(val) = input.count_subtasks_in_goals {
            settings.count_subtasks_in_goals = val;
        }
        if let Some(val) = input.include_archived_projects {
            settings.include_archived_projects = val;
        }
        if let Some(val) = input.exclude_deleted_tasks {
            settings.exclude_deleted_tasks = val;
        }
        if let Some(target) = input.streak_daily_target {
            if target < 1 || target > 500 {
                return Err(AnalyticsServiceError::Validation(
                    "Streak daily target must be between 1 and 500 tasks.".to_string(),
                ));
            }
            settings.streak_daily_target = target;
        }
        if let Some(val) = input.streak_count_non_working_days {
            settings.streak_count_non_working_days = val;
        }
        if let Some(days) = input.streak_working_days {
            let mut normalized: Vec<i32> = days.into_iter().filter(|d| (1..=7).contains(d)).collect();
            normalized.sort_unstable();
            normalized.dedup();
            if normalized.is_empty() {
                return Err(AnalyticsServiceError::Validation(
                    "Select at least one working day for streak schedules.".to_string(),
                ));
            }
            settings.streak_working_days = normalized;
        }

        let now = utc_now_iso();
        settings.updated_at = now.clone();
        let working_json =
            serde_json::to_string(&settings.streak_working_days).unwrap_or_else(|_| "[1,2,3,4,5]".to_string());

        let tx = conn.transaction()?;
        tx.execute(
            "INSERT INTO productivity_settings (
                id, first_day_of_week, daily_reset_time, default_date_range,
                preferred_chart_type, count_subtasks_in_goals, include_archived_projects,
                exclude_deleted_tasks, streak_daily_target, streak_count_non_working_days,
                streak_working_days_json, updated_at
             ) VALUES ('default', ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
             ON CONFLICT(id) DO UPDATE SET
                first_day_of_week = excluded.first_day_of_week,
                daily_reset_time = excluded.daily_reset_time,
                default_date_range = excluded.default_date_range,
                preferred_chart_type = excluded.preferred_chart_type,
                count_subtasks_in_goals = excluded.count_subtasks_in_goals,
                include_archived_projects = excluded.include_archived_projects,
                exclude_deleted_tasks = excluded.exclude_deleted_tasks,
                streak_daily_target = excluded.streak_daily_target,
                streak_count_non_working_days = excluded.streak_count_non_working_days,
                streak_working_days_json = excluded.streak_working_days_json,
                updated_at = excluded.updated_at",
            params![
                settings.first_day_of_week,
                settings.daily_reset_time,
                settings.default_date_range,
                settings.preferred_chart_type,
                i32::from(settings.count_subtasks_in_goals),
                i32::from(settings.include_archived_projects),
                i32::from(settings.exclude_deleted_tasks),
                settings.streak_daily_target,
                i32::from(settings.streak_count_non_working_days),
                working_json,
                settings.updated_at,
            ],
        )?;

        // Preserve historical streak daily target so editing target today does not rewrite history.
        if settings.streak_daily_target != prev_streak_target {
            let effective_today = effective_local_today(
                &settings.daily_reset_time,
                input.today_date.as_deref(),
            )?;
            let today_ymd = effective_today.format("%Y-%m-%d").to_string();
            let has_prior: i64 = tx.query_row(
                "SELECT COUNT(*) FROM streak_target_history WHERE effective_date < ?1",
                params![today_ymd],
                |row| row.get(0),
            )?;
            if has_prior == 0 {
                tx.execute(
                    "INSERT OR IGNORE INTO streak_target_history (effective_date, daily_target, updated_at)
                     VALUES ('1970-01-01', ?1, ?2)",
                    params![prev_streak_target, now],
                )?;
            }
            tx.execute(
                "INSERT INTO streak_target_history (effective_date, daily_target, updated_at)
                 VALUES (?1, ?2, ?3)
                 ON CONFLICT(effective_date) DO UPDATE SET
                    daily_target = excluded.daily_target,
                    updated_at = excluded.updated_at",
                params![today_ymd, settings.streak_daily_target, now],
            )?;
        }

        tx.commit()?;
        Ok(settings)
    })
}

pub fn load_analytics_tasks(
    conn: &Connection,
    settings: &ProductivitySettings,
    project_id_filter: Option<&str>,
) -> Result<Vec<AnalyticsTaskRow>, AnalyticsServiceError> {
    let mut sql = String::from(
        "SELECT
            t.id,
            t.priority,
            t.status,
            t.due_date,
            t.estimated_duration,
            t.parent_task_id,
            t.project_id,
            t.section_id,
            t.created_at,
            t.completed_at,
            t.deleted_at,
            EXISTS(
                SELECT 1 FROM tasks c
                WHERE c.parent_task_id = t.id AND c.deleted_at IS NULL
            ) AS has_active_children,
            COALESCE((
                SELECT tr.is_template FROM task_recurrence tr WHERE tr.task_id = t.id
            ), 0) AS is_template,
            COALESCE(p.is_archived, 0) AS project_is_archived
         FROM tasks t
         LEFT JOIN projects p ON p.id = t.project_id
         WHERE 1 = 1",
    );

    if settings.exclude_deleted_tasks {
        sql.push_str(" AND t.deleted_at IS NULL");
    }
    if !settings.include_archived_projects {
        sql.push_str(" AND (t.project_id IS NULL OR COALESCE(p.is_archived, 0) = 0)");
    }

    let mut rows_out = Vec::new();
    let mut push_row = |row: &rusqlite::Row<'_>| -> rusqlite::Result<()> {
        let created_raw: String = row.get(8)?;
        let completed_raw: Option<String> = row.get(9)?;
        let is_template = row.get::<_, i64>(12)? != 0;
        if is_template {
            return Ok(());
        }
        rows_out.push(AnalyticsTaskRow {
            id: row.get(0)?,
            priority: row.get(1)?,
            status: row.get(2)?,
            due_date: row.get(3)?,
            estimated_duration: row.get(4)?,
            parent_task_id: row.get(5)?,
            project_id: row.get(6)?,
            section_id: row.get(7)?,
            created_local_date: parse_timestamp_to_local_date(&created_raw),
            completed_local_date: completed_raw.as_deref().and_then(parse_timestamp_to_local_date),
            deleted_at: row.get(10)?,
            has_active_children: row.get::<_, i64>(11)? != 0,
            is_template,
            project_is_archived: row.get::<_, i64>(13)? != 0,
        });
        Ok(())
    };

    if let Some(pid) = project_id_filter {
        sql.push_str(" AND t.project_id = ?1");
        let mut stmt = conn.prepare(&sql)?;
        let mut rows = stmt.query(params![pid])?;
        while let Some(row) = rows.next()? {
            push_row(row)?;
        }
    } else {
        let mut stmt = conn.prepare(&sql)?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            push_row(row)?;
        }
    }

    Ok(rows_out)
}

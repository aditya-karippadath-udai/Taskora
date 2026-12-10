use std::collections::{BTreeSet, HashMap};

use chrono::NaiveDate;
use rusqlite::{params, types::ToSql, Connection};

use crate::database::queries::{label_queries, project_queries, section_queries, task_queries};
use crate::models::{
    DateCondition, DurationOperator, ParsedSearchQuery, SearchCondition, SearchLabelHit,
    SearchProjectHit, SearchSectionHit, SearchTaskHit, Task,
};
use crate::services::search::query_validator::{resolve_date_bounds, DateSqlResolution};

pub struct SqlBuilder {
    params: Vec<Box<dyn ToSql>>,
}

impl SqlBuilder {
    pub fn new() -> Self {
        Self { params: Vec::new() }
    }

    pub fn push_string(&mut self, value: String) -> String {
        self.params.push(Box::new(value));
        format!("?{}", self.params.len())
    }

    pub fn push_i32(&mut self, value: i32) -> String {
        self.params.push(Box::new(value));
        format!("?{}", self.params.len())
    }

    pub fn push_i64(&mut self, value: i64) -> String {
        self.params.push(Box::new(value));
        format!("?{}", self.params.len())
    }

    pub fn as_refs(&self) -> Vec<&dyn ToSql> {
        self.params.iter().map(|b| b.as_ref()).collect()
    }
}

pub fn escape_like(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '\\' => out.push_str("\\\\"),
            '%' => out.push_str("\\%"),
            '_' => out.push_str("\\_"),
            _ => out.push(ch),
        }
    }
    out
}

pub fn fts5_available(conn: &Connection) -> bool {
    conn.query_row(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'tasks_fts'",
        [],
        |row| row.get::<_, i64>(0),
    )
    .map(|count| count > 0)
    .unwrap_or(false)
}

pub fn build_fts5_match_literal(term: &str) -> String {
    let sanitized = term.replace('"', "\"\"");
    format!("\"{sanitized}\"")
}

pub fn date_condition_to_sql(
    expr: &str,
    cond: &DateCondition,
    today: NaiveDate,
    builder: &mut SqlBuilder,
    is_due_field: bool,
) -> String {
    match resolve_date_bounds(cond, today) {
        DateSqlResolution::IsNull => format!("({expr} IS NULL)"),
        DateSqlResolution::Eq(ymd) => {
            let p = builder.push_string(ymd);
            format!("({expr} = {p})")
        }
        DateSqlResolution::Lt(ymd) => {
            let p = builder.push_string(ymd);
            format!("({expr} IS NOT NULL AND {expr} < {p})")
        }
        DateSqlResolution::Gt(ymd) => {
            let p = builder.push_string(ymd);
            format!("({expr} IS NOT NULL AND {expr} > {p})")
        }
        DateSqlResolution::OverdueBefore(cutoff) => {
            let p = builder.push_string(cutoff);
            if is_due_field {
                format!("(t.status = 'todo' AND {expr} IS NOT NULL AND {expr} < {p})")
            } else {
                format!("({expr} IS NOT NULL AND {expr} < {p})")
            }
        }
        DateSqlResolution::Between(start, end) => {
            let ps = builder.push_string(start);
            let pe = builder.push_string(end);
            format!("({expr} IS NOT NULL AND {expr} >= {ps} AND {expr} <= {pe})")
        }
    }
}

pub fn compile_search_condition(
    node: &SearchCondition,
    today: NaiveDate,
    search_in_descriptions: bool,
    use_fts5: bool,
    builder: &mut SqlBuilder,
) -> String {
    match node {
        SearchCondition::Text(term) => {
            let like_p = builder.push_string(format!("%{}%", escape_like(&term.to_ascii_lowercase())));
            let desc_part = if search_in_descriptions {
                format!(" OR LOWER(COALESCE(t.description, '')) LIKE {like_p} ESCAPE '\\'")
            } else {
                String::new()
            };
            let fts_part = if use_fts5 && term.len() >= 2 && term.chars().all(|c| c.is_alphanumeric() || c == '_' || c == '-') {
                let fts_p = builder.push_string(format!("{}*", build_fts5_match_literal(term)));
                format!(" OR t.id IN (SELECT task_id FROM tasks_fts WHERE tasks_fts MATCH {fts_p})")
            } else {
                String::new()
            };
            format!(
                "(LOWER(t.title) LIKE {like_p} ESCAPE '\\'{desc_part}{fts_part} OR LOWER(t.id) LIKE {like_p} ESCAPE '\\' OR EXISTS (SELECT 1 FROM projects p WHERE p.id = t.project_id AND p.deleted_at IS NULL AND LOWER(p.name) LIKE {like_p} ESCAPE '\\') OR EXISTS (SELECT 1 FROM sections s WHERE s.id = t.section_id AND LOWER(s.name) LIKE {like_p} ESCAPE '\\') OR EXISTS (SELECT 1 FROM task_labels tl INNER JOIN labels l ON l.id = tl.label_id WHERE tl.task_id = t.id AND LOWER(l.name) LIKE {like_p} ESCAPE '\\'))"
            )
        }
        SearchCondition::Phrase(phrase) => {
            let like_p = builder.push_string(format!("%{}%", escape_like(&phrase.to_ascii_lowercase())));
            let desc_part = if search_in_descriptions {
                format!(" OR LOWER(COALESCE(t.description, '')) LIKE {like_p} ESCAPE '\\'")
            } else {
                String::new()
            };
            format!(
                "(LOWER(t.title) LIKE {like_p} ESCAPE '\\'{desc_part} OR EXISTS (SELECT 1 FROM projects p WHERE p.id = t.project_id AND p.deleted_at IS NULL AND LOWER(p.name) LIKE {like_p} ESCAPE '\\') OR EXISTS (SELECT 1 FROM sections s WHERE s.id = t.section_id AND LOWER(s.name) LIKE {like_p} ESCAPE '\\') OR EXISTS (SELECT 1 FROM task_labels tl INNER JOIN labels l ON l.id = tl.label_id WHERE tl.task_id = t.id AND LOWER(l.name) LIKE {like_p} ESCAPE '\\'))"
            )
        }
        SearchCondition::ExcludeText(term) => {
            let like_p = builder.push_string(format!("%{}%", escape_like(&term.to_ascii_lowercase())));
            let desc_part = if search_in_descriptions {
                format!(" OR LOWER(COALESCE(t.description, '')) LIKE {like_p} ESCAPE '\\'")
            } else {
                String::new()
            };
            format!(
                "NOT (LOWER(t.title) LIKE {like_p} ESCAPE '\\'{desc_part})"
            )
        }
        SearchCondition::Priority(p) => {
            let pp = builder.push_i32(*p);
            format!("(t.priority = {pp})")
        }
        SearchCondition::Status(status) => match status.as_str() {
            "active" => "(t.status = 'todo' AND t.is_archived = 0)".to_string(),
            "completed" => "(t.status = 'completed')".to_string(),
            "overdue" => {
                let today_p = builder.push_string(today.format("%Y-%m-%d").to_string());
                format!("(t.status = 'todo' AND t.due_date IS NOT NULL AND t.due_date < {today_p})")
            }
            "archived" => "(t.is_archived = 1)".to_string(),
            _ => "(1 = 1)".to_string(),
        },
        SearchCondition::DueDate(cond) => date_condition_to_sql("t.due_date", cond, today, builder, true),
        SearchCondition::Project(name) => {
            let trimmed = name.trim().to_ascii_lowercase();
            if trimmed == "inbox" || trimmed == "none" {
                "(t.project_id IS NULL)".to_string()
            } else {
                let p = builder.push_string(format!("%{}%", escape_like(&trimmed)));
                format!(
                    "EXISTS (SELECT 1 FROM projects p WHERE p.id = t.project_id AND p.deleted_at IS NULL AND LOWER(p.name) LIKE {p} ESCAPE '\\')"
                )
            }
        }
        SearchCondition::Section(name) => {
            let trimmed = name.trim().to_ascii_lowercase();
            if trimmed == "none" || trimmed == "unsectioned" {
                "(t.section_id IS NULL)".to_string()
            } else {
                let p = builder.push_string(format!("%{}%", escape_like(&trimmed)));
                format!(
                    "EXISTS (SELECT 1 FROM sections s WHERE s.id = t.section_id AND LOWER(s.name) LIKE {p} ESCAPE '\\')"
                )
            }
        }
        SearchCondition::Label(name) => {
            let trimmed = name.trim().to_ascii_lowercase();
            if trimmed == "none" {
                "NOT EXISTS (SELECT 1 FROM task_labels tl WHERE tl.task_id = t.id)".to_string()
            } else {
                let p = builder.push_string(format!("%{}%", escape_like(&trimmed)));
                format!(
                    "EXISTS (SELECT 1 FROM task_labels tl INNER JOIN labels l ON l.id = tl.label_id WHERE tl.task_id = t.id AND LOWER(l.name) LIKE {p} ESCAPE '\\')"
                )
            }
        }
        SearchCondition::Recurring(val) => {
            if *val {
                "(t.is_recurring = 1)".to_string()
            } else {
                "(t.is_recurring = 0)".to_string()
            }
        }
        SearchCondition::HasReminder(val) => {
            let exists_sql = "EXISTS (SELECT 1 FROM reminders r WHERE r.task_id = t.id AND r.deleted_at IS NULL AND r.is_enabled = 1 AND r.status IN ('scheduled', 'snoozed'))";
            if *val {
                exists_sql.to_string()
            } else {
                format!("NOT {exists_sql}")
            }
        }
        SearchCondition::Favorite(val) => {
            if *val {
                "(t.is_favorite = 1)".to_string()
            } else {
                "(t.is_favorite = 0)".to_string()
            }
        }
        SearchCondition::Duration(dur) => {
            let mins_p = builder.push_i32(dur.minutes);
            let op_sql = match dur.op {
                DurationOperator::Eq => "=",
                DurationOperator::Gt => ">",
                DurationOperator::Gte => ">=",
                DurationOperator::Lt => "<",
                DurationOperator::Lte => "<=",
            };
            format!("(t.estimated_duration IS NOT NULL AND t.estimated_duration {op_sql} {mins_p})")
        }
        SearchCondition::Created(cond) => {
            date_condition_to_sql("date(t.created_at, 'localtime')", cond, today, builder, false)
        }
        SearchCondition::Completed(cond) => {
            let clause = date_condition_to_sql(
                "date(t.completed_at, 'localtime')",
                cond,
                today,
                builder,
                false,
            );
            match cond {
                DateCondition::None => clause,
                _ => format!("(t.status = 'completed' AND t.completed_at IS NOT NULL AND {clause})"),
            }
        }
        SearchCondition::And(items) => {
            if items.is_empty() {
                return "(1 = 1)".to_string();
            }
            let compiled: Vec<String> = items
                .iter()
                .map(|c| compile_search_condition(c, today, search_in_descriptions, use_fts5, builder))
                .collect();
            format!("({})", compiled.join(" AND "))
        }
        SearchCondition::Or(items) => {
            if items.is_empty() {
                return "(1 = 0)".to_string();
            }
            let compiled: Vec<String> = items
                .iter()
                .map(|c| compile_search_condition(c, today, search_in_descriptions, use_fts5, builder))
                .collect();
            format!("({})", compiled.join(" OR "))
        }
        SearchCondition::Not(inner) => {
            let compiled =
                compile_search_condition(inner, today, search_in_descriptions, use_fts5, builder);
            format!("(NOT {compiled})")
        }
    }
}

pub fn execute_task_search(
    conn: &Connection,
    parsed: &ParsedSearchQuery,
    today: NaiveDate,
    include_completed: bool,
    search_in_descriptions: bool,
    limit: i64,
    offset: i64,
) -> rusqlite::Result<(Vec<SearchTaskHit>, i64, bool)> {
    let mut conditions = vec!["t.deleted_at IS NULL".to_string()];
    let mut builder = SqlBuilder::new();
    let has_explicit_status = parsed
        .operators_detected
        .iter()
        .any(|op| op == "status" || op == "completed");
    let has_overdue_due = parsed
        .ast
        .as_ref()
        .map(ast_contains_overdue_due)
        .unwrap_or(false);

    if !include_completed && !has_explicit_status && !has_overdue_due {
        conditions.push("t.status = 'todo'".to_string());
    }

    let use_fts5 = fts5_available(conn);
    if let Some(ref ast) = parsed.ast {
        conditions.push(compile_search_condition(
            ast,
            today,
            search_in_descriptions,
            use_fts5,
            &mut builder,
        ));
    }

    let where_clause = conditions.join(" AND ");
    let count_sql = format!("SELECT COUNT(*) FROM tasks t WHERE {where_clause}");
    let total_count: i64 = {
        let refs = builder.as_refs();
        conn.query_row(&count_sql, refs.as_slice(), |row| row.get(0))?
    };

    let clamped_limit = limit.clamp(1, 500);
    let clamped_offset = offset.max(0);
    let limit_p = builder.push_i64(clamped_limit);
    let offset_p = builder.push_i64(clamped_offset);

    let data_sql = format!(
        "SELECT {}
         FROM tasks t
         WHERE {where_clause}
         ORDER BY
           CASE WHEN t.status = 'todo' THEN 0 ELSE 1 END ASC,
           t.priority ASC,
           CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END ASC,
           t.due_date ASC,
           t.updated_at DESC
         LIMIT {limit_p} OFFSET {offset_p}",
        task_queries::TASK_SELECT_COLUMNS
    );

    let tasks = {
        let refs = builder.as_refs();
        let mut stmt = conn.prepare(&data_sql)?;
        let rows = stmt.query_map(refs.as_slice(), task_queries::map_task_row)?;
        let collected: rusqlite::Result<Vec<Task>> = rows.collect();
        task_queries::attach_labels_batch(conn, collected?)?
    };

    let hits = hydrate_search_task_hits(conn, tasks, &parsed.highlight_terms, &parsed.operators_detected)?;
    let has_more = clamped_offset + (hits.len() as i64) < total_count;
    Ok((hits, total_count, has_more))
}

fn ast_contains_overdue_due(node: &SearchCondition) -> bool {
    match node {
        SearchCondition::DueDate(DateCondition::Overdue | DateCondition::OverdueMoreThanDays { .. }) => true,
        SearchCondition::And(items) | SearchCondition::Or(items) => {
            items.iter().any(ast_contains_overdue_due)
        }
        SearchCondition::Not(inner) => ast_contains_overdue_due(inner),
        _ => false,
    }
}

pub fn hydrate_search_task_hits(
    conn: &Connection,
    tasks: Vec<Task>,
    highlight_terms: &[String],
    operators_detected: &[String],
) -> rusqlite::Result<Vec<SearchTaskHit>> {
    if tasks.is_empty() {
        return Ok(Vec::new());
    }

    let project_ids: Vec<String> = tasks
        .iter()
        .filter_map(|t| t.project_id.clone())
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    let section_ids: Vec<String> = tasks
        .iter()
        .filter_map(|t| t.section_id.clone())
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    let task_ids: Vec<String> = tasks.iter().map(|t| t.id.clone()).collect();

    let mut project_map: HashMap<String, (String, String)> = HashMap::new();
    for chunk in project_ids.chunks(400) {
        let placeholders = (1..=chunk.len())
            .map(|idx| format!("?{idx}"))
            .collect::<Vec<_>>()
            .join(", ");
        let sql = format!(
            "SELECT id, name, color FROM projects WHERE id IN ({placeholders}) AND deleted_at IS NULL"
        );
        let refs: Vec<&dyn ToSql> = chunk.iter().map(|id| id as &dyn ToSql).collect();
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map(refs.as_slice(), |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        })?;
        for row in rows {
            let (id, name, color) = row?;
            project_map.insert(id, (name, color));
        }
    }

    let mut section_map: HashMap<String, String> = HashMap::new();
    for chunk in section_ids.chunks(400) {
        let placeholders = (1..=chunk.len())
            .map(|idx| format!("?{idx}"))
            .collect::<Vec<_>>()
            .join(", ");
        let sql = format!("SELECT id, name FROM sections WHERE id IN ({placeholders})");
        let refs: Vec<&dyn ToSql> = chunk.iter().map(|id| id as &dyn ToSql).collect();
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map(refs.as_slice(), |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })?;
        for row in rows {
            let (id, name) = row?;
            section_map.insert(id, name);
        }
    }

    let mut reminder_counts: HashMap<String, i64> = HashMap::new();
    for chunk in task_ids.chunks(400) {
        let placeholders = (1..=chunk.len())
            .map(|idx| format!("?{idx}"))
            .collect::<Vec<_>>()
            .join(", ");
        let sql = format!(
            "SELECT task_id, COUNT(*)
             FROM reminders
             WHERE task_id IN ({placeholders})
               AND deleted_at IS NULL
               AND is_enabled = 1
               AND status IN ('scheduled', 'snoozed')
             GROUP BY task_id"
        );
        let refs: Vec<&dyn ToSql> = chunk.iter().map(|id| id as &dyn ToSql).collect();
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map(refs.as_slice(), |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
        })?;
        for row in rows {
            let (task_id, count) = row?;
            reminder_counts.insert(task_id, count);
        }
    }

    let mut hits = Vec::with_capacity(tasks.len());
    for task in tasks {
        let (project_name, project_color) = task
            .project_id
            .as_ref()
            .and_then(|pid| project_map.get(pid))
            .map(|(n, c)| (Some(n.clone()), Some(c.clone())))
            .unwrap_or((None, None));
        let section_name = task
            .section_id
            .as_ref()
            .and_then(|sid| section_map.get(sid))
            .cloned();
        let active_reminder_count = *reminder_counts.get(&task.id).unwrap_or(&0);
        let has_active_reminder = active_reminder_count > 0;

        let mut matched_fields: BTreeSet<String> = BTreeSet::new();
        let title_lower = task.title.to_ascii_lowercase();
        let desc_lower = task
            .description
            .as_deref()
            .unwrap_or("")
            .to_ascii_lowercase();
        let id_lower = task.id.to_ascii_lowercase();
        let proj_lower = project_name.as_deref().unwrap_or("").to_ascii_lowercase();
        let sec_lower = section_name.as_deref().unwrap_or("").to_ascii_lowercase();

        for term in highlight_terms {
            let t_lower = term.to_ascii_lowercase();
            if title_lower.contains(&t_lower) {
                matched_fields.insert("title".to_string());
            }
            if !desc_lower.is_empty() && desc_lower.contains(&t_lower) {
                matched_fields.insert("description".to_string());
            }
            if id_lower.contains(&t_lower) {
                matched_fields.insert("id".to_string());
            }
            if !proj_lower.is_empty() && proj_lower.contains(&t_lower) {
                matched_fields.insert("project".to_string());
            }
            if !sec_lower.is_empty() && sec_lower.contains(&t_lower) {
                matched_fields.insert("section".to_string());
            }
            if task
                .labels
                .iter()
                .any(|l| l.name.to_ascii_lowercase().contains(&t_lower))
            {
                matched_fields.insert("label".to_string());
            }
        }
        for op in operators_detected {
            matched_fields.insert(op.clone());
        }

        hits.push(SearchTaskHit {
            task,
            project_name,
            project_color,
            section_name,
            has_active_reminder,
            active_reminder_count,
            matched_fields: matched_fields.into_iter().collect(),
        });
    }

    Ok(hits)
}

pub fn search_projects_hits(
    conn: &Connection,
    terms: &[String],
    limit: i64,
) -> rusqlite::Result<Vec<SearchProjectHit>> {
    if terms.is_empty() {
        return Ok(Vec::new());
    }
    let mut builder = SqlBuilder::new();
    let mut term_clauses = Vec::new();
    for term in terms {
        let p = builder.push_string(format!("%{}%", escape_like(&term.to_ascii_lowercase())));
        term_clauses.push(format!(
            "(LOWER(p.name) LIKE {p} ESCAPE '\\' OR LOWER(COALESCE(p.description, '')) LIKE {p} ESCAPE '\\')"
        ));
    }
    let where_terms = term_clauses.join(" AND ");
    let limit_p = builder.push_i64(limit.clamp(1, 100));
    let sql = format!(
        "SELECT {}
         FROM projects p
         WHERE p.deleted_at IS NULL AND ({where_terms})
         ORDER BY p.is_favorite DESC, p.position ASC, LOWER(p.name) ASC
         LIMIT {limit_p}",
        project_queries::PROJECT_SELECT_COLUMNS
    );

    let refs = builder.as_refs();
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(refs.as_slice(), project_queries::map_project_row)?;
    let projects: Vec<_> = rows.collect::<rusqlite::Result<Vec<_>>>()?;

    Ok(projects
        .into_iter()
        .map(|project| {
            let mut matched_fields = Vec::new();
            let name_l = project.name.to_ascii_lowercase();
            let desc_l = project
                .description
                .as_deref()
                .unwrap_or("")
                .to_ascii_lowercase();
            if terms.iter().any(|t| name_l.contains(&t.to_ascii_lowercase())) {
                matched_fields.push("name".to_string());
            }
            if !desc_l.is_empty() && terms.iter().any(|t| desc_l.contains(&t.to_ascii_lowercase())) {
                matched_fields.push("description".to_string());
            }
            SearchProjectHit {
                project,
                matched_fields,
            }
        })
        .collect())
}

pub fn search_sections_hits(
    conn: &Connection,
    terms: &[String],
    limit: i64,
) -> rusqlite::Result<Vec<SearchSectionHit>> {
    if terms.is_empty() {
        return Ok(Vec::new());
    }
    let mut builder = SqlBuilder::new();
    let mut term_clauses = Vec::new();
    for term in terms {
        let p = builder.push_string(format!("%{}%", escape_like(&term.to_ascii_lowercase())));
        term_clauses.push(format!(
            "(LOWER(s.name) LIKE {p} ESCAPE '\\' OR LOWER(p.name) LIKE {p} ESCAPE '\\')"
        ));
    }
    let where_terms = term_clauses.join(" AND ");
    let limit_p = builder.push_i64(limit.clamp(1, 100));
    let sql = format!(
        "SELECT {}, p.name AS project_name, p.color AS project_color
         FROM sections s
         INNER JOIN projects p ON p.id = s.project_id
         WHERE p.deleted_at IS NULL AND ({where_terms})
         ORDER BY LOWER(p.name) ASC, s.position ASC
         LIMIT {limit_p}",
        section_queries::SECTION_SELECT_COLUMNS
    );

    let refs = builder.as_refs();
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(refs.as_slice(), |row| {
        let section = section_queries::map_section_row(row)?;
        let project_name: String = row.get(8)?;
        let project_color: String = row.get(9)?;
        Ok(SearchSectionHit {
            section,
            project_name,
            project_color,
        })
    })?;
    rows.collect()
}

pub fn search_labels_hits(
    conn: &Connection,
    terms: &[String],
    limit: i64,
) -> rusqlite::Result<Vec<SearchLabelHit>> {
    if terms.is_empty() {
        return Ok(Vec::new());
    }
    let mut builder = SqlBuilder::new();
    let mut term_clauses = Vec::new();
    for term in terms {
        let clean = term.trim_start_matches('#').trim_start_matches('@').to_ascii_lowercase();
        let p = builder.push_string(format!("%{}%", escape_like(&clean)));
        term_clauses.push(format!(
            "(LOWER(l.name) LIKE {p} ESCAPE '\\' OR LOWER(COALESCE(l.description, '')) LIKE {p} ESCAPE '\\')"
        ));
    }
    let where_terms = term_clauses.join(" AND ");
    let limit_p = builder.push_i64(limit.clamp(1, 100));
    let sql = format!(
        "SELECT {}
         FROM labels l
         WHERE ({where_terms})
         ORDER BY LOWER(l.name) ASC
         LIMIT {limit_p}",
        label_queries::LABEL_SELECT_COLUMNS
    );

    let refs = builder.as_refs();
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(refs.as_slice(), |row| {
        Ok(SearchLabelHit {
            label: label_queries::map_label_row(row)?,
        })
    })?;
    rows.collect()
}

pub fn count_tasks_for_suggestions(conn: &Connection) -> rusqlite::Result<(Vec<(String, String)>, Vec<(String, String)>, Vec<(String, String)>)> {
    let mut proj_stmt = conn.prepare(
        "SELECT name, color FROM projects WHERE deleted_at IS NULL AND is_archived = 0 ORDER BY is_favorite DESC, position ASC LIMIT 50",
    )?;
    let projects = proj_stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    let mut sec_stmt = conn.prepare(
        "SELECT s.name, p.name FROM sections s INNER JOIN projects p ON p.id = s.project_id WHERE p.deleted_at IS NULL ORDER BY LOWER(s.name) ASC LIMIT 60",
    )?;
    let sections = sec_stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    let mut lbl_stmt = conn.prepare(
        "SELECT name, color FROM labels ORDER BY LOWER(name) ASC LIMIT 60",
    )?;
    let labels = lbl_stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    Ok((projects, sections, labels))
}

pub fn quick_search_task_titles(conn: &Connection, prefix: &str, limit: i64) -> rusqlite::Result<Vec<String>> {
    let clean = prefix.trim().to_ascii_lowercase();
    if clean.is_empty() {
        return Ok(Vec::new());
    }
    let pattern = format!("%{}%", escape_like(&clean));
    let mut stmt = conn.prepare(
        "SELECT DISTINCT title
         FROM tasks
         WHERE deleted_at IS NULL AND LOWER(title) LIKE ?1 ESCAPE '\\'
         ORDER BY CASE WHEN status = 'todo' THEN 0 ELSE 1 END ASC, updated_at DESC
         LIMIT ?2",
    )?;
    let rows = stmt.query_map(params![pattern, limit.clamp(1, 20)], |r| r.get(0))?;
    rows.collect()
}

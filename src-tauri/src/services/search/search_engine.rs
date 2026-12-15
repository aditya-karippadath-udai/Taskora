use std::time::Instant;

use chrono::{Local, NaiveDate};

use crate::database::DatabaseState;
use crate::models::{
    ParsedSearchQuery, SearchAllResponse, SearchLabelHit, SearchProjectHit, SearchRequest,
    SearchSectionHit, SearchSuggestionItem, SearchTasksPage,
};
use crate::services::search::{query_parser, search_executor, search_history};

fn resolve_today(today_date: Option<&str>) -> Result<NaiveDate, String> {
    match today_date.map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw) => NaiveDate::parse_from_str(raw, "%Y-%m-%d")
            .map_err(|_| format!("Invalid today_date '{raw}'. Expected YYYY-MM-DD.")),
        None => Ok(Local::now().date_naive()),
    }
}

pub fn parse_query_only(raw_query: &str, use_advanced_syntax: Option<bool>) -> ParsedSearchQuery {
    query_parser::parse_search_query(raw_query, use_advanced_syntax.unwrap_or(true))
}

pub fn search_all(db: &DatabaseState, req: SearchRequest) -> Result<SearchAllResponse, String> {
    let started = Instant::now();
    let today = resolve_today(req.today_date.as_deref())?;

    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        let settings = search_history::get_search_settings_conn(conn)?;
        let use_adv = req
            .use_advanced_syntax
            .unwrap_or(settings.enable_advanced_query_syntax);
        let include_completed = req
            .include_completed
            .unwrap_or(settings.include_completed_in_search);
        let search_in_descriptions = req
            .search_in_descriptions
            .unwrap_or(settings.search_in_descriptions);
        let limit = req.limit.unwrap_or(settings.default_result_limit).clamp(1, 500);
        let offset = req.offset.unwrap_or(0).max(0);
        let scope = req
            .scope
            .as_deref()
            .unwrap_or(&settings.default_search_scope)
            .to_ascii_lowercase();

        let parsed = query_parser::parse_search_query(&req.query, use_adv);
        if !parsed.is_valid || parsed.normalized_query.is_empty() {
            return Ok(SearchAllResponse {
                query: req.query.clone(),
                highlight_terms: parsed.highlight_terms.clone(),
                parsed,
                tasks: Vec::new(),
                total_tasks: 0,
                has_more_tasks: false,
                projects: Vec::new(),
                sections: Vec::new(),
                labels: Vec::new(),
                duration_ms: started.elapsed().as_millis() as u64,
            });
        }

        let (tasks, total_tasks, has_more_tasks) = if scope == "all" || scope == "tasks" {
            search_executor::execute_task_search(
                conn,
                &parsed,
                today,
                include_completed,
                search_in_descriptions,
                limit,
                offset,
            )?
        } else {
            (Vec::new(), 0, false)
        };

        let entity_terms = parsed.highlight_terms.clone();
        let projects = if (scope == "all" || scope == "projects") && !entity_terms.is_empty() {
            search_executor::search_projects_hits(conn, &entity_terms, 25)?
        } else {
            Vec::new()
        };
        let sections = if (scope == "all" || scope == "sections") && !entity_terms.is_empty() {
            search_executor::search_sections_hits(conn, &entity_terms, 25)?
        } else {
            Vec::new()
        };
        let labels = if (scope == "all" || scope == "labels") && !entity_terms.is_empty() {
            search_executor::search_labels_hits(conn, &entity_terms, 25)?
        } else {
            Vec::new()
        };

        let total_combined =
            total_tasks + (projects.len() as i64) + (sections.len() as i64) + (labels.len() as i64);

        if req.save_history.unwrap_or(false) && settings.enable_search_history {
            let _ = search_history::save_search_history_conn(
                conn,
                &parsed.normalized_query,
                total_combined,
            );
        }

        Ok(SearchAllResponse {
            query: req.query.clone(),
            highlight_terms: parsed.highlight_terms.clone(),
            parsed,
            tasks,
            total_tasks,
            has_more_tasks,
            projects,
            sections,
            labels,
            duration_ms: started.elapsed().as_millis() as u64,
        })
    })
    .map_err(|e| format!("Search execution failed: {e}"))
}

pub fn search_tasks_page(db: &DatabaseState, req: SearchRequest) -> Result<SearchTasksPage, String> {
    let today = resolve_today(req.today_date.as_deref())?;

    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        let settings = search_history::get_search_settings_conn(conn)?;
        let use_adv = req
            .use_advanced_syntax
            .unwrap_or(settings.enable_advanced_query_syntax);
        let include_completed = req
            .include_completed
            .unwrap_or(settings.include_completed_in_search);
        let search_in_descriptions = req
            .search_in_descriptions
            .unwrap_or(settings.search_in_descriptions);
        let limit = req.limit.unwrap_or(settings.default_result_limit).clamp(1, 500);
        let offset = req.offset.unwrap_or(0).max(0);

        let parsed = query_parser::parse_search_query(&req.query, use_adv);
        if !parsed.is_valid || parsed.normalized_query.is_empty() {
            return Ok(SearchTasksPage {
                items: Vec::new(),
                total_count: 0,
                has_more: false,
                highlight_terms: parsed.highlight_terms.clone(),
                parsed,
            });
        }

        let (items, total_count, has_more) = search_executor::execute_task_search(
            conn,
            &parsed,
            today,
            include_completed,
            search_in_descriptions,
            limit,
            offset,
        )?;

        if req.save_history.unwrap_or(false) && settings.enable_search_history {
            let _ = search_history::save_search_history_conn(
                conn,
                &parsed.normalized_query,
                total_count,
            );
        }

        Ok(SearchTasksPage {
            items,
            total_count,
            has_more,
            highlight_terms: parsed.highlight_terms.clone(),
            parsed,
        })
    })
    .map_err(|e| format!("Task search failed: {e}"))
}

pub fn search_projects(db: &DatabaseState, query: &str, limit: Option<i64>) -> Result<Vec<SearchProjectHit>, String> {
    let terms: Vec<String> = query.split_whitespace().map(|s| s.to_string()).collect();
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        Ok(search_executor::search_projects_hits(conn, &terms, limit.unwrap_or(25))?)
    })
    .map_err(|e| format!("Project search failed: {e}"))
}

pub fn search_sections(db: &DatabaseState, query: &str, limit: Option<i64>) -> Result<Vec<SearchSectionHit>, String> {
    let terms: Vec<String> = query.split_whitespace().map(|s| s.to_string()).collect();
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        Ok(search_executor::search_sections_hits(conn, &terms, limit.unwrap_or(25))?)
    })
    .map_err(|e| format!("Section search failed: {e}"))
}

pub fn search_labels(db: &DatabaseState, query: &str, limit: Option<i64>) -> Result<Vec<SearchLabelHit>, String> {
    let terms: Vec<String> = query.split_whitespace().map(|s| s.to_string()).collect();
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        Ok(search_executor::search_labels_hits(conn, &terms, limit.unwrap_or(25))?)
    })
    .map_err(|e| format!("Label search failed: {e}"))
}

fn quote_if_needed(value: &str) -> String {
    if value.contains(' ') {
        format!("\"{value}\"")
    } else {
        value.to_string()
    }
}

pub fn get_search_suggestions(
    db: &DatabaseState,
    partial_query: &str,
    cursor_position: Option<usize>,
) -> Result<Vec<SearchSuggestionItem>, String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        let settings = search_history::get_search_settings_conn(conn)?;
        if !settings.show_search_suggestions {
            return Ok(Vec::new());
        }

        let len = partial_query.len();
        let cursor = cursor_position.unwrap_or(len).min(len);
        let prefix_slice = &partial_query[..cursor];
        let token_start = prefix_slice
            .rfind(|c: char| c.is_whitespace() || c == '(')
            .map(|idx| idx + 1)
            .unwrap_or(0);
        let active_token = &prefix_slice[token_start..];
        let active_lower = active_token.to_ascii_lowercase();

        let (projects, sections, labels) = search_executor::count_tasks_for_suggestions(conn)?;
        let history = if settings.enable_search_history {
            search_history::get_search_history_conn(conn, 6)?
        } else {
            Vec::new()
        };

        let mut suggestions: Vec<SearchSuggestionItem> = Vec::new();

        if partial_query.trim().is_empty() {
            for h in history {
                suggestions.push(SearchSuggestionItem {
                    kind: "history".to_string(),
                    label: h.query.clone(),
                    detail: format!("Recent · {} matches", h.result_count),
                    insert_text: h.query,
                    replacement_start: 0,
                    replacement_end: partial_query.len(),
                    color: None,
                });
            }
            for (preset, detail) in [
                ("priority:p1 status:active", "Urgent active tasks"),
                ("due:overdue>3d", "Overdue by more than 3 days"),
                ("due:thisweek status:active", "Due this week"),
                ("has:reminder status:active", "Tasks with active reminders"),
                ("duration:>1h status:active", "Tasks longer than 1 hour"),
            ] {
                suggestions.push(SearchSuggestionItem {
                    kind: "preset".to_string(),
                    label: preset.to_string(),
                    detail: detail.to_string(),
                    insert_text: preset.to_string(),
                    replacement_start: 0,
                    replacement_end: partial_query.len(),
                    color: None,
                });
            }
            return Ok(suggestions);
        }

        if let Some((op_raw, val_raw)) = active_token.split_once(':') {
            let op_lower = op_raw.trim_start_matches('-').to_ascii_lowercase();
            let val_clean = val_raw.trim_start_matches('"').to_ascii_lowercase();
            let prefix_sign = if active_token.starts_with('-') { "-" } else { "" };

            match op_lower.as_str() {
                "priority" | "p" => {
                    for (v, desc) in [
                        ("p1", "Urgent (Priority 1)"),
                        ("p2", "High (Priority 2)"),
                        ("p3", "Medium (Priority 3)"),
                        ("p4", "Low (Priority 4)"),
                    ] {
                        if v.starts_with(&val_clean) {
                            suggestions.push(SearchSuggestionItem {
                                kind: "operator_value".to_string(),
                                label: format!("{prefix_sign}priority:{v}"),
                                detail: desc.to_string(),
                                insert_text: format!("{prefix_sign}priority:{v} "),
                                replacement_start: token_start,
                                replacement_end: cursor,
                                color: None,
                            });
                        }
                    }
                }
                "status" | "is" => {
                    for (v, desc) in [
                        ("active", "Incomplete non-archived tasks"),
                        ("completed", "Completed tasks"),
                        ("overdue", "Past due incomplete tasks"),
                        ("archived", "Archived tasks"),
                    ] {
                        if v.starts_with(&val_clean) {
                            suggestions.push(SearchSuggestionItem {
                                kind: "operator_value".to_string(),
                                label: format!("{prefix_sign}status:{v}"),
                                detail: desc.to_string(),
                                insert_text: format!("{prefix_sign}status:{v} "),
                                replacement_start: token_start,
                                replacement_end: cursor,
                                color: None,
                            });
                        }
                    }
                }
                "due" => {
                    for (v, desc) in [
                        ("today", "Due today"),
                        ("tomorrow", "Due tomorrow"),
                        ("overdue", "Overdue tasks"),
                        ("overdue>3d", "Overdue by more than 3 days"),
                        ("thisweek", "Due this week"),
                        ("nextweek", "Due next week"),
                        ("thismonth", "Due this month"),
                        ("next7days", "Due in the next 7 days"),
                        ("none", "No due date"),
                    ] {
                        if v.starts_with(&val_clean) {
                            suggestions.push(SearchSuggestionItem {
                                kind: "operator_value".to_string(),
                                label: format!("{prefix_sign}due:{v}"),
                                detail: desc.to_string(),
                                insert_text: format!("{prefix_sign}due:{v} "),
                                replacement_start: token_start,
                                replacement_end: cursor,
                                color: None,
                            });
                        }
                    }
                }
                "project" => {
                    for (name, color) in projects {
                        if name.to_ascii_lowercase().contains(&val_clean) {
                            let q = quote_if_needed(&name);
                            suggestions.push(SearchSuggestionItem {
                                kind: "project".to_string(),
                                label: format!("{prefix_sign}project:{q}"),
                                detail: format!("Project · {name}"),
                                insert_text: format!("{prefix_sign}project:{q} "),
                                replacement_start: token_start,
                                replacement_end: cursor,
                                color: Some(color),
                            });
                        }
                    }
                }
                "section" => {
                    for (sec_name, proj_name) in sections {
                        if sec_name.to_ascii_lowercase().contains(&val_clean) {
                            let q = quote_if_needed(&sec_name);
                            suggestions.push(SearchSuggestionItem {
                                kind: "section".to_string(),
                                label: format!("{prefix_sign}section:{q}"),
                                detail: format!("Section in {proj_name}"),
                                insert_text: format!("{prefix_sign}section:{q} "),
                                replacement_start: token_start,
                                replacement_end: cursor,
                                color: None,
                            });
                        }
                    }
                }
                "label" | "tag" => {
                    for (name, color) in labels {
                        if name.to_ascii_lowercase().contains(&val_clean) {
                            let q = quote_if_needed(&name);
                            suggestions.push(SearchSuggestionItem {
                                kind: "label".to_string(),
                                label: format!("{prefix_sign}label:{q}"),
                                detail: format!("Label · #{name}"),
                                insert_text: format!("{prefix_sign}label:{q} "),
                                replacement_start: token_start,
                                replacement_end: cursor,
                                color: Some(color),
                            });
                        }
                    }
                }
                "has" => {
                    for (v, desc) in [
                        ("reminder", "Has active scheduled reminder"),
                        ("no-reminder", "No active scheduled reminder"),
                    ] {
                        if v.starts_with(&val_clean) {
                            suggestions.push(SearchSuggestionItem {
                                kind: "operator_value".to_string(),
                                label: format!("{prefix_sign}has:{v}"),
                                detail: desc.to_string(),
                                insert_text: format!("{prefix_sign}has:{v} "),
                                replacement_start: token_start,
                                replacement_end: cursor,
                                color: None,
                            });
                        }
                    }
                }
                "recurring" | "favorite" => {
                    for v in ["true", "false"] {
                        if v.starts_with(&val_clean) {
                            suggestions.push(SearchSuggestionItem {
                                kind: "operator_value".to_string(),
                                label: format!("{prefix_sign}{op_lower}:{v}"),
                                detail: format!("Match {op_lower} = {v}"),
                                insert_text: format!("{prefix_sign}{op_lower}:{v} "),
                                replacement_start: token_start,
                                replacement_end: cursor,
                                color: None,
                            });
                        }
                    }
                }
                "duration" => {
                    for (v, desc) in [
                        (">30m", "Longer than 30 minutes"),
                        (">1h", "Longer than 1 hour"),
                        ("<30m", "Under 30 minutes"),
                        (">=90m", "90 minutes or more"),
                    ] {
                        if v.starts_with(&val_clean) {
                            suggestions.push(SearchSuggestionItem {
                                kind: "operator_value".to_string(),
                                label: format!("{prefix_sign}duration:{v}"),
                                detail: desc.to_string(),
                                insert_text: format!("{prefix_sign}duration:{v} "),
                                replacement_start: token_start,
                                replacement_end: cursor,
                                color: None,
                            });
                        }
                    }
                }
                "created" | "completed" => {
                    for (v, desc) in [
                        ("today", "Today"),
                        ("yesterday", "Yesterday"),
                        ("thisweek", "This week"),
                        ("thismonth", "This month"),
                    ] {
                        if v.starts_with(&val_clean) {
                            suggestions.push(SearchSuggestionItem {
                                kind: "operator_value".to_string(),
                                label: format!("{prefix_sign}{op_lower}:{v}"),
                                detail: desc.to_string(),
                                insert_text: format!("{prefix_sign}{op_lower}:{v} "),
                                replacement_start: token_start,
                                replacement_end: cursor,
                                color: None,
                            });
                        }
                    }
                }
                _ => {}
            }
            suggestions.truncate(12);
            return Ok(suggestions);
        }

        // Suggest operators matching prefix
        for (op, detail) in [
            ("priority:", "Filter by priority (p1–p4)"),
            ("status:", "active, completed, overdue, archived"),
            ("due:", "today, tomorrow, overdue, overdue>3d, thisweek, none"),
            ("project:", "Filter by project name"),
            ("section:", "Filter by section name"),
            ("label:", "Filter by label name"),
            ("recurring:", "true or false"),
            ("has:", "reminder or no-reminder"),
            ("favorite:", "true or false"),
            ("duration:", ">30m, <2h, >=90m"),
            ("created:", "today, thisweek, YYYY-MM-DD"),
            ("completed:", "today, thisweek, YYYY-MM-DD"),
        ] {
            if active_lower.is_empty() || op.starts_with(&active_lower) {
                suggestions.push(SearchSuggestionItem {
                    kind: "operator".to_string(),
                    label: op.to_string(),
                    detail: detail.to_string(),
                    insert_text: op.to_string(),
                    replacement_start: token_start,
                    replacement_end: cursor,
                    color: None,
                });
            }
        }

        // Suggest matching task titles & entities
        if active_token.len() >= 2 && !active_token.starts_with('-') {
            for title in search_executor::quick_search_task_titles(conn, active_token, 5)? {
                let q = quote_if_needed(&title);
                suggestions.push(SearchSuggestionItem {
                    kind: "task".to_string(),
                    label: title,
                    detail: "Matching task title".to_string(),
                    insert_text: q,
                    replacement_start: token_start,
                    replacement_end: cursor,
                    color: None,
                });
            }
        }

        suggestions.truncate(14);
        Ok(suggestions)
    })
    .map_err(|e| format!("Failed to load search suggestions: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migrations::run_migrations;
    use rusqlite::Connection;

    fn setup_mem_db() -> Connection {
        let mut conn = Connection::open_in_memory().expect("open memory db");
        run_migrations(&mut conn).expect("run migrations");
        conn
    }

    #[test]
    fn parses_complex_boolean_and_operators() {
        let parsed = query_parser::parse_search_query(
            "(priority:p1 OR priority:p2) AND project:\"Backend API\" due:overdue>3d -legacy",
            true,
        );
        assert!(parsed.is_valid, "expected valid query, got {:?}", parsed.error);
        assert!(parsed.operators_detected.contains(&"priority".to_string()));
        assert!(parsed.operators_detected.contains(&"project".to_string()));
        assert!(parsed.operators_detected.contains(&"due".to_string()));
    }

    #[test]
    fn rejects_malformed_queries_with_clear_errors() {
        assert!(!query_parser::parse_search_query("priority:p9", true).is_valid);
        assert!(!query_parser::parse_search_query("foo:bar", true).is_valid);
        assert!(!query_parser::parse_search_query("(priority:p1", true).is_valid);
        assert!(!query_parser::parse_search_query("priority:p1 OR", true).is_valid);
        assert!(!query_parser::parse_search_query("\"unclosed quote", true).is_valid);
        assert!(!query_parser::parse_search_query("()", true).is_valid);
    }

    #[test]
    fn executes_parameterized_search_and_resists_sql_injection() {
        let conn = setup_mem_db();
        conn.execute(
            "INSERT INTO projects (id, name, icon, color, view_type, position, created_at, updated_at)
             VALUES ('p1', 'Backend', 'folder', '#3B82F6', 'list', 0, '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')",
            [],
        ).unwrap();
        conn.execute(
            "INSERT INTO tasks (id, title, description, priority, status, due_date, project_id, estimated_duration, is_recurring, is_favorite, position, created_at, updated_at)
             VALUES ('t1', 'Fix authentication bug', 'JWT token refresh issue', 1, 'todo', '2026-12-05', 'p1', 90, 0, 1, 0, '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')",
            [],
        ).unwrap();
        conn.execute(
            "INSERT INTO tasks (id, title, priority, status, due_date, estimated_duration, is_recurring, is_favorite, position, created_at, updated_at)
             VALUES ('t2', 'Buy groceries', 3, 'todo', '2026-12-09', 30, 0, 0, 1, '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')",
            [],
        ).unwrap();

        let today = NaiveDate::from_ymd_opt(2026, 12, 9).unwrap();
        let parsed = query_parser::parse_search_query(
            "priority:p1 project:Backend due:overdue>3d duration:>1h favorite:true",
            true,
        );
        assert!(parsed.is_valid);
        let (hits, total, _) =
            search_executor::execute_task_search(&conn, &parsed, today, true, true, 50, 0).unwrap();
        assert_eq!(total, 1);
        assert_eq!(hits[0].task.id, "t1");

        // SQL injection attempt behaves strictly as harmless literal text
        let inj = query_parser::parse_search_query("'; DROP TABLE tasks; --", true);
        assert!(inj.is_valid);
        let (inj_hits, inj_total, _) =
            search_executor::execute_task_search(&conn, &inj, today, true, true, 50, 0).unwrap();
        assert_eq!(inj_total, 0);
        assert!(inj_hits.is_empty());
        let still_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM tasks", [], |r| r.get(0))
            .unwrap();
        assert_eq!(still_count, 2);
    }

    #[test]
    fn benchmark_10000_tasks_search() {
        let conn = setup_mem_db();
        let tx = conn.unchecked_transaction().unwrap();
        for i in 0..10_000 {
            let prio = (i % 4) + 1;
            let status = if i % 5 == 0 { "completed" } else { "todo" };
            let title = format!("Task item #{i} database optimization module");
            tx.execute(
                "INSERT INTO tasks (id, title, description, priority, status, due_date, estimated_duration, position, created_at, updated_at)
                 VALUES (?1, ?2, 'benchmark description payload', ?3, ?4, '2026-12-10', 45, ?5, '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')",
                rusqlite::params![format!("bench-{i}"), title, prio, status, i],
            ).unwrap();
        }
        tx.commit().unwrap();

        let today = NaiveDate::from_ymd_opt(2026, 12, 9).unwrap();
        let parsed = query_parser::parse_search_query("database priority:p1 status:active", true);
        let start = Instant::now();
        let (hits, total, has_more) =
            search_executor::execute_task_search(&conn, &parsed, today, true, true, 50, 0).unwrap();
        let elapsed_ms = start.elapsed().as_millis();
        assert_eq!(total, 2_000);
        assert_eq!(hits.len(), 50);
        assert!(has_more);
        assert!(elapsed_ms < 500, "10k search took {elapsed_ms}ms");
    }
}

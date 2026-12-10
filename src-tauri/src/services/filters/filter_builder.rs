use chrono::NaiveDate;
use serde_json::Value;

use crate::models::{
    DateCondition, FilterConditionNode, FilterDefinition, FilterField, FilterLogic,
    FilterScopeOverride,
};
use crate::services::search::search_executor::{
    date_condition_to_sql, escape_like, SqlBuilder,
};

pub fn compile_filter_where(
    def: &FilterDefinition,
    scope_override: Option<&FilterScopeOverride>,
    today: NaiveDate,
    builder: &mut SqlBuilder,
) -> String {
    let mut clauses = vec![
        "t.deleted_at IS NULL".to_string(),
        "t.parent_task_id IS NULL".to_string(),
    ];

    if let Some(scope) = scope_override {
        let today_str = today.format("%Y-%m-%d").to_string();
        match scope.scope.as_deref() {
            Some("inbox") => clauses.push("t.project_id IS NULL".to_string()),
            Some("today") => {
                let p = builder.push_string(today_str);
                clauses.push(format!("(t.due_date IS NOT NULL AND t.due_date <= {p})"));
            }
            Some("upcoming") => {
                let p = builder.push_string(today_str);
                clauses.push(format!("(t.due_date IS NOT NULL AND t.due_date >= {p})"));
            }
            Some("anytime") => {
                clauses.push("t.due_date IS NULL".to_string());
                clauses.push("t.status = 'todo'".to_string());
            }
            Some("completed") => {
                clauses.push("t.status = 'completed'".to_string());
            }
            Some("favorites") => {
                clauses.push("t.is_favorite = 1".to_string());
            }
            _ => {}
        }

        if let Some(ref project_id) = scope.project_id {
            let p = builder.push_string(project_id.clone());
            clauses.push(format!("t.project_id = {p}"));
        }

        if let Some(ref label_id) = scope.label_id {
            let p = builder.push_string(label_id.clone());
            clauses.push(format!(
                "EXISTS (SELECT 1 FROM task_labels tl WHERE tl.task_id = t.id AND tl.label_id = {p})"
            ));
        }

        if let Some(false) = scope.include_completed {
            clauses.push("t.status = 'todo'".to_string());
        }
    }

    if let Some(filter_sql) = compile_group(&def.logic, &def.conditions, today, builder) {
        clauses.push(filter_sql);
    }

    clauses.join(" AND ")
}

fn compile_group(
    logic: &FilterLogic,
    nodes: &[FilterConditionNode],
    today: NaiveDate,
    builder: &mut SqlBuilder,
) -> Option<String> {
    let compiled: Vec<String> = nodes
        .iter()
        .filter_map(|node| compile_node(node, today, builder))
        .collect();

    if compiled.is_empty() {
        return None;
    }

    let joiner = match logic {
        FilterLogic::All => " AND ",
        FilterLogic::Any => " OR ",
    };

    Some(format!("({})", compiled.join(joiner)))
}

fn compile_node(
    node: &FilterConditionNode,
    today: NaiveDate,
    builder: &mut SqlBuilder,
) -> Option<String> {
    match node {
        FilterConditionNode::Group {
            logic, conditions, ..
        } => compile_group(logic, conditions, today, builder),
        FilterConditionNode::Condition {
            field,
            operator,
            value,
            negate,
            ..
        } => {
            let expr = compile_condition(field, operator, value.as_ref(), today, builder);
            if *negate {
                Some(format!("(NOT {expr})"))
            } else {
                Some(expr)
            }
        }
    }
}

fn extract_string_list(value: Option<&Value>) -> Vec<String> {
    match value {
        Some(Value::String(s)) => {
            let trimmed = s.trim();
            if trimmed.is_empty() {
                Vec::new()
            } else {
                vec![trimmed.to_string()]
            }
        }
        Some(Value::Array(arr)) => arr
            .iter()
            .filter_map(|v| v.as_str().map(str::trim).filter(|s| !s.is_empty()).map(str::to_string))
            .collect(),
        _ => Vec::new(),
    }
}

fn extract_i32_list(value: Option<&Value>) -> Vec<i32> {
    match value {
        Some(Value::Number(n)) => n.as_i64().map(|v| vec![v as i32]).unwrap_or_default(),
        Some(Value::Array(arr)) => arr
            .iter()
            .filter_map(|v| v.as_i64().map(|n| n as i32))
            .collect(),
        _ => Vec::new(),
    }
}

fn parse_filter_date_condition(operator: &str, value: Option<&Value>) -> Option<DateCondition> {
    if operator == "is_empty" {
        return Some(DateCondition::None);
    }
    if operator == "overdue_gt_days" {
        let days = value.and_then(|v| v.as_i64()).unwrap_or(0).max(0);
        return Some(DateCondition::OverdueMoreThanDays { days });
    }
    if operator == "between" {
        if let Some(Value::Object(map)) = value {
            let start = map.get("start").and_then(|v| v.as_str())?.to_string();
            let end = map.get("end").and_then(|v| v.as_str())?.to_string();
            return Some(DateCondition::Range { start, end });
        }
        return None;
    }

    let raw = value.and_then(|v| v.as_str())?.trim();
    match operator {
        "before" => Some(DateCondition::Before {
            date: raw.to_string(),
        }),
        "after" => Some(DateCondition::After {
            date: raw.to_string(),
        }),
        _ => match raw {
            "today" => Some(DateCondition::Today),
            "tomorrow" => Some(DateCondition::Tomorrow),
            "yesterday" => Some(DateCondition::Yesterday),
            "overdue" => Some(DateCondition::Overdue),
            "this_week" => Some(DateCondition::ThisWeek),
            "next_week" => Some(DateCondition::NextWeek),
            "this_month" => Some(DateCondition::ThisMonth),
            "next_month" => Some(DateCondition::NextMonth),
            "next_7_days" => Some(DateCondition::NextDays { days: 7 }),
            other => Some(DateCondition::Exact {
                date: other.to_string(),
            }),
        },
    }
}

fn compile_condition(
    field: &FilterField,
    operator: &str,
    value: Option<&Value>,
    today: NaiveDate,
    builder: &mut SqlBuilder,
) -> String {
    match field {
        FilterField::Keyword => {
            let raw = value.and_then(|v| v.as_str()).unwrap_or("").trim();
            if raw.is_empty() {
                return "(1 = 1)".to_string();
            }
            if operator == "equals" {
                let p = builder.push_string(raw.to_ascii_lowercase());
                format!("(LOWER(t.title) = {p})")
            } else {
                let p = builder.push_string(format!("%{}%", escape_like(&raw.to_ascii_lowercase())));
                let base = format!(
                    "(LOWER(t.title) LIKE {p} ESCAPE '\\' OR LOWER(COALESCE(t.description, '')) LIKE {p} ESCAPE '\\')"
                );
                if operator == "not_contains" {
                    format!("(NOT {base})")
                } else {
                    base
                }
            }
        }
        FilterField::Priority => {
            let levels = extract_i32_list(value);
            if levels.is_empty() {
                return "(1 = 1)".to_string();
            }
            match operator {
                "at_least" => {
                    let max_level = *levels.iter().min().unwrap_or(&4);
                    let p = builder.push_i32(max_level);
                    format!("(t.priority <= {p})")
                }
                "is_not" => {
                    let placeholders: Vec<String> =
                        levels.into_iter().map(|l| builder.push_i32(l)).collect();
                    format!("(t.priority NOT IN ({}))", placeholders.join(", "))
                }
                _ => {
                    let placeholders: Vec<String> =
                        levels.into_iter().map(|l| builder.push_i32(l)).collect();
                    format!("(t.priority IN ({}))", placeholders.join(", "))
                }
            }
        }
        FilterField::Status => {
            let val = value.and_then(|v| v.as_str()).unwrap_or("active");
            let today_p = if val == "overdue" {
                Some(builder.push_string(today.format("%Y-%m-%d").to_string()))
            } else {
                None
            };
            let base = match val {
                "completed" => "(t.status = 'completed')".to_string(),
                "overdue" => format!(
                    "(t.status = 'todo' AND t.due_date IS NOT NULL AND t.due_date < {})",
                    today_p.unwrap()
                ),
                "archived" => "(t.is_archived = 1)".to_string(),
                _ => "(t.status = 'todo' AND t.is_archived = 0)".to_string(),
            };
            if operator == "is_not" {
                format!("(NOT {base})")
            } else {
                base
            }
        }
        FilterField::DueDate => match parse_filter_date_condition(operator, value) {
            Some(cond) => date_condition_to_sql("t.due_date", &cond, today, builder, true),
            None => "(1 = 1)".to_string(),
        },
        FilterField::Project => {
            if operator == "is_empty" {
                return "(t.project_id IS NULL)".to_string();
            }
            let ids = extract_string_list(value);
            if ids.is_empty() {
                return "(1 = 1)".to_string();
            }
            let includes_inbox = ids.iter().any(|id| id == "inbox");
            let real_ids: Vec<String> = ids.into_iter().filter(|id| id != "inbox").collect();
            let mut parts = Vec::new();
            if includes_inbox {
                parts.push("t.project_id IS NULL".to_string());
            }
            if !real_ids.is_empty() {
                let ps: Vec<String> = real_ids
                    .into_iter()
                    .map(|id| builder.push_string(id))
                    .collect();
                parts.push(format!("t.project_id IN ({})", ps.join(", ")));
            }
            let expr = format!("({})", parts.join(" OR "));
            if operator == "is_not" {
                format!("(NOT {expr})")
            } else {
                expr
            }
        }
        FilterField::Section => {
            if operator == "is_empty" {
                return "(t.section_id IS NULL)".to_string();
            }
            let ids = extract_string_list(value);
            if ids.is_empty() {
                return "(1 = 1)".to_string();
            }
            let ps: Vec<String> = ids.into_iter().map(|id| builder.push_string(id)).collect();
            if operator == "is_not" {
                format!("(t.section_id IS NULL OR t.section_id NOT IN ({}))", ps.join(", "))
            } else {
                format!("(t.section_id IN ({}))", ps.join(", "))
            }
        }
        FilterField::Label => {
            if operator == "is_empty" {
                return "NOT EXISTS (SELECT 1 FROM task_labels tl WHERE tl.task_id = t.id)"
                    .to_string();
            }
            let ids = extract_string_list(value);
            if ids.is_empty() {
                return "(1 = 1)".to_string();
            }
            match operator {
                "has_all" => {
                    let checks: Vec<String> = ids
                        .into_iter()
                        .map(|id| {
                            let p = builder.push_string(id);
                            format!(
                                "EXISTS (SELECT 1 FROM task_labels tl WHERE tl.task_id = t.id AND tl.label_id = {p})"
                            )
                        })
                        .collect();
                    format!("({})", checks.join(" AND "))
                }
                "not_has" => {
                    let ps: Vec<String> =
                        ids.into_iter().map(|id| builder.push_string(id)).collect();
                    format!(
                        "NOT EXISTS (SELECT 1 FROM task_labels tl WHERE tl.task_id = t.id AND tl.label_id IN ({}))",
                        ps.join(", ")
                    )
                }
                _ => {
                    let ps: Vec<String> =
                        ids.into_iter().map(|id| builder.push_string(id)).collect();
                    format!(
                        "EXISTS (SELECT 1 FROM task_labels tl WHERE tl.task_id = t.id AND tl.label_id IN ({}))",
                        ps.join(", ")
                    )
                }
            }
        }
        FilterField::Recurring => {
            let val = value.and_then(|v| v.as_bool()).unwrap_or(true);
            format!("(t.is_recurring = {})", i32::from(val))
        }
        FilterField::Reminder => {
            let exists_sql = "EXISTS (SELECT 1 FROM reminders r WHERE r.task_id = t.id AND r.deleted_at IS NULL AND r.is_enabled = 1 AND r.status IN ('scheduled', 'snoozed'))";
            if operator == "none" || value.and_then(|v| v.as_bool()) == Some(false) {
                format!("(NOT {exists_sql})")
            } else {
                exists_sql.to_string()
            }
        }
        FilterField::Favorite => {
            let val = value.and_then(|v| v.as_bool()).unwrap_or(true);
            format!("(t.is_favorite = {})", i32::from(val))
        }
        FilterField::Duration => {
            if operator == "is_empty" {
                return "(t.estimated_duration IS NULL)".to_string();
            }
            let mins = value.and_then(|v| v.as_i64()).unwrap_or(0) as i32;
            let p = builder.push_i32(mins);
            let op_sql = match operator {
                "gt" => ">",
                "gte" => ">=",
                "lt" => "<",
                "lte" => "<=",
                _ => "=",
            };
            format!("(t.estimated_duration IS NOT NULL AND t.estimated_duration {op_sql} {p})")
        }
        FilterField::CreatedDate => match parse_filter_date_condition(operator, value) {
            Some(cond) => {
                date_condition_to_sql("date(t.created_at, 'localtime')", &cond, today, builder, false)
            }
            None => "(1 = 1)".to_string(),
        },
        FilterField::CompletedDate => match parse_filter_date_condition(operator, value) {
            Some(DateCondition::None) => "(t.completed_at IS NULL)".to_string(),
            Some(cond) => {
                let clause = date_condition_to_sql(
                    "date(t.completed_at, 'localtime')",
                    &cond,
                    today,
                    builder,
                    false,
                );
                format!("(t.status = 'completed' AND t.completed_at IS NOT NULL AND {clause})")
            }
            None => "(1 = 1)".to_string(),
        },
    }
}

use serde_json::Value;

use crate::models::{FilterConditionNode, FilterDefinition, FilterField, FilterValidationResult};
use crate::services::search::query_validator::validate_ymd_string;

pub fn validate_filter_definition(def: &FilterDefinition) -> FilterValidationResult {
    let mut errors = Vec::new();
    let mut warnings = Vec::new();

    if def.version != 1 {
        errors.push(format!(
            "Unsupported filter definition version {} (expected 1).",
            def.version
        ));
    }

    if def.conditions.is_empty() {
        warnings.push("Filter has no conditions and will match all tasks in scope.".to_string());
    }

    let mut total_nodes = 0usize;
    for node in &def.conditions {
        validate_node(node, 1, &mut total_nodes, &mut errors, &mut warnings);
    }

    FilterValidationResult {
        valid: errors.is_empty(),
        errors,
        warnings,
    }
}

fn validate_node(
    node: &FilterConditionNode,
    depth: usize,
    total_nodes: &mut usize,
    errors: &mut Vec<String>,
    warnings: &mut Vec<String>,
) {
    if depth > 5 {
        errors.push("Filter group nesting cannot exceed 5 levels.".to_string());
        return;
    }
    *total_nodes += 1;
    if *total_nodes > 60 {
        errors.push("Filter cannot contain more than 60 conditions or groups.".to_string());
        return;
    }

    match node {
        FilterConditionNode::Group { conditions, .. } => {
            if conditions.is_empty() {
                warnings.push("An empty condition group has no effect.".to_string());
            }
            for child in conditions {
                validate_node(child, depth + 1, total_nodes, errors, warnings);
            }
        }
        FilterConditionNode::Condition {
            field,
            operator,
            value,
            ..
        } => {
            validate_condition(field, operator, value.as_ref(), errors);
        }
    }
}

fn validate_condition(
    field: &FilterField,
    operator: &str,
    value: Option<&Value>,
    errors: &mut Vec<String>,
) {
    match field {
        FilterField::Keyword => {
            if !matches!(operator, "contains" | "not_contains" | "equals") {
                errors.push(format!("Invalid operator '{operator}' for keyword field."));
                return;
            }
            let valid = value
                .and_then(|v| v.as_str())
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false);
            if !valid {
                errors.push("Keyword condition requires a non-empty text value.".to_string());
            }
        }
        FilterField::Priority => {
            if !matches!(operator, "is" | "in" | "is_not" | "at_least") {
                errors.push(format!("Invalid operator '{operator}' for priority field."));
                return;
            }
            let valid = match value {
                Some(Value::Number(n)) => n.as_i64().map(|p| (1..=4).contains(&p)).unwrap_or(false),
                Some(Value::Array(arr)) => {
                    !arr.is_empty()
                        && arr
                            .iter()
                            .all(|v| v.as_i64().map(|p| (1..=4).contains(&p)).unwrap_or(false))
                }
                _ => false,
            };
            if !valid {
                errors.push("Priority condition requires priority level(s) between 1 and 4.".to_string());
            }
        }
        FilterField::Status => {
            if !matches!(operator, "is" | "is_not") {
                errors.push(format!("Invalid operator '{operator}' for status field."));
                return;
            }
            let valid = value
                .and_then(|v| v.as_str())
                .map(|s| matches!(s, "active" | "completed" | "overdue" | "archived"))
                .unwrap_or(false);
            if !valid {
                errors.push(
                    "Status condition requires 'active', 'completed', 'overdue', or 'archived'."
                        .to_string(),
                );
            }
        }
        FilterField::DueDate => {
            if !matches!(
                operator,
                "is" | "before" | "after" | "between" | "is_empty" | "overdue_gt_days"
            ) {
                errors.push(format!("Invalid operator '{operator}' for due_date field."));
                return;
            }
            if operator == "is_empty" {
                return;
            }
            if operator == "overdue_gt_days" {
                let valid = value
                    .and_then(|v| v.as_i64())
                    .map(|d| (0..=3650).contains(&d))
                    .unwrap_or(false);
                if !valid {
                    errors.push("Overdue days threshold must be between 0 and 3650.".to_string());
                }
                return;
            }
            validate_date_filter_value(operator, value, "due_date", errors);
        }
        FilterField::Project | FilterField::Section => {
            let label = if matches!(field, FilterField::Project) {
                "project"
            } else {
                "section"
            };
            if !matches!(operator, "is" | "is_not" | "in" | "is_empty") {
                errors.push(format!("Invalid operator '{operator}' for {label} field."));
                return;
            }
            if operator == "is_empty" {
                return;
            }
            let valid = match value {
                Some(Value::String(s)) => !s.trim().is_empty(),
                Some(Value::Array(arr)) => {
                    !arr.is_empty()
                        && arr
                            .iter()
                            .all(|v| v.as_str().map(|s| !s.trim().is_empty()).unwrap_or(false))
                }
                _ => false,
            };
            if !valid {
                errors.push(format!("{label} condition requires a selected value."));
            }
        }
        FilterField::Label => {
            if !matches!(operator, "has" | "has_any" | "has_all" | "not_has" | "is_empty") {
                errors.push(format!("Invalid operator '{operator}' for label field."));
                return;
            }
            if operator == "is_empty" {
                return;
            }
            let valid = match value {
                Some(Value::String(s)) => !s.trim().is_empty(),
                Some(Value::Array(arr)) => {
                    !arr.is_empty()
                        && arr
                            .iter()
                            .all(|v| v.as_str().map(|s| !s.trim().is_empty()).unwrap_or(false))
                }
                _ => false,
            };
            if !valid {
                errors.push("Label condition requires at least one label selection.".to_string());
            }
        }
        FilterField::Recurring | FilterField::Favorite => {
            if operator != "is" {
                errors.push(format!("Invalid operator '{operator}' for boolean field."));
                return;
            }
            if !matches!(value, Some(Value::Bool(_))) {
                errors.push("Boolean condition requires true or false.".to_string());
            }
        }
        FilterField::Reminder => {
            if !matches!(operator, "has_active" | "none") {
                errors.push(format!("Invalid operator '{operator}' for reminder field."));
            }
        }
        FilterField::Duration => {
            if !matches!(operator, "gt" | "gte" | "lt" | "lte" | "eq" | "is_empty") {
                errors.push(format!("Invalid operator '{operator}' for duration field."));
                return;
            }
            if operator == "is_empty" {
                return;
            }
            let valid = value
                .and_then(|v| v.as_i64())
                .map(|m| (0..=100_800).contains(&m))
                .unwrap_or(false);
            if !valid {
                errors.push("Duration condition requires a non-negative number of minutes.".to_string());
            }
        }
        FilterField::CreatedDate | FilterField::CompletedDate => {
            let label = if matches!(field, FilterField::CreatedDate) {
                "created_date"
            } else {
                "completed_date"
            };
            if !matches!(operator, "is" | "before" | "after" | "between" | "is_empty") {
                errors.push(format!("Invalid operator '{operator}' for {label} field."));
                return;
            }
            if operator == "is_empty" {
                return;
            }
            validate_date_filter_value(operator, value, label, errors);
        }
    }
}

fn validate_date_filter_value(
    operator: &str,
    value: Option<&Value>,
    field_label: &str,
    errors: &mut Vec<String>,
) {
    if operator == "between" {
        if let Some(Value::Object(obj)) = value {
            let start = obj.get("start").and_then(|v| v.as_str());
            let end = obj.get("end").and_then(|v| v.as_str());
            match (start, end) {
                (Some(s), Some(e)) => {
                    if let (Ok(s_ok), Ok(e_ok)) = (validate_ymd_string(s), validate_ymd_string(e)) {
                        if s_ok > e_ok {
                            errors.push(format!("{field_label} range start cannot be after end."));
                        }
                    } else {
                        errors.push(format!("{field_label} range requires valid YYYY-MM-DD dates."));
                    }
                }
                _ => errors.push(format!("{field_label} between operator requires start and end dates.")),
            }
        } else {
            errors.push(format!("{field_label} between operator requires a date range object."));
        }
        return;
    }

    let raw = match value.and_then(|v| v.as_str()) {
        Some(s) if !s.trim().is_empty() => s.trim(),
        _ => {
            errors.push(format!("{field_label} condition requires a date preset or YYYY-MM-DD value."));
            return;
        }
    };

    if matches!(
        raw,
        "today"
            | "tomorrow"
            | "yesterday"
            | "overdue"
            | "this_week"
            | "next_week"
            | "this_month"
            | "next_month"
            | "next_7_days"
    ) {
        return;
    }

    if validate_ymd_string(raw).is_err() {
        errors.push(format!(
            "Invalid date '{raw}' in {field_label} condition. Expected preset or YYYY-MM-DD."
        ));
    }
}

use chrono::{Datelike, Duration, NaiveDate};

use crate::models::{DateCondition, DurationCondition, DurationOperator, SearchCondition};

pub fn parse_priority_value(raw: &str) -> Result<i32, String> {
    let normalized = raw.trim().to_ascii_lowercase();
    match normalized.as_str() {
        "p1" | "1" | "urgent" => Ok(1),
        "p2" | "2" | "high" => Ok(2),
        "p3" | "3" | "medium" => Ok(3),
        "p4" | "4" | "low" | "none" => Ok(4),
        _ => Err(format!(
            "Invalid priority '{raw}'. Expected p1, p2, p3, p4 (or urgent, high, medium, low)."
        )),
    }
}

pub fn parse_status_value(raw: &str) -> Result<String, String> {
    let normalized = raw.trim().to_ascii_lowercase();
    match normalized.as_str() {
        "active" | "todo" | "open" | "incomplete" => Ok("active".to_string()),
        "completed" | "complete" | "done" => Ok("completed".to_string()),
        "overdue" => Ok("overdue".to_string()),
        "archived" => Ok("archived".to_string()),
        _ => Err(format!(
            "Invalid status '{raw}'. Expected active, completed, overdue, or archived."
        )),
    }
}

pub fn parse_bool_value(operator: &str, raw: &str) -> Result<bool, String> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "true" | "yes" | "1" => Ok(true),
        "false" | "no" | "0" => Ok(false),
        _ => Err(format!(
            "Invalid boolean value '{raw}' for '{operator}:'. Expected true or false."
        )),
    }
}

pub fn parse_has_value(raw: &str) -> Result<SearchCondition, String> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "reminder" | "reminders" => Ok(SearchCondition::HasReminder(true)),
        "no-reminder" | "no_reminder" | "noreminder" | "none" => Ok(SearchCondition::HasReminder(false)),
        _ => Err(format!(
            "Invalid value '{raw}' for 'has:'. Expected 'reminder' or 'no-reminder'."
        )),
    }
}

pub fn parse_date_condition(operator: &str, raw: &str) -> Result<DateCondition, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(format!("Operator '{operator}:' requires a date value."));
    }
    let lower = trimmed.to_ascii_lowercase();

    match lower.as_str() {
        "today" => return Ok(DateCondition::Today),
        "tomorrow" => return Ok(DateCondition::Tomorrow),
        "yesterday" => return Ok(DateCondition::Yesterday),
        "overdue" => {
            if operator == "due" {
                return Ok(DateCondition::Overdue);
            }
            return Err(format!("'overdue' is only supported for 'due:' (not '{operator}:')."));
        }
        "thisweek" | "this_week" | "this-week" => return Ok(DateCondition::ThisWeek),
        "nextweek" | "next_week" | "next-week" => return Ok(DateCondition::NextWeek),
        "thismonth" | "this_month" | "this-month" => return Ok(DateCondition::ThisMonth),
        "nextmonth" | "next_month" | "next-month" => return Ok(DateCondition::NextMonth),
        "next7days" | "next_7_days" | "next-7-days" => return Ok(DateCondition::NextDays { days: 7 }),
        "none" | "unscheduled" => return Ok(DateCondition::None),
        _ => {}
    }

    if let Some(rest) = lower.strip_prefix("overdue>") {
        let rest = rest.trim_start_matches('=');
        let num_str = rest.trim_end_matches('d');
        let days: i64 = num_str.parse().map_err(|_| {
            format!("Invalid overdue day threshold '{trimmed}'. Example: due:overdue>3d")
        })?;
        if days < 0 || days > 3650 {
            return Err("Overdue day threshold must be between 0 and 3650.".to_string());
        }
        let adjusted = if trimmed.to_ascii_lowercase().starts_with("overdue>=") {
            (days - 1).max(0)
        } else {
            days
        };
        return Ok(DateCondition::OverdueMoreThanDays { days: adjusted });
    }

    if let Some(rest) = lower.strip_prefix("next").and_then(|s| s.strip_suffix("days")) {
        let cleaned = rest.trim_matches(|c| c == '_' || c == '-');
        if let Ok(days) = cleaned.parse::<i64>() {
            if days >= 1 && days <= 365 {
                return Ok(DateCondition::NextDays { days });
            }
        }
    }

    if let Some((start_raw, end_raw)) = trimmed.split_once("..") {
        let start = validate_ymd_string(start_raw)?;
        let end = validate_ymd_string(end_raw)?;
        if start > end {
            return Err(format!("Date range start '{start}' cannot be after end '{end}'."));
        }
        return Ok(DateCondition::Range { start, end });
    }

    if let Some(rest) = trimmed.strip_prefix('<') {
        let date = validate_ymd_string(rest)?;
        return Ok(DateCondition::Before { date });
    }

    if let Some(rest) = trimmed.strip_prefix('>') {
        let date = validate_ymd_string(rest)?;
        return Ok(DateCondition::After { date });
    }

    let date = validate_ymd_string(trimmed).map_err(|_| {
        format!(
            "Invalid date value '{trimmed}' for '{operator}:'. Expected today, tomorrow, yesterday, thisweek, nextweek, thismonth, next7days, none, overdue, overdue>3d, or YYYY-MM-DD."
        )
    })?;
    Ok(DateCondition::Exact { date })
}

pub fn validate_ymd_string(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    NaiveDate::parse_from_str(trimmed, "%Y-%m-%d")
        .map_err(|_| format!("Invalid calendar date '{trimmed}'. Expected YYYY-MM-DD."))?;
    Ok(trimmed.to_string())
}

pub fn parse_duration_condition(raw: &str) -> Result<DurationCondition, String> {
    let trimmed = raw.trim().to_ascii_lowercase();
    if trimmed.is_empty() {
        return Err("Operator 'duration:' requires a value such as >30m or <2h.".to_string());
    }

    let (op, expr) = if let Some(rest) = trimmed.strip_prefix(">=") {
        (DurationOperator::Gte, rest.trim())
    } else if let Some(rest) = trimmed.strip_prefix("<=") {
        (DurationOperator::Lte, rest.trim())
    } else if let Some(rest) = trimmed.strip_prefix('>') {
        (DurationOperator::Gt, rest.trim())
    } else if let Some(rest) = trimmed.strip_prefix('<') {
        (DurationOperator::Lt, rest.trim())
    } else if let Some(rest) = trimmed.strip_prefix('=') {
        (DurationOperator::Eq, rest.trim())
    } else {
        (DurationOperator::Eq, trimmed.as_str())
    };

    let minutes = parse_duration_minutes(expr)?;
    Ok(DurationCondition { op, minutes })
}

pub fn parse_duration_minutes(expr: &str) -> Result<i32, String> {
    let clean = expr.trim().to_ascii_lowercase().replace(' ', "");
    if clean.is_empty() {
        return Err("Duration expression cannot be empty.".to_string());
    }

    if let Ok(plain_minutes) = clean.parse::<i32>() {
        if plain_minutes < 0 || plain_minutes > 100_800 {
            return Err("Duration minutes must be between 0 and 100800.".to_string());
        }
        return Ok(plain_minutes);
    }

    let mut total: i32 = 0;
    let mut num_buf = String::new();
    let mut chars = clean.chars().peekable();
    let mut consumed_unit = false;

    while let Some(ch) = chars.next() {
        if ch.is_ascii_digit() {
            num_buf.push(ch);
            continue;
        }
        if num_buf.is_empty() {
            return Err(format!(
                "Invalid duration '{expr}'. Expected formats like 30m, 2h, 1h30m, >60m."
            ));
        }
        let val: i32 = num_buf
            .parse()
            .map_err(|_| format!("Duration number is too large in '{expr}'."))?;
        num_buf.clear();

        let mut unit = String::new();
        unit.push(ch);
        while let Some(&next) = chars.peek() {
            if next.is_ascii_alphabetic() {
                unit.push(next);
                chars.next();
            } else {
                break;
            }
        }

        let multiplier = match unit.as_str() {
            "h" | "hr" | "hrs" | "hour" | "hours" => 60,
            "m" | "min" | "mins" | "minute" | "minutes" => 1,
            _ => {
                return Err(format!(
                    "Unknown duration unit '{unit}' in '{expr}'. Use 'm' (minutes) or 'h' (hours)."
                ));
            }
        };
        consumed_unit = true;
        total = total
            .checked_add(val * multiplier)
            .ok_or_else(|| "Duration exceeds maximum range.".to_string())?;
    }

    if !num_buf.is_empty() {
        if consumed_unit {
            let trailing: i32 = num_buf
                .parse()
                .map_err(|_| format!("Invalid trailing minutes in '{expr}'."))?;
            total += trailing;
        } else {
            return Err(format!("Invalid duration '{expr}'."));
        }
    }

    if total < 0 || total > 100_800 {
        return Err("Duration must be between 0 and 100800 minutes.".to_string());
    }

    Ok(total)
}

pub fn resolve_date_bounds(
    condition: &DateCondition,
    today: NaiveDate,
) -> DateSqlResolution {
    match condition {
        DateCondition::Today => DateSqlResolution::Eq(today.format("%Y-%m-%d").to_string()),
        DateCondition::Tomorrow => {
            DateSqlResolution::Eq((today + Duration::days(1)).format("%Y-%m-%d").to_string())
        }
        DateCondition::Yesterday => {
            DateSqlResolution::Eq((today - Duration::days(1)).format("%Y-%m-%d").to_string())
        }
        DateCondition::Overdue => DateSqlResolution::OverdueBefore(today.format("%Y-%m-%d").to_string()),
        DateCondition::OverdueMoreThanDays { days } => DateSqlResolution::OverdueBefore(
            (today - Duration::days(*days)).format("%Y-%m-%d").to_string(),
        ),
        DateCondition::ThisWeek => {
            let days_from_monday = today.weekday().num_days_from_monday() as i64;
            let start = today - Duration::days(days_from_monday);
            let end = start + Duration::days(6);
            DateSqlResolution::Between(
                start.format("%Y-%m-%d").to_string(),
                end.format("%Y-%m-%d").to_string(),
            )
        }
        DateCondition::NextWeek => {
            let days_from_monday = today.weekday().num_days_from_monday() as i64;
            let this_monday = today - Duration::days(days_from_monday);
            let start = this_monday + Duration::days(7);
            let end = start + Duration::days(6);
            DateSqlResolution::Between(
                start.format("%Y-%m-%d").to_string(),
                end.format("%Y-%m-%d").to_string(),
            )
        }
        DateCondition::ThisMonth => {
            let start = NaiveDate::from_ymd_opt(today.year(), today.month(), 1).unwrap_or(today);
            let next_month_first = if today.month() == 12 {
                NaiveDate::from_ymd_opt(today.year() + 1, 1, 1)
            } else {
                NaiveDate::from_ymd_opt(today.year(), today.month() + 1, 1)
            }
            .unwrap_or(today);
            let end = next_month_first - Duration::days(1);
            DateSqlResolution::Between(
                start.format("%Y-%m-%d").to_string(),
                end.format("%Y-%m-%d").to_string(),
            )
        }
        DateCondition::NextMonth => {
            let (nm_year, nm_month) = if today.month() == 12 {
                (today.year() + 1, 1)
            } else {
                (today.year(), today.month() + 1)
            };
            let start = NaiveDate::from_ymd_opt(nm_year, nm_month, 1).unwrap_or(today);
            let after_month_first = if nm_month == 12 {
                NaiveDate::from_ymd_opt(nm_year + 1, 1, 1)
            } else {
                NaiveDate::from_ymd_opt(nm_year, nm_month + 1, 1)
            }
            .unwrap_or(today);
            let end = after_month_first - Duration::days(1);
            DateSqlResolution::Between(
                start.format("%Y-%m-%d").to_string(),
                end.format("%Y-%m-%d").to_string(),
            )
        }
        DateCondition::NextDays { days } => DateSqlResolution::Between(
            today.format("%Y-%m-%d").to_string(),
            (today + Duration::days(*days)).format("%Y-%m-%d").to_string(),
        ),
        DateCondition::None => DateSqlResolution::IsNull,
        DateCondition::Exact { date } => DateSqlResolution::Eq(date.clone()),
        DateCondition::Before { date } => DateSqlResolution::Lt(date.clone()),
        DateCondition::After { date } => DateSqlResolution::Gt(date.clone()),
        DateCondition::Range { start, end } => DateSqlResolution::Between(start.clone(), end.clone()),
    }
}

pub enum DateSqlResolution {
    IsNull,
    Eq(String),
    Lt(String),
    Gt(String),
    OverdueBefore(String),
    Between(String, String),
}

pub fn validate_ast_limits(node: &SearchCondition, depth: usize, count: &mut usize) -> Result<(), String> {
    if depth > 12 {
        return Err("Search query nesting is too deep (maximum 12 levels).".to_string());
    }
    *count += 1;
    if *count > 80 {
        return Err("Search query contains too many conditions (maximum 80).".to_string());
    }
    match node {
        SearchCondition::And(items) | SearchCondition::Or(items) => {
            for item in items {
                validate_ast_limits(item, depth + 1, count)?;
            }
        }
        SearchCondition::Not(inner) => {
            validate_ast_limits(inner, depth + 1, count)?;
        }
        _ => {}
    }
    Ok(())
}

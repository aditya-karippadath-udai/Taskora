use std::ops::Range;

use chrono::{Datelike, Duration, Months, NaiveDate, Weekday};

use crate::models::DateOrder;
use crate::services::natural_language::confidence::{is_word_boundary, ranges_overlap, SpanMatch};

#[derive(Debug, Clone)]
pub struct DateParseResult {
    pub due_date: Option<SpanMatch<String>>,
    pub deadline: Option<SpanMatch<String>>,
    pub date_range_note: Option<SpanMatch<String>>,
    pub warnings: Vec<String>,
    pub unresolved_expressions: Vec<String>,
    pub consumed_ranges: Vec<Range<usize>>,
}

fn month_from_name(word: &str) -> Option<u32> {
    match word.to_ascii_lowercase().as_str() {
        "jan" | "january" => Some(1),
        "feb" | "february" => Some(2),
        "mar" | "march" => Some(3),
        "apr" | "april" => Some(4),
        "may" => Some(5),
        "jun" | "june" => Some(6),
        "jul" | "july" => Some(7),
        "aug" | "august" => Some(8),
        "sep" | "sept" | "september" => Some(9),
        "oct" | "october" => Some(10),
        "nov" | "november" => Some(11),
        "dec" | "december" => Some(12),
        _ => None,
    }
}

fn weekday_from_name(word: &str) -> Option<(Weekday, &'static str)> {
    match word.to_ascii_lowercase().as_str() {
        "monday" | "mon" => Some((Weekday::Mon, "Monday")),
        "tuesday" | "tue" | "tues" => Some((Weekday::Tue, "Tuesday")),
        "wednesday" | "wed" => Some((Weekday::Wed, "Wednesday")),
        "thursday" | "thu" | "thur" | "thurs" => Some((Weekday::Thu, "Thursday")),
        "friday" | "fri" => Some((Weekday::Fri, "Friday")),
        "saturday" | "sat" => Some((Weekday::Sat, "Saturday")),
        "sunday" | "sun" => Some((Weekday::Sun, "Sunday")),
        _ => None,
    }
}

fn strip_ordinal_suffix(token: &str) -> &str {
    let lower = token.to_ascii_lowercase();
    if lower.ends_with("st") || lower.ends_with("nd") || lower.ends_with("rd") || lower.ends_with("th") {
        let candidate = &token[..token.len().saturating_sub(2)];
        if !candidate.is_empty() && candidate.chars().all(|c| c.is_ascii_digit()) {
            return candidate;
        }
    }
    token
}

fn format_ymd(date: NaiveDate) -> String {
    date.format("%Y-%m-%d").to_string()
}

fn resolve_month_day(
    reference_date: NaiveDate,
    month: u32,
    day: u32,
    explicit_year: Option<i32>,
) -> Result<NaiveDate, String> {
    if let Some(year) = explicit_year {
        return NaiveDate::from_ymd_opt(year, month, day)
            .ok_or_else(|| format!("Invalid calendar date: {year:04}-{month:02}-{day:02}."));
    }

    let current_year = reference_date.year();
    if let Some(candidate) = NaiveDate::from_ymd_opt(current_year, month, day) {
        if candidate >= reference_date {
            return Ok(candidate);
        }
        if let Some(next_year_date) = NaiveDate::from_ymd_opt(current_year + 1, month, day) {
            return Ok(next_year_date);
        }
    }

    // Handle Feb 29 when current year is not a leap year by finding the next valid leap year (up to +8 years)
    if month == 2 && day == 29 {
        for offset in 1..=8 {
            if let Some(leap_date) = NaiveDate::from_ymd_opt(current_year + offset, 2, 29) {
                if leap_date >= reference_date {
                    return Ok(leap_date);
                }
            }
        }
    }

    Err(format!("Invalid calendar date for month {month} day {day}."))
}

fn tokenize_ascii_words(text: &str) -> Vec<(usize, usize, &str)> {
    let bytes = text.as_bytes();
    let mut tokens = Vec::new();
    let mut idx = 0;
    while idx < bytes.len() {
        let ch = bytes[idx];
        if ch.is_ascii_alphanumeric() || ch == b'-' || ch == b'/' {
            let start = idx;
            while idx < bytes.len()
                && (bytes[idx].is_ascii_alphanumeric() || bytes[idx] == b'-' || bytes[idx] == b'/')
            {
                idx += 1;
            }
            let raw = &text[start..idx];
            let trimmed = raw.trim_matches(|c: char| c == '-' || c == '/');
            if !trimmed.is_empty() {
                let lead_trim = raw.len() - raw.trim_start_matches(|c: char| c == '-' || c == '/').len();
                let adj_start = start + lead_trim;
                let adj_end = adj_start + trimmed.len();
                tokens.push((adj_start, adj_end, &text[adj_start..adj_end]));
            }
        } else {
            idx += 1;
        }
    }
    tokens
}

fn number_word_or_digits(token: &str) -> Option<i64> {
    if let Ok(n) = token.parse::<i64>() {
        return Some(n);
    }
    match token.to_ascii_lowercase().as_str() {
        "a" | "an" | "one" => Some(1),
        "two" => Some(2),
        "three" => Some(3),
        "four" => Some(4),
        "five" => Some(5),
        "six" => Some(6),
        "seven" => Some(7),
        "eight" => Some(8),
        "nine" => Some(9),
        "ten" => Some(10),
        "fourteen" => Some(14),
        _ => None,
    }
}

fn resolve_weekday(
    reference_date: NaiveDate,
    target: Weekday,
    display_name: &str,
    modifier: Option<&str>,
    warnings: &mut Vec<String>,
) -> (NaiveDate, f32) {
    let cur_num = reference_date.weekday().num_days_from_monday() as i64;
    let tgt_num = target.num_days_from_monday() as i64;
    let delta_same_or_next = (tgt_num - cur_num).rem_euclid(7);

    match modifier {
        Some("next") => {
            // Documented deterministic rule: "next <weekday>" resolves to that weekday in the
            // next Monday-anchored calendar week (days until next Monday + target weekday offset).
            let days_to_next_monday = 7 - cur_num;
            let resolved = reference_date + Duration::days(days_to_next_monday + tgt_num);
            if delta_same_or_next > 0 && days_to_next_monday + tgt_num >= 7 {
                warnings.push(format!(
                    "Resolved 'next {display_name}' to next week ({}).",
                    format_ymd(resolved)
                ));
            }
            (resolved, 0.90)
        }
        Some("this") => {
            if delta_same_or_next == 0 {
                warnings.push(format!(
                    "Today is {display_name}; resolved 'this {display_name}' to today ({}).",
                    format_ymd(reference_date)
                ));
                (reference_date, 0.85)
            } else if cur_num <= tgt_num {
                let resolved = reference_date + Duration::days(tgt_num - cur_num);
                (resolved, 0.92)
            } else {
                let resolved = reference_date + Duration::days(delta_same_or_next);
                warnings.push(format!(
                    "{display_name} already passed this week; resolved 'this {display_name}' to {}.",
                    format_ymd(resolved)
                ));
                (resolved, 0.80)
            }
        }
        Some("coming") => {
            if delta_same_or_next == 0 {
                let resolved = reference_date + Duration::days(7);
                warnings.push(format!(
                    "Today is {display_name}; resolved 'coming {display_name}' to next {display_name} ({}).",
                    format_ymd(resolved)
                ));
                (resolved, 0.82)
            } else {
                (reference_date + Duration::days(delta_same_or_next), 0.92)
            }
        }
        _ => {
            if delta_same_or_next == 0 {
                let resolved = reference_date + Duration::days(7);
                warnings.push(format!(
                    "Today is {display_name}; resolved '{display_name}' to next {display_name} ({}) — adjust if you meant today ({}).",
                    format_ymd(resolved),
                    format_ymd(reference_date)
                ));
                (resolved, 0.78)
            } else {
                (reference_date + Duration::days(delta_same_or_next), 0.95)
            }
        }
    }
}

fn try_parse_single_date_slice(
    tokens: &[(usize, usize, &str)],
    idx: usize,
    reference_date: NaiveDate,
    date_order: DateOrder,
    warnings: &mut Vec<String>,
) -> Option<(usize, usize, NaiveDate, f32)> {
    let (s0, e0, t0) = tokens[idx];
    let l0 = t0.to_ascii_lowercase();

    if l0 == "today" {
        return Some((s0, e0, reference_date, 0.99));
    }
    if l0 == "tomorrow" {
        return Some((s0, e0, reference_date + Duration::days(1), 0.99));
    }
    if l0 == "day"
        && idx + 2 < tokens.len()
        && tokens[idx + 1].2.eq_ignore_ascii_case("after")
        && tokens[idx + 2].2.eq_ignore_ascii_case("tomorrow")
    {
        return Some((s0, tokens[idx + 2].1, reference_date + Duration::days(2), 0.98));
    }

    if let Some((wd, disp)) = weekday_from_name(&l0) {
        let (date, conf) = resolve_weekday(reference_date, wd, disp, None, warnings);
        return Some((s0, e0, date, conf));
    }

    if (l0 == "next" || l0 == "this" || l0 == "coming") && idx + 1 < tokens.len() {
        if let Some((wd, disp)) = weekday_from_name(tokens[idx + 1].2) {
            let (date, conf) = resolve_weekday(reference_date, wd, disp, Some(&l0), warnings);
            return Some((s0, tokens[idx + 1].1, date, conf));
        }
    }

    // ISO YYYY-MM-DD
    if t0.len() == 10 && t0.as_bytes()[4] == b'-' && t0.as_bytes()[7] == b'-' {
        if let Ok(date) = NaiveDate::parse_from_str(t0, "%Y-%m-%d") {
            return Some((s0, e0, date, 0.99));
        }
    }

    // Numeric slash DD/MM/YYYY or MM/DD/YYYY
    if t0.contains('/') {
        let parts: Vec<&str> = t0.split('/').collect();
        if parts.len() == 3 {
            if let (Ok(p1), Ok(p2), Ok(year)) = (
                parts[0].parse::<u32>(),
                parts[1].parse::<u32>(),
                parts[2].parse::<i32>(),
            ) {
                if (1900..=2100).contains(&year) {
                    if p1 > 12 && p2 <= 12 {
                        if let Some(d) = NaiveDate::from_ymd_opt(year, p2, p1) {
                            return Some((s0, e0, d, 0.97));
                        }
                    } else if p1 <= 12 && p2 > 12 {
                        if date_order == DateOrder::DayFirst {
                            warnings.push(format!(
                                "Date '{t0}' cannot be DD/MM/YYYY; interpreted as MM/DD/YYYY only if confirmed."
                            ));
                        } else if let Some(d) = NaiveDate::from_ymd_opt(year, p1, p2) {
                            return Some((s0, e0, d, 0.94));
                        }
                    } else if p1 <= 12 && p2 <= 12 {
                        match date_order {
                            DateOrder::MonthFirst => {
                                if p1 == p2 {
                                    if let Some(d) = NaiveDate::from_ymd_opt(year, p1, p2) {
                                        return Some((s0, e0, d, 0.98));
                                    }
                                } else if let Some(d) = NaiveDate::from_ymd_opt(year, p1, p2) {
                                    return Some((s0, e0, d, 0.85));
                                }
                            }
                            DateOrder::DayFirst => {
                                if p1 == p2 {
                                    if let Some(d) = NaiveDate::from_ymd_opt(year, p2, p1) {
                                        return Some((s0, e0, d, 0.98));
                                    }
                                } else if let Some(d) = NaiveDate::from_ymd_opt(year, p2, p1) {
                                    return Some((s0, e0, d, 0.85));
                                }
                            }
                            DateOrder::Auto => {
                                if p1 == p2 {
                                    if let Some(d) = NaiveDate::from_ymd_opt(year, p1, p2) {
                                        return Some((s0, e0, d, 0.98));
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Month DD[, YYYY]
    if let Some(month) = month_from_name(&l0) {
        if idx + 1 < tokens.len() {
            let day_str = strip_ordinal_suffix(tokens[idx + 1].2);
            if let Ok(day) = day_str.parse::<u32>() {
                let mut end = tokens[idx + 1].1;
                let mut year: Option<i32> = None;
                if idx + 2 < tokens.len()
                    && tokens[idx + 2].2.len() == 4
                    && tokens[idx + 2].2.chars().all(|c| c.is_ascii_digit())
                {
                    if let Ok(y) = tokens[idx + 2].2.parse::<i32>() {
                        year = Some(y);
                        end = tokens[idx + 2].1;
                    }
                }
                if let Ok(date) = resolve_month_day(reference_date, month, day, year) {
                    return Some((s0, end, date, 0.96));
                }
            }
        }
    }

    // DD Month [YYYY]
    let day_str = strip_ordinal_suffix(t0);
    if let Ok(day) = day_str.parse::<u32>() {
        if (1..=31).contains(&day) && idx + 1 < tokens.len() {
            if let Some(month) = month_from_name(tokens[idx + 1].2) {
                let mut end = tokens[idx + 1].1;
                let mut year: Option<i32> = None;
                if idx + 2 < tokens.len()
                    && tokens[idx + 2].2.len() == 4
                    && tokens[idx + 2].2.chars().all(|c| c.is_ascii_digit())
                {
                    if let Ok(y) = tokens[idx + 2].2.parse::<i32>() {
                        year = Some(y);
                        end = tokens[idx + 2].1;
                    }
                }
                if let Ok(date) = resolve_month_day(reference_date, month, day, year) {
                    return Some((s0, end, date, 0.96));
                }
            }
        }
    }

    None
}

pub fn parse_dates(
    text: &str,
    reference_date: NaiveDate,
    date_order: DateOrder,
    blocked_ranges: &[Range<usize>],
) -> DateParseResult {
    let mut warnings = Vec::new();
    let mut unresolved_expressions = Vec::new();
    let mut consumed_ranges: Vec<Range<usize>> = Vec::new();

    let lower = text.to_ascii_lowercase();
    let bytes = lower.as_bytes();
    let tokens = tokenize_ascii_words(text);

    // 1. Check unresolved vague date phrases (e.g. "sometime next week")
    for phrase in [
        "sometime next week",
        "sometime this week",
        "sometime next month",
        "later this week",
        "end of month",
    ] {
        if let Some(pos) = lower.find(phrase) {
            let end = pos + phrase.len();
            if is_word_boundary(bytes, pos, end)
                && !blocked_ranges.iter().any(|r| ranges_overlap(r, &(pos..end)))
            {
                let original_slice = text[pos..end].to_string();
                unresolved_expressions.push(original_slice.clone());
                warnings.push(format!(
                    "Unresolved date expression '{original_slice}' — please choose a specific calendar date."
                ));
            }
        }
    }

    // 2. Check date ranges ("between X and Y", "from X to Y") first so they are never treated as recurring
    for (i, (s_start, _s_end, tok)) in tokens.iter().enumerate() {
        let tok_lower = tok.to_ascii_lowercase();
        if tok_lower == "between" || tok_lower == "from" {
            let connector = if tok_lower == "between" { "and" } else { "to" };
            if i + 1 < tokens.len() {
                let mut temp_warnings = Vec::new();
                if let Some((_d1_start, d1_end, d1, _)) =
                    try_parse_single_date_slice(&tokens, i + 1, reference_date, date_order, &mut temp_warnings)
                {
                    if let Some(conn_idx) = tokens
                        .iter()
                        .position(|(ts, _, w)| *ts >= d1_end && w.eq_ignore_ascii_case(connector))
                    {
                        if conn_idx + 1 < tokens.len() {
                            if let Some((_d2_start, d2_end, d2, _)) = try_parse_single_date_slice(
                                &tokens,
                                conn_idx + 1,
                                reference_date,
                                date_order,
                                &mut temp_warnings,
                            ) {
                                let range = *s_start..d2_end;
                                if !blocked_ranges.iter().any(|r| ranges_overlap(r, &range)) {
                                    let phrase = text[range.clone()].to_string();
                                    consumed_ranges.push(range.clone());
                                    warnings.push(format!(
                                        "Date range detected ('{phrase}': {} to {}). Preserved as note; confirm due date ({}) or deadline ({}).",
                                        format_ymd(d1),
                                        format_ymd(d2),
                                        format_ymd(d1),
                                        format_ymd(d2),
                                    ));
                                    return DateParseResult {
                                        due_date: Some(SpanMatch {
                                            value: format_ymd(d1),
                                            range: range.clone(),
                                            confidence: 0.72,
                                        }),
                                        deadline: Some(SpanMatch {
                                            value: format_ymd(d2),
                                            range: range.clone(),
                                            confidence: 0.72,
                                        }),
                                        date_range_note: Some(SpanMatch {
                                            value: format!(
                                                "Schedule window: {phrase} ({} to {})",
                                                format_ymd(d1),
                                                format_ymd(d2)
                                            ),
                                            range,
                                            confidence: 0.85,
                                        }),
                                        warnings,
                                        unresolved_expressions,
                                        consumed_ranges,
                                    };
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // 3. Relative phrases: "yesterday" -> validation warning, do NOT silently set past due date
    for &(s, e, tok) in &tokens {
        if tok.eq_ignore_ascii_case("yesterday") {
            let range = s..e;
            if !blocked_ranges.iter().any(|r| ranges_overlap(r, &range)) {
                let ymd = format_ymd(reference_date - Duration::days(1));
                warnings.push(format!(
                    "'yesterday' ({ymd}) is in the past; due date was not set automatically."
                ));
                unresolved_expressions.push(text[range].to_string());
                return DateParseResult {
                    due_date: None,
                    deadline: None,
                    date_range_note: None,
                    warnings,
                    unresolved_expressions,
                    consumed_ranges,
                };
            }
        }
    }

    // 4. Relative offsets: "in N days", "in a week", "in N weeks", "in a month", "in N months"
    for i in 0..tokens.len() {
        let (s0, _, t0) = tokens[i];
        if !t0.eq_ignore_ascii_case("in") || i + 2 >= tokens.len() {
            continue;
        }
        if let Some(count) = number_word_or_digits(tokens[i + 1].2) {
            if count > 0 && count <= 3650 {
                let unit = tokens[i + 2].2.to_ascii_lowercase();
                let end = tokens[i + 2].1;
                let range = s0..end;
                if blocked_ranges.iter().any(|r| ranges_overlap(r, &range)) {
                    continue;
                }
                let resolved = match unit.as_str() {
                    "day" | "days" => Some(reference_date + Duration::days(count)),
                    "week" | "weeks" => Some(reference_date + Duration::days(count * 7)),
                    "month" | "months" => reference_date.checked_add_months(Months::new(count as u32)),
                    _ => None,
                };
                if let Some(date) = resolved {
                    consumed_ranges.push(range.clone());
                    return DateParseResult {
                        due_date: Some(SpanMatch {
                            value: format_ymd(date),
                            range,
                            confidence: 0.97,
                        }),
                        deadline: None,
                        date_range_note: None,
                        warnings,
                        unresolved_expressions,
                        consumed_ranges,
                    };
                }
            }
        }
    }

    // 5. Explicit "by <date>" / "on <date>" / "due <date>" / "deadline <date>" or standalone dates
    let mut due_match: Option<SpanMatch<String>> = None;
    let mut deadline_match: Option<SpanMatch<String>> = None;

    let mut i = 0;
    while i < tokens.len() {
        let (s_tok, _e_tok, tok_str) = tokens[i];
        let tok_lower = tok_str.to_ascii_lowercase();

        // Check ambiguous numeric slash dates (both <= 12 and unequal under Auto)
        if tok_str.contains('/') {
            let parts: Vec<&str> = tok_str.split('/').collect();
            if parts.len() == 3 {
                if let (Ok(p1), Ok(p2), Ok(year)) = (
                    parts[0].parse::<u32>(),
                    parts[1].parse::<u32>(),
                    parts[2].parse::<i32>(),
                ) {
                    if (1900..=2100).contains(&year)
                        && p1 >= 1
                        && p1 <= 12
                        && p2 >= 1
                        && p2 <= 12
                        && p1 != p2
                        && date_order == DateOrder::Auto
                    {
                        warnings.push(format!(
                            "Ambiguous numeric date '{tok_str}' — could be MM/DD or DD/MM; please verify or use YYYY-MM-DD."
                        ));
                        unresolved_expressions.push(tok_str.to_string());
                        i += 1;
                        continue;
                    }
                }
            }
        }

        // Check invalid Feb 29 or invalid month/day like "February 30" or "Feb 29 2026"
        if let Some(month) = month_from_name(&tok_lower) {
            if i + 1 < tokens.len() {
                let day_str = strip_ordinal_suffix(tokens[i + 1].2);
                if let Ok(day) = day_str.parse::<u32>() {
                    let year = if i + 2 < tokens.len()
                        && tokens[i + 2].2.len() == 4
                        && tokens[i + 2].2.chars().all(|c| c.is_ascii_digit())
                    {
                        tokens[i + 2].2.parse::<i32>().ok()
                    } else {
                        None
                    };
                    if let Err(err_msg) = resolve_month_day(reference_date, month, day, year) {
                        warnings.push(err_msg);
                        unresolved_expressions.push(text[s_tok..tokens[i + 1].1].to_string());
                        i += 2;
                        continue;
                    }
                }
            }
        }

        // Check invalid ISO YYYY-MM-DD dates (e.g. 2026-02-29)
        if tok_str.len() == 10
            && tok_str.as_bytes()[4] == b'-'
            && tok_str.as_bytes()[7] == b'-'
            && tok_str
                .bytes()
                .enumerate()
                .all(|(idx, b)| idx == 4 || idx == 7 || b.is_ascii_digit())
            && NaiveDate::parse_from_str(tok_str, "%Y-%m-%d").is_err()
            && !blocked_ranges.iter().any(|r| ranges_overlap(r, &(s_tok.._e_tok)))
        {
            warnings.push(format!("Invalid calendar date '{tok_str}'."));
            unresolved_expressions.push(tok_str.to_string());
            i += 1;
            continue;
        }

        let mut local_warnings = Vec::new();
        if let Some((d_start, d_end, date, conf)) =
            try_parse_single_date_slice(&tokens, i, reference_date, date_order, &mut local_warnings)
        {
            // Expand backward to include optional connector ("by", "on", "due", "deadline", "before")
            let mut full_start = d_start;
            let mut is_deadline_keyword = false;
            if i > 0 {
                let prev = tokens[i - 1].2.to_ascii_lowercase();
                if matches!(prev.as_str(), "by" | "on" | "due" | "deadline" | "before") {
                    full_start = tokens[i - 1].0;
                    is_deadline_keyword = matches!(prev.as_str(), "deadline" | "before" | "by");
                }
            }

            let span_range = full_start..d_end;
            if !blocked_ranges.iter().any(|r| ranges_overlap(r, &span_range))
                && !consumed_ranges.iter().any(|r| ranges_overlap(r, &span_range))
            {
                warnings.extend(local_warnings);
                consumed_ranges.push(span_range.clone());

                if is_deadline_keyword || (due_match.is_some() && deadline_match.is_none()) {
                    deadline_match = Some(SpanMatch {
                        value: format_ymd(date),
                        range: span_range,
                        confidence: conf,
                    });
                } else if due_match.is_none() {
                    due_match = Some(SpanMatch {
                        value: format_ymd(date),
                        range: span_range,
                        confidence: conf,
                    });
                }

                // Advance past consumed tokens
                while i < tokens.len() && tokens[i].1 <= d_end {
                    i += 1;
                }
                continue;
            }
        }

        i += 1;
    }

    DateParseResult {
        due_date: due_match,
        deadline: deadline_match,
        date_range_note: None,
        warnings,
        unresolved_expressions,
        consumed_ranges,
    }
}

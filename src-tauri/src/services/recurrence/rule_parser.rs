use std::ops::Range;

use chrono::{Datelike, Duration, NaiveDate};

use crate::models::{EndCondition, MonthlyPolicy, ParsedRecurrence, RecurrenceFrequency};
use crate::services::recurrence::date_calculator::{format_rule_summary, generate_occurrence_dates};
use crate::services::recurrence::rule_validator::validate_and_normalize_spec;

#[derive(Debug, Clone)]
pub struct RecurrenceParseResult {
    pub recurrence: ParsedRecurrence,
    pub consumed_ranges: Vec<Range<usize>>,
}

fn month_from_word(word: &str) -> Option<i32> {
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

fn weekday_from_word(word: &str) -> Option<i32> {
    let clean = word.trim_end_matches('s').to_ascii_lowercase();
    match clean.as_str() {
        "monday" | "mon" => Some(1),
        "tuesday" | "tue" => Some(2),
        "wednesday" | "wed" => Some(3),
        "thursday" | "thu" | "thur" => Some(4),
        "friday" | "fri" => Some(5),
        "saturday" | "sat" => Some(6),
        "sunday" | "sun" => Some(7),
        _ => None,
    }
}

fn ordinal_word_or_token(word: &str) -> Option<i32> {
    let lower = word.to_ascii_lowercase();
    match lower.as_str() {
        "first" | "1st" => Some(1),
        "second" | "2nd" => Some(2),
        "third" | "3rd" => Some(3),
        "fourth" | "4th" => Some(4),
        "last" | "final" => Some(-1),
        _ => {
            let stripped = lower
                .strip_suffix("st")
                .or_else(|| lower.strip_suffix("nd"))
                .or_else(|| lower.strip_suffix("rd"))
                .or_else(|| lower.strip_suffix("th"))?;
            let n = stripped.parse::<i32>().ok()?;
            if (1..=31).contains(&n) {
                Some(n)
            } else {
                None
            }
        }
    }
}

fn number_word_or_int(word: &str) -> Option<i32> {
    if let Ok(n) = word.parse::<i32>() {
        if n > 0 {
            return Some(n);
        }
    }
    match word.to_ascii_lowercase().as_str() {
        "one" | "a" | "an" => Some(1),
        "two" => Some(2),
        "three" => Some(3),
        "four" => Some(4),
        "five" => Some(5),
        "six" => Some(6),
        "seven" => Some(7),
        "eight" => Some(8),
        "nine" => Some(9),
        "ten" => Some(10),
        "twelve" => Some(12),
        _ => None,
    }
}

#[derive(Debug, Clone)]
struct WordToken<'a> {
    start: usize,
    end: usize,
    raw: &'a str,
    lower: String,
}

fn tokenize_words(text: &str) -> Vec<WordToken<'_>> {
    let bytes = text.as_bytes();
    let mut tokens = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i].is_ascii_alphanumeric() || bytes[i] == b'-' {
            let start = i;
            while i < bytes.len() && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'-') {
                i += 1;
            }
            let raw = &text[start..i];
            let trimmed = raw.trim_matches('-');
            if !trimmed.is_empty() {
                let lead = raw.len() - raw.trim_start_matches('-').len();
                let s = start + lead;
                let e = s + trimmed.len();
                tokens.push(WordToken {
                    start: s,
                    end: e,
                    raw: &text[s..e],
                    lower: text[s..e].to_ascii_lowercase(),
                });
            }
        } else {
            i += 1;
        }
    }
    tokens
}

fn parse_end_date_after(
    tokens: &[WordToken<'_>],
    idx: usize,
    reference_date: NaiveDate,
) -> Option<(NaiveDate, usize)> {
    if idx >= tokens.len() {
        return None;
    }
    let t = &tokens[idx];
    if let Ok(iso) = NaiveDate::parse_from_str(t.raw, "%Y-%m-%d") {
        return Some((iso, idx + 1));
    }

    // Month Day [Year]
    if let Some(month) = month_from_word(&t.lower) {
        if idx + 1 < tokens.len() {
            let day_clean = tokens[idx + 1]
                .lower
                .trim_end_matches("st")
                .trim_end_matches("nd")
                .trim_end_matches("rd")
                .trim_end_matches("th");
            if let Ok(day) = day_clean.parse::<u32>() {
                let mut next_idx = idx + 2;
                let mut explicit_year: Option<i32> = None;
                if next_idx < tokens.len() {
                    if let Ok(yr) = tokens[next_idx].raw.parse::<i32>() {
                        if (2000..=2100).contains(&yr) {
                            explicit_year = Some(yr);
                            next_idx += 1;
                        }
                    }
                }
                let year = explicit_year.unwrap_or_else(|| {
                    let cur_y = reference_date.year();
                    if let Some(d) = NaiveDate::from_ymd_opt(cur_y, month as u32, day) {
                        if d >= reference_date {
                            cur_y
                        } else {
                            cur_y + 1
                        }
                    } else {
                        cur_y
                    }
                });
                if let Some(d) = NaiveDate::from_ymd_opt(year, month as u32, day) {
                    return Some((d, next_idx));
                }
            }
        }
    }

    None
}

fn parse_end_modifier(
    tokens: &[WordToken<'_>],
    start_idx: usize,
    reference_date: NaiveDate,
) -> (Option<NaiveDate>, Option<i32>, usize, Option<Range<usize>>) {
    let mut idx = start_idx;
    if idx >= tokens.len() {
        return (None, None, idx, None);
    }

    // "until <date>" or "till <date>"
    if (tokens[idx].lower == "until" || tokens[idx].lower == "till") && idx + 1 < tokens.len() {
        if let Some((end_d, next_idx)) = parse_end_date_after(tokens, idx + 1, reference_date) {
            let span = tokens[idx].start..tokens[next_idx - 1].end;
            return (Some(end_d), None, next_idx, Some(span));
        }
    }

    // "for N occurrences" / "for N times"
    if tokens[idx].lower == "for" && idx + 2 < tokens.len() {
        if let Some(n) = number_word_or_int(&tokens[idx + 1].lower) {
            let unit = tokens[idx + 2].lower.as_str();
            if unit == "occurrence" || unit == "occurrences" || unit == "time" || unit == "times" {
                let span = tokens[idx].start..tokens[idx + 2].end;
                idx += 3;
                return (None, Some(n), idx, Some(span));
            }
        }
    }

    // "N occurrences" / "N times"
    if idx + 1 < tokens.len() {
        if let Some(n) = number_word_or_int(&tokens[idx].lower) {
            let unit = tokens[idx + 1].lower.as_str();
            if unit == "occurrence" || unit == "occurrences" || unit == "time" || unit == "times" {
                let span = tokens[idx].start..tokens[idx + 1].end;
                idx += 2;
                return (None, Some(n), idx, Some(span));
            }
        }
    }

    (None, None, start_idx, None)
}

pub fn parse_recurrence_phrase(
    text: &str,
    reference_date: NaiveDate,
    explicit_start_date: Option<NaiveDate>,
) -> Option<RecurrenceParseResult> {
    let tokens = tokenize_words(text);
    if tokens.is_empty() {
        return None;
    }

    let mut matched: Option<(
        RecurrenceFrequency,
        i32,
        Vec<i32>,
        Option<i32>,
        Option<i32>,
        Option<i32>,
        Option<i32>,
        usize,
        usize,
        f32,
    )> = None;

    // Pass 1: Explicit multi-word recurrence expressions ("on the ... of every month", "every ...", "each ...")
    for i in 0..tokens.len() {
        let w = tokens[i].lower.as_str();

        // 1) "on the first/second/third/fourth/last <weekday> of every/each/the month"
        //    OR "on the 1st/15th/last day of every/each/the month"
        if w == "on" && i + 4 < tokens.len() && tokens[i + 1].lower == "the" {
            if let Some(ord) = ordinal_word_or_token(&tokens[i + 2].lower) {
                // Case A: on the 1st day of every month
                if tokens[i + 3].lower == "day"
                    && i + 6 < tokens.len()
                    && tokens[i + 4].lower == "of"
                    && (tokens[i + 5].lower == "every" || tokens[i + 5].lower == "each")
                    && tokens[i + 6].lower == "month"
                {
                    matched = Some((
                        RecurrenceFrequency::Monthly,
                        1,
                        Vec::new(),
                        Some(ord),
                        None,
                        None,
                        None,
                        i,
                        i + 7,
                        0.96,
                    ));
                    break;
                }
                // Case B: on the first Monday of every month
                if let Some(wd) = weekday_from_word(&tokens[i + 3].lower) {
                    if (1..=4).contains(&ord) || ord == -1 {
                        if i + 6 < tokens.len()
                            && tokens[i + 4].lower == "of"
                            && (tokens[i + 5].lower == "every"
                                || tokens[i + 5].lower == "each"
                                || tokens[i + 5].lower == "the")
                            && tokens[i + 6].lower == "month"
                        {
                            matched = Some((
                                RecurrenceFrequency::Monthly,
                                1,
                                Vec::new(),
                                None,
                                None,
                                Some(ord),
                                Some(wd),
                                i,
                                i + 7,
                                0.96,
                            ));
                            break;
                        }
                    }
                }
                // Case C: on the 15th of every month
                if i + 5 < tokens.len()
                    && tokens[i + 3].lower == "of"
                    && (tokens[i + 4].lower == "every" || tokens[i + 4].lower == "each")
                    && tokens[i + 5].lower == "month"
                {
                    matched = Some((
                        RecurrenceFrequency::Monthly,
                        1,
                        Vec::new(),
                        Some(ord),
                        None,
                        None,
                        None,
                        i,
                        i + 6,
                        0.95,
                    ));
                    break;
                }
            }
        }

        // 2) "every ..." / "each ..."
        if w == "every" || w == "each" {
            if i + 1 >= tokens.len() {
                continue;
            }
            let w1 = tokens[i + 1].lower.as_str();

            // "every other day/week/month/year/<weekday>"
            if w1 == "other" && i + 2 < tokens.len() {
                let w2 = tokens[i + 2].lower.as_str();
                if w2 == "day" {
                    matched = Some((RecurrenceFrequency::Daily, 2, Vec::new(), None, None, None, None, i, i + 3, 0.94));
                    break;
                }
                if w2 == "week" {
                    matched = Some((RecurrenceFrequency::Weekly, 2, Vec::new(), None, None, None, None, i, i + 3, 0.94));
                    break;
                }
                if w2 == "month" {
                    matched = Some((RecurrenceFrequency::Monthly, 2, Vec::new(), None, None, None, None, i, i + 3, 0.94));
                    break;
                }
                if w2 == "year" {
                    matched = Some((RecurrenceFrequency::Yearly, 2, Vec::new(), None, None, None, None, i, i + 3, 0.94));
                    break;
                }
                if let Some(wd) = weekday_from_word(w2) {
                    matched = Some((RecurrenceFrequency::Weekly, 2, vec![wd], None, None, None, None, i, i + 3, 0.93));
                    break;
                }
            }

            // "every weekday(s)"
            if w1 == "weekday" || w1 == "weekdays" {
                matched = Some((
                    RecurrenceFrequency::Weekly,
                    1,
                    vec![1, 2, 3, 4, 5],
                    None,
                    None,
                    None,
                    None,
                    i,
                    i + 2,
                    0.97,
                ));
                break;
            }

            // "every weekend(s)"
            if w1 == "weekend" || w1 == "weekends" {
                matched = Some((
                    RecurrenceFrequency::Weekly,
                    1,
                    vec![6, 7],
                    None,
                    None,
                    None,
                    None,
                    i,
                    i + 2,
                    0.96,
                ));
                break;
            }

            // "every 15th of the month"
            if let Some(ord) = ordinal_word_or_token(w1) {
                if i + 4 < tokens.len()
                    && tokens[i + 2].lower == "of"
                    && (tokens[i + 3].lower == "the" || tokens[i + 3].lower == "every")
                    && tokens[i + 4].lower == "month"
                {
                    matched = Some((
                        RecurrenceFrequency::Monthly,
                        1,
                        Vec::new(),
                        Some(ord),
                        None,
                        None,
                        None,
                        i,
                        i + 5,
                        0.95,
                    ));
                    break;
                }
            }

            // "every N days/weeks/months/years"
            if let Some(interval) = number_word_or_int(w1) {
                if i + 2 < tokens.len() {
                    let unit = tokens[i + 2].lower.as_str();
                    if unit == "day" || unit == "days" {
                        matched = Some((RecurrenceFrequency::Daily, interval, Vec::new(), None, None, None, None, i, i + 3, 0.96));
                        break;
                    }
                    if unit == "week" || unit == "weeks" {
                        let mut end_tok = i + 3;
                        let mut days = Vec::new();
                        if end_tok < tokens.len() && tokens[end_tok].lower == "on" {
                            let mut j = end_tok + 1;
                            while j < tokens.len() {
                                if tokens[j].lower == "and" {
                                    j += 1;
                                    continue;
                                }
                                if let Some(wd) = weekday_from_word(&tokens[j].lower) {
                                    days.push(wd);
                                    j += 1;
                                    end_tok = j;
                                } else {
                                    break;
                                }
                            }
                        }
                        matched = Some((RecurrenceFrequency::Weekly, interval, days, None, None, None, None, i, end_tok, 0.96));
                        break;
                    }
                    if unit == "month" || unit == "months" {
                        matched = Some((RecurrenceFrequency::Monthly, interval, Vec::new(), None, None, None, None, i, i + 3, 0.96));
                        break;
                    }
                    if unit == "year" || unit == "years" {
                        let mut end_tok = i + 3;
                        let mut dom = None;
                        let mut moy = None;
                        if end_tok + 2 < tokens.len() && tokens[end_tok].lower == "on" {
                            if let Some(m) = month_from_word(&tokens[end_tok + 1].lower) {
                                let d_clean = tokens[end_tok + 2]
                                    .lower
                                    .trim_end_matches("st")
                                    .trim_end_matches("nd")
                                    .trim_end_matches("rd")
                                    .trim_end_matches("th");
                                if let Ok(d) = d_clean.parse::<i32>() {
                                    if (1..=31).contains(&d) {
                                        moy = Some(m);
                                        dom = Some(d);
                                        end_tok += 3;
                                    }
                                }
                            }
                        }
                        matched = Some((RecurrenceFrequency::Yearly, interval, Vec::new(), dom, moy, None, None, i, end_tok, 0.96));
                        break;
                    }
                }
            }

            // "every day"
            if w1 == "day" {
                matched = Some((RecurrenceFrequency::Daily, 1, Vec::new(), None, None, None, None, i, i + 2, 0.97));
                break;
            }

            // "every week [on ...]"
            if w1 == "week" {
                let mut end_tok = i + 2;
                let mut days = Vec::new();
                if end_tok < tokens.len() && tokens[end_tok].lower == "on" {
                    let mut j = end_tok + 1;
                    while j < tokens.len() {
                        if tokens[j].lower == "and" {
                            j += 1;
                            continue;
                        }
                        if let Some(wd) = weekday_from_word(&tokens[j].lower) {
                            days.push(wd);
                            j += 1;
                            end_tok = j;
                        } else {
                            break;
                        }
                    }
                }
                matched = Some((RecurrenceFrequency::Weekly, 1, days, None, None, None, None, i, end_tok, 0.96));
                break;
            }

            // "every month [on the ...]"
            if w1 == "month" {
                let mut end_tok = i + 2;
                let mut dom = None;
                let mut wom = None;
                let mut wdom = None;
                if end_tok + 2 < tokens.len()
                    && tokens[end_tok].lower == "on"
                    && tokens[end_tok + 1].lower == "the"
                {
                    if let Some(ord) = ordinal_word_or_token(&tokens[end_tok + 2].lower) {
                        if end_tok + 3 < tokens.len() {
                            if let Some(wd) = weekday_from_word(&tokens[end_tok + 3].lower) {
                                if (1..=4).contains(&ord) || ord == -1 {
                                    wom = Some(ord);
                                    wdom = Some(wd);
                                    end_tok += 4;
                                }
                            } else if tokens[end_tok + 3].lower == "day" {
                                dom = Some(ord);
                                end_tok += 4;
                            } else {
                                dom = Some(ord);
                                end_tok += 3;
                            }
                        } else {
                            dom = Some(ord);
                            end_tok += 3;
                        }
                    }
                }
                matched = Some((RecurrenceFrequency::Monthly, 1, Vec::new(), dom, None, wom, wdom, i, end_tok, 0.96));
                break;
            }

            // "every year [on December 15]"
            if w1 == "year" {
                let mut end_tok = i + 2;
                let mut dom = None;
                let mut moy = None;
                if end_tok + 2 < tokens.len() && tokens[end_tok].lower == "on" {
                    if let Some(m) = month_from_word(&tokens[end_tok + 1].lower) {
                        let d_clean = tokens[end_tok + 2]
                            .lower
                            .trim_end_matches("st")
                            .trim_end_matches("nd")
                            .trim_end_matches("rd")
                            .trim_end_matches("th");
                        if let Ok(d) = d_clean.parse::<i32>() {
                            if (1..=31).contains(&d) {
                                moy = Some(m);
                                dom = Some(d);
                                end_tok += 3;
                            }
                        }
                    }
                }
                matched = Some((RecurrenceFrequency::Yearly, 1, Vec::new(), dom, moy, None, None, i, end_tok, 0.96));
                break;
            }

            // "every Monday[, Wednesday, and Friday]"
            if let Some(first_wd) = weekday_from_word(w1) {
                let mut days = vec![first_wd];
                let mut end_tok = i + 2;
                let mut j = i + 2;
                while j < tokens.len() {
                    if tokens[j].lower == "and" {
                        j += 1;
                        continue;
                    }
                    if let Some(wd) = weekday_from_word(&tokens[j].lower) {
                        days.push(wd);
                        j += 1;
                        end_tok = j;
                    } else {
                        break;
                    }
                }
                matched = Some((RecurrenceFrequency::Weekly, 1, days, None, None, None, None, i, end_tok, 0.96));
                break;
            }
        }
    }

    // Pass 2: Standalone frequency keywords (scanned right-to-left so trailing adverb wins over title adjectives)
    if matched.is_none() {
        for i in (0..tokens.len()).rev() {
            let w = tokens[i].lower.as_str();
            match w {
                "daily" => {
                    matched = Some((RecurrenceFrequency::Daily, 1, Vec::new(), None, None, None, None, i, i + 1, 0.92));
                    break;
                }
                "weekly" => {
                    matched = Some((RecurrenceFrequency::Weekly, 1, Vec::new(), None, None, None, None, i, i + 1, 0.91));
                    break;
                }
                "weekdays" => {
                    matched = Some((RecurrenceFrequency::Weekly, 1, vec![1, 2, 3, 4, 5], None, None, None, None, i, i + 1, 0.90));
                    break;
                }
                "weekends" => {
                    matched = Some((RecurrenceFrequency::Weekly, 1, vec![6, 7], None, None, None, None, i, i + 1, 0.90));
                    break;
                }
                "monthly" => {
                    matched = Some((RecurrenceFrequency::Monthly, 1, Vec::new(), None, None, None, None, i, i + 1, 0.91));
                    break;
                }
                "yearly" | "annually" => {
                    matched = Some((RecurrenceFrequency::Yearly, 1, Vec::new(), None, None, None, None, i, i + 1, 0.91));
                    break;
                }
                _ => {}
            }
        }
    }

    let (
        frequency,
        interval,
        days_of_week,
        day_of_month,
        month_of_year,
        week_of_month,
        weekday_of_month,
        start_tok,
        end_tok,
        confidence,
    ) = matched?;

    let mut consumed_ranges = vec![tokens[start_tok].start..tokens[end_tok - 1].end];

    let (end_date, max_occurrences, _after_end_idx, end_span) =
        parse_end_modifier(&tokens, end_tok, reference_date);
    if let Some(span) = end_span {
        consumed_ranges.push(span);
    }

    let end_condition = if end_date.is_some() {
        EndCondition::OnDate
    } else if max_occurrences.is_some() {
        EndCondition::AfterCount
    } else {
        EndCondition::Never
    };

    let base_start = explicit_start_date.unwrap_or(reference_date);
    let temp_spec = validate_and_normalize_spec(
        frequency,
        interval,
        &base_start.format("%Y-%m-%d").to_string(),
        end_date.map(|d| d.format("%Y-%m-%d").to_string()).as_deref(),
        max_occurrences,
        Some(days_of_week.clone()),
        day_of_month,
        month_of_year,
        week_of_month,
        weekday_of_month,
        Some(MonthlyPolicy::Clamp),
        Some(end_condition),
    )
    .ok()?;

    // Align start_date to the first valid matching occurrence >= base_start if possible
    let aligned_start = if explicit_start_date.is_some() {
        base_start
    } else {
        let horizon = base_start + Duration::days(735);
        generate_occurrence_dates(&temp_spec, horizon, 1)
            .into_iter()
            .next()
            .map(|(_, d)| d)
            .unwrap_or(base_start)
    };

    let final_spec = validate_and_normalize_spec(
        frequency,
        interval,
        &aligned_start.format("%Y-%m-%d").to_string(),
        end_date.map(|d| d.format("%Y-%m-%d").to_string()).as_deref(),
        max_occurrences,
        Some(days_of_week),
        day_of_month,
        month_of_year,
        week_of_month,
        weekday_of_month,
        Some(MonthlyPolicy::Clamp),
        Some(end_condition),
    )
    .ok()?;

    let summary = format_rule_summary(&final_spec);

    Some(RecurrenceParseResult {
        recurrence: ParsedRecurrence {
            frequency: final_spec.frequency,
            interval: final_spec.interval,
            start_date: final_spec.start_date.format("%Y-%m-%d").to_string(),
            end_date: final_spec.end_date.map(|d| d.format("%Y-%m-%d").to_string()),
            max_occurrences: final_spec.max_occurrences,
            days_of_week: final_spec.days_of_week,
            day_of_month: final_spec.day_of_month,
            month_of_year: final_spec.month_of_year,
            week_of_month: final_spec.week_of_month,
            weekday_of_month: final_spec.weekday_of_month,
            monthly_policy: final_spec.monthly_policy,
            end_condition: final_spec.end_condition,
            summary,
            confidence,
        },
        consumed_ranges,
    })
}

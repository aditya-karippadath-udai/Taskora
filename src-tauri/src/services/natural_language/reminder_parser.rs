use std::ops::Range;

use chrono::{Datelike, Duration, NaiveDate, NaiveDateTime, NaiveTime, Weekday};

use crate::models::{ParsedReminder, ReminderType};
use crate::services::natural_language::confidence::{is_word_boundary, ranges_overlap};
use crate::services::reminders::reminder_calculator::{format_utc_iso, local_wall_to_utc};

#[derive(Debug, Clone)]
pub struct PendingParsedReminder {
    pub reminder: ParsedReminder,
    /// When `reminder_type == Absolute` and user gave only a clock time (`HH:MM`),
    /// `parser.rs` resolves this against `resolved_due_date.unwrap_or(ref_date)`.
    pub pending_clock_time: Option<NaiveTime>,
    pub explicit_date: Option<NaiveDate>,
}

#[derive(Debug, Clone)]
pub struct ReminderParseResult {
    pub reminders: Vec<PendingParsedReminder>,
    pub inferred_due_date: Option<String>,
    pub warnings: Vec<String>,
    pub unresolved_expressions: Vec<String>,
    pub consumed_ranges: Vec<Range<usize>>,
}

#[derive(Debug, Clone)]
struct WordToken<'a> {
    start: usize,
    end: usize,
    raw: &'a str,
    lower: String,
}

fn tokenize_tokens(text: &str) -> Vec<WordToken<'_>> {
    let bytes = text.as_bytes();
    let mut tokens = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        let ch = bytes[i];
        if ch.is_ascii_alphanumeric() || ch == b':' || ch == b'-' || ch == b'.' {
            let start = i;
            while i < bytes.len()
                && (bytes[i].is_ascii_alphanumeric()
                    || bytes[i] == b':'
                    || bytes[i] == b'-'
                    || bytes[i] == b'.')
            {
                i += 1;
            }
            let raw = &text[start..i];
            let trimmed = raw.trim_matches(|c: char| !c.is_ascii_alphanumeric());
            if !trimmed.is_empty() {
                let lead = raw
                    .len()
                    .saturating_sub(raw.trim_start_matches(|c: char| !c.is_ascii_alphanumeric()).len());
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

fn parse_number_word(word: &str) -> Option<i32> {
    if let Ok(n) = word.parse::<i32>() {
        if n > 0 {
            return Some(n);
        }
    }
    match word.to_ascii_lowercase().as_str() {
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
        "twelve" => Some(12),
        "fifteen" => Some(15),
        "twenty" => Some(20),
        "thirty" => Some(30),
        "forty-five" | "fortyfive" => Some(45),
        "half" => Some(30),
        _ => None,
    }
}

fn unit_multiplier(unit: &str) -> Option<(i32, &'static str, &'static str)> {
    match unit {
        "minute" | "minutes" | "min" | "mins" | "m" => Some((1, "minute", "minutes")),
        "hour" | "hours" | "hr" | "hrs" | "h" => Some((60, "hour", "hours")),
        "day" | "days" | "d" => Some((1440, "day", "days")),
        "week" | "weeks" | "wk" | "wks" | "w" => Some((10080, "week", "weeks")),
        _ => None,
    }
}

fn format_offset_label(qty: i32, singular: &str, plural: &str, dir: &str) -> String {
    let unit = if qty == 1 { singular } else { plural };
    format!("{qty} {unit} {dir}")
}

fn parse_clock_token(tokens: &[WordToken<'_>], idx: usize) -> Option<(NaiveTime, usize)> {
    if idx >= tokens.len() {
        return None;
    }
    let tok = &tokens[idx].lower;
    if tok == "noon" {
        return NaiveTime::from_hms_opt(12, 0, 0).map(|t| (t, idx + 1));
    }
    if tok == "midnight" {
        return NaiveTime::from_hms_opt(0, 0, 0).map(|t| (t, idx + 1));
    }

    let clean_tok = tok.replace('.', "");
    let (body, inline_meridiem) = if clean_tok.ends_with("am") && clean_tok.len() > 2 {
        (&clean_tok[..clean_tok.len() - 2], Some("am"))
    } else if clean_tok.ends_with("pm") && clean_tok.len() > 2 {
        (&clean_tok[..clean_tok.len() - 2], Some("pm"))
    } else {
        (clean_tok.as_str(), None)
    };

    let (meridiem, end_idx) = if let Some(m) = inline_meridiem {
        (Some(m), idx + 1)
    } else if idx + 1 < tokens.len() {
        let nxt = tokens[idx + 1].lower.replace('.', "");
        if nxt == "am" || nxt == "pm" {
            (Some(if nxt == "am" { "am" } else { "pm" }), idx + 2)
        } else {
            (None, idx + 1)
        }
    } else {
        (None, idx + 1)
    };

    if body.contains(':') {
        let parts: Vec<&str> = body.split(':').collect();
        if parts.len() == 2 {
            if let (Ok(mut h), Ok(m)) = (parts[0].parse::<u32>(), parts[1].parse::<u32>()) {
                if m < 60 {
                    if let Some(mer) = meridiem {
                        if (1..=12).contains(&h) {
                            h = match mer {
                                "am" => if h == 12 { 0 } else { h },
                                "pm" => if h == 12 { 12 } else { h + 12 },
                                _ => h,
                            };
                            return NaiveTime::from_hms_opt(h, m, 0).map(|t| (t, end_idx));
                        }
                    } else if h <= 23 {
                        return NaiveTime::from_hms_opt(h, m, 0).map(|t| (t, end_idx));
                    }
                }
            }
        }
    } else if let Some(mer) = meridiem {
        if let Ok(mut h) = body.parse::<u32>() {
            if (1..=12).contains(&h) {
                h = match mer {
                    "am" => if h == 12 { 0 } else { h },
                    "pm" => if h == 12 { 12 } else { h + 12 },
                    _ => h,
                };
                return NaiveTime::from_hms_opt(h, 0, 0).map(|t| (t, end_idx));
            }
        }
    }

    None
}

fn weekday_from_lower(w: &str) -> Option<Weekday> {
    match w {
        "monday" | "mon" => Some(Weekday::Mon),
        "tuesday" | "tue" | "tues" => Some(Weekday::Tue),
        "wednesday" | "wed" => Some(Weekday::Wed),
        "thursday" | "thu" | "thur" | "thurs" => Some(Weekday::Thu),
        "friday" | "fri" => Some(Weekday::Fri),
        "saturday" | "sat" => Some(Weekday::Sat),
        "sunday" | "sun" => Some(Weekday::Sun),
        _ => None,
    }
}

fn parse_simple_date_token(
    tokens: &[WordToken<'_>],
    idx: usize,
    reference_date: NaiveDate,
) -> Option<(NaiveDate, usize)> {
    if idx >= tokens.len() {
        return None;
    }
    let w = &tokens[idx].lower;
    if w == "today" {
        return Some((reference_date, idx + 1));
    }
    if w == "tomorrow" {
        return Some((reference_date + Duration::days(1), idx + 1));
    }
    if w == "day"
        && idx + 2 < tokens.len()
        && tokens[idx + 1].lower == "after"
        && tokens[idx + 2].lower == "tomorrow"
    {
        return Some((reference_date + Duration::days(2), idx + 3));
    }
    if let Ok(iso) = NaiveDate::parse_from_str(tokens[idx].raw, "%Y-%m-%d") {
        return Some((iso, idx + 1));
    }
    if (w == "next" || w == "this" || w == "on") && idx + 1 < tokens.len() {
        if let Some(wd) = weekday_from_lower(&tokens[idx + 1].lower) {
            let cur = reference_date.weekday().num_days_from_monday() as i64;
            let tgt = wd.num_days_from_monday() as i64;
            let delta = if w == "next" {
                (7 - cur) + tgt
            } else {
                let d = (tgt - cur).rem_euclid(7);
                if d == 0 && w == "on" {
                    7
                } else {
                    d
                }
            };
            return Some((reference_date + Duration::days(delta), idx + 2));
        }
    }
    if let Some(wd) = weekday_from_lower(w) {
        let cur = reference_date.weekday().num_days_from_monday() as i64;
        let tgt = wd.num_days_from_monday() as i64;
        let d = (tgt - cur).rem_euclid(7);
        let delta = if d == 0 { 7 } else { d };
        return Some((reference_date + Duration::days(delta), idx + 1));
    }
    None
}

fn consume_relative_anchor(tokens: &[WordToken<'_>], idx: usize) -> usize {
    if idx >= tokens.len() {
        return idx;
    }
    // Optional trailing anchor like "due", "due date", "due time", "the deadline",
    // "every recurring task", "every occurrence", "this task is due", "it is due"
    let rem: Vec<&str> = tokens[idx..].iter().map(|t| t.lower.as_str()).collect();
    let patterns: &[&[&str]] = &[
        &["every", "recurring", "task"],
        &["each", "recurring", "task"],
        &["the", "recurring", "task"],
        &["every", "occurrence"],
        &["each", "occurrence"],
        &["this", "task", "is", "due"],
        &["the", "task", "is", "due"],
        &["it", "is", "due"],
        &["it's", "due"],
        &["the", "due", "date"],
        &["the", "due", "time"],
        &["due", "date"],
        &["due", "time"],
        &["the", "deadline"],
        &["deadline"],
        &["due"],
    ];
    for pat in patterns {
        if rem.len() >= pat.len() && &rem[..pat.len()] == *pat {
            return idx + pat.len();
        }
    }
    idx
}

fn match_at_due_phrase(tokens: &[WordToken<'_>], idx: usize) -> Option<usize> {
    let rem: Vec<&str> = tokens[idx..].iter().map(|t| t.lower.as_str()).collect();
    let patterns: &[&[&str]] = &[
        &["at", "the", "time", "this", "task", "is", "due"],
        &["at", "the", "time", "the", "task", "is", "due"],
        &["at", "the", "time", "it", "is", "due"],
        &["when", "this", "task", "is", "due"],
        &["when", "the", "task", "is", "due"],
        &["when", "it", "is", "due"],
        &["at", "the", "due", "time"],
        &["at", "due", "time"],
        &["at", "the", "deadline"],
        &["at", "deadline"],
        &["when", "due"],
    ];
    for pat in patterns {
        if rem.len() >= pat.len() && &rem[..pat.len()] == *pat {
            return Some(idx + pat.len());
        }
    }
    None
}

fn is_range_blocked(range: &Range<usize>, blocked: &[Range<usize>], own: &[Range<usize>]) -> bool {
    blocked.iter().any(|r| ranges_overlap(r, range)) || own.iter().any(|r| ranges_overlap(r, range))
}

fn push_unique_reminder(
    out: &mut Vec<PendingParsedReminder>,
    candidate: PendingParsedReminder,
) {
    let duplicate = out.iter().any(|existing| {
        existing.reminder.reminder_type == candidate.reminder.reminder_type
            && existing.reminder.relative_offset_minutes
                == candidate.reminder.relative_offset_minutes
            && existing.pending_clock_time == candidate.pending_clock_time
            && existing.explicit_date == candidate.explicit_date
            && existing.reminder.trigger_at == candidate.reminder.trigger_at
    });
    if !duplicate {
        out.push(candidate);
    }
}

pub fn parse_reminders(
    text: &str,
    reference_date: NaiveDate,
    reference_time: NaiveTime,
    blocked_ranges: &[Range<usize>],
) -> ReminderParseResult {
    let mut reminders = Vec::new();
    let mut inferred_due_date: Option<String> = None;
    let mut warnings = Vec::new();
    let mut unresolved_expressions = Vec::new();
    let mut consumed_ranges: Vec<Range<usize>> = Vec::new();

    let tokens = tokenize_tokens(text);
    if tokens.is_empty() {
        return ReminderParseResult {
            reminders,
            inferred_due_date,
            warnings,
            unresolved_expressions,
            consumed_ranges,
        };
    }

    let lower = text.to_ascii_lowercase();
    let bytes = lower.as_bytes();

    // Ambiguous reminder expressions — warn without inventing times
    for vague in [
        "remind me earlier",
        "remind me later",
        "remind me soon",
        "remind me beforehand",
        "remind me ahead of time",
        "remind me sometime",
    ] {
        if let Some(pos) = lower.find(vague) {
            let end = pos + vague.len();
            let span = pos..end;
            if is_word_boundary(bytes, pos, end)
                && !is_range_blocked(&span, blocked_ranges, &consumed_ranges)
            {
                let orig = text[pos..end].to_string();
                warnings.push(format!(
                    "Reminder phrase '{orig}' does not specify an exact time or offset; add a reminder manually if needed."
                ));
                unresolved_expressions.push(orig);
            }
        }
    }

    let mut i = 0;
    while i + 1 < tokens.len() {
        if tokens[i].lower == "remind" && tokens[i + 1].lower == "me" {
            let mut clause_start = tokens[i].start;
            // Include preceding "and" if this is a trailing clause ("and remind me ...")
            if i > 0 && tokens[i - 1].lower == "and" {
                let between = &text[tokens[i - 1].end..tokens[i].start];
                if between.trim().is_empty() || between.trim() == "," {
                    clause_start = tokens[i - 1].start;
                }
            }

            let mut cur = i + 2;
            if cur >= tokens.len() {
                break;
            }

            // Skip if this is just "remind me to <task title>" (ordinary task phrase)
            if tokens[cur].lower == "to" {
                i += 1;
                continue;
            }

            // Optional "again" ("remind me again in 15 minutes")
            let mut is_again = false;
            if tokens[cur].lower == "again" {
                is_again = true;
                cur += 1;
                if cur >= tokens.len() {
                    break;
                }
            }

            // 1) "when overdue" / "if overdue" / "overdue"
            if (tokens[cur].lower == "when" || tokens[cur].lower == "if")
                && cur + 1 < tokens.len()
                && tokens[cur + 1].lower == "overdue"
            {
                let end = tokens[cur + 1].end;
                let span = clause_start..end;
                if !is_range_blocked(&span, blocked_ranges, &consumed_ranges) {
                    push_unique_reminder(
                        &mut reminders,
                        PendingParsedReminder {
                            reminder: ParsedReminder {
                                reminder_type: ReminderType::Overdue,
                                relative_offset_minutes: Some(15),
                                trigger_at: None,
                                label: "15 minutes after overdue".to_string(),
                                confidence: 0.91,
                            },
                            pending_clock_time: None,
                            explicit_date: None,
                        },
                    );
                    consumed_ranges.push(span);
                    i = cur + 2;
                    continue;
                }
            }

            // 2) At-due phrases: "when this task is due", "at the time this task is due", "at due time"
            if let Some(after_at_due) = match_at_due_phrase(&tokens, cur) {
                let span = clause_start..tokens[after_at_due - 1].end;
                if !is_range_blocked(&span, blocked_ranges, &consumed_ranges) {
                    push_unique_reminder(
                        &mut reminders,
                        PendingParsedReminder {
                            reminder: ParsedReminder {
                                reminder_type: ReminderType::AtDue,
                                relative_offset_minutes: Some(0),
                                trigger_at: None,
                                label: "At due time".to_string(),
                                confidence: 0.96,
                            },
                            pending_clock_time: None,
                            explicit_date: None,
                        },
                    );
                    consumed_ranges.push(span);
                    i = after_at_due;
                    continue;
                }
            }

            // 3) Relative offset: "<qty> <unit> before/after ..."
            if let Some(qty) = parse_number_word(&tokens[cur].lower) {
                if cur + 2 < tokens.len() {
                    if let Some((mult, singular, plural)) = unit_multiplier(&tokens[cur + 1].lower) {
                        let dir_tok = tokens[cur + 2].lower.as_str();
                        if dir_tok == "before" || dir_tok == "after" {
                            let rem_type = if dir_tok == "before" {
                                ReminderType::BeforeDue
                            } else {
                                ReminderType::AfterDue
                            };
                            let offset_mins = qty.saturating_mul(mult);
                            if (1..=525_600).contains(&offset_mins) {
                                let after_anchor = consume_relative_anchor(&tokens, cur + 3);
                                let span = clause_start..tokens[after_anchor - 1].end;
                                if !is_range_blocked(&span, blocked_ranges, &consumed_ranges) {
                                    push_unique_reminder(
                                        &mut reminders,
                                        PendingParsedReminder {
                                            reminder: ParsedReminder {
                                                reminder_type: rem_type,
                                                relative_offset_minutes: Some(offset_mins),
                                                trigger_at: None,
                                                label: format_offset_label(
                                                    qty, singular, plural, dir_tok,
                                                ),
                                                confidence: 0.95,
                                            },
                                            pending_clock_time: None,
                                            explicit_date: None,
                                        },
                                    );
                                    consumed_ranges.push(span);
                                    i = after_anchor;
                                    continue;
                                }
                            }
                        }
                    }
                }
            }

            // 4) "in <qty> <minutes|hours>" -> Absolute offset from reference time
            if tokens[cur].lower == "in" && cur + 2 < tokens.len() {
                if let Some(qty) = parse_number_word(&tokens[cur + 1].lower) {
                    if let Some((mult, singular, plural)) = unit_multiplier(&tokens[cur + 2].lower) {
                        let offset_mins = i64::from(qty) * i64::from(mult);
                        if (1..=525_600).contains(&offset_mins) {
                            let span = clause_start..tokens[cur + 2].end;
                            if !is_range_blocked(&span, blocked_ranges, &consumed_ranges) {
                                let target_dt = NaiveDateTime::new(reference_date, reference_time)
                                    + Duration::minutes(offset_mins);
                                let utc = local_wall_to_utc(target_dt.date(), target_dt.time());
                                let unit = if qty == 1 { singular } else { plural };
                                let label = if is_again {
                                    format!("Again in {qty} {unit}")
                                } else {
                                    format!("In {qty} {unit}")
                                };
                                push_unique_reminder(
                                    &mut reminders,
                                    PendingParsedReminder {
                                        reminder: ParsedReminder {
                                            reminder_type: ReminderType::Absolute,
                                            relative_offset_minutes: None,
                                            trigger_at: Some(format_utc_iso(utc)),
                                            label,
                                            confidence: 0.93,
                                        },
                                        pending_clock_time: None,
                                        explicit_date: Some(target_dt.date()),
                                    },
                                );
                                consumed_ranges.push(span);
                                i = cur + 3;
                                continue;
                            }
                        }
                    }
                }
            }

            // 5) Absolute date/time reminder:
            //    - "remind me at 9 AM tomorrow"
            //    - "remind me tomorrow at 6 PM"
            //    - "remind me on 2026-12-10 at 14:30"
            //    - "remind me at 9 AM"
            let mut probe = cur;
            if probe < tokens.len() && (tokens[probe].lower == "on" || tokens[probe].lower == "for") {
                probe += 1;
            }
            let mut found_date: Option<(NaiveDate, usize)> =
                parse_simple_date_token(&tokens, probe, reference_date);
            if let Some((_, next_after_date)) = found_date {
                probe = next_after_date;
            }
            if probe < tokens.len() && (tokens[probe].lower == "at" || tokens[probe].lower == "around") {
                probe += 1;
            }
            if let Some((clock_time, after_clock)) = parse_clock_token(&tokens, probe) {
                let mut end_idx = after_clock;
                if found_date.is_none() {
                    if let Some((d2, after_d2)) =
                        parse_simple_date_token(&tokens, after_clock, reference_date)
                    {
                        found_date = Some((d2, after_d2));
                        end_idx = after_d2;
                    }
                }
                let span = clause_start..tokens[end_idx - 1].end;
                if !is_range_blocked(&span, blocked_ranges, &consumed_ranges) {
                    let explicit_date = found_date.map(|(d, _)| d);
                    if let Some(d) = explicit_date {
                        if inferred_due_date.is_none() {
                            inferred_due_date = Some(d.format("%Y-%m-%d").to_string());
                        }
                    }
                    let hhmm = clock_time.format("%H:%M").to_string();
                    let label = match explicit_date {
                        Some(d) => format!("{} at {hhmm}", d.format("%Y-%m-%d")),
                        None => format!("At {hhmm}"),
                    };
                    let trigger_at = explicit_date.map(|d| format_utc_iso(local_wall_to_utc(d, clock_time)));
                    push_unique_reminder(
                        &mut reminders,
                        PendingParsedReminder {
                            reminder: ParsedReminder {
                                reminder_type: ReminderType::Absolute,
                                relative_offset_minutes: None,
                                trigger_at,
                                label,
                                confidence: 0.94,
                            },
                            pending_clock_time: if explicit_date.is_some() {
                                None
                            } else {
                                Some(clock_time)
                            },
                            explicit_date,
                        },
                    );
                    consumed_ranges.push(span);
                    i = end_idx;
                    continue;
                }
            }
        }
        i += 1;
    }

    ReminderParseResult {
        reminders,
        inferred_due_date,
        warnings,
        unresolved_expressions,
        consumed_ranges,
    }
}

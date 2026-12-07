use std::ops::Range;

use chrono::{Duration, NaiveDate, NaiveDateTime, NaiveTime};

use crate::services::natural_language::confidence::{is_word_boundary, ranges_overlap, SpanMatch};

#[derive(Debug, Clone)]
pub struct TimeParseResult {
    pub due_time: Option<SpanMatch<String>>,
    pub inferred_date_from_offset: Option<String>,
    pub warnings: Vec<String>,
    pub unresolved_expressions: Vec<String>,
}

fn format_time(hour: u32, minute: u32) -> Option<String> {
    NaiveTime::from_hms_opt(hour, minute, 0).map(|t| t.format("%H:%M").to_string())
}

fn parse_number_word(word: &str) -> Option<i64> {
    if let Ok(n) = word.parse::<i64>() {
        return Some(n);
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
        "fifteen" => Some(15),
        "twenty" => Some(20),
        "thirty" => Some(30),
        "forty-five" => Some(45),
        _ => None,
    }
}

pub fn parse_time(
    text: &str,
    reference_date: NaiveDate,
    reference_time: NaiveTime,
    blocked_ranges: &[Range<usize>],
) -> TimeParseResult {
    let lower = text.to_ascii_lowercase();
    let bytes = lower.as_bytes();
    let mut warnings = Vec::new();
    let mut unresolved_expressions = Vec::new();

    // 1. Future offset ("in 2 hours", "in 30 minutes") — handled separately from "for 2 hours" duration
    let tokens: Vec<(usize, usize, &str)> = text
        .split_whitespace()
        .scan(0usize, |cursor, word| {
            let rel = text[*cursor..].find(word).unwrap_or(0);
            let start = *cursor + rel;
            let end = start + word.len();
            *cursor = end;
            let clean = word.trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != ':');
            let lead = word.len() - word.trim_start_matches(|c: char| !c.is_ascii_alphanumeric() && c != ':').len();
            let s = start + lead;
            let e = s + clean.len();
            Some((s, e, clean))
        })
        .filter(|(_, _, w)| !w.is_empty())
        .collect();

    for i in 0..tokens.len() {
        if tokens[i].2.eq_ignore_ascii_case("in") && i + 2 < tokens.len() {
            if let Some(val) = parse_number_word(tokens[i + 1].2) {
                let unit = tokens[i + 2].2.to_ascii_lowercase();
                let mins_offset = match unit.as_str() {
                    "hour" | "hours" | "hr" | "hrs" if (1..=48).contains(&val) => Some(val * 60),
                    "minute" | "minutes" | "min" | "mins" if (1..=720).contains(&val) => Some(val),
                    _ => None,
                };
                if let Some(mins) = mins_offset {
                    let span = tokens[i].0..tokens[i + 2].1;
                    if !blocked_ranges.iter().any(|r| ranges_overlap(r, &span)) {
                        let base_dt = NaiveDateTime::new(reference_date, reference_time);
                        let target_dt = base_dt + Duration::minutes(mins);
                        return TimeParseResult {
                            due_time: Some(SpanMatch {
                                value: target_dt.time().format("%H:%M").to_string(),
                                range: span,
                                confidence: 0.93,
                            }),
                            inferred_date_from_offset: Some(
                                target_dt.date().format("%Y-%m-%d").to_string(),
                            ),
                            warnings,
                            unresolved_expressions,
                        };
                    }
                }
            }
        }
    }

    // 2. Named exact times: "at noon" / "noon" / "at midnight" / "midnight"
    for (phrase, hhmm) in [
        ("at noon", "12:00"),
        ("noon", "12:00"),
        ("at midnight", "00:00"),
        ("midnight", "00:00"),
    ] {
        if let Some(pos) = lower.find(phrase) {
            let end = pos + phrase.len();
            if is_word_boundary(bytes, pos, end)
                && !blocked_ranges.iter().any(|r| ranges_overlap(r, &(pos..end)))
            {
                return TimeParseResult {
                    due_time: Some(SpanMatch {
                        value: hhmm.to_string(),
                        range: pos..end,
                        confidence: 0.96,
                    }),
                    inferred_date_from_offset: None,
                    warnings,
                    unresolved_expressions,
                };
            }
        }
    }

    // 3. Explicit 12-hour ("5 PM", "5:30 PM", "around 6 PM", "at 5pm") & 24-hour ("09:00", "14:30")
    for (idx, &(s, e, tok)) in tokens.iter().enumerate() {
        let tok_lower = tok.to_ascii_lowercase();

        // Case A: glued 12h like "5pm" or "5:30pm"
        let (time_body, attached_meridiem) = if tok_lower.ends_with("am") && tok_lower.len() > 2 {
            (&tok_lower[..tok_lower.len() - 2], Some("am"))
        } else if tok_lower.ends_with("pm") && tok_lower.len() > 2 {
            (&tok_lower[..tok_lower.len() - 2], Some("pm"))
        } else {
            (tok_lower.as_str(), None)
        };

        let next_meridiem = if attached_meridiem.is_none() && idx + 1 < tokens.len() {
            let nxt = tokens[idx + 1].2.to_ascii_lowercase();
            if nxt == "am" || nxt == "pm" {
                Some((nxt, tokens[idx + 1].1))
            } else {
                None
            }
        } else {
            None
        };

        let meridiem = attached_meridiem.or_else(|| next_meridiem.as_ref().map(|(m, _)| m.as_str()));
        let mut span_end = next_meridiem.as_ref().map(|(_, end)| *end).unwrap_or(e);

        let parsed_hm: Option<(u32, u32)> = if time_body.contains(':') {
            let parts: Vec<&str> = time_body.split(':').collect();
            if parts.len() == 2 {
                if let (Ok(h), Ok(m)) = (parts[0].parse::<u32>(), parts[1].parse::<u32>()) {
                    if m < 60 && h <= 23 {
                        Some((h, m))
                    } else {
                        None
                    }
                } else {
                    None
                }
            } else {
                None
            }
        } else if meridiem.is_some() && time_body.chars().all(|c| c.is_ascii_digit()) {
            time_body
                .parse::<u32>()
                .ok()
                .filter(|&h| (1..=12).contains(&h))
                .map(|h| (h, 0))
        } else {
            None
        };

        if let Some((mut hour, minute)) = parsed_hm {
            if let Some(mer) = meridiem {
                if hour >= 1 && hour <= 12 {
                    hour = match mer {
                        "am" => if hour == 12 { 0 } else { hour },
                        "pm" => if hour == 12 { 12 } else { hour + 12 },
                        _ => hour,
                    };
                } else {
                    continue;
                }
            } else if !time_body.contains(':') || time_body.split(':').next().map(|h| h.len()).unwrap_or(0) == 0 {
                continue;
            }

            let mut span_start = s;
            let mut conf = 0.97;
            if idx > 0 {
                let prev = tokens[idx - 1].2.to_ascii_lowercase();
                if matches!(prev.as_str(), "at" | "around" | "by" | "@") {
                    span_start = tokens[idx - 1].0;
                    if prev == "around" {
                        conf = 0.88;
                    }
                }
            }

            // Do not swallow trailing punctuation beyond span_end
            span_end = span_end.max(e);
            let span = span_start..span_end;
            if !blocked_ranges.iter().any(|r| ranges_overlap(r, &span)) {
                if let Some(formatted) = format_time(hour, minute) {
                    return TimeParseResult {
                        due_time: Some(SpanMatch {
                            value: formatted,
                            range: span,
                            confidence: conf,
                        }),
                        inferred_date_from_offset: None,
                        warnings,
                        unresolved_expressions,
                    };
                }
            }
        }
    }

    // 4. Vague time-of-day phrases — NEVER invent a precise time! Preserve as unresolved suggestion.
    for vague in ["in the morning", "in the evening", "in the afternoon", "tonight", "this evening", "this morning"] {
        if let Some(pos) = lower.find(vague) {
            let end = pos + vague.len();
            if is_word_boundary(bytes, pos, end)
                && !blocked_ranges.iter().any(|r| ranges_overlap(r, &(pos..end)))
            {
                let original_phrase = text[pos..end].to_string();
                unresolved_expressions.push(original_phrase.clone());
                warnings.push(format!(
                    "Time phrase '{original_phrase}' is imprecise; choose an exact time if needed."
                ));
                break;
            }
        }
    }

    TimeParseResult {
        due_time: None,
        inferred_date_from_offset: None,
        warnings,
        unresolved_expressions,
    }
}

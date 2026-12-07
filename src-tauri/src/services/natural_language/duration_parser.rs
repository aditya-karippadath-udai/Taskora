use std::ops::Range;

use crate::services::natural_language::confidence::{ranges_overlap, SpanMatch};

fn parse_number_token(raw: &str) -> Option<f64> {
    if let Ok(n) = raw.parse::<f64>() {
        return Some(n);
    }
    match raw.to_ascii_lowercase().as_str() {
        "a" | "an" | "one" => Some(1.0),
        "two" => Some(2.0),
        "three" => Some(3.0),
        "four" => Some(4.0),
        "five" => Some(5.0),
        "half" => Some(0.5),
        _ => None,
    }
}

fn parse_glued_duration(tok: &str) -> Option<i32> {
    let lower = tok.to_ascii_lowercase();
    if let Some(num_str) = lower.strip_suffix("hr").or_else(|| lower.strip_suffix("hrs")) {
        if let Ok(v) = num_str.parse::<f64>() {
            return Some((v * 60.0).round() as i32);
        }
    }
    if let Some(num_str) = lower.strip_suffix('h') {
        if let Ok(v) = num_str.parse::<f64>() {
            return Some((v * 60.0).round() as i32);
        }
    }
    if let Some(num_str) = lower
        .strip_suffix("mins")
        .or_else(|| lower.strip_suffix("min"))
        .or_else(|| lower.strip_suffix('m'))
    {
        if let Ok(v) = num_str.parse::<f64>() {
            return Some(v.round() as i32);
        }
    }
    None
}

pub fn parse_duration(text: &str, blocked_ranges: &[Range<usize>]) -> Option<SpanMatch<i32>> {
    let tokens: Vec<(usize, usize, &str)> = text
        .split_whitespace()
        .scan(0usize, |cursor, word| {
            let rel = text[*cursor..].find(word).unwrap_or(0);
            let start = *cursor + rel;
            let end = start + word.len();
            *cursor = end;
            let clean = word.trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '.' && c != '~');
            let lead = word.len()
                - word
                    .trim_start_matches(|c: char| !c.is_ascii_alphanumeric() && c != '.' && c != '~')
                    .len();
            let s = start + lead;
            let e = s + clean.len();
            Some((s, e, clean))
        })
        .filter(|(_, _, w)| !w.is_empty())
        .collect();

    let mut i = 0;
    while i < tokens.len() {
        let (s0, e0, t0) = tokens[i];
        let l0 = t0.to_ascii_lowercase();

        // Never treat "in 2 hours" / "in 30 minutes" as an estimated duration!
        if l0 == "in" {
            i += 1;
            continue;
        }

        let has_prefix = matches!(
            l0.as_str(),
            "for" | "approximately" | "approx" | "about" | "around"
        );
        let start_idx = if has_prefix { i + 1 } else { i };
        if start_idx >= tokens.len() {
            break;
        }

        let span_start = s0;
        let first_tok = tokens[start_idx].2.trim_start_matches('~');

        // Compound glued form: "1h 30m" (with optional prefix like "for 1h 30m")
        if let Some(first_mins) = parse_glued_duration(first_tok) {
            let mut total = first_mins;
            let mut span_end = tokens[start_idx].1;
            if start_idx + 1 < tokens.len() {
                if let Some(second_mins) = parse_glued_duration(tokens[start_idx + 1].2) {
                    total += second_mins;
                    span_end = tokens[start_idx + 1].1;
                }
            }
            if (1..=10_080).contains(&total) {
                let range = span_start..span_end;
                if !blocked_ranges.iter().any(|r| ranges_overlap(r, &range)) {
                    return Some(SpanMatch {
                        value: total,
                        range,
                        confidence: if has_prefix { 0.96 } else { 0.91 },
                    });
                }
            }
        }

        // Spaced form: "for 30 minutes", "for 2 hours", "45 min", "approximately 3 hours"
        // Guard: if preceded directly by "in" (e.g. "in 2 hours"), skip!
        let prev_is_in = start_idx > 0 && tokens[start_idx - 1].2.eq_ignore_ascii_case("in");
        if !prev_is_in && start_idx + 1 < tokens.len() {
            if let Some(qty) = parse_number_token(first_tok) {
                let unit = tokens[start_idx + 1].2.to_ascii_lowercase();
                let multiplier: Option<f64> = match unit.as_str() {
                    "h" | "hr" | "hrs" | "hour" | "hours" => Some(60.0),
                    "m" | "min" | "mins" | "minute" | "minutes" => Some(1.0),
                    _ => None,
                };
                if let Some(mult) = multiplier {
                    let mut total = (qty * mult).round() as i32;
                    let mut span_end = tokens[start_idx + 1].1;

                    // Optional trailing minutes ("for 1 hour 30 minutes" or "for 1 hour and 30m")
                    let next_idx = start_idx + 2;
                    if mult == 60.0 && next_idx < tokens.len() {
                        let maybe_and = tokens[next_idx].2.eq_ignore_ascii_case("and");
                        let m_idx = if maybe_and { next_idx + 1 } else { next_idx };
                        if m_idx < tokens.len() {
                            if let Some(glued) = parse_glued_duration(tokens[m_idx].2) {
                                total += glued;
                                span_end = tokens[m_idx].1;
                            } else if m_idx + 1 < tokens.len() {
                                if let Some(mq) = parse_number_token(tokens[m_idx].2) {
                                    let mu = tokens[m_idx + 1].2.to_ascii_lowercase();
                                    if matches!(mu.as_str(), "m" | "min" | "mins" | "minute" | "minutes") {
                                        total += mq.round() as i32;
                                        span_end = tokens[m_idx + 1].1;
                                    }
                                }
                            }
                        }
                    }

                    if (1..=10_080).contains(&total) {
                        let range = span_start..span_end;
                        if !blocked_ranges.iter().any(|r| ranges_overlap(r, &range)) {
                            return Some(SpanMatch {
                                value: total,
                                range,
                                confidence: if has_prefix { 0.96 } else { 0.90 },
                            });
                        }
                    }
                }
            }
        }

        let _ = e0;
        i += 1;
    }

    None
}

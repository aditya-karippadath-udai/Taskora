use std::ops::Range;

fn merge_ranges(mut ranges: Vec<Range<usize>>) -> Vec<Range<usize>> {
    ranges.retain(|r| r.start < r.end);
    ranges.sort_by_key(|r| (r.start, r.end));
    let mut merged: Vec<Range<usize>> = Vec::new();
    for r in ranges {
        if let Some(last) = merged.last_mut() {
            if r.start <= last.end {
                last.end = last.end.max(r.end);
                continue;
            }
        }
        merged.push(r);
    }
    merged
}

pub fn extract_title(original: &str, consumed_ranges: &[Range<usize>]) -> (String, f32) {
    let trimmed_original = original.trim();
    if trimmed_original.is_empty() {
        return (String::new(), 0.0);
    }

    let merged = merge_ranges(consumed_ranges.to_vec());
    let mut kept = String::with_capacity(original.len());
    let mut cursor = 0;

    for range in &merged {
        let start = range.start.min(original.len());
        let end = range.end.min(original.len());
        if cursor < start {
            kept.push_str(&original[cursor..start]);
        }
        if !kept.ends_with(' ') {
            kept.push(' ');
        }
        cursor = end;
    }
    if cursor < original.len() {
        kept.push_str(&original[cursor..]);
    }

    // Collapse extra whitespace and clean punctuation left behind by stripped metadata
    let mut cleaned = kept
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");

    // Strip polite command lead-ins ("Create a task to ", "Add a task to ", "Remind me to ")
    let lower_cleaned = cleaned.to_ascii_lowercase();
    for lead in [
        "create a task to ",
        "create task to ",
        "add a task to ",
        "add task to ",
        "remind me to ",
        "i need to ",
    ] {
        if lower_cleaned.starts_with(lead) && cleaned.len() > lead.len() {
            cleaned = cleaned[lead.len()..].trim().to_string();
            break;
        }
    }

    if !merged.is_empty() && cleaned.to_ascii_lowercase().starts_with("to ") && cleaned.len() > 3 {
        cleaned = cleaned[3..].trim().to_string();
    }

    // Trim dangling trailing connector words ONLY if metadata was actually stripped
    if !merged.is_empty() {
        loop {
            let before = cleaned.clone();
            cleaned = cleaned
                .trim()
                .trim_matches(|c: char| matches!(c, ',' | ';' | '-' | ':'))
                .trim()
                .to_string();

            let lower = cleaned.to_ascii_lowercase();
            for suffix in [" and", " with", " by", " at", " on", " for", " in", " under"] {
                if lower.ends_with(suffix) && cleaned.len() > suffix.len() {
                    cleaned = cleaned[..cleaned.len() - suffix.len()].trim().to_string();
                    break;
                }
            }
            if cleaned == before {
                break;
            }
        }
    }

    if cleaned.is_empty() {
        return (trimmed_original.to_string(), 0.45);
    }

    let confidence = if merged.is_empty() { 0.98 } else { 0.94 };
    (cleaned, confidence)
}

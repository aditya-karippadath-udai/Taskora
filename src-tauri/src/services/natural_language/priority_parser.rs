use std::ops::Range;

use crate::services::natural_language::confidence::{is_word_boundary, ranges_overlap, SpanMatch};

fn find_phrase(lower: &str, phrase: &str, blocked: &[Range<usize>]) -> Option<Range<usize>> {
    let bytes = lower.as_bytes();
    let mut start_at = 0;
    while let Some(rel) = lower[start_at..].find(phrase) {
        let start = start_at + rel;
        let end = start + phrase.len();
        if is_word_boundary(bytes, start, end)
            && !blocked.iter().any(|r| ranges_overlap(r, &(start..end)))
        {
            return Some(start..end);
        }
        start_at = end;
    }
    None
}

pub fn parse_priority(text: &str, blocked_ranges: &[Range<usize>]) -> Option<SpanMatch<i32>> {
    let lower = text.to_ascii_lowercase();

    // Order matters: check explicit multi-word phrases and P1-P4 tokens first.
    let explicit_rules: &[(&str, i32, f32)] = &[
        ("highest priority", 1, 0.99),
        ("high priority", 2, 0.98),
        ("normal priority", 3, 0.98),
        ("medium priority", 3, 0.98),
        ("low priority", 4, 0.98),
        ("not important", 4, 0.94),
        ("priority 1", 1, 0.99),
        ("priority 2", 2, 0.99),
        ("priority 3", 3, 0.99),
        ("priority 4", 4, 0.99),
        ("mark it as important", 2, 0.97),
        ("mark as important", 2, 0.97),
        ("mark this as important", 2, 0.97),
        ("set as important", 2, 0.97),
        ("make this high priority", 2, 0.98),
        ("make it high priority", 2, 0.98),
        ("make this urgent", 1, 0.98),
        ("make it urgent", 1, 0.98),
        ("important priority", 2, 0.95),
        ("critical", 1, 0.92),
        ("urgent", 1, 0.94),
        ("p1", 1, 0.99),
        ("p2", 2, 0.99),
        ("p3", 3, 0.99),
        ("p4", 4, 0.99),
    ];

    for &(phrase, prio, conf) in explicit_rules {
        if let Some(range) = find_phrase(&lower, phrase, blocked_ranges) {
            // Avoid matching "urgent" inside explicit label commands like "with label urgent" or "add the urgent label"
            let prefix = lower[..range.start].trim_end();
            let suffix = lower[range.end..].trim_start();
            if prefix.ends_with("label")
                || prefix.ends_with("tag as")
                || prefix.ends_with("tagged as")
                || suffix.starts_with("label")
                || suffix.starts_with("labels")
            {
                continue;
            }

            // Also expand leading "and " if "and mark it as important"
            let mut full_start = range.start;
            if phrase.starts_with("mark") {
                if let Some(before) = lower[..range.start].strip_suffix("and ") {
                    full_start = before.len();
                } else if let Some(before) = lower[..range.start].strip_suffix(", ") {
                    full_start = before.len();
                }
            }
            return Some(SpanMatch {
                value: prio,
                range: full_start..range.end,
                confidence: conf,
            });
        }
    }

    // Guarded standalone "important": ONLY match when it appears as a trailing/comma-separated
    // command modifier (e.g., "Read chapter 5, important"), NEVER inside "Fix important authentication bug".
    let bytes = lower.as_bytes();
    let mut search_from = 0;
    while let Some(rel) = lower[search_from..].find("important") {
        let start = search_from + rel;
        let end = start + "important".len();
        search_from = end;

        if !is_word_boundary(bytes, start, end)
            || blocked_ranges.iter().any(|r| ranges_overlap(r, &(start..end)))
        {
            continue;
        }

        let before = lower[..start].trim_end();
        let after = lower[end..].trim_start();
        let preceded_by_sep = before.ends_with(',') || before.ends_with(';');
        let at_end = after.is_empty() || after.starts_with(',') || after.starts_with('.');
        let is_trailing_command = at_end && (preceded_by_sep || before.ends_with(" as"));

        if is_trailing_command {
            return Some(SpanMatch {
                value: 2,
                range: start..end,
                confidence: 0.88,
            });
        }
    }

    None
}

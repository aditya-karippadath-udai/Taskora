use std::ops::Range;

use crate::models::{Label, LabelCandidate};
use crate::services::natural_language::confidence::{is_word_boundary, ranges_overlap};

#[derive(Debug, Clone)]
pub struct LabelParseResult {
    pub label_ids: Vec<String>,
    pub resolved_labels: Vec<LabelCandidate>,
    pub remove_label_ids: Vec<String>,
    pub confidence: Option<f32>,
    pub warnings: Vec<String>,
    pub unresolved_expressions: Vec<String>,
    pub consumed_ranges: Vec<Range<usize>>,
}

fn find_label_by_name<'a>(name: &str, labels: &'a [Label]) -> Option<&'a Label> {
    let clean = name.trim();
    if clean.is_empty() {
        return None;
    }
    labels.iter().find(|l| l.name.eq_ignore_ascii_case(clean))
}

fn split_label_list(raw: &str) -> Vec<String> {
    let mut out = Vec::new();
    let replaced = raw.replace(" and ", ",");
    for part in replaced.split(',') {
        let cleaned = part
            .trim()
            .trim_start_matches("the ")
            .trim_end_matches(" labels")
            .trim_end_matches(" label")
            .trim();
        if !cleaned.is_empty() {
            out.push(cleaned.to_string());
        }
    }
    out
}

pub fn parse_labels(
    text: &str,
    labels: &[Label],
    blocked_ranges: &[Range<usize>],
) -> LabelParseResult {
    let lower = text.to_ascii_lowercase();
    let bytes = lower.as_bytes();

    let mut label_ids: Vec<String> = Vec::new();
    let mut resolved_labels: Vec<LabelCandidate> = Vec::new();
    let mut remove_label_ids: Vec<String> = Vec::new();
    let mut warnings = Vec::new();
    let mut unresolved_expressions = Vec::new();
    let mut consumed_ranges: Vec<Range<usize>> = Vec::new();

    let mut push_label = |label: &Label| {
        if !label_ids.contains(&label.id) {
            label_ids.push(label.id.clone());
            resolved_labels.push(LabelCandidate {
                id: label.id.clone(),
                name: label.name.clone(),
                color: label.color.clone(),
            });
        }
    };

    // 1. Hashtag labels: #urgent, #work
    let mut idx = 0;
    while idx < bytes.len() {
        if bytes[idx] == b'#' && (idx == 0 || !bytes[idx - 1].is_ascii_alphanumeric()) {
            let start = idx;
            let mut end = idx + 1;
            while end < bytes.len()
                && (bytes[end].is_ascii_alphanumeric() || bytes[end] == b'-' || bytes[end] == b'_')
            {
                end += 1;
            }
            if end > start + 1 {
                let tag_name = &text[start + 1..end];
                let range = start..end;
                if !blocked_ranges.iter().any(|r| ranges_overlap(r, &range)) {
                    if let Some(lbl) = find_label_by_name(tag_name, labels) {
                        push_label(lbl);
                        consumed_ranges.push(range);
                    } else {
                        warnings.push(format!(
                            "Label '#{tag_name}' does not exist and was not created automatically."
                        ));
                        unresolved_expressions.push(format!("#{tag_name}"));
                    }
                }
            }
            idx = end;
        } else {
            idx += 1;
        }
    }

    // 2. Explicit removal phrases for natural-language task editing ("remove the urgent label", "remove label work")
    for prefix in ["remove the ", "remove label ", "remove labels ", "untag "] {
        if let Some(pos) = lower.find(prefix) {
            let after_start = pos + prefix.len();
            if is_word_boundary(bytes, pos, after_start) {
                let tail = &text[after_start..];
                let clause = tail.split([',', '.', ';', '\n']).next().unwrap_or("").trim();
                if !clause.is_empty() {
                    let span_end = after_start + clause.len();
                    let range = pos..span_end;
                    if !blocked_ranges.iter().any(|r| ranges_overlap(r, &range)) {
                        for name in split_label_list(clause) {
                            if let Some(lbl) = find_label_by_name(&name, labels) {
                                if !remove_label_ids.contains(&lbl.id) {
                                    remove_label_ids.push(lbl.id.clone());
                                }
                                consumed_ranges.push(range.clone());
                            }
                        }
                    }
                }
            }
        }
    }

    // 3. Explicit assignment phrases:
    // "tag as work", "tagged as work", "with label urgent", "with labels a and b",
    // "add the study and interview labels", "add urgent label"
    let prefixes = [
        "and add the ",
        "and add label ",
        "and add labels ",
        "add the ",
        "add label ",
        "add labels ",
        "with the ",
        "with labels ",
        "with label ",
        "tagged as ",
        "tag as ",
        "label as ",
        "labels ",
    ];

    for prefix in prefixes {
        let mut search_from = 0;
        while let Some(rel) = lower[search_from..].find(prefix) {
            let pref_start = search_from + rel;
            let pref_end = pref_start + prefix.len();
            search_from = pref_end;

            if !is_word_boundary(bytes, pref_start, pref_end) {
                continue;
            }
            if consumed_ranges
                .iter()
                .any(|r| ranges_overlap(r, &(pref_start..pref_end)))
            {
                continue;
            }

            let tail = &text[pref_end..];
            let clause = tail.split([',', '.', ';', '\n']).next().unwrap_or("").trim();
            if clause.is_empty() {
                continue;
            }

            // Cut clause before non-label trailing keywords ("tomorrow", "today", "under ", "in ", "for ")
            let clause_lower = clause.to_ascii_lowercase();
            let mut cut = clause.len();
            for marker in [
                " tomorrow",
                " today",
                " next ",
                " under ",
                " in ",
                " for ",
                " at ",
                " by ",
                " high priority",
                " urgent",
            ] {
                // Only cut on " urgent" if not followed by " label"
                if marker == " urgent" && clause_lower.contains("urgent label") {
                    continue;
                }
                if let Some(mpos) = clause_lower.find(marker) {
                    if mpos < cut {
                        cut = mpos;
                    }
                }
            }
            let clean_clause = clause[..cut].trim();
            let clean_lower = clean_clause.to_ascii_lowercase();

            // Require "label"/"labels" keyword when prefix was generic ("add the ", "with the ", "and add the ")
            let generic_prefix = matches!(prefix, "add the " | "with the " | "and add the ");
            if generic_prefix && !clean_lower.ends_with(" label") && !clean_lower.ends_with(" labels")
            {
                continue;
            }

            let span_end = pref_end + clean_clause.len();
            let range = pref_start..span_end;
            if blocked_ranges.iter().any(|r| ranges_overlap(r, &range)) {
                continue;
            }

            let names = split_label_list(clean_clause);
            let mut matched_any = false;
            for name in names {
                if let Some(lbl) = find_label_by_name(&name, labels) {
                    push_label(lbl);
                    matched_any = true;
                } else {
                    warnings.push(format!(
                        "Label '{name}' does not exist and was not created automatically."
                    ));
                    unresolved_expressions.push(name);
                }
            }

            if matched_any {
                consumed_ranges.push(range);
            }
        }
    }

    // 4. Pattern: "add <label> label" without "the" (e.g. "add urgent label")
    if let Some(pos) = lower.find(" label") {
        let kw_end = pos + " label".len();
        let plural_end = if lower[kw_end..].starts_with('s') {
            kw_end + 1
        } else {
            kw_end
        };
        if is_word_boundary(bytes, pos, plural_end)
            && !consumed_ranges
                .iter()
                .any(|r| ranges_overlap(r, &(pos..plural_end)))
        {
            let before = &lower[..pos];
            for lead in ["and add ", "add ", "with "] {
                if let Some(lpos) = before.rfind(lead) {
                    if is_word_boundary(bytes, lpos, lpos + lead.len()) {
                        let name_raw = text[lpos + lead.len()..pos].trim();
                        if !name_raw.is_empty() && name_raw.split_whitespace().count() <= 4 {
                            let range = lpos..plural_end;
                            if !blocked_ranges.iter().any(|r| ranges_overlap(r, &range))
                                && !consumed_ranges.iter().any(|r| ranges_overlap(r, &range))
                            {
                                let mut matched_any = false;
                                for name in split_label_list(name_raw) {
                                    if let Some(lbl) = find_label_by_name(&name, labels) {
                                        push_label(lbl);
                                        matched_any = true;
                                    } else {
                                        warnings.push(format!(
                                            "Label '{name}' does not exist and was not created automatically."
                                        ));
                                        unresolved_expressions.push(name);
                                    }
                                }
                                if matched_any {
                                    consumed_ranges.push(range);
                                }
                            }
                        }
                        break;
                    }
                }
            }
        }
    }

    let confidence = if label_ids.is_empty() {
        None
    } else {
        Some(0.95)
    };

    LabelParseResult {
        label_ids,
        resolved_labels,
        remove_label_ids,
        confidence,
        warnings,
        unresolved_expressions,
        consumed_ranges,
    }
}

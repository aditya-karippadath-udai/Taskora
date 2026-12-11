use chrono::{NaiveDate, NaiveDateTime};

use crate::models::ImportPreviewRow;

pub fn parse_ical(content: &str) -> Result<(Vec<ImportPreviewRow>, Vec<String>), String> {
    let unfolded = unfold_ical_lines(content);
    let mut rows = Vec::new();
    let mut warnings = Vec::new();

    let mut in_event = false;
    let mut uid: Option<String> = None;
    let mut summary = String::new();
    let mut description: Option<String> = None;
    let mut due_date: Option<String> = None;
    let mut due_time: Option<String> = None;
    let mut status = "todo".to_string();
    let mut priority = 4i32;
    let mut labels: Vec<String> = Vec::new();
    let mut rrule_present = false;
    let mut rrule_warned = false;

    for raw_line in unfolded {
        let line = raw_line.trim();
        if line.eq_ignore_ascii_case("BEGIN:VEVENT") || line.eq_ignore_ascii_case("BEGIN:VTODO") {
            in_event = true;
            uid = None;
            summary.clear();
            description = None;
            due_date = None;
            due_time = None;
            status = "todo".to_string();
            priority = 4;
            labels.clear();
            rrule_present = false;
            continue;
        }

        if line.eq_ignore_ascii_case("END:VEVENT") || line.eq_ignore_ascii_case("END:VTODO") {
            if in_event {
                let mut row_warnings = Vec::new();
                if rrule_present {
                    if !rrule_warned {
                        warnings.push(
                            "One or more iCalendar events contain RRULE recurrence rules; Taskora imported each event cleanly as a standard task and flagged the RRULE for manual scheduling."
                                .to_string(),
                        );
                        rrule_warned = true;
                    }
                    row_warnings.push("Contains iCalendar RRULE (imported as single task).".to_string());
                }
                let is_valid = !summary.trim().is_empty();
                rows.push(ImportPreviewRow {
                    row_index: rows.len(),
                    external_id: uid.take(),
                    title: summary.trim().to_string(),
                    description: description.take(),
                    priority,
                    status: status.clone(),
                    due_date: due_date.take(),
                    due_time: due_time.take(),
                    deadline: None,
                    project_name: None,
                    section_name: None,
                    labels: std::mem::take(&mut labels),
                    parent_row_index: None,
                    estimated_duration: None,
                    is_favorite: false,
                    completed_at: None,
                    is_valid,
                    validation_error: if is_valid {
                        None
                    } else {
                        Some("Calendar event is missing SUMMARY.".to_string())
                    },
                    warnings: row_warnings,
                    duplicate_of_task_id: None,
                    duplicate_of_title: None,
                    duplicate_reason: None,
                });
            }
            in_event = false;
            continue;
        }

        if !in_event {
            continue;
        }

        let Some((key_raw, val_raw)) = line.split_once(':') else {
            continue;
        };
        let prop_name = key_raw
            .split(';')
            .next()
            .unwrap_or("")
            .trim()
            .to_uppercase();
        let val = val_raw.trim();

        match prop_name.as_str() {
            "UID" => uid = Some(val.to_string()),
            "SUMMARY" => summary = unescape_ical_text(val),
            "DESCRIPTION" => {
                let unescaped = unescape_ical_text(val);
                if !unescaped.trim().is_empty() {
                    description = Some(unescaped);
                }
            }
            "DTSTART" | "DUE" => {
                if due_date.is_none() {
                    let (d, t) = parse_ical_datetime(val);
                    due_date = d;
                    due_time = t;
                }
            }
            "STATUS" => {
                if val.eq_ignore_ascii_case("COMPLETED") {
                    status = "completed".to_string();
                }
            }
            "PRIORITY" => {
                if let Ok(p) = val.parse::<i32>() {
                    priority = match p {
                        1..=2 => 1,
                        3..=4 => 2,
                        5..=6 => 3,
                        _ => 4,
                    };
                }
            }
            "CATEGORIES" => {
                labels = val
                    .split(',')
                    .map(|c| unescape_ical_text(c.trim()))
                    .filter(|c| !c.is_empty())
                    .collect();
            }
            "RRULE" => rrule_present = true,
            _ => {}
        }
    }

    if rows.is_empty() {
        warnings.push("No VEVENT or VTODO entries were found in the iCalendar file.".to_string());
    }

    Ok((rows, warnings))
}

fn unfold_ical_lines(content: &str) -> Vec<String> {
    let normalized = content.replace("\r\n", "\n");
    let mut lines: Vec<String> = Vec::new();
    for line in normalized.split('\n') {
        if (line.starts_with(' ') || line.starts_with('\t')) && !lines.is_empty() {
            if let Some(last) = lines.last_mut() {
                last.push_str(&line[1..]);
            }
        } else {
            lines.push(line.to_string());
        }
    }
    lines
}

fn unescape_ical_text(input: &str) -> String {
    input
        .replace("\\n", "\n")
        .replace("\\N", "\n")
        .replace("\\,", ",")
        .replace("\\;", ";")
        .replace("\\\\", "\\")
}

fn parse_ical_datetime(raw: &str) -> (Option<String>, Option<String>) {
    let cleaned = raw.trim().trim_end_matches('Z');
    if cleaned.len() == 8 {
        if let Ok(d) = NaiveDate::parse_from_str(cleaned, "%Y%m%d") {
            return (Some(d.format("%Y-%m-%d").to_string()), None);
        }
    }
    if cleaned.len() >= 15 && cleaned.as_bytes()[8] == b'T' {
        if let Ok(dt) = NaiveDateTime::parse_from_str(&cleaned[..15], "%Y%m%dT%H%M%S") {
            return (
                Some(dt.format("%Y-%m-%d").to_string()),
                Some(dt.format("%H:%M").to_string()),
            );
        }
    }
    (None, None)
}

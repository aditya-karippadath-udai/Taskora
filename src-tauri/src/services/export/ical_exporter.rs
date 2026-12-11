use chrono::{NaiveDate, NaiveDateTime, NaiveTime, Utc};

use crate::services::export::json_exporter::ExportedTaskRecord;

pub fn render_tasks_ical(
    records: &[ExportedTaskRecord],
    include_tasks_without_due_date: bool,
) -> (String, usize, Vec<String>) {
    let mut warnings = Vec::new();
    let mut lines = Vec::new();
    lines.push("BEGIN:VCALENDAR".to_string());
    lines.push("VERSION:2.0".to_string());
    lines.push("PRODID:-//Taskora//Taskora Desktop//EN".to_string());
    lines.push("CALSCALE:GREGORIAN".to_string());
    lines.push("METHOD:PUBLISH".to_string());
    lines.push("X-WR-CALNAME:Taskora Tasks".to_string());

    let stamp = Utc::now().format("%Y%m%dT%H%M%SZ").to_string();
    let mut exported_count = 0usize;
    let mut skipped_no_date = 0usize;

    for task in records {
        let Some(ref raw_date) = task.due_date else {
            if !include_tasks_without_due_date {
                skipped_no_date += 1;
                continue;
            }
            // Fallback to created date as an all-day event when explicitly requested
            let fallback_date = task.created_at.chars().take(10).collect::<String>();
            if let Ok(nd) = NaiveDate::parse_from_str(&fallback_date, "%Y-%m-%d") {
                append_vevent(&mut lines, task, nd, None, &stamp);
                exported_count += 1;
            }
            continue;
        };

        let Ok(nd) = NaiveDate::parse_from_str(raw_date.trim(), "%Y-%m-%d") else {
            warnings.push(format!(
                "Skipped task '{}' due to unparseable due date '{}'.",
                task.title, raw_date
            ));
            continue;
        };

        let parsed_time = task
            .due_time
            .as_deref()
            .and_then(|t| NaiveTime::parse_from_str(t.trim(), "%H:%M").ok());

        append_vevent(&mut lines, task, nd, parsed_time, &stamp);
        exported_count += 1;
    }

    if skipped_no_date > 0 {
        warnings.push(format!(
            "{skipped_no_date} task(s) without a due date were omitted from calendar export."
        ));
    }

    lines.push("END:VCALENDAR".to_string());

    let content = lines
        .into_iter()
        .map(|l| fold_ical_line(&l))
        .collect::<Vec<_>>()
        .join("\r\n")
        + "\r\n";

    (content, exported_count, warnings)
}

fn append_vevent(
    lines: &mut Vec<String>,
    task: &ExportedTaskRecord,
    date: NaiveDate,
    time: Option<NaiveTime>,
    stamp: &str,
) {
    lines.push("BEGIN:VEVENT".to_string());
    lines.push(format!("UID:taskora-{}@taskora.local", task.id));
    lines.push(format!("DTSTAMP:{stamp}"));

    if let Some(t) = time {
        let start = NaiveDateTime::new(date, t);
        let duration_mins = task.estimated_duration.unwrap_or(30).max(5) as i64;
        let end = start + chrono::Duration::minutes(duration_mins);
        lines.push(format!("DTSTART:{}", start.format("%Y%m%dT%H%M%S")));
        lines.push(format!("DTEND:{}", end.format("%Y%m%dT%H%M%S")));
    } else {
        let next_day = date + chrono::Duration::days(1);
        lines.push(format!("DTSTART;VALUE=DATE:{}", date.format("%Y%m%d")));
        lines.push(format!("DTEND;VALUE=DATE:{}", next_day.format("%Y%m%d")));
    }

    lines.push(format!("SUMMARY:{}", escape_ical_text(&task.title)));

    let mut desc_parts = Vec::new();
    if let Some(ref desc) = task.description {
        if !desc.trim().is_empty() {
            desc_parts.push(desc.trim().to_string());
        }
    }
    if let Some(ref proj) = task.project_name {
        desc_parts.push(format!("Project: {proj}"));
    }
    if let Some(ref sec) = task.section_name {
        desc_parts.push(format!("Section: {sec}"));
    }
    if !desc_parts.is_empty() {
        lines.push(format!(
            "DESCRIPTION:{}",
            escape_ical_text(&desc_parts.join("\n"))
        ));
    }

    let ical_priority = match task.priority {
        1 => 1,
        2 => 3,
        3 => 5,
        _ => 9,
    };
    lines.push(format!("PRIORITY:{ical_priority}"));
    lines.push(if task.status == "completed" {
        "STATUS:COMPLETED".to_string()
    } else {
        "STATUS:CONFIRMED".to_string()
    });

    let mut categories = task.labels.clone();
    if let Some(ref proj) = task.project_name {
        if !categories.iter().any(|c| c.eq_ignore_ascii_case(proj)) {
            categories.push(proj.clone());
        }
    }
    if !categories.is_empty() {
        let joined = categories
            .iter()
            .map(|c| escape_ical_text(c))
            .collect::<Vec<_>>()
            .join(",");
        lines.push(format!("CATEGORIES:{joined}"));
    }

    lines.push("END:VEVENT".to_string());
}

fn escape_ical_text(input: &str) -> String {
    input
        .replace('\\', "\\\\")
        .replace(';', "\\;")
        .replace(',', "\\,")
        .replace("\r\n", "\\n")
        .replace('\n', "\\n")
}

fn fold_ical_line(line: &str) -> String {
    if line.len() <= 75 {
        return line.to_string();
    }
    let mut out = String::new();
    let mut current_bytes = 0usize;
    for ch in line.chars() {
        let ch_len = ch.len_utf8();
        if current_bytes + ch_len > 74 {
            out.push_str("\r\n ");
            current_bytes = 1;
        }
        out.push(ch);
        current_bytes += ch_len;
    }
    out
}

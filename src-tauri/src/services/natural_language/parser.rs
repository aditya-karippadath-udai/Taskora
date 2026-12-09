use std::ops::Range;

use chrono::{Local, NaiveDate, NaiveTime};

use crate::models::{
    DateOrder, Label, NaturalLanguageUpdateChange, NaturalLanguageUpdatePreview, ParseContextInput,
    ParsedTask, Project, Section, Task,
};
use crate::services::natural_language::confidence::{build_confidence, is_word_boundary, ranges_overlap, SpanMatch};
use crate::services::natural_language::{
    date_parser, duration_parser, label_parser, priority_parser, project_parser, reminder_parser,
    time_parser, title_extractor,
};
use crate::services::recurrence::rule_parser;
use crate::services::reminders::reminder_calculator::{format_utc_iso, local_wall_to_utc};

#[derive(Debug, Clone)]
pub struct ReferenceSnapshot {
    pub projects: Vec<Project>,
    pub sections: Vec<Section>,
    pub labels: Vec<Label>,
}

fn parse_reference_date(ctx: &ParseContextInput) -> (NaiveDate, Option<String>) {
    if let Some(ref raw) = ctx.reference_date {
        if let Ok(d) = NaiveDate::parse_from_str(raw.trim(), "%Y-%m-%d") {
            return (d, None);
        }
        return (
            Local::now().date_naive(),
            Some("Invalid referenceDate supplied; fell back to local today.".to_string()),
        );
    }
    (Local::now().date_naive(), None)
}

fn parse_reference_time(ctx: &ParseContextInput) -> NaiveTime {
    if let Some(ref raw) = ctx.reference_time {
        if let Ok(t) = NaiveTime::parse_from_str(raw.trim(), "%H:%M") {
            return t;
        }
    }
    Local::now().time()
}

fn parse_favorite_phrase(text: &str, blocked: &[Range<usize>]) -> Option<SpanMatch<bool>> {
    let lower = text.to_ascii_lowercase();
    let bytes = lower.as_bytes();
    for phrase in [
        "and mark this as favorite",
        "and mark as favorite",
        "and add to favorites",
        "mark this as favorite",
        "mark it as favorite",
        "mark as favorite",
        "add to favorites",
        "favorite this task",
        "favourite this task",
        "mark as favourite",
    ] {
        if let Some(pos) = lower.find(phrase) {
            let end = pos + phrase.len();
            if is_word_boundary(bytes, pos, end)
                && !blocked.iter().any(|r| ranges_overlap(r, &(pos..end)))
            {
                return Some(SpanMatch {
                    value: true,
                    range: pos..end,
                    confidence: 0.97,
                });
            }
        }
    }
    None
}

fn parse_explicit_description(text: &str) -> (Option<String>, Option<Range<usize>>) {
    let lower = text.to_ascii_lowercase();
    for marker in ["description:", "notes:", "note:"] {
        if let Some(pos) = lower.find(marker) {
            if pos == 0 || !lower.as_bytes()[pos - 1].is_ascii_alphanumeric() {
                let value = text[pos + marker.len()..].trim();
                if !value.is_empty() {
                    return (Some(value.to_string()), Some(pos..text.len()));
                }
            }
        }
    }
    (None, None)
}

fn parse_explicit_subtasks(text: &str, blocked: &[Range<usize>]) -> (Vec<String>, Option<Range<usize>>) {
    let lower = text.to_ascii_lowercase();
    for marker in ["with subtasks:", "subtasks:", "with steps:", "steps:"] {
        if let Some(pos) = lower.find(marker) {
            let range = pos..text.len();
            if !blocked.iter().any(|r| ranges_overlap(r, &range)) {
                let raw = text[pos + marker.len()..].trim();
                let items: Vec<String> = raw
                    .split([',', ';'])
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .collect();
                if !items.is_empty() {
                    return (items, Some(range));
                }
            }
        }
    }
    (Vec::new(), None)
}

pub fn parse_with_references(
    input: &str,
    ctx: &ParseContextInput,
    refs: &ReferenceSnapshot,
) -> ParsedTask {
    let original_text = input.to_string();
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return ParsedTask {
            original_text,
            title: String::new(),
            description: None,
            due_date: ctx.default_due_date.clone(),
            due_time: None,
            deadline: None,
            priority: None,
            project_id: ctx.default_project_id.clone(),
            section_id: ctx.default_section_id.clone(),
            label_ids: Vec::new(),
            estimated_duration: None,
            is_favorite: false,
            subtasks: Vec::new(),
            confidence: build_confidence(0.0, None, None, None, None, None, None, None, None, None, None, None),
            warnings: vec!["Enter a task sentence to parse.".to_string()],
            unresolved_expressions: Vec::new(),
            project_candidates: Vec::new(),
            section_candidates: Vec::new(),
            resolved_project_name: ctx.default_project_id.as_ref().and_then(|pid| {
                refs.projects
                    .iter()
                    .find(|p| &p.id == pid)
                    .map(|p| p.name.clone())
            }),
            resolved_section_name: ctx.default_section_id.as_ref().and_then(|sid| {
                refs.sections
                    .iter()
                    .find(|s| &s.id == sid)
                    .map(|s| s.name.clone())
            }),
            resolved_labels: Vec::new(),
            recurrence: None,
            reminders: Vec::new(),
        };
    }

    let (ref_date, ref_warning) = parse_reference_date(ctx);
    let ref_time = parse_reference_time(ctx);
    let date_order = ctx.date_order.unwrap_or(DateOrder::Auto);

    let mut warnings: Vec<String> = Vec::new();
    if let Some(w) = ref_warning {
        warnings.push(w);
    }
    let mut unresolved_expressions: Vec<String> = Vec::new();
    let mut consumed_ranges: Vec<Range<usize>> = Vec::new();

    // 1. Explicit description & subtasks (block these trailing spans from metadata parsers)
    let (mut description, desc_range) = parse_explicit_description(input);
    if let Some(r) = desc_range {
        consumed_ranges.push(r);
    }
    let (subtasks, sub_range) = parse_explicit_subtasks(input, &consumed_ranges);
    if let Some(r) = sub_range {
        consumed_ranges.push(r);
    }

    // 2. Favorite flag
    let favorite_match = parse_favorite_phrase(input, &consumed_ranges);
    if let Some(ref fm) = favorite_match {
        consumed_ranges.push(fm.range.clone());
    }

    // 3. Labels
    let label_res = label_parser::parse_labels(input, &refs.labels, &consumed_ranges);
    warnings.extend(label_res.warnings);
    unresolved_expressions.extend(label_res.unresolved_expressions);
    consumed_ranges.extend(label_res.consumed_ranges);

    // 4. Project & Section (respecting current context defaults)
    let proj_res = project_parser::parse_project_and_section(
        input,
        &refs.projects,
        &refs.sections,
        ctx.default_project_id.as_deref(),
        ctx.default_section_id.as_deref(),
        &consumed_ranges,
    );
    warnings.extend(proj_res.warnings);
    unresolved_expressions.extend(proj_res.unresolved_expressions);
    consumed_ranges.extend(proj_res.consumed_ranges);

    // 5. Priority
    let priority_match = priority_parser::parse_priority(input, &consumed_ranges);
    if let Some(ref pm) = priority_match {
        consumed_ranges.push(pm.range.clone());
    }

    // 6. Explicit reminders ("remind me 10 minutes before", "remind me at 9 AM tomorrow", etc.)
    // Run BEFORE duration/time/date parsers so reminder offsets & anchors aren't stolen as durations or due times.
    let reminder_res =
        reminder_parser::parse_reminders(input, ref_date, ref_time, &consumed_ranges);
    warnings.extend(reminder_res.warnings);
    unresolved_expressions.extend(reminder_res.unresolved_expressions);
    consumed_ranges.extend(reminder_res.consumed_ranges);

    // 6b. Duration ("for 2 hours" — checked AFTER reminders and BEFORE time/date)
    let duration_match = duration_parser::parse_duration(input, &consumed_ranges);
    if let Some(ref dm) = duration_match {
        consumed_ranges.push(dm.range.clone());
    }

    // 7. Time ("at 5 PM", "in 2 hours", "noon", or vague "in the morning")
    let time_res = time_parser::parse_time(input, ref_date, ref_time, &consumed_ranges);
    warnings.extend(time_res.warnings);
    unresolved_expressions.extend(time_res.unresolved_expressions);
    if let Some(ref tm) = time_res.due_time {
        consumed_ranges.push(tm.range.clone());
    }

    // 7b. Recurrence (runs BEFORE single-date parser so "every Monday" / "until Dec 31" aren't stolen)
    let recurrence_res = rule_parser::parse_recurrence_phrase(input, ref_date, None).filter(|res| {
        !res.consumed_ranges
            .iter()
            .any(|r| consumed_ranges.iter().any(|b| ranges_overlap(b, r)))
    });
    if let Some(ref rec) = recurrence_res {
        consumed_ranges.extend(rec.consumed_ranges.clone());
    }

    // 8. Dates (relative, weekday, calendar, date ranges)
    let date_res = date_parser::parse_dates(input, ref_date, date_order, &consumed_ranges);
    warnings.extend(date_res.warnings);
    unresolved_expressions.extend(date_res.unresolved_expressions);
    consumed_ranges.extend(date_res.consumed_ranges);

    if description.is_none() {
        if let Some(note) = date_res.date_range_note {
            description = Some(note.value);
        }
    }

    // 9. Extract clean title from unconsumed spans
    let (title, title_conf) = title_extractor::extract_title(input, &consumed_ranges);

    let mut parsed_recurrence = recurrence_res.map(|r| r.recurrence);
    if let (Some(ref mut rec), Some(ref explicit_due)) = (&mut parsed_recurrence, &date_res.due_date) {
        rec.start_date = explicit_due.value.clone();
    }

    let resolved_due_date = date_res
        .due_date
        .as_ref()
        .map(|m| m.value.clone())
        .or(time_res.inferred_date_from_offset)
        .or(reminder_res.inferred_due_date.clone())
        .or_else(|| parsed_recurrence.as_ref().map(|r| r.start_date.clone()))
        .or_else(|| ctx.default_due_date.clone());

    let anchor_date = resolved_due_date
        .as_deref()
        .and_then(|s| NaiveDate::parse_from_str(s, "%Y-%m-%d").ok())
        .unwrap_or(ref_date);

    let mut parsed_reminders = Vec::with_capacity(reminder_res.reminders.len());
    for mut item in reminder_res.reminders {
        if let Some(clock) = item.pending_clock_time {
            let utc = local_wall_to_utc(anchor_date, clock);
            item.reminder.trigger_at = Some(format_utc_iso(utc));
            item.reminder.label = format!(
                "{} at {}",
                anchor_date.format("%Y-%m-%d"),
                clock.format("%H:%M")
            );
        }
        parsed_reminders.push(item.reminder);
    }

    let due_date_conf = date_res.due_date.as_ref().map(|m| m.confidence).or_else(|| {
        if resolved_due_date.is_some()
            && (ctx.default_due_date.is_some()
                || parsed_recurrence.is_some()
                || reminder_res.inferred_due_date.is_some())
        {
            Some(0.94)
        } else {
            None
        }
    });

    let recurrence_conf = parsed_recurrence.as_ref().map(|r| r.confidence);
    let reminders_conf = parsed_reminders
        .iter()
        .map(|r| r.confidence)
        .reduce(f32::min);

    let confidence = build_confidence(
        title_conf,
        due_date_conf,
        time_res.due_time.as_ref().map(|m| m.confidence),
        date_res.deadline.as_ref().map(|m| m.confidence),
        priority_match.as_ref().map(|m| m.confidence),
        proj_res.project_id.as_ref().map(|m| m.confidence),
        proj_res.section_id.as_ref().map(|m| m.confidence),
        label_res.confidence,
        duration_match.as_ref().map(|m| m.confidence),
        favorite_match.as_ref().map(|m| m.confidence),
        recurrence_conf,
        reminders_conf,
    );

    ParsedTask {
        original_text,
        title,
        description,
        due_date: resolved_due_date,
        due_time: time_res.due_time.map(|m| m.value),
        deadline: date_res.deadline.map(|m| m.value),
        priority: priority_match.map(|m| m.value),
        project_id: proj_res.project_id.map(|m| m.value),
        section_id: proj_res.section_id.map(|m| m.value),
        label_ids: label_res.label_ids,
        estimated_duration: duration_match.map(|m| m.value),
        is_favorite: favorite_match.map(|m| m.value).unwrap_or(false),
        subtasks,
        confidence,
        warnings,
        unresolved_expressions,
        project_candidates: proj_res.project_candidates,
        section_candidates: proj_res.section_candidates,
        resolved_project_name: proj_res.resolved_project_name,
        resolved_section_name: proj_res.resolved_section_name,
        resolved_labels: label_res.resolved_labels,
        recurrence: parsed_recurrence,
        reminders: parsed_reminders,
    }
}

pub fn preview_update_with_references(
    task: &Task,
    input: &str,
    ctx: &ParseContextInput,
    refs: &ReferenceSnapshot,
) -> NaturalLanguageUpdatePreview {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return NaturalLanguageUpdatePreview {
            task_id: task.id.clone(),
            original_text: input.to_string(),
            proposed_title: None,
            proposed_description: None,
            proposed_priority: None,
            proposed_due_date: None,
            proposed_due_time: None,
            proposed_deadline: None,
            proposed_estimated_duration: None,
            proposed_is_favorite: None,
            proposed_project_id: None,
            proposed_section_id: None,
            add_label_ids: Vec::new(),
            remove_label_ids: Vec::new(),
            changes: Vec::new(),
            warnings: vec!["Enter an update command (e.g. 'Move this task to tomorrow' or 'Make this high priority').".to_string()],
            unresolved_expressions: Vec::new(),
            project_candidates: Vec::new(),
            section_candidates: Vec::new(),
        };
    }

    let (ref_date, _) = parse_reference_date(ctx);
    let ref_time = parse_reference_time(ctx);
    let date_order = ctx.date_order.unwrap_or(DateOrder::Auto);
    let lower = trimmed.to_ascii_lowercase();

    let mut warnings = Vec::new();
    let mut unresolved_expressions = Vec::new();
    let mut consumed_ranges: Vec<Range<usize>> = Vec::new();
    let mut changes: Vec<NaturalLanguageUpdateChange> = Vec::new();

    // Check explicit clear commands
    let clear_due_date = lower.contains("clear due date") || lower.contains("remove due date");
    let clear_due_time = lower.contains("clear due time") || lower.contains("remove due time");
    let unmark_favorite =
        lower.contains("remove from favorites") || lower.contains("unfavorite");

    let favorite_match = parse_favorite_phrase(input, &consumed_ranges);
    if let Some(ref fm) = favorite_match {
        consumed_ranges.push(fm.range.clone());
    }

    let label_res = label_parser::parse_labels(input, &refs.labels, &consumed_ranges);
    warnings.extend(label_res.warnings);
    unresolved_expressions.extend(label_res.unresolved_expressions);
    consumed_ranges.extend(label_res.consumed_ranges);

    let proj_res = project_parser::parse_project_and_section(
        input,
        &refs.projects,
        &refs.sections,
        None,
        None,
        &consumed_ranges,
    );
    warnings.extend(proj_res.warnings);
    unresolved_expressions.extend(proj_res.unresolved_expressions);
    consumed_ranges.extend(proj_res.consumed_ranges);

    let priority_match = priority_parser::parse_priority(input, &consumed_ranges);
    if let Some(ref pm) = priority_match {
        consumed_ranges.push(pm.range.clone());
    }

    let duration_match = duration_parser::parse_duration(input, &consumed_ranges);
    if let Some(ref dm) = duration_match {
        consumed_ranges.push(dm.range.clone());
    }

    let time_res = time_parser::parse_time(input, ref_date, ref_time, &consumed_ranges);
    warnings.extend(time_res.warnings);
    unresolved_expressions.extend(time_res.unresolved_expressions);
    if let Some(ref tm) = time_res.due_time {
        consumed_ranges.push(tm.range.clone());
    }

    let date_res = date_parser::parse_dates(input, ref_date, date_order, &consumed_ranges);
    warnings.extend(date_res.warnings);
    unresolved_expressions.extend(date_res.unresolved_expressions);
    consumed_ranges.extend(date_res.consumed_ranges);

    // Explicit rename command: "rename to X" / "change title to X"
    let mut proposed_title: Option<String> = None;
    for prefix in ["rename to ", "rename task to ", "change title to "] {
        if let Some(pos) = lower.find(prefix) {
            let new_title = input[pos + prefix.len()..].trim();
            if !new_title.is_empty() && new_title != task.title {
                proposed_title = Some(new_title.to_string());
                changes.push(NaturalLanguageUpdateChange {
                    field: "title".to_string(),
                    label: "Title".to_string(),
                    previous_value: Some(task.title.clone()),
                    next_value: Some(new_title.to_string()),
                });
            }
            break;
        }
    }

    let mut proposed_due_date: Option<Option<String>> = None;
    if clear_due_date {
        if task.due_date.is_some() {
            proposed_due_date = Some(None);
            changes.push(NaturalLanguageUpdateChange {
                field: "dueDate".to_string(),
                label: "Due Date".to_string(),
                previous_value: task.due_date.clone(),
                next_value: Some("None".to_string()),
            });
        }
    } else if let Some(ref dm) = date_res.due_date {
        if task.due_date.as_deref() != Some(&dm.value) {
            proposed_due_date = Some(Some(dm.value.clone()));
            changes.push(NaturalLanguageUpdateChange {
                field: "dueDate".to_string(),
                label: "Due Date".to_string(),
                previous_value: task.due_date.clone(),
                next_value: Some(dm.value.clone()),
            });
        }
    } else if let Some(ref inferred) = time_res.inferred_date_from_offset {
        if task.due_date.as_deref() != Some(inferred.as_str()) {
            proposed_due_date = Some(Some(inferred.clone()));
            changes.push(NaturalLanguageUpdateChange {
                field: "dueDate".to_string(),
                label: "Due Date".to_string(),
                previous_value: task.due_date.clone(),
                next_value: Some(inferred.clone()),
            });
        }
    }

    let mut proposed_due_time: Option<Option<String>> = None;
    if clear_due_time {
        if task.due_time.is_some() {
            proposed_due_time = Some(None);
            changes.push(NaturalLanguageUpdateChange {
                field: "dueTime".to_string(),
                label: "Due Time".to_string(),
                previous_value: task.due_time.clone(),
                next_value: Some("None".to_string()),
            });
        }
    } else if let Some(ref tm) = time_res.due_time {
        if task.due_time.as_deref() != Some(&tm.value) {
            proposed_due_time = Some(Some(tm.value.clone()));
            changes.push(NaturalLanguageUpdateChange {
                field: "dueTime".to_string(),
                label: "Due Time".to_string(),
                previous_value: task.due_time.clone(),
                next_value: Some(tm.value.clone()),
            });
        }
    }

    let mut proposed_deadline: Option<Option<String>> = None;
    if let Some(ref dl) = date_res.deadline {
        if task.deadline.as_deref() != Some(&dl.value) {
            proposed_deadline = Some(Some(dl.value.clone()));
            changes.push(NaturalLanguageUpdateChange {
                field: "deadline".to_string(),
                label: "Deadline".to_string(),
                previous_value: task.deadline.clone(),
                next_value: Some(dl.value.clone()),
            });
        }
    }

    let mut proposed_priority: Option<i32> = None;
    if let Some(ref pm) = priority_match {
        if task.priority != pm.value {
            proposed_priority = Some(pm.value);
            changes.push(NaturalLanguageUpdateChange {
                field: "priority".to_string(),
                label: "Priority".to_string(),
                previous_value: Some(format!("P{}", task.priority)),
                next_value: Some(format!("P{}", pm.value)),
            });
        }
    }

    let mut proposed_estimated_duration: Option<Option<i32>> = None;
    if let Some(ref dur) = duration_match {
        if task.estimated_duration != Some(dur.value) {
            proposed_estimated_duration = Some(Some(dur.value));
            changes.push(NaturalLanguageUpdateChange {
                field: "estimatedDuration".to_string(),
                label: "Estimated Duration".to_string(),
                previous_value: task.estimated_duration.map(|m| format!("{m}m")),
                next_value: Some(format!("{}m", dur.value)),
            });
        }
    }

    let mut proposed_is_favorite: Option<bool> = None;
    if unmark_favorite {
        if task.is_favorite {
            proposed_is_favorite = Some(false);
            changes.push(NaturalLanguageUpdateChange {
                field: "isFavorite".to_string(),
                label: "Favorite".to_string(),
                previous_value: Some("Yes".to_string()),
                next_value: Some("No".to_string()),
            });
        }
    } else if favorite_match.is_some() && !task.is_favorite {
        proposed_is_favorite = Some(true);
        changes.push(NaturalLanguageUpdateChange {
            field: "isFavorite".to_string(),
            label: "Favorite".to_string(),
            previous_value: Some("No".to_string()),
            next_value: Some("Yes".to_string()),
        });
    }

    let mut proposed_project_id: Option<Option<String>> = None;
    if lower.contains("move to inbox") || lower.contains("move this to inbox") {
        if task.project_id.is_some() {
            let prev_name = task.project_id.as_ref().and_then(|pid| {
                refs.projects
                    .iter()
                    .find(|p| &p.id == pid)
                    .map(|p| p.name.clone())
            });
            proposed_project_id = Some(None);
            changes.push(NaturalLanguageUpdateChange {
                field: "projectId".to_string(),
                label: "Project".to_string(),
                previous_value: prev_name.or_else(|| Some("Project".to_string())),
                next_value: Some("Inbox".to_string()),
            });
        }
    } else if let Some(ref pm) = proj_res.project_id {
        if task.project_id.as_deref() != Some(&pm.value) {
            let prev_name = task.project_id.as_ref().and_then(|pid| {
                refs.projects
                    .iter()
                    .find(|p| &p.id == pid)
                    .map(|p| p.name.clone())
            });
            proposed_project_id = Some(Some(pm.value.clone()));
            changes.push(NaturalLanguageUpdateChange {
                field: "projectId".to_string(),
                label: "Project".to_string(),
                previous_value: prev_name.or_else(|| Some("Inbox".to_string())),
                next_value: proj_res.resolved_project_name.clone(),
            });
        }
    }

    let mut proposed_section_id: Option<Option<String>> = None;
    if let Some(ref sm) = proj_res.section_id {
        if task.section_id.as_deref() != Some(&sm.value) {
            let prev_sec = task.section_id.as_ref().and_then(|sid| {
                refs.sections
                    .iter()
                    .find(|s| &s.id == sid)
                    .map(|s| s.name.clone())
            });
            proposed_section_id = Some(Some(sm.value.clone()));
            changes.push(NaturalLanguageUpdateChange {
                field: "sectionId".to_string(),
                label: "Section".to_string(),
                previous_value: prev_sec.or_else(|| Some("Unsectioned".to_string())),
                next_value: proj_res.resolved_section_name.clone(),
            });
        }
    }

    let existing_label_ids: Vec<String> = task.labels.iter().map(|l| l.id.clone()).collect();
    let add_label_ids: Vec<String> = label_res
        .label_ids
        .into_iter()
        .filter(|id| !existing_label_ids.contains(id))
        .collect();
    let remove_label_ids: Vec<String> = label_res
        .remove_label_ids
        .into_iter()
        .filter(|id| existing_label_ids.contains(id))
        .collect();

    if !add_label_ids.is_empty() {
        let added_names: Vec<String> = add_label_ids
            .iter()
            .filter_map(|id| refs.labels.iter().find(|l| &l.id == id).map(|l| l.name.clone()))
            .collect();
        changes.push(NaturalLanguageUpdateChange {
            field: "addLabels".to_string(),
            label: "Add Labels".to_string(),
            previous_value: None,
            next_value: Some(added_names.join(", ")),
        });
    }

    if !remove_label_ids.is_empty() {
        let removed_names: Vec<String> = remove_label_ids
            .iter()
            .filter_map(|id| refs.labels.iter().find(|l| &l.id == id).map(|l| l.name.clone()))
            .collect();
        changes.push(NaturalLanguageUpdateChange {
            field: "removeLabels".to_string(),
            label: "Remove Labels".to_string(),
            previous_value: Some(removed_names.join(", ")),
            next_value: Some("Removed".to_string()),
        });
    }

    if changes.is_empty() && warnings.is_empty() {
        warnings.push(
            "No explicit update command was recognized. Try 'Move this task to tomorrow' or 'Make this high priority'."
                .to_string(),
        );
    }

    NaturalLanguageUpdatePreview {
        task_id: task.id.clone(),
        original_text: input.to_string(),
        proposed_title,
        proposed_description: None,
        proposed_priority,
        proposed_due_date,
        proposed_due_time,
        proposed_deadline,
        proposed_estimated_duration,
        proposed_is_favorite,
        proposed_project_id,
        proposed_section_id,
        add_label_ids,
        remove_label_ids,
        changes,
        warnings,
        unresolved_expressions,
        project_candidates: proj_res.project_candidates,
        section_candidates: proj_res.section_candidates,
    }
}

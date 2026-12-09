use std::ops::Range;

use crate::models::ParsedConfidence;

#[derive(Debug, Clone)]
pub struct SpanMatch<T> {
    pub value: T,
    pub range: Range<usize>,
    pub confidence: f32,
}

pub fn build_confidence(
    title: f32,
    due_date: Option<f32>,
    due_time: Option<f32>,
    deadline: Option<f32>,
    priority: Option<f32>,
    project: Option<f32>,
    section: Option<f32>,
    labels: Option<f32>,
    duration: Option<f32>,
    favorite: Option<f32>,
    recurrence: Option<f32>,
    reminders: Option<f32>,
) -> ParsedConfidence {
    ParsedConfidence {
        title: title.clamp(0.0, 1.0),
        due_date: due_date.map(|v| v.clamp(0.0, 1.0)),
        due_time: due_time.map(|v| v.clamp(0.0, 1.0)),
        deadline: deadline.map(|v| v.clamp(0.0, 1.0)),
        priority: priority.map(|v| v.clamp(0.0, 1.0)),
        project: project.map(|v| v.clamp(0.0, 1.0)),
        section: section.map(|v| v.clamp(0.0, 1.0)),
        labels: labels.map(|v| v.clamp(0.0, 1.0)),
        duration: duration.map(|v| v.clamp(0.0, 1.0)),
        favorite: favorite.map(|v| v.clamp(0.0, 1.0)),
        recurrence: recurrence.map(|v| v.clamp(0.0, 1.0)),
        reminders: reminders.map(|v| v.clamp(0.0, 1.0)),
    }
}

pub fn ranges_overlap(a: &Range<usize>, b: &Range<usize>) -> bool {
    a.start < b.end && b.start < a.end
}

pub fn is_word_boundary(bytes: &[u8], start: usize, end: usize) -> bool {
    let left_ok = start == 0 || !bytes[start - 1].is_ascii_alphanumeric();
    let right_ok = end >= bytes.len() || !bytes[end].is_ascii_alphanumeric();
    left_ok && right_ok
}

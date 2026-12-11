use csv::WriterBuilder;

use crate::services::export::json_exporter::ExportedTaskRecord;

pub const DEFAULT_CSV_FIELDS: &[&str] = &[
    "id",
    "title",
    "description",
    "status",
    "priority",
    "dueDate",
    "dueTime",
    "deadline",
    "projectName",
    "sectionName",
    "labels",
    "estimatedDuration",
    "isFavorite",
    "parentTaskId",
    "createdAt",
    "completedAt",
];

pub fn render_tasks_csv(
    records: &[ExportedTaskRecord],
    selected_fields: Option<&[String]>,
) -> Result<String, String> {
    let fields: Vec<String> = match selected_fields.filter(|f| !f.is_empty()) {
        Some(custom) => custom.to_vec(),
        None => DEFAULT_CSV_FIELDS.iter().map(|s| (*s).to_string()).collect(),
    };

    let mut wtr = WriterBuilder::new().from_writer(Vec::new());
    wtr.write_record(&fields)
        .map_err(|e| format!("Failed writing CSV header: {e}"))?;

    for rec in records {
        let row: Vec<String> = fields.iter().map(|f| extract_csv_field(rec, f)).collect();
        wtr.write_record(&row)
            .map_err(|e| format!("Failed writing CSV row: {e}"))?;
    }

    let bytes = wtr
        .into_inner()
        .map_err(|e| format!("Failed finalizing CSV output: {e}"))?;
    String::from_utf8(bytes).map_err(|e| format!("CSV output UTF-8 conversion error: {e}"))
}

fn extract_csv_field(rec: &ExportedTaskRecord, field: &str) -> String {
    match field {
        "id" => rec.id.clone(),
        "title" => rec.title.clone(),
        "description" => rec.description.clone().unwrap_or_default(),
        "status" => rec.status.clone(),
        "priority" => format!("P{}", rec.priority),
        "dueDate" => rec.due_date.clone().unwrap_or_default(),
        "dueTime" => rec.due_time.clone().unwrap_or_default(),
        "deadline" => rec.deadline.clone().unwrap_or_default(),
        "projectName" => rec.project_name.clone().unwrap_or_default(),
        "sectionName" => rec.section_name.clone().unwrap_or_default(),
        "labels" => rec.labels.join(", "),
        "estimatedDuration" => rec
            .estimated_duration
            .map(|d| d.to_string())
            .unwrap_or_default(),
        "isFavorite" => if rec.is_favorite { "true" } else { "false" }.to_string(),
        "parentTaskId" => rec.parent_task_id.clone().unwrap_or_default(),
        "isRecurring" => if rec.is_recurring { "true" } else { "false" }.to_string(),
        "recurrenceSummary" => rec.recurrence_summary.clone().unwrap_or_default(),
        "createdAt" => rec.created_at.clone(),
        "updatedAt" => rec.updated_at.clone(),
        "completedAt" => rec.completed_at.clone().unwrap_or_default(),
        _ => String::new(),
    }
}

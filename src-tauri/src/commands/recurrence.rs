use tauri::State;

use crate::database::DatabaseState;
use crate::models::{
    CreateRecurrenceRuleInput, CreateRecurrenceRuleResponse, DeleteOccurrenceInput,
    EditOccurrenceInput, GenerationResult, RecurrencePreviewRequest, RecurrencePreviewResponse,
    RecurrenceRule, RescheduleOccurrenceInput, SeriesOccurrencesResponse, Task,
    UpdateRecurrenceRuleInput,
};
use crate::services::recurrence::{occurrence_generator, recurrence_manager, scheduler};

#[tauri::command]
pub fn create_recurrence_rule(
    db: State<'_, DatabaseState>,
    input: CreateRecurrenceRuleInput,
) -> Result<CreateRecurrenceRuleResponse, String> {
    recurrence_manager::create_recurrence_rule(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn update_recurrence_rule(
    db: State<'_, DatabaseState>,
    input: UpdateRecurrenceRuleInput,
) -> Result<RecurrenceRule, String> {
    recurrence_manager::update_recurrence_rule(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_recurrence_rule(
    db: State<'_, DatabaseState>,
    rule_id: String,
) -> Result<RecurrenceRule, String> {
    recurrence_manager::get_recurrence_rule(&db, &rule_id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn list_recurrence_rules(
    db: State<'_, DatabaseState>,
    include_inactive: Option<bool>,
) -> Result<Vec<RecurrenceRule>, String> {
    recurrence_manager::list_recurrence_rules(&db, include_inactive)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn preview_recurrence_dates(request: RecurrencePreviewRequest) -> RecurrencePreviewResponse {
    scheduler::preview_recurrence(request)
}

#[tauri::command]
pub fn generate_recurrence_occurrences(
    db: State<'_, DatabaseState>,
    today_date: Option<String>,
    window_days: Option<i32>,
) -> Result<GenerationResult, String> {
    occurrence_generator::generate_due_occurrences(&db, today_date.as_deref(), window_days)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_series_occurrences(
    db: State<'_, DatabaseState>,
    rule_id: String,
    today_date: Option<String>,
    limit: Option<usize>,
    offset: Option<usize>,
) -> Result<SeriesOccurrencesResponse, String> {
    scheduler::get_series_occurrences(&db, &rule_id, today_date.as_deref(), limit, offset)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn complete_recurrence_occurrence(
    db: State<'_, DatabaseState>,
    task_id: String,
    today_date: Option<String>,
) -> Result<Task, String> {
    recurrence_manager::complete_occurrence(&db, &task_id, today_date.as_deref())
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn edit_recurrence_occurrence(
    db: State<'_, DatabaseState>,
    input: EditOccurrenceInput,
) -> Result<Task, String> {
    recurrence_manager::edit_occurrence(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn delete_recurrence_occurrence(
    db: State<'_, DatabaseState>,
    input: DeleteOccurrenceInput,
) -> Result<(), String> {
    recurrence_manager::delete_occurrence(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn pause_recurrence_series(
    db: State<'_, DatabaseState>,
    rule_id: String,
) -> Result<RecurrenceRule, String> {
    recurrence_manager::pause_series(&db, &rule_id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn resume_recurrence_series(
    db: State<'_, DatabaseState>,
    rule_id: String,
    today_date: Option<String>,
) -> Result<RecurrenceRule, String> {
    recurrence_manager::resume_series(&db, &rule_id, today_date.as_deref())
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn stop_recurrence_series(
    db: State<'_, DatabaseState>,
    rule_id: String,
    delete_future_uncompleted: Option<bool>,
    today_date: Option<String>,
) -> Result<RecurrenceRule, String> {
    recurrence_manager::stop_series(
        &db,
        &rule_id,
        delete_future_uncompleted,
        today_date.as_deref(),
    )
    .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn skip_recurrence_occurrence(
    db: State<'_, DatabaseState>,
    task_id: String,
    today_date: Option<String>,
) -> Result<(), String> {
    recurrence_manager::skip_occurrence(&db, &task_id, today_date.as_deref())
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn reschedule_recurrence_occurrence(
    db: State<'_, DatabaseState>,
    input: RescheduleOccurrenceInput,
) -> Result<Task, String> {
    recurrence_manager::reschedule_occurrence(&db, input).map_err(|err| err.to_string())
}

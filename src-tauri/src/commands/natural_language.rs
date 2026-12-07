use tauri::State;

use crate::database::DatabaseState;
use crate::models::{
    ApplyNaturalLanguageUpdateInput, NaturalLanguageUpdatePreview, ParseContextInput, ParsedTask,
    Task,
};
use crate::services::natural_language;

#[tauri::command]
pub fn parse_natural_language_task(
    db: State<'_, DatabaseState>,
    input: String,
    context: Option<ParseContextInput>,
) -> Result<ParsedTask, String> {
    natural_language::parse_natural_language_task(&db, &input, context)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn preview_natural_language_task(
    db: State<'_, DatabaseState>,
    input: String,
    context: Option<ParseContextInput>,
) -> Result<ParsedTask, String> {
    natural_language::preview_natural_language_task(&db, &input, context)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn resolve_natural_language_references(
    db: State<'_, DatabaseState>,
    parsed: ParsedTask,
) -> Result<ParsedTask, String> {
    natural_language::resolve_natural_language_references(&db, parsed)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn preview_natural_language_update(
    db: State<'_, DatabaseState>,
    task_id: String,
    input: String,
    context: Option<ParseContextInput>,
) -> Result<NaturalLanguageUpdatePreview, String> {
    natural_language::preview_natural_language_update(&db, &task_id, &input, context)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn apply_natural_language_update(
    db: State<'_, DatabaseState>,
    input: ApplyNaturalLanguageUpdateInput,
) -> Result<Task, String> {
    natural_language::apply_natural_language_update(&db, input).map_err(|err| err.to_string())
}

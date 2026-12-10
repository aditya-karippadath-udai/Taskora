use tauri::State;

use crate::database::DatabaseState;
use crate::models::{
    CreateCustomFilterInput, CustomFilter, ExecuteCustomFilterInput, FilterDefinition,
    FilterExecutionPage, FilterPreviewResult, FilterValidationResult, PreviewFilterInput,
    ReorderCustomFiltersInput, UpdateCustomFilterInput,
};
use crate::services::filters::{filter_executor, filter_manager, filter_validator};

#[tauri::command]
pub fn list_custom_filters(
    db: State<'_, DatabaseState>,
    include_deleted: Option<bool>,
) -> Result<Vec<CustomFilter>, String> {
    filter_manager::list_custom_filters(&db, include_deleted)
}

#[tauri::command]
pub fn get_custom_filter(db: State<'_, DatabaseState>, id: String) -> Result<CustomFilter, String> {
    filter_manager::get_custom_filter(&db, &id)
}

#[tauri::command]
pub fn create_custom_filter(
    db: State<'_, DatabaseState>,
    input: CreateCustomFilterInput,
) -> Result<CustomFilter, String> {
    filter_manager::create_custom_filter(&db, input)
}

#[tauri::command]
pub fn update_custom_filter(
    db: State<'_, DatabaseState>,
    input: UpdateCustomFilterInput,
) -> Result<CustomFilter, String> {
    filter_manager::update_custom_filter(&db, input)
}

#[tauri::command]
pub fn delete_custom_filter(db: State<'_, DatabaseState>, id: String) -> Result<(), String> {
    filter_manager::delete_custom_filter(&db, &id)
}

#[tauri::command]
pub fn restore_custom_filter(
    db: State<'_, DatabaseState>,
    id: String,
) -> Result<CustomFilter, String> {
    filter_manager::restore_custom_filter(&db, &id)
}

#[tauri::command]
pub fn duplicate_custom_filter(
    db: State<'_, DatabaseState>,
    id: String,
) -> Result<CustomFilter, String> {
    filter_manager::duplicate_custom_filter(&db, &id)
}

#[tauri::command]
pub fn reorder_custom_filters(
    db: State<'_, DatabaseState>,
    input: ReorderCustomFiltersInput,
) -> Result<Vec<CustomFilter>, String> {
    filter_manager::reorder_custom_filters(&db, input)
}

#[tauri::command]
pub fn validate_filter_definition(query_definition: FilterDefinition) -> FilterValidationResult {
    filter_validator::validate_filter_definition(&query_definition)
}

#[tauri::command]
pub fn preview_custom_filter(
    db: State<'_, DatabaseState>,
    input: PreviewFilterInput,
) -> Result<FilterPreviewResult, String> {
    filter_executor::preview_custom_filter(&db, input)
}

#[tauri::command]
pub fn execute_custom_filter(
    db: State<'_, DatabaseState>,
    input: ExecuteCustomFilterInput,
) -> Result<FilterExecutionPage, String> {
    filter_executor::execute_custom_filter(&db, input)
}

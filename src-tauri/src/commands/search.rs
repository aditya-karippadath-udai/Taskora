use tauri::State;

use crate::database::DatabaseState;
use crate::models::{
    ParsedSearchQuery, SearchAllResponse, SearchHistoryEntry, SearchLabelHit, SearchProjectHit,
    SearchRequest, SearchSectionHit, SearchSettings, SearchSuggestionItem, SearchTasksPage,
    UpdateSearchSettingsInput,
};
use crate::services::search::{search_engine, search_history};

#[tauri::command]
pub fn search_all(
    db: State<'_, DatabaseState>,
    request: SearchRequest,
) -> Result<SearchAllResponse, String> {
    search_engine::search_all(&db, request)
}

#[tauri::command]
pub fn search_tasks_page(
    db: State<'_, DatabaseState>,
    request: SearchRequest,
) -> Result<SearchTasksPage, String> {
    search_engine::search_tasks_page(&db, request)
}

#[tauri::command]
pub fn search_sections(
    db: State<'_, DatabaseState>,
    query: String,
    limit: Option<i64>,
) -> Result<Vec<SearchSectionHit>, String> {
    search_engine::search_sections(&db, &query, limit)
}

#[tauri::command]
pub fn search_labels(
    db: State<'_, DatabaseState>,
    query: String,
    limit: Option<i64>,
) -> Result<Vec<SearchLabelHit>, String> {
    search_engine::search_labels(&db, &query, limit)
}

#[tauri::command]
pub fn search_project_hits(
    db: State<'_, DatabaseState>,
    query: String,
    limit: Option<i64>,
) -> Result<Vec<SearchProjectHit>, String> {
    search_engine::search_projects(&db, &query, limit)
}

#[tauri::command]
pub fn parse_search_query(
    query: String,
    use_advanced_syntax: Option<bool>,
) -> ParsedSearchQuery {
    search_engine::parse_query_only(&query, use_advanced_syntax)
}

#[tauri::command]
pub fn get_search_suggestions(
    db: State<'_, DatabaseState>,
    partial_query: String,
    cursor_position: Option<usize>,
) -> Result<Vec<SearchSuggestionItem>, String> {
    search_engine::get_search_suggestions(&db, &partial_query, cursor_position)
}

#[tauri::command]
pub fn get_search_history(
    db: State<'_, DatabaseState>,
    limit: Option<i64>,
) -> Result<Vec<SearchHistoryEntry>, String> {
    search_history::get_search_history(&db, limit)
}

#[tauri::command]
pub fn save_search_history(
    db: State<'_, DatabaseState>,
    query: String,
    result_count: i64,
) -> Result<Vec<SearchHistoryEntry>, String> {
    search_history::save_search_history(&db, &query, result_count)
}

#[tauri::command]
pub fn delete_search_history_entry(
    db: State<'_, DatabaseState>,
    id: String,
) -> Result<(), String> {
    search_history::delete_search_history_entry(&db, &id)
}

#[tauri::command]
pub fn get_search_settings(db: State<'_, DatabaseState>) -> Result<SearchSettings, String> {
    search_history::get_search_settings(&db)
}

#[tauri::command]
pub fn update_search_settings(
    db: State<'_, DatabaseState>,
    input: UpdateSearchSettingsInput,
) -> Result<SearchSettings, String> {
    search_history::update_search_settings(&db, input)
}

#[tauri::command]
pub fn mark_search_saved_as_filter(
    db: State<'_, DatabaseState>,
    query: String,
) -> Result<(), String> {
    db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
        Ok(search_history::mark_search_saved_as_filter_conn(conn, &query)?)
    })
    .map_err(|e| format!("Failed to update search history entry: {e}"))
}

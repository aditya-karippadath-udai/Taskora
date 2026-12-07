use tauri::State;

use crate::database::DatabaseState;
use crate::models::{
    CreateSavedFilterInput, DashboardSummary, FavoriteItemsResponse, RecentSearchItem, SavedFilter,
    UpdateSavedFilterInput, ViewPreferences,
};
use crate::services::workspace_service;

#[tauri::command]
pub fn get_dashboard_summary(
    db: State<'_, DatabaseState>,
    today_date: Option<String>,
) -> Result<DashboardSummary, String> {
    workspace_service::get_dashboard_summary(&db, today_date.as_deref())
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_favorite_items(db: State<'_, DatabaseState>) -> Result<FavoriteItemsResponse, String> {
    workspace_service::get_favorite_items(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_recent_searches(db: State<'_, DatabaseState>) -> Result<Vec<RecentSearchItem>, String> {
    workspace_service::get_recent_searches(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn save_recent_search(
    db: State<'_, DatabaseState>,
    query: String,
) -> Result<Vec<RecentSearchItem>, String> {
    workspace_service::save_recent_search(&db, &query).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn clear_search_history(db: State<'_, DatabaseState>) -> Result<(), String> {
    workspace_service::clear_search_history(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_view_preferences(
    db: State<'_, DatabaseState>,
    scope_key: String,
) -> Result<ViewPreferences, String> {
    workspace_service::get_view_preferences(&db, &scope_key).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn save_view_preferences(
    db: State<'_, DatabaseState>,
    prefs: ViewPreferences,
) -> Result<ViewPreferences, String> {
    workspace_service::save_view_preferences(&db, prefs).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn get_saved_filters(db: State<'_, DatabaseState>) -> Result<Vec<SavedFilter>, String> {
    workspace_service::get_saved_filters(&db).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn create_saved_filter(
    db: State<'_, DatabaseState>,
    input: CreateSavedFilterInput,
) -> Result<SavedFilter, String> {
    workspace_service::create_saved_filter(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn update_saved_filter(
    db: State<'_, DatabaseState>,
    input: UpdateSavedFilterInput,
) -> Result<SavedFilter, String> {
    workspace_service::update_saved_filter(&db, input).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn delete_saved_filter(db: State<'_, DatabaseState>, id: String) -> Result<(), String> {
    workspace_service::delete_saved_filter(&db, &id).map_err(|err| err.to_string())
}

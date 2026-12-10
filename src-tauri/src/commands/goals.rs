use tauri::State;

use crate::database::DatabaseState;
use crate::models::{
    CreateGoalInput, GoalProgressHistoryEntry, GoalWithProgress, UpdateGoalInput,
};
use crate::services::goals::goal_service;

#[tauri::command]
pub fn create_goal(
    db: State<'_, DatabaseState>,
    input: CreateGoalInput,
) -> Result<GoalWithProgress, String> {
    goal_service::create_goal(db.inner(), input).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_goal(
    db: State<'_, DatabaseState>,
    input: UpdateGoalInput,
) -> Result<GoalWithProgress, String> {
    goal_service::update_goal(db.inner(), input).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_goal(db: State<'_, DatabaseState>, goal_id: String) -> Result<(), String> {
    goal_service::delete_goal(db.inner(), &goal_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn duplicate_goal(
    db: State<'_, DatabaseState>,
    goal_id: String,
    today_date: Option<String>,
) -> Result<GoalWithProgress, String> {
    goal_service::duplicate_goal(db.inner(), &goal_id, today_date.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn pause_goal(
    db: State<'_, DatabaseState>,
    goal_id: String,
    today_date: Option<String>,
) -> Result<GoalWithProgress, String> {
    goal_service::pause_goal(db.inner(), &goal_id, today_date.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn resume_goal(
    db: State<'_, DatabaseState>,
    goal_id: String,
    today_date: Option<String>,
) -> Result<GoalWithProgress, String> {
    goal_service::resume_goal(db.inner(), &goal_id, today_date.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reset_goal_period(
    db: State<'_, DatabaseState>,
    goal_id: String,
    today_date: Option<String>,
) -> Result<GoalWithProgress, String> {
    goal_service::reset_goal_period(db.inner(), &goal_id, today_date.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_goals(
    db: State<'_, DatabaseState>,
    today_date: Option<String>,
) -> Result<Vec<GoalWithProgress>, String> {
    goal_service::get_goals(db.inner(), today_date.as_deref()).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_goal_progress(
    db: State<'_, DatabaseState>,
    goal_id: String,
    today_date: Option<String>,
) -> Result<GoalWithProgress, String> {
    goal_service::get_goal_progress(db.inner(), &goal_id, today_date.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_goal_history(
    db: State<'_, DatabaseState>,
    goal_id: String,
    limit: Option<i64>,
) -> Result<Vec<GoalProgressHistoryEntry>, String> {
    goal_service::get_goal_history(db.inner(), &goal_id, limit).map_err(|e| e.to_string())
}

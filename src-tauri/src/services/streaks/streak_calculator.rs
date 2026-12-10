use std::collections::HashMap;

use chrono::{Datelike, Duration, NaiveDate};

use crate::models::{ProductivitySettings, StreakDayStatus, StreakHistoryResponse, StreakPeriodSummary};
use crate::services::analytics::completion_metrics::AnalyticsTaskRow;

#[derive(Debug, Clone)]
pub struct StreakTargetEntry {
    pub effective_date: NaiveDate,
    pub daily_target: i32,
}

pub fn target_for_date(
    date: NaiveDate,
    history: &[StreakTargetEntry],
    fallback_target: i32,
) -> i32 {
    if history.is_empty() {
        return fallback_target.max(1);
    }
    let mut chosen = history[0].daily_target;
    for entry in history {
        if entry.effective_date <= date {
            chosen = entry.daily_target;
        } else {
            break;
        }
    }
    chosen.max(1)
}

pub fn is_working_day(date: NaiveDate, settings: &ProductivitySettings) -> bool {
    if settings.streak_count_non_working_days {
        return true;
    }
    let wd = date.weekday().number_from_monday() as i32; // 1..=7
    settings.streak_working_days.contains(&wd)
}

pub fn compute_streak_history_from_tasks(
    tasks: &[AnalyticsTaskRow],
    settings: &ProductivitySettings,
    target_history: &[StreakTargetEntry],
    today: NaiveDate,
    display_days: i64,
) -> StreakHistoryResponse {
    let mut completed_by_day: HashMap<NaiveDate, i64> = HashMap::new();
    let mut first_activity_date: Option<NaiveDate> = None;

    for task in tasks {
        if !task.is_countable(settings.count_subtasks_in_goals) {
            continue;
        }
        if let Some(created) = task.created_local_date {
            if created <= today {
                first_activity_date = Some(match first_activity_date {
                    Some(prev) => prev.min(created),
                    None => created,
                });
            }
        }
        if task.is_completed() {
            if let Some(comp) = task.completed_local_date {
                if comp <= today {
                    *completed_by_day.entry(comp).or_insert(0) += 1;
                    first_activity_date = Some(match first_activity_date {
                        Some(prev) => prev.min(comp),
                        None => comp,
                    });
                }
            }
        }
    }

    let today_completed = completed_by_day.get(&today).copied().unwrap_or(0);
    let today_target = target_for_date(today, target_history, settings.streak_daily_target);
    let today_met = today_completed >= i64::from(today_target);
    let effective_today = today.format("%Y-%m-%d").to_string();

    let Some(start_date) = first_activity_date else {
        let mut empty_days = Vec::new();
        let span = display_days.clamp(7, 365);
        for offset in (0..span).rev() {
            let d = today - Duration::days(offset);
            empty_days.push(StreakDayStatus {
                date: d.format("%Y-%m-%d").to_string(),
                completed_count: 0,
                target_count: target_for_date(d, target_history, settings.streak_daily_target),
                met_target: false,
                is_working_day: is_working_day(d, settings),
                is_today: d == today,
            });
        }
        return StreakHistoryResponse {
            summary: StreakPeriodSummary {
                current_streak: 0,
                longest_streak: 0,
                longest_streak_start: None,
                longest_streak_end: None,
                current_streak_start: None,
                today_completed: 0,
                today_target,
                today_met: false,
                total_qualified_days: 0,
                effective_today,
            },
            days: empty_days,
        };
    };

    // Longest streak forward scan (DST-safe NaiveDate stepping)
    let mut longest_streak = 0_i32;
    let mut longest_start: Option<NaiveDate> = None;
    let mut longest_end: Option<NaiveDate> = None;
    let mut total_qualified_days = 0_i32;

    let mut run_len = 0_i32;
    let mut run_start: Option<NaiveDate> = None;

    let mut cursor = start_date;
    while cursor <= today {
        let count = completed_by_day.get(&cursor).copied().unwrap_or(0);
        let target = target_for_date(cursor, target_history, settings.streak_daily_target);
        let met = count >= i64::from(target);
        let working = is_working_day(cursor, settings);

        if met {
            total_qualified_days += 1;
            run_len += 1;
            if run_start.is_none() {
                run_start = Some(cursor);
            }
            if run_len >= longest_streak {
                longest_streak = run_len;
                longest_start = run_start;
                longest_end = Some(cursor);
            }
        } else if working && cursor < today {
            run_len = 0;
            run_start = None;
        }
        // If !working and !met, non-working day does not break the streak.
        // If cursor == today and !met, today is still in progress so it does not break run_len yet.

        cursor = match cursor.succ_opt() {
            Some(next) => next,
            None => break,
        };
    }

    // Current streak backward scan:
    // If today has met its target, start at today; otherwise start at yesterday so today-in-progress does not break yesterday's streak.
    let mut current_streak = 0_i32;
    let mut current_streak_start: Option<NaiveDate> = None;
    let mut back_opt = if today_met {
        Some(today)
    } else {
        today.pred_opt()
    };

    while let Some(d) = back_opt {
        if d < start_date {
            break;
        }
        let count = completed_by_day.get(&d).copied().unwrap_or(0);
        let target = target_for_date(d, target_history, settings.streak_daily_target);
        let met = count >= i64::from(target);
        let working = is_working_day(d, settings);

        if met {
            current_streak += 1;
            current_streak_start = Some(d);
        } else if working {
            break;
        }
        back_opt = d.pred_opt();
    }

    let span = display_days.clamp(7, 365);
    let mut days = Vec::with_capacity(span as usize);
    for offset in (0..span).rev() {
        let d = today - Duration::days(offset);
        let count = completed_by_day.get(&d).copied().unwrap_or(0);
        let target = target_for_date(d, target_history, settings.streak_daily_target);
        days.push(StreakDayStatus {
            date: d.format("%Y-%m-%d").to_string(),
            completed_count: count,
            target_count: target,
            met_target: count >= i64::from(target),
            is_working_day: is_working_day(d, settings),
            is_today: d == today,
        });
    }

    StreakHistoryResponse {
        summary: StreakPeriodSummary {
            current_streak,
            longest_streak,
            longest_streak_start: longest_start.map(|d| d.format("%Y-%m-%d").to_string()),
            longest_streak_end: longest_end.map(|d| d.format("%Y-%m-%d").to_string()),
            current_streak_start: current_streak_start.map(|d| d.format("%Y-%m-%d").to_string()),
            today_completed,
            today_target,
            today_met,
            total_qualified_days,
            effective_today,
        },
        days,
    }
}

use chrono::{Datelike, Duration, NaiveDate, Weekday};

use crate::models::{EndCondition, MonthlyPolicy, RecurrenceFrequency};
use crate::services::recurrence::rule_validator::NormalizedRuleSpec;

pub fn days_in_month(year: i32, month: u32) -> u32 {
    let (next_year, next_month) = if month == 12 {
        (year + 1, 1)
    } else {
        (year, month + 1)
    };
    let first_of_next = NaiveDate::from_ymd_opt(next_year, next_month, 1)
        .expect("valid next month date");
    first_of_next
        .pred_opt()
        .expect("valid pred date")
        .day()
}

pub fn iso_to_weekday(iso: i32) -> Weekday {
    match iso {
        1 => Weekday::Mon,
        2 => Weekday::Tue,
        3 => Weekday::Wed,
        4 => Weekday::Thu,
        5 => Weekday::Fri,
        6 => Weekday::Sat,
        _ => Weekday::Sun,
    }
}

pub fn weekday_name(iso: i32) -> &'static str {
    match iso {
        1 => "Monday",
        2 => "Tuesday",
        3 => "Wednesday",
        4 => "Thursday",
        5 => "Friday",
        6 => "Saturday",
        _ => "Sunday",
    }
}

pub fn month_name(month: i32) -> &'static str {
    match month {
        1 => "January",
        2 => "February",
        3 => "March",
        4 => "April",
        5 => "May",
        6 => "June",
        7 => "July",
        8 => "August",
        9 => "September",
        10 => "October",
        11 => "November",
        _ => "December",
    }
}

pub fn ordinal(n: i32) -> String {
    if n == -1 {
        return "last".to_string();
    }
    let rem100 = n % 100;
    let suffix = if (11..=13).contains(&rem100) {
        "th"
    } else {
        match n % 10 {
            1 => "st",
            2 => "nd",
            3 => "rd",
            _ => "th",
        }
    };
    format!("{n}{suffix}")
}

fn add_months(year: i32, month: u32, delta_months: i32) -> (i32, u32) {
    let total = year * 12 + (month as i32 - 1) + delta_months;
    let new_year = total.div_euclid(12);
    let new_month = (total.rem_euclid(12) + 1) as u32;
    (new_year, new_month)
}

fn resolve_month_day(
    year: i32,
    month: u32,
    day_of_month: i32,
    policy: MonthlyPolicy,
) -> Option<NaiveDate> {
    let dim = days_in_month(year, month) as i32;
    if day_of_month == -1 {
        return NaiveDate::from_ymd_opt(year, month, dim as u32);
    }
    if day_of_month <= dim {
        return NaiveDate::from_ymd_opt(year, month, day_of_month as u32);
    }
    match policy {
        MonthlyPolicy::Clamp => NaiveDate::from_ymd_opt(year, month, dim as u32),
        MonthlyPolicy::Skip => None,
    }
}

fn resolve_nth_weekday_in_month(
    year: i32,
    month: u32,
    week_of_month: i32,
    weekday_iso: i32,
) -> Option<NaiveDate> {
    let target = iso_to_weekday(weekday_iso);
    let dim = days_in_month(year, month);
    if week_of_month == -1 {
        let mut day = dim;
        while day >= 1 {
            if let Some(d) = NaiveDate::from_ymd_opt(year, month, day) {
                if d.weekday() == target {
                    return Some(d);
                }
            }
            if day == 1 {
                break;
            }
            day -= 1;
        }
        None
    } else {
        let mut count = 0;
        for day in 1..=dim {
            if let Some(d) = NaiveDate::from_ymd_opt(year, month, day) {
                if d.weekday() == target {
                    count += 1;
                    if count == week_of_month {
                        return Some(d);
                    }
                }
            }
        }
        None
    }
}

/// Computes scheduled occurrence dates in `[spec.start_date ..= horizon]`,
/// strictly honoring `EndCondition` (`Never`, `OnDate`, `AfterCount`) and `max_items`.
pub fn generate_occurrence_dates(
    spec: &NormalizedRuleSpec,
    horizon: NaiveDate,
    max_items: usize,
) -> Vec<(i32, NaiveDate)> {
    let effective_horizon = match (spec.end_condition, spec.end_date) {
        (EndCondition::OnDate, Some(end)) => {
            if end < horizon {
                end
            } else {
                horizon
            }
        }
        _ => horizon,
    };

    if effective_horizon < spec.start_date || max_items == 0 {
        return Vec::new();
    }

    let max_by_rule = match spec.end_condition {
        EndCondition::AfterCount => spec.max_occurrences.unwrap_or(1).max(1) as usize,
        _ => usize::MAX,
    };
    let hard_cap = max_items.min(max_by_rule);

    let mut results: Vec<(i32, NaiveDate)> = Vec::new();
    let mut seq_index: i32 = 0;

    match spec.frequency {
        RecurrenceFrequency::Daily => {
            let mut current = spec.start_date;
            let step = i64::from(spec.interval.max(1));
            while current <= effective_horizon && results.len() < hard_cap {
                seq_index += 1;
                results.push((seq_index, current));
                current += Duration::days(step);
            }
        }
        RecurrenceFrequency::Weekly => {
            // Anchor weeks to the Monday of start_date's ISO week so `every N weeks on Mon, Fri`
            // steps cleanly by N * 7 days per week cycle.
            let start_wd = spec.start_date.weekday().num_days_from_monday() as i64;
            let week_monday_start = spec.start_date - Duration::days(start_wd);
            let step_weeks = i64::from(spec.interval.max(1));
            let mut week_idx: i64 = 0;

            loop {
                let cycle_monday = week_monday_start + Duration::days(week_idx * step_weeks * 7);
                if cycle_monday > effective_horizon || results.len() >= hard_cap {
                    break;
                }
                for &iso_day in &spec.days_of_week {
                    let candidate = cycle_monday + Duration::days(i64::from(iso_day - 1));
                    if candidate < spec.start_date {
                        continue;
                    }
                    if candidate > effective_horizon {
                        break;
                    }
                    seq_index += 1;
                    results.push((seq_index, candidate));
                    if results.len() >= hard_cap {
                        break;
                    }
                }
                week_idx += 1;
                if week_idx > 200_000 {
                    break;
                }
            }
        }
        RecurrenceFrequency::Monthly => {
            let start_y = spec.start_date.year();
            let start_m = spec.start_date.month();
            let step_months = spec.interval.max(1);
            let mut step_idx = 0;

            loop {
                let (year, month) = add_months(start_y, start_m, step_idx * step_months);
                let first_of_month = NaiveDate::from_ymd_opt(year, month, 1).expect("valid month");
                if first_of_month > effective_horizon || results.len() >= hard_cap {
                    break;
                }

                let candidate = if let (Some(wom), Some(wdom)) =
                    (spec.week_of_month, spec.weekday_of_month)
                {
                    resolve_nth_weekday_in_month(year, month, wom, wdom)
                } else {
                    let dom = spec.day_of_month.unwrap_or(spec.start_date.day() as i32);
                    resolve_month_day(year, month, dom, spec.monthly_policy)
                };

                if let Some(date) = candidate {
                    if date >= spec.start_date && date <= effective_horizon {
                        seq_index += 1;
                        results.push((seq_index, date));
                    }
                }

                step_idx += 1;
                if step_idx > 50_000 {
                    break;
                }
            }
        }
        RecurrenceFrequency::Yearly => {
            let start_y = spec.start_date.year();
            let target_month = spec.month_of_year.unwrap_or(spec.start_date.month() as i32) as u32;
            let step_years = spec.interval.max(1);
            let mut step_idx = 0;

            loop {
                let year = start_y + step_idx * step_years;
                if year > effective_horizon.year() + 1 || results.len() >= hard_cap {
                    break;
                }

                let candidate = if let (Some(wom), Some(wdom)) =
                    (spec.week_of_month, spec.weekday_of_month)
                {
                    resolve_nth_weekday_in_month(year, target_month, wom, wdom)
                } else {
                    let dom = spec.day_of_month.unwrap_or(spec.start_date.day() as i32);
                    resolve_month_day(year, target_month, dom, spec.monthly_policy)
                };

                if let Some(date) = candidate {
                    if date >= spec.start_date && date <= effective_horizon {
                        seq_index += 1;
                        results.push((seq_index, date));
                    }
                }

                step_idx += 1;
                if step_idx > 2_000 {
                    break;
                }
            }
        }
    }

    results
}

pub fn build_policy_note(spec: &NormalizedRuleSpec) -> Option<String> {
    match spec.frequency {
        RecurrenceFrequency::Monthly => {
            if let Some(dom) = spec.day_of_month {
                if (29..=31).contains(&dom) {
                    return Some(match spec.monthly_policy {
                        MonthlyPolicy::Clamp => format!(
                            "Months shorter than {dom} days will clamp to the last day of that month."
                        ),
                        MonthlyPolicy::Skip => format!(
                            "Months shorter than {dom} days will be skipped."
                        ),
                    });
                }
            }
            None
        }
        RecurrenceFrequency::Yearly => {
            if spec.month_of_year == Some(2) && spec.day_of_month == Some(29) {
                return Some(match spec.monthly_policy {
                    MonthlyPolicy::Clamp => {
                        "In non-leap years, February 29 clamps to February 28.".to_string()
                    }
                    MonthlyPolicy::Skip => {
                        "Non-leap years without February 29 will be skipped.".to_string()
                    }
                });
            }
            None
        }
        _ => None,
    }
}

pub fn format_rule_summary(spec: &NormalizedRuleSpec) -> String {
    let base = match spec.frequency {
        RecurrenceFrequency::Daily => {
            if spec.interval == 1 {
                "Every day".to_string()
            } else {
                format!("Every {} days", spec.interval)
            }
        }
        RecurrenceFrequency::Weekly => {
            let mut days = spec.days_of_week.clone();
            days.sort_unstable();
            days.dedup();
            if spec.interval == 1 && days == vec![1, 2, 3, 4, 5] {
                "Every weekday".to_string()
            } else if spec.interval == 1 && days == vec![6, 7] {
                "Every weekend".to_string()
            } else if spec.interval == 1 && days == vec![1, 2, 3, 4, 5, 6, 7] {
                "Every day".to_string()
            } else {
                let day_names: Vec<&str> = days.iter().map(|d| weekday_name(*d)).collect();
                let prefix = if spec.interval == 1 {
                    "Every week".to_string()
                } else {
                    format!("Every {} weeks", spec.interval)
                };
                if day_names.is_empty() {
                    prefix
                } else if spec.interval == 1 {
                    format!("Every {}", join_with_and(&day_names))
                } else {
                    format!("{prefix} on {}", join_with_and(&day_names))
                }
            }
        }
        RecurrenceFrequency::Monthly => {
            let prefix = if spec.interval == 1 {
                "Every month".to_string()
            } else {
                format!("Every {} months", spec.interval)
            };
            if let (Some(wom), Some(wdom)) = (spec.week_of_month, spec.weekday_of_month) {
                format!("{prefix} on the {} {}", ordinal(wom), weekday_name(wdom))
            } else if let Some(dom) = spec.day_of_month {
                if dom == -1 {
                    format!("{prefix} on the last day")
                } else {
                    format!("{prefix} on the {}", ordinal(dom))
                }
            } else {
                prefix
            }
        }
        RecurrenceFrequency::Yearly => {
            let prefix = if spec.interval == 1 {
                "Every year".to_string()
            } else {
                format!("Every {} years", spec.interval)
            };
            let month = spec.month_of_year.unwrap_or(spec.start_date.month() as i32);
            if let (Some(wom), Some(wdom)) = (spec.week_of_month, spec.weekday_of_month) {
                format!(
                    "{prefix} on the {} {} of {}",
                    ordinal(wom),
                    weekday_name(wdom),
                    month_name(month)
                )
            } else {
                let dom = spec.day_of_month.unwrap_or(spec.start_date.day() as i32);
                if dom == -1 {
                    format!("{prefix} on the last day of {}", month_name(month))
                } else {
                    format!("{prefix} on {} {}", month_name(month), dom)
                }
            }
        }
    };

    match spec.end_condition {
        EndCondition::Never => base,
        EndCondition::OnDate => {
            if let Some(end) = spec.end_date {
                format!("{base} until {}", end.format("%b %-d, %Y"))
            } else {
                base
            }
        }
        EndCondition::AfterCount => {
            if let Some(count) = spec.max_occurrences {
                format!(
                    "{base} ({count} {})",
                    if count == 1 { "time" } else { "times" }
                )
            } else {
                base
            }
        }
    }
}

fn join_with_and(items: &[&str]) -> String {
    match items.len() {
        0 => String::new(),
        1 => items[0].to_string(),
        2 => format!("{} and {}", items[0], items[1]),
        _ => {
            let head = items[..items.len() - 1].join(", ");
            format!("{head}, and {}", items[items.len() - 1])
        }
    }
}

use chrono::NaiveDate;

use crate::models::{EndCondition, MonthlyPolicy, RecurrenceFrequency};

#[derive(Debug, Clone)]
pub struct NormalizedRuleSpec {
    pub frequency: RecurrenceFrequency,
    pub interval: i32,
    pub start_date: NaiveDate,
    pub end_date: Option<NaiveDate>,
    pub max_occurrences: Option<i32>,
    pub days_of_week: Vec<i32>,
    pub day_of_month: Option<i32>,
    pub month_of_year: Option<i32>,
    pub week_of_month: Option<i32>,
    pub weekday_of_month: Option<i32>,
    pub monthly_policy: MonthlyPolicy,
    pub end_condition: EndCondition,
}

#[allow(clippy::too_many_arguments)]
pub fn validate_and_normalize_spec(
    frequency: RecurrenceFrequency,
    interval: i32,
    start_date_str: &str,
    end_date_str: Option<&str>,
    max_occurrences: Option<i32>,
    days_of_week: Option<Vec<i32>>,
    day_of_month: Option<i32>,
    month_of_year: Option<i32>,
    week_of_month: Option<i32>,
    weekday_of_month: Option<i32>,
    monthly_policy: Option<MonthlyPolicy>,
    end_condition: Option<EndCondition>,
) -> Result<NormalizedRuleSpec, String> {
    if !(1..=3650).contains(&interval) {
        return Err("Recurrence interval must be between 1 and 3650.".to_string());
    }

    let start_date = NaiveDate::parse_from_str(start_date_str.trim(), "%Y-%m-%d")
        .map_err(|_| "Start date must be a valid YYYY-MM-DD calendar date.".to_string())?;

    let resolved_end_condition = match end_condition {
        Some(ec) => ec,
        None => {
            if end_date_str.is_some() {
                EndCondition::OnDate
            } else if max_occurrences.is_some() {
                EndCondition::AfterCount
            } else {
                EndCondition::Never
            }
        }
    };

    let (resolved_end_date, resolved_max_occurrences) = match resolved_end_condition {
        EndCondition::Never => (None, None),
        EndCondition::OnDate => {
            let raw = end_date_str
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .ok_or_else(|| "End date is required when ending on a specific date.".to_string())?;
            let parsed = NaiveDate::parse_from_str(raw, "%Y-%m-%d")
                .map_err(|_| "End date must be a valid YYYY-MM-DD calendar date.".to_string())?;
            if parsed < start_date {
                return Err("Recurrence end date cannot be before start date.".to_string());
            }
            (Some(parsed), None)
        }
        EndCondition::AfterCount => {
            let count = max_occurrences
                .ok_or_else(|| "Occurrence count is required when ending after N occurrences.".to_string())?;
            if !(1..=1000).contains(&count) {
                return Err("Max occurrences must be between 1 and 1000.".to_string());
            }
            (None, Some(count))
        }
    };

    let mut normalized_days: Vec<i32> = days_of_week
        .unwrap_or_default()
        .into_iter()
        .collect();
    for day in &normalized_days {
        if !(1..=7).contains(day) {
            return Err("Days of week must be ISO weekday numbers 1 (Mon) through 7 (Sun).".to_string());
        }
    }
    normalized_days.sort_unstable();
    normalized_days.dedup();

    if frequency == RecurrenceFrequency::Weekly && normalized_days.is_empty() {
        use chrono::Datelike;
        normalized_days.push(start_date.weekday().number_from_monday() as i32);
    }
    if frequency != RecurrenceFrequency::Weekly {
        normalized_days.clear();
    }

    if let Some(dom) = day_of_month {
        if dom != -1 && !(1..=31).contains(&dom) {
            return Err("Day of month must be 1..31 or -1 for the last day of month.".to_string());
        }
    }

    if let Some(moy) = month_of_year {
        if !(1..=12).contains(&moy) {
            return Err("Month of year must be between 1 and 12.".to_string());
        }
    }

    if let Some(wom) = week_of_month {
        if wom != -1 && !(1..=4).contains(&wom) {
            return Err("Week of month must be 1..4 or -1 for the last week.".to_string());
        }
    }

    if let Some(wd) = weekday_of_month {
        if !(1..=7).contains(&wd) {
            return Err("Weekday of month must be 1 (Mon) through 7 (Sun).".to_string());
        }
    }

    if week_of_month.is_some() ^ weekday_of_month.is_some() {
        return Err("Both week of month and weekday of month must be specified together.".to_string());
    }

    let (resolved_dom, resolved_moy, resolved_wom, resolved_wdom) = match frequency {
        RecurrenceFrequency::Daily => (None, None, None, None),
        RecurrenceFrequency::Weekly => (None, None, None, None),
        RecurrenceFrequency::Monthly => {
            if week_of_month.is_some() {
                (None, None, week_of_month, weekday_of_month)
            } else {
                use chrono::Datelike;
                let dom = day_of_month.unwrap_or(start_date.day() as i32);
                (Some(dom), None, None, None)
            }
        }
        RecurrenceFrequency::Yearly => {
            use chrono::Datelike;
            let moy = month_of_year.unwrap_or(start_date.month() as i32);
            if week_of_month.is_some() {
                (None, Some(moy), week_of_month, weekday_of_month)
            } else {
                let dom = day_of_month.unwrap_or(start_date.day() as i32);
                (Some(dom), Some(moy), None, None)
            }
        }
    };

    Ok(NormalizedRuleSpec {
        frequency,
        interval,
        start_date,
        end_date: resolved_end_date,
        max_occurrences: resolved_max_occurrences,
        days_of_week: normalized_days,
        day_of_month: resolved_dom,
        month_of_year: resolved_moy,
        week_of_month: resolved_wom,
        weekday_of_month: resolved_wdom,
        monthly_policy: monthly_policy.unwrap_or(MonthlyPolicy::Clamp),
        end_condition: resolved_end_condition,
    })
}

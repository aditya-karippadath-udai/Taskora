pub mod date_calculator;
pub mod occurrence_generator;
pub mod recurrence_manager;
pub mod rule_parser;
pub mod rule_validator;
pub mod scheduler;

#[cfg(test)]
mod tests {
    use chrono::NaiveDate;

    use crate::database::{DatabaseError, DatabaseState};
    use crate::models::{
        CreateRecurrenceRuleInput, DeleteOccurrenceInput, EditOccurrenceInput, EndCondition,
        MonthlyPolicy, RecurrenceEditScope, RecurrenceFrequency, RecurrencePreviewRequest,
        RecurrenceStatus, RescheduleOccurrenceInput, TaskStatus, UpdateRecurrenceRuleInput,
    };
    use crate::services::recurrence::{
        date_calculator, occurrence_generator, recurrence_manager, rule_validator, scheduler,
    };
    use crate::services::task_service;

    fn ymd(raw: &str) -> NaiveDate {
        NaiveDate::parse_from_str(raw, "%Y-%m-%d").expect("valid test date")
    }

    fn base_create_input(
        title: &str,
        frequency: RecurrenceFrequency,
        start_date: &str,
    ) -> CreateRecurrenceRuleInput {
        CreateRecurrenceRuleInput {
            title_template: title.to_string(),
            description_template: None,
            priority: Some(2),
            project_id: None,
            section_id: None,
            due_time: None,
            estimated_duration: None,
            is_favorite: Some(false),
            label_ids: None,
            subtasks: None,
            frequency,
            interval: Some(1),
            start_date: start_date.to_string(),
            end_date: None,
            max_occurrences: None,
            days_of_week: None,
            day_of_month: None,
            month_of_year: None,
            week_of_month: None,
            weekday_of_month: None,
            monthly_policy: Some(MonthlyPolicy::Clamp),
            end_condition: Some(EndCondition::Never),
            timezone: None,
            default_reminders: None,
            window_days: Some(30),
            today_date: Some("2026-12-06".to_string()),
        }
    }

    #[test]
    fn date_calculator_patterns_and_short_month_leap_policies() {
        // Every 10 days bounded by AfterCount
        let spec_10d = rule_validator::validate_and_normalize_spec(
            RecurrenceFrequency::Daily,
            10,
            "2026-12-01",
            None,
            Some(4),
            None,
            None,
            None,
            None,
            None,
            None,
            Some(EndCondition::AfterCount),
        )
        .expect("valid 10d spec");
        let dates_10d: Vec<String> =
            date_calculator::generate_occurrence_dates(&spec_10d, ymd("2027-12-31"), 10)
                .into_iter()
                .map(|(_, d)| d.format("%Y-%m-%d").to_string())
                .collect();
        assert_eq!(
            dates_10d,
            vec!["2026-12-01", "2026-12-11", "2026-12-21", "2026-12-31"]
        );

        // Every 2 weeks on Mon/Fri
        let spec_2w = rule_validator::validate_and_normalize_spec(
            RecurrenceFrequency::Weekly,
            2,
            "2026-12-07",
            Some("2027-01-05"),
            None,
            Some(vec![1, 5]),
            None,
            None,
            None,
            None,
            None,
            Some(EndCondition::OnDate),
        )
        .expect("valid 2w spec");
        let dates_2w: Vec<String> =
            date_calculator::generate_occurrence_dates(&spec_2w, ymd("2027-02-01"), 10)
                .into_iter()
                .map(|(_, d)| d.format("%Y-%m-%d").to_string())
                .collect();
        assert_eq!(
            dates_2w,
            vec![
                "2026-12-07",
                "2026-12-11",
                "2026-12-21",
                "2026-12-25",
                "2027-01-04"
            ]
        );

        // Monthly 31st: Clamp vs Skip across Jan..May 2026
        let preview_clamp = scheduler::preview_recurrence(RecurrencePreviewRequest {
            frequency: RecurrenceFrequency::Monthly,
            interval: 1,
            start_date: "2026-01-31".to_string(),
            end_date: None,
            max_occurrences: None,
            days_of_week: None,
            day_of_month: Some(31),
            month_of_year: None,
            week_of_month: None,
            weekday_of_month: None,
            monthly_policy: Some(MonthlyPolicy::Clamp),
            end_condition: Some(EndCondition::Never),
            count: Some(5),
        });
        assert_eq!(
            preview_clamp.dates,
            vec![
                "2026-01-31",
                "2026-02-28",
                "2026-03-31",
                "2026-04-30",
                "2026-05-31"
            ]
        );

        let preview_skip = scheduler::preview_recurrence(RecurrencePreviewRequest {
            frequency: RecurrenceFrequency::Monthly,
            interval: 1,
            start_date: "2026-01-31".to_string(),
            end_date: None,
            max_occurrences: None,
            days_of_week: None,
            day_of_month: Some(31),
            month_of_year: None,
            week_of_month: None,
            weekday_of_month: None,
            monthly_policy: Some(MonthlyPolicy::Skip),
            end_condition: Some(EndCondition::Never),
            count: Some(4),
        });
        assert_eq!(
            preview_skip.dates,
            vec!["2026-01-31", "2026-03-31", "2026-05-31", "2026-07-31"]
        );

        // Yearly Feb 29 leap year: Clamp vs Skip
        let leap_clamp = scheduler::preview_recurrence(RecurrencePreviewRequest {
            frequency: RecurrenceFrequency::Yearly,
            interval: 1,
            start_date: "2024-02-29".to_string(),
            end_date: None,
            max_occurrences: None,
            days_of_week: None,
            day_of_month: Some(29),
            month_of_year: Some(2),
            week_of_month: None,
            weekday_of_month: None,
            monthly_policy: Some(MonthlyPolicy::Clamp),
            end_condition: Some(EndCondition::Never),
            count: Some(3),
        });
        assert_eq!(
            leap_clamp.dates,
            vec!["2024-02-29", "2025-02-28", "2026-02-28"]
        );

        let leap_skip = scheduler::preview_recurrence(RecurrencePreviewRequest {
            frequency: RecurrenceFrequency::Yearly,
            interval: 1,
            start_date: "2024-02-29".to_string(),
            end_date: None,
            max_occurrences: None,
            days_of_week: None,
            day_of_month: Some(29),
            month_of_year: Some(2),
            week_of_month: None,
            weekday_of_month: None,
            monthly_policy: Some(MonthlyPolicy::Skip),
            end_condition: Some(EndCondition::Never),
            count: Some(2),
        });
        assert_eq!(leap_skip.dates, vec!["2024-02-29", "2028-02-29"]);

        // Nth weekday: Last Friday of month (-1, 5)
        let last_fri = scheduler::preview_recurrence(RecurrencePreviewRequest {
            frequency: RecurrenceFrequency::Monthly,
            interval: 1,
            start_date: "2026-12-01".to_string(),
            end_date: None,
            max_occurrences: None,
            days_of_week: None,
            day_of_month: None,
            month_of_year: None,
            week_of_month: Some(-1),
            weekday_of_month: Some(5),
            monthly_policy: Some(MonthlyPolicy::Clamp),
            end_condition: Some(EndCondition::Never),
            count: Some(2),
        });
        assert_eq!(last_fri.dates, vec!["2026-12-25", "2027-01-29"]);
    }

    #[test]
    fn sqlite_lifecycle_idempotency_completion_skip_reschedule_and_scopes() {
        let db = DatabaseState::initialize_in_memory().expect("in-memory db");

        // 1) Create daily rule -> rolling 30-day window generates 31 occurrences (Dec 6 .. Jan 5)
        let mut input = base_create_input("Study Java", RecurrenceFrequency::Daily, "2026-12-06");
        input.subtasks = Some(vec!["Read chapter".to_string()]);
        let created = recurrence_manager::create_recurrence_rule(&db, input)
            .expect("create daily rule");
        let rule_id = created.rule.id.clone();
        assert_eq!(created.created_tasks.len(), 31);

        // Re-running generation with same today must produce 0 duplicates
        let second_pass =
            occurrence_generator::generate_due_occurrences(&db, Some("2026-12-06"), Some(30))
                .expect("idempotent generation");
        assert_eq!(second_pass.occurrences_created, 0);

        // 2) Complete first occurrence (2026-12-06) -> advances window if needed and stays independent
        let first_task_id = created.created_tasks[0].id.clone();
        let completed =
            recurrence_manager::complete_occurrence(&db, &first_task_id, Some("2026-12-07"))
                .expect("complete first occurrence");
        assert_eq!(completed.status, TaskStatus::Completed);

        // 3) Edit occurrence with ThisOccurrence marks individually modified
        let second_task_id = created.created_tasks[1].id.clone();
        let edited_single = recurrence_manager::edit_occurrence(
            &db,
            EditOccurrenceInput {
                task_id: second_task_id.clone(),
                scope: RecurrenceEditScope::ThisOccurrence,
                title: Some("Study Java Exceptions".to_string()),
                description: None,
                priority: Some(1),
                due_date: None,
                due_time: None,
                estimated_duration: None,
                is_favorite: None,
                project_id: None,
                section_id: None,
                label_ids: None,
                overwrite_modified: None,
                today_date: Some("2026-12-07".to_string()),
            },
        )
        .expect("edit single occurrence");
        assert_eq!(edited_single.title, "Study Java Exceptions");
        assert!(edited_single.is_recurrence_modified);

        // Updating rule without overwrite_modified preserves completed #1 and individually modified #2
        let updated_rule = recurrence_manager::update_recurrence_rule(
            &db,
            UpdateRecurrenceRuleInput {
                id: rule_id.clone(),
                title_template: Some("Study Advanced Java".to_string()),
                description_template: None,
                priority: None,
                project_id: None,
                section_id: None,
                due_time: None,
                estimated_duration: None,
                is_favorite: None,
                label_ids: None,
                frequency: None,
                interval: None,
                start_date: None,
                end_date: None,
                max_occurrences: None,
                days_of_week: None,
                day_of_month: None,
                month_of_year: None,
                week_of_month: None,
                weekday_of_month: None,
                monthly_policy: None,
                end_condition: None,
                default_reminders: None,
                overwrite_modified: Some(false),
                today_date: Some("2026-12-07".to_string()),
                window_days: Some(30),
            },
        )
        .expect("update rule preserving modified");
        assert_eq!(updated_rule.title_template, "Study Advanced Java");
        assert_eq!(
            task_service::get_task(&db, &first_task_id)
                .expect("completed preserved")
                .title,
            "Study Java"
        );
        assert_eq!(
            task_service::get_task(&db, &second_task_id)
                .expect("modified preserved")
                .title,
            "Study Java Exceptions"
        );

        // 4) Skip 3rd occurrence (2026-12-08) -> not recreated and excluded from get_deleted_tasks
        let third_task_id = created.created_tasks[2].id.clone();
        recurrence_manager::skip_occurrence(&db, &third_task_id, Some("2026-12-07"))
            .expect("skip occurrence");
        let after_skip_gen =
            occurrence_generator::generate_due_occurrences(&db, Some("2026-12-08"), Some(30))
                .expect("generate after skip");
        assert!(after_skip_gen
            .created_task_ids
            .iter()
            .all(|id| id != &third_task_id));
        let trashed = task_service::get_deleted_tasks(&db).expect("trash query");
        assert!(trashed.iter().all(|t| t.id != third_task_id));

        // 5) Reschedule 4th occurrence (2026-12-09 -> 2026-12-20) preserves original occurrence_date
        let fourth_task_id = created.created_tasks[3].id.clone();
        let rescheduled = recurrence_manager::reschedule_occurrence(
            &db,
            RescheduleOccurrenceInput {
                task_id: fourth_task_id.clone(),
                due_date: Some("2026-12-20".to_string()),
                due_time: Some(Some("18:30".to_string())),
            },
        )
        .expect("reschedule occurrence");
        assert_eq!(rescheduled.due_date.as_deref(), Some("2026-12-20"));
        assert_eq!(rescheduled.occurrence_date.as_deref(), Some("2026-12-09"));
        assert!(rescheduled.is_recurrence_modified);
        let regen_after_reschedule =
            occurrence_generator::generate_due_occurrences(&db, Some("2026-12-09"), Some(30))
                .expect("regen after reschedule");
        assert_eq!(regen_after_reschedule.occurrences_created, 0);

        // 6) ThisAndFuture split at 6th occurrence (2026-12-11)
        let sixth_task_id = created.created_tasks[5].id.clone();
        let split_anchor = recurrence_manager::edit_occurrence(
            &db,
            EditOccurrenceInput {
                task_id: sixth_task_id.clone(),
                scope: RecurrenceEditScope::ThisAndFuture,
                title: Some("Study Systems Programming".to_string()),
                description: None,
                priority: None,
                due_date: None,
                due_time: None,
                estimated_duration: None,
                is_favorite: None,
                project_id: None,
                section_id: None,
                label_ids: None,
                overwrite_modified: Some(true),
                today_date: Some("2026-12-07".to_string()),
            },
        )
        .expect("split series");
        let new_rule_id = split_anchor
            .recurrence_rule_id
            .clone()
            .expect("new split rule id");
        assert_ne!(new_rule_id, rule_id);
        let old_rule_after_split =
            recurrence_manager::get_recurrence_rule(&db, &rule_id).expect("old rule");
        assert_eq!(old_rule_after_split.end_date.as_deref(), Some("2026-12-10"));
        assert!(!old_rule_after_split.is_active);

        // 7) Pause, resume, stop, and EntireSeries delete preserve completed history
        let paused = recurrence_manager::pause_series(&db, &new_rule_id).expect("pause series");
        assert_eq!(paused.status, RecurrenceStatus::Paused);
        assert!(!paused.is_active);
        let while_paused =
            occurrence_generator::generate_due_occurrences(&db, Some("2027-02-01"), Some(30))
                .expect("gen while paused");
        assert_eq!(while_paused.occurrences_created, 0);

        let resumed =
            recurrence_manager::resume_series(&db, &new_rule_id, Some("2027-01-15"))
                .expect("resume series");
        assert_eq!(resumed.status, RecurrenceStatus::Active);
        assert!(resumed.is_active);

        let stopped = recurrence_manager::stop_series(
            &db,
            &new_rule_id,
            Some(true),
            Some("2026-12-15"),
        )
        .expect("stop series");
        assert_eq!(stopped.status, RecurrenceStatus::Stopped);

        recurrence_manager::delete_occurrence(
            &db,
            DeleteOccurrenceInput {
                task_id: sixth_task_id,
                scope: RecurrenceEditScope::EntireSeries,
            },
        )
        .expect("delete entire series");

        // Completed occurrence #1 from the original series stays intact in completed tasks
        let completed_list = task_service::get_completed_tasks(&db).expect("completed history");
        assert!(completed_list.iter().any(|t| t.id == first_task_id));
    }

    #[test]
    fn weekly_days_of_week_persistence_and_nullable_row_read() {
        let db = DatabaseState::initialize_in_memory().expect("in-memory db");
        let mut input = base_create_input("Team sync", RecurrenceFrequency::Weekly, "2026-12-07");
        input.days_of_week = Some(vec![1, 3, 5]);
        input.end_condition = Some(EndCondition::AfterCount);
        input.max_occurrences = Some(3);

        let created = recurrence_manager::create_recurrence_rule(&db, input)
            .expect("create weekly rule with days_of_week");
        assert_eq!(created.rule.days_of_week, vec![1, 3, 5]);
        assert_eq!(created.created_tasks.len(), 3);

        let fetched = recurrence_manager::get_recurrence_rule(&db, &created.rule.id)
            .expect("fetch persisted weekly rule");
        assert_eq!(fetched.days_of_week, vec![1, 3, 5]);

        // Verify legacy/nullable NULL days_of_week column maps safely to empty Vec
        db.with_connection(|conn| -> Result<usize, DatabaseError> {
            Ok(conn.execute(
                "UPDATE recurrence_rules SET days_of_week = NULL WHERE id = ?1",
                rusqlite::params![created.rule.id],
            )?)
        })
        .expect("set nullable days_of_week to NULL");
        let fetched_null = recurrence_manager::get_recurrence_rule(&db, &created.rule.id)
            .expect("fetch rule with NULL days_of_week");
        assert!(fetched_null.days_of_week.is_empty());
    }
}

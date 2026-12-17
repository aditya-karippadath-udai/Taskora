pub mod date_calculator;
pub mod occurrence_generator;
pub mod recurrence_manager;
pub mod rule_parser;
pub mod rule_validator;
pub mod scheduler;

#[cfg(test)]
mod tests {
    use chrono::NaiveDate;

    use crate::database::queries::recurrence_queries;
    use crate::database::{DatabaseError, DatabaseState};
    use crate::models::{
        CreateRecurrenceRuleInput, DeleteOccurrenceInput, EditOccurrenceInput, EndCondition,
        MonthlyPolicy, RecurrenceEditScope, RecurrenceFrequency, RecurrencePreviewRequest,
        RecurrenceStatus, RescheduleOccurrenceInput, TaskRecurrenceLink, TaskStatus,
        UpdateRecurrenceRuleInput,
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
        // Re-running generation over the already-covered window (2026-12-08 + 30d = 2027-01-07)
        // must produce 0 duplicates and must not recreate the rescheduled 2026-12-09 occurrence.
        let regen_same_window =
            occurrence_generator::generate_due_occurrences(&db, Some("2026-12-08"), Some(30))
                .expect("regen same window after reschedule");
        assert_eq!(regen_same_window.occurrences_created, 0);

        // Advancing `today` to 2026-12-09 with a 30-day rolling window extends the horizon to
        // 2027-01-08 (creating strictly 1 tail occurrence) while preserving 2026-12-09 -> 2026-12-20.
        let regen_next_day =
            occurrence_generator::generate_due_occurrences(&db, Some("2026-12-09"), Some(30))
                .expect("regen next day after reschedule");
        assert_eq!(regen_next_day.occurrences_created, 1);
        let tail_task = task_service::get_task(&db, &regen_next_day.created_task_ids[0])
            .expect("fetch new rolling window tail task");
        assert_eq!(tail_task.due_date.as_deref(), Some("2027-01-08"));
        assert_ne!(tail_task.id, fourth_task_id);
        let rescheduled_after_regen =
            task_service::get_task(&db, &fourth_task_id).expect("rescheduled task intact");
        assert_eq!(
            rescheduled_after_regen.due_date.as_deref(),
            Some("2026-12-20")
        );
        assert_eq!(
            rescheduled_after_regen.occurrence_date.as_deref(),
            Some("2026-12-09")
        );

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

    #[test]
    fn repeated_generation_and_reschedule_never_duplicate_same_window() {
        let db = DatabaseState::initialize_in_memory().expect("in-memory db");
        let mut input = base_create_input("Write tests", RecurrenceFrequency::Daily, "2026-12-06");
        input.window_days = Some(10);
        input.today_date = Some("2026-12-06".to_string());

        let created = recurrence_manager::create_recurrence_rule(&db, input)
            .expect("create daily rule");
        let rule_id = created.rule.id.clone();
        assert_eq!(created.created_tasks.len(), 11); // 2026-12-06 .. 2026-12-16

        // Re-running twice for the same date/window creates 0 new occurrences.
        for _ in 0..2 {
            let pass =
                occurrence_generator::generate_due_occurrences(&db, Some("2026-12-06"), Some(10))
                    .expect("idempotent pass");
            assert_eq!(pass.occurrences_created, 0);
        }

        // Reschedule 2026-12-08 -> 2026-12-25, preserving original occurrence_date.
        let target_id = created.created_tasks[2].id.clone();
        let rescheduled = recurrence_manager::reschedule_occurrence(
            &db,
            RescheduleOccurrenceInput {
                task_id: target_id.clone(),
                due_date: Some("2026-12-25".to_string()),
                due_time: Some(None),
            },
        )
        .expect("reschedule occurrence");
        assert_eq!(rescheduled.due_date.as_deref(), Some("2026-12-25"));
        assert_eq!(rescheduled.occurrence_date.as_deref(), Some("2026-12-08"));

        // Same window still creates 0 occurrences.
        let same_window =
            occurrence_generator::generate_due_occurrences(&db, Some("2026-12-06"), Some(10))
                .expect("same window after reschedule");
        assert_eq!(same_window.occurrences_created, 0);

        // Next day creates strictly 1 tail occurrence (2026-12-17) and preserves 2026-12-08 link.
        let next_window =
            occurrence_generator::generate_due_occurrences(&db, Some("2026-12-07"), Some(10))
                .expect("next day window after reschedule");
        assert_eq!(next_window.occurrences_created, 1);
        let tail = task_service::get_task(&db, &next_window.created_task_ids[0]).expect("tail task");
        assert_eq!(tail.due_date.as_deref(), Some("2026-12-17"));

        let links = db
            .with_connection(|conn| -> Result<Vec<TaskRecurrenceLink>, DatabaseError> {
                Ok(recurrence_queries::select_links_for_rule(conn, &rule_id)?)
            })
            .expect("fetch links");
        assert_eq!(links.len(), 12);
        let link_dec8 = links
            .iter()
            .find(|l| l.occurrence_date == "2026-12-08")
            .expect("2026-12-08 link present");
        assert_eq!(link_dec8.task_id, target_id);
        assert!(link_dec8.is_individually_modified);
    }

    #[test]
    fn completed_and_skipped_occurrences_stay_absent_across_repeated_generation() {
        let db = DatabaseState::initialize_in_memory().expect("in-memory db");
        let mut input = base_create_input("Daily review", RecurrenceFrequency::Daily, "2026-12-06");
        input.window_days = Some(30);
        input.today_date = Some("2026-12-06".to_string());

        let created = recurrence_manager::create_recurrence_rule(&db, input)
            .expect("create daily review rule");
        let rule_id = created.rule.id.clone();
        assert_eq!(created.created_tasks.len(), 31); // 2026-12-06 .. 2027-01-05

        let completed_id = created.created_tasks[0].id.clone(); // 2026-12-06
        let skipped_id = created.created_tasks[1].id.clone(); // 2026-12-07
        let third_id = created.created_tasks[2].id.clone(); // 2026-12-08
        let fourth_id = created.created_tasks[3].id.clone(); // 2026-12-09

        let completed =
            recurrence_manager::complete_occurrence(&db, &completed_id, Some("2026-12-06"))
                .expect("complete 2026-12-06");
        assert_eq!(completed.status, TaskStatus::Completed);

        recurrence_manager::skip_occurrence(&db, &skipped_id, Some("2026-12-06"))
            .expect("skip 2026-12-07");

        // Repeat generation on same and subsequent days; neither 2026-12-06 nor 2026-12-07 may reappear.
        let p1 = occurrence_generator::generate_due_occurrences(&db, Some("2026-12-06"), Some(30))
            .expect("pass 1");
        assert_eq!(p1.occurrences_created, 0);

        let p2 = occurrence_generator::generate_due_occurrences(&db, Some("2026-12-07"), Some(30))
            .expect("pass 2");
        assert_eq!(p2.occurrences_created, 1); // 2027-01-06
        let p2_tail = task_service::get_task(&db, &p2.created_task_ids[0]).expect("p2 tail task");
        assert_eq!(p2_tail.due_date.as_deref(), Some("2027-01-06"));

        let p3 = occurrence_generator::generate_due_occurrences(&db, Some("2026-12-07"), Some(30))
            .expect("pass 3");
        assert_eq!(p3.occurrences_created, 0);

        // Advancing today during complete_occurrence and skip_occurrence generates subsequent tail dates
        // (2027-01-07 and 2027-01-08) without recreating earlier completed/skipped occurrences.
        let completed_third =
            recurrence_manager::complete_occurrence(&db, &third_id, Some("2026-12-08"))
                .expect("complete 2026-12-08");
        assert_eq!(completed_third.status, TaskStatus::Completed);

        recurrence_manager::skip_occurrence(&db, &fourth_id, Some("2026-12-09"))
            .expect("skip 2026-12-09");

        let p4 = occurrence_generator::generate_due_occurrences(&db, Some("2026-12-09"), Some(30))
            .expect("pass 4");
        assert_eq!(p4.occurrences_created, 0);

        let series =
            scheduler::get_series_occurrences(&db, &rule_id, Some("2026-12-09"), Some(100), Some(0))
                .expect("series occurrences");
        assert_eq!(series.total_count, 34); // 2026-12-06 .. 2027-01-08 (unique dates)
        assert_eq!(series.completed_count, 2);

        for (date_str, expected_id) in [("2026-12-06", &completed_id), ("2026-12-08", &third_id)] {
            let items: Vec<_> = series
                .occurrences
                .iter()
                .filter(|o| o.scheduled_occurrence_date == date_str)
                .collect();
            assert_eq!(items.len(), 1);
            assert_eq!(&items[0].task_id, expected_id);
            assert_eq!(items[0].status, "completed");
        }

        for (date_str, expected_id) in [("2026-12-07", &skipped_id), ("2026-12-09", &fourth_id)] {
            let items: Vec<_> = series
                .occurrences
                .iter()
                .filter(|o| o.scheduled_occurrence_date == date_str)
                .collect();
            assert_eq!(items.len(), 1);
            assert_eq!(&items[0].task_id, expected_id);
            assert!(items[0].is_skipped);
            assert_eq!(items[0].status, "skipped");
        }

        for future_date in ["2027-01-07", "2027-01-08"] {
            assert!(
                series
                    .occurrences
                    .iter()
                    .any(|o| o.scheduled_occurrence_date == future_date && o.status == "todo"),
                "expected future occurrence for {future_date}"
            );
        }

        let completed_list = task_service::get_completed_tasks(&db).expect("completed history");
        assert!(completed_list.iter().any(|t| t.id == completed_id));
        assert!(completed_list.iter().any(|t| t.id == third_id));

        let trashed = task_service::get_deleted_tasks(&db).expect("trash");
        assert!(trashed.iter().all(|t| t.id != skipped_id && t.id != fourth_id));
    }

    #[test]
    fn scopes_and_unrelated_series_remain_isolated() {
        let db = DatabaseState::initialize_in_memory().expect("in-memory db");

        // Series A: 5 daily tasks (2026-12-06 .. 2026-12-10)
        let mut input_a = base_create_input("Series A", RecurrenceFrequency::Daily, "2026-12-06");
        input_a.end_condition = Some(EndCondition::AfterCount);
        input_a.max_occurrences = Some(5);
        let series_a = recurrence_manager::create_recurrence_rule(&db, input_a)
            .expect("create series A");
        let rule_a_id = series_a.rule.id.clone();
        assert_eq!(series_a.created_tasks.len(), 5);

        // Series B: 3 weekly Monday tasks (2026-12-07, 2026-12-14, 2026-12-21)
        let mut input_b = base_create_input("Series B", RecurrenceFrequency::Weekly, "2026-12-07");
        input_b.days_of_week = Some(vec![1]);
        input_b.end_condition = Some(EndCondition::AfterCount);
        input_b.max_occurrences = Some(3);
        let series_b = recurrence_manager::create_recurrence_rule(&db, input_b)
            .expect("create series B");
        let rule_b_id = series_b.rule.id.clone();
        assert_eq!(series_b.created_tasks.len(), 3);

        // Complete A[0], edit A[1] with ThisOccurrence
        let a0_id = series_a.created_tasks[0].id.clone();
        let a1_id = series_a.created_tasks[1].id.clone();
        let a2_id = series_a.created_tasks[2].id.clone();
        let a3_id = series_a.created_tasks[3].id.clone();
        let a4_id = series_a.created_tasks[4].id.clone();

        recurrence_manager::complete_occurrence(&db, &a0_id, Some("2026-12-06"))
            .expect("complete A[0]");
        let edited_a1 = recurrence_manager::edit_occurrence(
            &db,
            EditOccurrenceInput {
                task_id: a1_id.clone(),
                scope: RecurrenceEditScope::ThisOccurrence,
                title: Some("Series A One-Off".to_string()),
                description: None,
                priority: None,
                due_date: None,
                due_time: None,
                estimated_duration: None,
                is_favorite: None,
                project_id: None,
                section_id: None,
                label_ids: None,
                overwrite_modified: None,
                today_date: Some("2026-12-06".to_string()),
            },
        )
        .expect("edit A[1] ThisOccurrence");
        assert_eq!(edited_a1.title, "Series A One-Off");
        assert_eq!(
            task_service::get_task(&db, &a2_id).expect("A[2]").title,
            "Series A"
        );

        // Edit A[2] with ThisAndFuture -> splits into rule_a_id (Dec 6..7) + rule_a2_id (Dec 8..10)
        let split_a2 = recurrence_manager::edit_occurrence(
            &db,
            EditOccurrenceInput {
                task_id: a2_id.clone(),
                scope: RecurrenceEditScope::ThisAndFuture,
                title: Some("Series A Split".to_string()),
                description: None,
                priority: None,
                due_date: None,
                due_time: None,
                estimated_duration: None,
                is_favorite: None,
                project_id: None,
                section_id: None,
                label_ids: None,
                overwrite_modified: Some(false),
                today_date: Some("2026-12-06".to_string()),
            },
        )
        .expect("edit A[2] ThisAndFuture");
        let rule_a2_id = split_a2
            .recurrence_rule_id
            .clone()
            .expect("split rule id");
        assert_ne!(rule_a2_id, rule_a_id);
        assert_eq!(
            task_service::get_task(&db, &a1_id).expect("A[1] preserved").title,
            "Series A One-Off"
        );
        assert_eq!(
            task_service::get_task(&db, &a3_id).expect("A[3] updated").title,
            "Series A Split"
        );
        assert_eq!(
            task_service::get_task(&db, &a4_id).expect("A[4] updated").title,
            "Series A Split"
        );

        // Delete A[3] with ThisOccurrence -> only A[3] soft-deleted
        recurrence_manager::delete_occurrence(
            &db,
            DeleteOccurrenceInput {
                task_id: a3_id.clone(),
                scope: RecurrenceEditScope::ThisOccurrence,
            },
        )
        .expect("delete A[3] ThisOccurrence");
        assert!(task_service::get_task(&db, &a3_id)
            .expect("A[3] deleted")
            .deleted_at
            .is_some());
        assert!(task_service::get_task(&db, &a4_id)
            .expect("A[4] active")
            .deleted_at
            .is_none());

        // Edit A[2] with EntireSeries -> updates A[2] and A[4], leaves A[0]/A[1]/Series B intact
        recurrence_manager::edit_occurrence(
            &db,
            EditOccurrenceInput {
                task_id: a2_id.clone(),
                scope: RecurrenceEditScope::EntireSeries,
                title: Some("Series A2 Final".to_string()),
                description: None,
                priority: Some(1),
                due_date: None,
                due_time: None,
                estimated_duration: None,
                is_favorite: None,
                project_id: None,
                section_id: None,
                label_ids: None,
                overwrite_modified: Some(true),
                today_date: Some("2026-12-06".to_string()),
            },
        )
        .expect("edit A[2] EntireSeries");
        assert_eq!(
            task_service::get_task(&db, &a2_id).expect("A[2]").title,
            "Series A2 Final"
        );
        assert_eq!(
            task_service::get_task(&db, &a4_id).expect("A[4]").title,
            "Series A2 Final"
        );
        assert_eq!(
            task_service::get_task(&db, &a0_id).expect("A[0]").title,
            "Series A"
        );

        // Delete EntireSeries on rule_a2_id -> Series B stays completely intact and active
        recurrence_manager::delete_occurrence(
            &db,
            DeleteOccurrenceInput {
                task_id: a2_id,
                scope: RecurrenceEditScope::EntireSeries,
            },
        )
        .expect("delete rule_a2 EntireSeries");

        let rule_b = recurrence_manager::get_recurrence_rule(&db, &rule_b_id).expect("rule B");
        assert_eq!(rule_b.title_template, "Series B");
        assert_eq!(rule_b.status, RecurrenceStatus::Active);
        assert!(rule_b.is_active);
        for task_b in &series_b.created_tasks {
            let persisted_b = task_service::get_task(&db, &task_b.id).expect("task B");
            assert_eq!(persisted_b.title, "Series B");
            assert_eq!(persisted_b.status, TaskStatus::Todo);
            assert!(persisted_b.deleted_at.is_none());
        }
    }
}

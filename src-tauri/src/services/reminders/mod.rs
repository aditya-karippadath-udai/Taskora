pub mod notification_actions;
pub mod notification_dispatcher;
pub mod reminder_calculator;
pub mod reminder_manager;
pub mod scheduler;

#[cfg(test)]
mod tests {
    use chrono::{Duration, FixedOffset, NaiveDate, NaiveTime, TimeZone, Utc};

    use crate::database::queries::reminder_queries;
    use crate::database::DatabaseState;
    use crate::models::{
        CreateRecurrenceRuleInput, CreateReminderInput, CreateTaskInput, EndCondition,
        MissedReminderPolicy, MonthlyPolicy, NotificationActionInput, NotificationActionType,
        NotificationHistoryQuery, RecurrenceFrequency, ReminderStatus, ReminderTemplate,
        ReminderType, RescheduleOccurrenceInput, SnoozeReminderInput, TaskStatus,
        UpdateNotificationSettingsInput, UpdateTaskInput,
    };
    use crate::services::recurrence::recurrence_manager;
    use crate::services::reminders::{
        notification_actions, notification_dispatcher, reminder_calculator, reminder_manager,
    };
    use crate::services::task_service;

    fn make_task_input(title: &str, due_date: Option<&str>, due_time: Option<&str>) -> CreateTaskInput {
        CreateTaskInput {
            title: title.to_string(),
            description: None,
            priority: Some(2),
            due_date: due_date.map(|s| s.to_string()),
            due_time: due_time.map(|s| s.to_string()),
            deadline: None,
            estimated_duration: None,
            is_favorite: None,
            parent_task_id: None,
            project_id: None,
            section_id: None,
            subtasks: None,
            label_ids: None,
            reminders: None,
        }
    }

    #[test]
    fn calculator_date_only_uses_default_time_and_quiet_hours_wrap_midnight() {
        let tz = FixedOffset::east_opt(0).expect("utc offset");
        let (trigger_iso, offset) = reminder_calculator::compute_trigger_at_with_tz(
            &tz,
            ReminderType::BeforeDue,
            Some(30),
            None,
            Some("2026-12-10"),
            None,
            "09:00",
        )
        .expect("date-only default reminder time");

        assert_eq!(offset, Some(30));
        assert_eq!(trigger_iso, "2026-12-10T08:30:00Z");

        let db = DatabaseState::initialize_in_memory().expect("db init");
        let mut settings = reminder_manager::get_notification_settings(&db).expect("settings");
        settings.quiet_hours_enabled = true;
        settings.quiet_hours_start = "22:00".to_string();
        settings.quiet_hours_end = "08:00".to_string();
        settings.quiet_hours_days = vec![1, 2, 3, 4, 5, 6, 7];

        // 2026-12-08 23:15 UTC is inside 22:00..08:00 quiet hours
        let evening = tz
            .from_local_datetime(
                &NaiveDate::from_ymd_opt(2026, 12, 8)
                    .unwrap()
                    .and_time(NaiveTime::from_hms_opt(23, 15, 0).unwrap()),
            )
            .unwrap()
            .with_timezone(&Utc);
        assert!(reminder_calculator::is_in_quiet_hours(evening, &tz, &settings));
        let deferred = reminder_calculator::next_quiet_hours_end_utc(evening, &tz, &settings);
        assert_eq!(
            reminder_calculator::format_utc_iso(deferred),
            "2026-12-09T08:00:00Z"
        );

        // 2026-12-09 06:30 UTC is also inside midnight-wrapped window
        let early = tz
            .from_local_datetime(
                &NaiveDate::from_ymd_opt(2026, 12, 9)
                    .unwrap()
                    .and_time(NaiveTime::from_hms_opt(6, 30, 0).unwrap()),
            )
            .unwrap()
            .with_timezone(&Utc);
        assert!(reminder_calculator::is_in_quiet_hours(early, &tz, &settings));
        let deferred_early = reminder_calculator::next_quiet_hours_end_utc(early, &tz, &settings);
        assert_eq!(
            reminder_calculator::format_utc_iso(deferred_early),
            "2026-12-09T08:00:00Z"
        );
    }

    #[test]
    fn sqlite_duplicate_guard_reschedule_completion_cancel_snooze_and_dispatch() {
        let db = DatabaseState::initialize_in_memory().expect("db init");
        let task = task_service::create_task(
            &db,
            make_task_input("Prepare presentation", Some("2026-12-10"), Some("14:00")),
        )
        .expect("create task");

        let r1 = reminder_manager::create_reminder(
            &db,
            CreateReminderInput {
                task_id: task.id.clone(),
                reminder_type: ReminderType::BeforeDue,
                trigger_at: None,
                relative_offset_minutes: Some(10),
                is_enabled: Some(true),
            },
        )
        .expect("create reminder");
        assert_eq!(r1.status, ReminderStatus::Scheduled);

        // Duplicate identical reminder must be rejected
        let dup = reminder_manager::create_reminder(
            &db,
            CreateReminderInput {
                task_id: task.id.clone(),
                reminder_type: ReminderType::BeforeDue,
                trigger_at: None,
                relative_offset_minutes: Some(10),
                is_enabled: Some(true),
            },
        );
        assert!(dup.is_err());

        // Rescheduling task recalculates relative reminder trigger_at
        let prev_trigger = r1.trigger_at.clone();
        task_service::update_task(
            &db,
            UpdateTaskInput {
                id: task.id.clone(),
                title: None,
                description: None,
                priority: None,
                due_date: Some(Some("2026-12-12".to_string())),
                due_time: Some(Some("16:00".to_string())),
                deadline: None,
                estimated_duration: None,
                is_favorite: None,
                parent_task_id: None,
                project_id: None,
                section_id: None,
                label_ids: None,
            },
        )
        .expect("reschedule task");
        let after_reschedule =
            reminder_manager::list_task_reminders(&db, &task.id, Some(false)).expect("list");
        assert_eq!(after_reschedule.len(), 1);
        assert_ne!(after_reschedule[0].trigger_at, prev_trigger);

        // Dispatch due reminder at far future timestamp
        let trigger_dt =
            reminder_calculator::parse_utc_iso(&after_reschedule[0].trigger_at).expect("parse");
        let dispatch = notification_dispatcher::dispatch_due_reminders_with_now(
            None,
            &db,
            Some(trigger_dt + Duration::minutes(1)),
        )
        .expect("dispatch");
        assert_eq!(dispatch.delivered_count, 1);

        // Repeated dispatch at same time must not duplicate
        let dispatch_again = notification_dispatcher::dispatch_due_reminders_with_now(
            None,
            &db,
            Some(trigger_dt + Duration::minutes(2)),
        )
        .expect("dispatch again");
        assert_eq!(dispatch_again.delivered_count, 0);

        let history = reminder_manager::list_notification_history(
            &db,
            NotificationHistoryQuery {
                limit: Some(20),
                offset: Some(0),
                notification_type: None,
                search: None,
            },
        )
        .expect("history");
        assert_eq!(history.total_count, 1);

        // Snooze 5m then 15m reuses the same reminder row cleanly
        let s1 = reminder_manager::snooze_reminder(
            &db,
            SnoozeReminderInput {
                id: r1.id.clone(),
                duration_minutes: 5,
            },
        )
        .expect("snooze 5m");
        assert_eq!(s1.status, ReminderStatus::Snoozed);

        let s2 = reminder_manager::snooze_reminder(
            &db,
            SnoozeReminderInput {
                id: r1.id.clone(),
                duration_minutes: 15,
            },
        )
        .expect("snooze 15m");
        assert_eq!(s2.id, s1.id);
        assert_eq!(
            reminder_manager::list_task_reminders(&db, &task.id, Some(true))
                .expect("all reminders")
                .len(),
            1
        );

        // Completing task cancels pending reminders
        notification_actions::handle_notification_action(
            &db,
            NotificationActionInput {
                reminder_id: r1.id.clone(),
                task_id: task.id.clone(),
                action: NotificationActionType::CompleteTask,
            },
        )
        .expect("complete via notification action");

        let finished_task = task_service::get_task(&db, &task.id).expect("task");
        assert_eq!(finished_task.status, TaskStatus::Completed);
        let reminders_after_complete =
            reminder_manager::list_task_reminders(&db, &task.id, Some(true)).expect("list");
        assert_eq!(reminders_after_complete[0].status, ReminderStatus::Cancelled);
    }

    #[test]
    fn overdue_repeat_limit_and_missed_skip_stale_policy() {
        let db = DatabaseState::initialize_in_memory().expect("db init");
        reminder_manager::update_notification_settings(
            &db,
            UpdateNotificationSettingsInput {
                overdue_max_repeats: Some(2),
                overdue_repeat_interval_minutes: Some(30),
                missed_reminder_policy: Some(MissedReminderPolicy::SkipStale),
                max_acceptable_lateness_minutes: Some(60),
                ..Default::default()
            },
        )
        .expect("update settings");

        let task = task_service::create_task(
            &db,
            make_task_input("Submit tax report", Some("2026-12-01"), Some("10:00")),
        )
        .expect("create task");

        // Create an overdue reminder triggered near 2026-12-01T10:15:00Z
        let overdue_rem = reminder_manager::create_reminder(
            &db,
            CreateReminderInput {
                task_id: task.id.clone(),
                reminder_type: ReminderType::Overdue,
                trigger_at: None,
                relative_offset_minutes: Some(15),
                is_enabled: Some(true),
            },
        )
        .expect("create overdue reminder");

        // If dispatched 3 days late with SkipStale & 60m max lateness -> skipped
        let trigger_dt = reminder_calculator::parse_utc_iso(&overdue_rem.trigger_at).unwrap();
        let stale_dispatch = notification_dispatcher::dispatch_due_reminders_with_now(
            None,
            &db,
            Some(trigger_dt + Duration::days(3)),
        )
        .expect("stale dispatch");
        assert_eq!(stale_dispatch.skipped_stale_count, 1);
        assert_eq!(stale_dispatch.delivered_count, 0);

        // Switch back to DeliverImmediately and test overdue repeat cap (max_repeats = 2 => 3 total deliveries)
        reminder_manager::update_notification_settings(
            &db,
            UpdateNotificationSettingsInput {
                missed_reminder_policy: Some(MissedReminderPolicy::DeliverImmediately),
                ..Default::default()
            },
        )
        .expect("update policy");

        let rem2 = reminder_manager::create_reminder(
            &db,
            CreateReminderInput {
                task_id: task.id.clone(),
                reminder_type: ReminderType::Overdue,
                trigger_at: None,
                relative_offset_minutes: Some(20),
                is_enabled: Some(true),
            },
        )
        .expect("create second overdue");
        let base_dt = reminder_calculator::parse_utc_iso(&rem2.trigger_at).unwrap();

        let d0 = notification_dispatcher::dispatch_due_reminders_with_now(
            None,
            &db,
            Some(base_dt + Duration::minutes(1)),
        )
        .unwrap();
        assert_eq!(d0.delivered_count, 1);

        let d1 = notification_dispatcher::dispatch_due_reminders_with_now(
            None,
            &db,
            Some(base_dt + Duration::minutes(35)),
        )
        .unwrap();
        assert_eq!(d1.delivered_count, 1);

        let d2 = notification_dispatcher::dispatch_due_reminders_with_now(
            None,
            &db,
            Some(base_dt + Duration::minutes(70)),
        )
        .unwrap();
        assert_eq!(d2.delivered_count, 1);

        // Repeat #3 should NOT happen (exceeds overdue_max_repeats = 2)
        let d3 = notification_dispatcher::dispatch_due_reminders_with_now(
            None,
            &db,
            Some(base_dt + Duration::minutes(120)),
        )
        .unwrap();
        assert_eq!(d3.delivered_count, 0);
    }

    #[test]
    fn recurring_occurrence_reminders_generation_reschedule_and_completed_preservation() {
        let db = DatabaseState::initialize_in_memory().expect("db init");
        let created = recurrence_manager::create_recurrence_rule(
            &db,
            CreateRecurrenceRuleInput {
                title_template: "Standup prep".to_string(),
                description_template: None,
                priority: Some(2),
                project_id: None,
                section_id: None,
                due_time: Some("09:30".to_string()),
                estimated_duration: None,
                is_favorite: Some(false),
                label_ids: None,
                subtasks: None,
                frequency: RecurrenceFrequency::Daily,
                interval: Some(1),
                start_date: "2026-12-08".to_string(),
                end_date: None,
                max_occurrences: Some(3),
                days_of_week: None,
                day_of_month: None,
                month_of_year: None,
                week_of_month: None,
                weekday_of_month: None,
                monthly_policy: Some(MonthlyPolicy::Clamp),
                end_condition: Some(EndCondition::AfterCount),
                timezone: None,
                default_reminders: Some(vec![ReminderTemplate {
                    reminder_type: ReminderType::BeforeDue,
                    relative_offset_minutes: Some(15),
                    trigger_at: None,
                    is_enabled: true,
                }]),
                window_days: Some(10),
                today_date: Some("2026-12-08".to_string()),
            },
        )
        .expect("create recurring rule with reminders");

        assert_eq!(created.created_tasks.len(), 3);
        let first_id = created.created_tasks[0].id.clone();
        let second_id = created.created_tasks[1].id.clone();

        for task in &created.created_tasks {
            let rems = reminder_manager::list_task_reminders(&db, &task.id, Some(false)).unwrap();
            assert_eq!(rems.len(), 1);
            assert_eq!(rems[0].relative_offset_minutes, Some(15));
        }

        // Complete occurrence #1 -> reminder cancelled
        recurrence_manager::complete_occurrence(&db, &first_id, Some("2026-12-08")).unwrap();
        let first_rems = reminder_manager::list_task_reminders(&db, &first_id, Some(true)).unwrap();
        assert_eq!(first_rems[0].status, ReminderStatus::Cancelled);

        // Reschedule occurrence #2 -> reminder recalculated
        let second_before = reminder_manager::list_task_reminders(&db, &second_id, Some(false)).unwrap();
        recurrence_manager::reschedule_occurrence(
            &db,
            RescheduleOccurrenceInput {
                task_id: second_id.clone(),
                due_date: Some("2026-12-15".to_string()),
                due_time: Some(Some("14:00".to_string())),
            },
        )
        .unwrap();
        let second_after = reminder_manager::list_task_reminders(&db, &second_id, Some(false)).unwrap();
        assert_ne!(second_after[0].trigger_at, second_before[0].trigger_at);

        // Quiet check: pause & resume notifications
        let paused = reminder_manager::pause_all_notifications(&db, Some(60)).unwrap();
        assert!(paused.notifications_paused);
        assert!(paused.notifications_paused_until.is_some());
        let resumed = reminder_manager::resume_all_notifications(&db).unwrap();
        assert!(!resumed.notifications_paused);

        let _ = db.with_connection::<_, _, crate::database::DatabaseError>(|conn| {
            Ok(reminder_queries::select_notification_settings(conn)?)
        });
    }
}

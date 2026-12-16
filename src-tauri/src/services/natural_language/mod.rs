pub mod confidence;
pub mod date_parser;
pub mod duration_parser;
pub mod label_parser;
pub mod parser;
pub mod priority_parser;
pub mod project_parser;
pub mod reminder_parser;
pub mod time_parser;
pub mod title_extractor;

use std::sync::{OnceLock, RwLock};

use thiserror::Error;

use crate::database::queries::{label_queries, project_queries, section_queries, task_queries};
use crate::database::{DatabaseError, DatabaseState};
use crate::models::{
    ApplyNaturalLanguageUpdateInput, LabelCandidate, NaturalLanguageUpdatePreview,
    ParseContextInput, ParsedTask, Section, Task, UpdateTaskInput,
};
use crate::services::natural_language::parser::ReferenceSnapshot;
use crate::services::task_service::{self, TaskServiceError};

#[derive(Debug, Error)]
pub enum NaturalLanguageServiceError {
    #[error("{0}")]
    Validation(String),
    #[error("{0}")]
    NotFound(String),
    #[error("A database error occurred while processing the natural-language request.")]
    Database,
}

impl From<DatabaseError> for NaturalLanguageServiceError {
    fn from(err: DatabaseError) -> Self {
        eprintln!("[taskora::nl] database error: {err}");
        NaturalLanguageServiceError::Database
    }
}

impl From<rusqlite::Error> for NaturalLanguageServiceError {
    fn from(err: rusqlite::Error) -> Self {
        eprintln!("[taskora::nl] sqlite error: {err}");
        NaturalLanguageServiceError::Database
    }
}

impl From<TaskServiceError> for NaturalLanguageServiceError {
    fn from(err: TaskServiceError) -> Self {
        match err {
            TaskServiceError::Validation(msg) => NaturalLanguageServiceError::Validation(msg),
            TaskServiceError::NotFound(msg) => NaturalLanguageServiceError::NotFound(msg),
            TaskServiceError::Database => NaturalLanguageServiceError::Database,
        }
    }
}

static REFERENCE_CACHE: OnceLock<RwLock<Option<ReferenceSnapshot>>> = OnceLock::new();

fn cache_lock() -> &'static RwLock<Option<ReferenceSnapshot>> {
    REFERENCE_CACHE.get_or_init(|| RwLock::new(None))
}

pub fn invalidate_reference_cache() {
    if let Ok(mut guard) = cache_lock().write() {
        *guard = None;
    }
}

fn load_references(db: &DatabaseState) -> Result<ReferenceSnapshot, NaturalLanguageServiceError> {
    if let Ok(guard) = cache_lock().read() {
        if let Some(ref snapshot) = *guard {
            return Ok(snapshot.clone());
        }
    }

    let snapshot = db.with_connection(|conn| {
        let projects = project_queries::select_active_projects(conn)?;
        let mut sections: Vec<Section> = Vec::new();
        for project in &projects {
            let mut proj_sections = section_queries::select_sections_by_project(conn, &project.id)?;
            sections.append(&mut proj_sections);
        }
        let labels = label_queries::select_all_labels(conn)?;
        Ok::<ReferenceSnapshot, NaturalLanguageServiceError>(ReferenceSnapshot {
            projects,
            sections,
            labels,
        })
    })?;

    if let Ok(mut guard) = cache_lock().write() {
        *guard = Some(snapshot.clone());
    }

    Ok(snapshot)
}

pub fn parse_natural_language_task(
    db: &DatabaseState,
    input: &str,
    context: Option<ParseContextInput>,
) -> Result<ParsedTask, NaturalLanguageServiceError> {
    let ctx = context.unwrap_or_default();
    let refs = load_references(db)?;
    let parsed = parser::parse_with_references(input, &ctx, &refs);
    Ok(parsed)
}

pub fn preview_natural_language_task(
    db: &DatabaseState,
    input: &str,
    context: Option<ParseContextInput>,
) -> Result<ParsedTask, NaturalLanguageServiceError> {
    let parsed = parse_natural_language_task(db, input, context)?;
    resolve_natural_language_references(db, parsed)
}

pub fn resolve_natural_language_references(
    db: &DatabaseState,
    mut parsed: ParsedTask,
) -> Result<ParsedTask, NaturalLanguageServiceError> {
    let refs = load_references(db)?;

    if let Some(ref project_id) = parsed.project_id.clone() {
        if let Some(project) = refs
            .projects
            .iter()
            .find(|p| &p.id == project_id && !p.is_archived && p.deleted_at.is_none())
        {
            parsed.resolved_project_name = Some(project.name.clone());
        } else {
            parsed.warnings.push(
                "Selected project is unavailable or archived; cleared project assignment."
                    .to_string(),
            );
            parsed.project_id = None;
            parsed.resolved_project_name = None;
            parsed.section_id = None;
            parsed.resolved_section_name = None;
        }
    } else {
        parsed.resolved_project_name = None;
    }

    if let Some(ref section_id) = parsed.section_id.clone() {
        if let Some(section) = refs.sections.iter().find(|s| &s.id == section_id) {
            if parsed.project_id.as_deref() == Some(section.project_id.as_str()) {
                parsed.resolved_section_name = Some(section.name.clone());
            } else if parsed.project_id.is_none() {
                if let Some(parent_project) = refs
                    .projects
                    .iter()
                    .find(|p| p.id == section.project_id && !p.is_archived && p.deleted_at.is_none())
                {
                    parsed.project_id = Some(parent_project.id.clone());
                    parsed.resolved_project_name = Some(parent_project.name.clone());
                    parsed.resolved_section_name = Some(section.name.clone());
                } else {
                    parsed.section_id = None;
                    parsed.resolved_section_name = None;
                }
            } else {
                parsed.warnings.push(format!(
                    "Section \"{}\" does not belong to the selected project and was cleared.",
                    section.name
                ));
                parsed.section_id = None;
                parsed.resolved_section_name = None;
            }
        } else {
            parsed
                .warnings
                .push("Selected section no longer exists and was cleared.".to_string());
            parsed.section_id = None;
            parsed.resolved_section_name = None;
        }
    } else {
        parsed.resolved_section_name = None;
    }

    let mut valid_label_ids = Vec::new();
    let mut resolved_labels = Vec::new();
    for lid in &parsed.label_ids {
        if let Some(label) = refs.labels.iter().find(|l| &l.id == lid) {
            if !valid_label_ids.contains(&label.id) {
                valid_label_ids.push(label.id.clone());
                resolved_labels.push(LabelCandidate {
                    id: label.id.clone(),
                    name: label.name.clone(),
                    color: label.color.clone(),
                });
            }
        }
    }
    parsed.label_ids = valid_label_ids;
    parsed.resolved_labels = resolved_labels;

    Ok(parsed)
}

pub fn preview_natural_language_update(
    db: &DatabaseState,
    task_id: &str,
    input: &str,
    context: Option<ParseContextInput>,
) -> Result<NaturalLanguageUpdatePreview, NaturalLanguageServiceError> {
    let task = db.with_connection(|conn| {
        let found = task_queries::select_task_by_id(conn, task_id)?
            .ok_or_else(|| NaturalLanguageServiceError::NotFound("Task not found.".to_string()))?;
        if found.deleted_at.is_some() {
            return Err(NaturalLanguageServiceError::Validation(
                "Cannot update a deleted task.".to_string(),
            ));
        }
        Ok::<Task, NaturalLanguageServiceError>(found)
    })?;

    let ctx = context.unwrap_or_default();
    let refs = load_references(db)?;
    Ok(parser::preview_update_with_references(
        &task, input, &ctx, &refs,
    ))
}

pub fn apply_natural_language_update(
    db: &DatabaseState,
    input: ApplyNaturalLanguageUpdateInput,
) -> Result<Task, NaturalLanguageServiceError> {
    let update_input = UpdateTaskInput {
        id: input.task_id,
        title: input.title,
        description: input.description,
        priority: input.priority,
        due_date: input.due_date,
        due_time: input.due_time,
        deadline: input.deadline,
        estimated_duration: input.estimated_duration,
        is_favorite: input.is_favorite,
        parent_task_id: None,
        project_id: input.project_id,
        section_id: input.section_id,
        label_ids: input.label_ids,
    };

    let updated = task_service::update_task(db, update_input)?;
    Ok(updated)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{
        CreateLabelInput, CreateProjectInput, CreateSectionInput, CreateTaskInput, DateOrder,
        Label, Project, ProjectViewType, Section,
    };
    use crate::services::{label_service, project_service, task_service};

    fn make_ctx(date: &str, time: &str) -> ParseContextInput {
        ParseContextInput {
            reference_date: Some(date.to_string()),
            reference_time: Some(time.to_string()),
            default_project_id: None,
            default_section_id: None,
            default_due_date: None,
            date_order: Some(DateOrder::Auto),
        }
    }

    fn sample_refs() -> ReferenceSnapshot {
        let now = "2026-12-06T09:00:00Z".to_string();
        ReferenceSnapshot {
            projects: vec![
                Project {
                    id: "proj-work".to_string(),
                    name: "Work".to_string(),
                    description: None,
                    icon: "briefcase".to_string(),
                    color: "#3B82F6".to_string(),
                    is_favorite: false,
                    is_archived: false,
                    view_type: ProjectViewType::List,
                    position: 0,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    completed_at: None,
                    deleted_at: None,
                    last_accessed_at: None,
                    task_count: 0,
                    completed_task_count: 0,
                },
                Project {
                    id: "proj-backend".to_string(),
                    name: "Backend".to_string(),
                    description: None,
                    icon: "server".to_string(),
                    color: "#10B981".to_string(),
                    is_favorite: false,
                    is_archived: false,
                    view_type: ProjectViewType::List,
                    position: 1,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    completed_at: None,
                    deleted_at: None,
                    last_accessed_at: None,
                    task_count: 0,
                    completed_task_count: 0,
                },
                Project {
                    id: "proj-backend-api".to_string(),
                    name: "Backend API".to_string(),
                    description: None,
                    icon: "code".to_string(),
                    color: "#6366F1".to_string(),
                    is_favorite: false,
                    is_archived: false,
                    view_type: ProjectViewType::List,
                    position: 2,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    completed_at: None,
                    deleted_at: None,
                    last_accessed_at: None,
                    task_count: 0,
                    completed_task_count: 0,
                },
                Project {
                    id: "proj-cs".to_string(),
                    name: "Computer Science".to_string(),
                    description: None,
                    icon: "book".to_string(),
                    color: "#8B5CF6".to_string(),
                    is_favorite: false,
                    is_archived: false,
                    view_type: ProjectViewType::List,
                    position: 3,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    completed_at: None,
                    deleted_at: None,
                    last_accessed_at: None,
                    task_count: 0,
                    completed_task_count: 0,
                },
            ],
            sections: vec![
                Section {
                    id: "sec-review".to_string(),
                    project_id: "proj-work".to_string(),
                    name: "Code Review".to_string(),
                    position: 0,
                    is_collapsed: false,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    task_count: 0,
                },
                Section {
                    id: "sec-bugs".to_string(),
                    project_id: "proj-backend".to_string(),
                    name: "Bugs".to_string(),
                    position: 0,
                    is_collapsed: false,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    task_count: 0,
                },
            ],
            labels: vec![
                Label {
                    id: "lbl-dev".to_string(),
                    name: "Development".to_string(),
                    color: "#3B82F6".to_string(),
                    description: None,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    task_count: 0,
                },
                Label {
                    id: "lbl-urgent".to_string(),
                    name: "Urgent".to_string(),
                    color: "#EF4444".to_string(),
                    description: None,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    task_count: 0,
                },
                Label {
                    id: "lbl-study".to_string(),
                    name: "Study".to_string(),
                    color: "#10B981".to_string(),
                    description: None,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    task_count: 0,
                },
                Label {
                    id: "lbl-reading".to_string(),
                    name: "Reading".to_string(),
                    color: "#F59E0B".to_string(),
                    description: None,
                    created_at: now.clone(),
                    updated_at: now.clone(),
                    task_count: 0,
                },
            ],
        }
    }

    #[test]
    fn date_expressions_relative_weekday_calendar_boundaries_and_ranges() {
        let refs = sample_refs();
        // Sunday 2026-12-06
        let ctx = make_ctx("2026-12-06", "09:00");

        let p_today = parser::parse_with_references("Buy milk today", &ctx, &refs);
        assert_eq!(p_today.due_date.as_deref(), Some("2026-12-06"));
        assert_eq!(p_today.title, "Buy milk");

        let p_tmrw = parser::parse_with_references("Finish DBMS assignment tomorrow", &ctx, &refs);
        assert_eq!(p_tmrw.due_date.as_deref(), Some("2026-12-07"));
        assert_eq!(p_tmrw.title, "Finish DBMS assignment");

        let p_dat = parser::parse_with_references("Submit form day after tomorrow", &ctx, &refs);
        assert_eq!(p_dat.due_date.as_deref(), Some("2026-12-08"));

        let p_yest = parser::parse_with_references("Review notes yesterday", &ctx, &refs);
        assert_eq!(p_yest.due_date, None);
        assert!(!p_yest.warnings.is_empty());

        let p_in3 = parser::parse_with_references("Deploy build in 3 days", &ctx, &refs);
        assert_eq!(p_in3.due_date.as_deref(), Some("2026-12-09"));

        let p_week = parser::parse_with_references("Sync team in a week", &ctx, &refs);
        assert_eq!(p_week.due_date.as_deref(), Some("2026-12-13"));

        // Weekday on Sunday 2026-12-06 -> next Monday is 2026-12-07; on Monday 2026-12-07 -> next Monday is 2026-12-14
        let mon_ctx = make_ctx("2026-12-07", "09:00");
        let p_next_mon = parser::parse_with_references("Prepare for Java interview next Monday", &mon_ctx, &refs);
        assert_eq!(p_next_mon.due_date.as_deref(), Some("2026-12-14"));

        let p_this_fri = parser::parse_with_references("Demo this Friday", &mon_ctx, &refs);
        assert_eq!(p_this_fri.due_date.as_deref(), Some("2026-12-11"));

        // Month & year boundary rollover
        let jan31 = make_ctx("2026-01-31", "09:00");
        let p_in_month = parser::parse_with_references("Audit billing in 1 month", &jan31, &refs);
        assert_eq!(p_in_month.due_date.as_deref(), Some("2026-02-28"));

        let dec31 = make_ctx("2026-12-31", "09:00");
        let p_new_year = parser::parse_with_references("Kickoff tomorrow", &dec31, &refs);
        assert_eq!(p_new_year.due_date.as_deref(), Some("2027-01-01"));

        // Calendar & ISO & slash dates
        let p_cal = parser::parse_with_references("Complete React project by December 20", &ctx, &refs);
        assert_eq!(p_cal.deadline.as_deref(), Some("2026-12-20"));

        let p_iso = parser::parse_with_references("Release v2 on 2026-12-24", &ctx, &refs);
        assert_eq!(p_iso.due_date.as_deref(), Some("2026-12-24"));

        let p_dmy = parser::parse_with_references("Pay invoice 20/12/2026", &ctx, &refs);
        assert_eq!(p_dmy.due_date.as_deref(), Some("2026-12-20"));

        let mut us_ctx = make_ctx("2026-12-06", "09:00");
        us_ctx.date_order = Some(DateOrder::MonthFirst);
        let p_mdy = parser::parse_with_references("Tax check on 04/05/2026", &us_ctx, &refs);
        assert_eq!(p_mdy.due_date.as_deref(), Some("2026-04-05"));

        // Ambiguous numeric date under Auto order emits warning
        let p_ambig = parser::parse_with_references("Check report 04/05/2026", &ctx, &refs);
        assert!(p_ambig.warnings.iter().any(|w| w.to_lowercase().contains("ambiguous")));

        // Leap year valid vs invalid
        let leap_ctx = make_ctx("2024-02-01", "09:00");
        let p_leap_ok = parser::parse_with_references("Leap audit 2024-02-29", &leap_ctx, &refs);
        assert_eq!(p_leap_ok.due_date.as_deref(), Some("2024-02-29"));

        let p_leap_bad = parser::parse_with_references("Leap audit 2026-02-29", &ctx, &refs);
        assert_eq!(p_leap_bad.due_date, None);
        assert!(!p_leap_bad.unresolved_expressions.is_empty());

        // Date range preserves note + warning
        let p_range = parser::parse_with_references("Workshop between Dec 10 and Dec 15", &ctx, &refs);
        assert_eq!(p_range.due_date.as_deref(), Some("2026-12-10"));
        assert!(p_range.description.as_deref().unwrap_or("").contains("2026-12-10"));
    }

    #[test]
    fn time_duration_and_vague_expressions() {
        let refs = sample_refs();
        let ctx = make_ctx("2026-12-06", "09:00");

        let p_12h = parser::parse_with_references("Call mentor at 5 PM", &ctx, &refs);
        assert_eq!(p_12h.due_time.as_deref(), Some("17:00"));

        let p_12hm = parser::parse_with_references("Call mentor at 5:30 PM", &ctx, &refs);
        assert_eq!(p_12hm.due_time.as_deref(), Some("17:30"));

        let p_24h = parser::parse_with_references("Standup at 09:00", &ctx, &refs);
        assert_eq!(p_24h.due_time.as_deref(), Some("09:00"));

        let p_24h2 = parser::parse_with_references("Sync at 14:30", &ctx, &refs);
        assert_eq!(p_24h2.due_time.as_deref(), Some("14:30"));

        let p_noon = parser::parse_with_references("Lunch at noon", &ctx, &refs);
        assert_eq!(p_noon.due_time.as_deref(), Some("12:00"));

        let p_mid = parser::parse_with_references("Run backup at midnight", &ctx, &refs);
        assert_eq!(p_mid.due_time.as_deref(), Some("00:00"));

        // "in 2 hours" is future offset (due_time=11:00, estimated_duration=None)
        let p_offset = parser::parse_with_references("Call client in 2 hours", &ctx, &refs);
        assert_eq!(p_offset.due_time.as_deref(), Some("11:00"));
        assert_eq!(p_offset.due_date.as_deref(), Some("2026-12-06"));
        assert_eq!(p_offset.estimated_duration, None);

        // "for 2 hours" is estimated duration (estimated_duration=120, due_time=None)
        let p_dur = parser::parse_with_references("Study operating systems for 2 hours", &ctx, &refs);
        assert_eq!(p_dur.estimated_duration, Some(120));
        assert_eq!(p_dur.due_time, None);

        let p_dur2 = parser::parse_with_references("Write tests for 1h 30m", &ctx, &refs);
        assert_eq!(p_dur2.estimated_duration, Some(90));

        // Vague phrases do NOT invent clock times
        let p_vague = parser::parse_with_references("Jog tomorrow in the morning", &ctx, &refs);
        assert_eq!(p_vague.due_date.as_deref(), Some("2026-12-07"));
        assert_eq!(p_vague.due_time, None);
        assert!(!p_vague.unresolved_expressions.is_empty());
    }

    #[test]
    fn priority_and_ordinary_word_preservation() {
        let refs = sample_refs();
        let ctx = make_ctx("2026-12-06", "09:00");

        let p_ordinary = parser::parse_with_references("Fix important authentication bug", &ctx, &refs);
        assert_eq!(p_ordinary.priority, None);
        assert_eq!(p_ordinary.title, "Fix important authentication bug");

        let p_explicit_imp = parser::parse_with_references("Read chapter 5 tomorrow and mark it as important", &ctx, &refs);
        assert_eq!(p_explicit_imp.priority, Some(2));
        assert_eq!(p_explicit_imp.due_date.as_deref(), Some("2026-12-07"));
        assert_eq!(p_explicit_imp.title, "Read chapter 5");

        let p_urgent = parser::parse_with_references("Fix authentication bug in Backend project, urgent", &ctx, &refs);
        assert_eq!(p_urgent.priority, Some(1));
        assert_eq!(p_urgent.project_id.as_deref(), Some("proj-backend"));
        assert_eq!(p_urgent.title, "Fix authentication bug");

        let p_low = parser::parse_with_references("Clean archive, low priority", &ctx, &refs);
        assert_eq!(p_low.priority, Some(4));

        // Label named "Urgent" should resolve as label without falsely flipping priority
        let p_lbl = parser::parse_with_references("Deploy fix add the urgent label", &ctx, &refs);
        assert_eq!(p_lbl.label_ids, vec!["lbl-urgent".to_string()]);
        assert_eq!(p_lbl.priority, None);
    }

    #[test]
    fn projects_sections_labels_and_ambiguity() {
        let refs = sample_refs();
        let ctx = make_ctx("2026-12-06", "09:00");

        // Exact multi-word project match
        let p_cs = parser::parse_with_references("Read notes in Computer Science project", &ctx, &refs);
        assert_eq!(p_cs.project_id.as_deref(), Some("proj-cs"));

        // Exact match wins over prefix ("Backend" vs "Backend API")
        let p_be = parser::parse_with_references("Patch auth in Backend project", &ctx, &refs);
        assert_eq!(p_be.project_id.as_deref(), Some("proj-backend"));

        // Unknown project never auto-creates and emits warning
        let p_unk = parser::parse_with_references("Plan party under UnknownProject", &ctx, &refs);
        assert_eq!(p_unk.project_id, None);
        assert!(!p_unk.warnings.is_empty());

        // Section + project resolution
        let p_sec = parser::parse_with_references("Check PR under Work project in Code Review section", &ctx, &refs);
        assert_eq!(p_sec.project_id.as_deref(), Some("proj-work"));
        assert_eq!(p_sec.section_id.as_deref(), Some("sec-review"));

        // Multiple labels, deduplicated, never auto-creates unknown labels
        let p_multi_lbl = parser::parse_with_references(
            "Prepare lecture with labels Study, Reading, Study, NonExistent",
            &ctx,
            &refs,
        );
        assert_eq!(
            p_multi_lbl.label_ids,
            vec!["lbl-study".to_string(), "lbl-reading".to_string()]
        );
        assert!(!p_multi_lbl.warnings.is_empty());
    }

    #[test]
    fn combined_prompt_examples_and_empty_title_guard() {
        let refs = sample_refs();
        let ctx = make_ctx("2026-12-06", "09:00");

        let e1 = parser::parse_with_references("Finish DBMS assignment tomorrow at 5 PM", &ctx, &refs);
        assert_eq!(e1.title, "Finish DBMS assignment");
        assert_eq!(e1.due_date.as_deref(), Some("2026-12-07"));
        assert_eq!(e1.due_time.as_deref(), Some("17:00"));

        let e2 = parser::parse_with_references("Prepare for Java interview next Monday, high priority", &ctx, &refs);
        assert_eq!(e2.title, "Prepare for Java interview");
        assert_eq!(e2.due_date.as_deref(), Some("2026-12-07"));
        assert_eq!(e2.priority, Some(2));

        let e3 = parser::parse_with_references("Fix authentication bug in Backend project, urgent", &ctx, &refs);
        assert_eq!(e3.title, "Fix authentication bug");
        assert_eq!(e3.project_id.as_deref(), Some("proj-backend"));
        assert_eq!(e3.priority, Some(1));

        let e4 = parser::parse_with_references(
            "Study operating systems for 2 hours tomorrow under Computer Science tag as Study",
            &ctx,
            &refs,
        );
        assert_eq!(e4.title, "Study operating systems");
        assert_eq!(e4.estimated_duration, Some(120));
        assert_eq!(e4.due_date.as_deref(), Some("2026-12-07"));
        assert_eq!(e4.project_id.as_deref(), Some("proj-cs"));
        assert_eq!(e4.label_ids, vec!["lbl-study".to_string()]);

        let e5 = parser::parse_with_references(
            "Create a task to review pull requests next Friday under Work project",
            &ctx,
            &refs,
        );
        assert_eq!(e5.title, "review pull requests");
        assert_eq!(e5.due_date.as_deref(), Some("2026-12-11"));
        assert_eq!(e5.project_id.as_deref(), Some("proj-work"));

        // Non-empty metadata-only sentence never yields empty title
        let only_meta = parser::parse_with_references("tomorrow at 5 PM", &ctx, &refs);
        assert!(!only_meta.title.trim().is_empty());
    }

    #[test]
    fn sqlite_integration_parse_create_and_nl_update_roundtrip() {
        invalidate_reference_cache();
        let db = DatabaseState::initialize_in_memory().expect("in-memory db");

        let proj = project_service::create_project(
            &db,
            CreateProjectInput {
                name: "Engineering".to_string(),
                description: None,
                icon: None,
                color: Some("#2563EB".to_string()),
                is_favorite: Some(false),
                view_type: Some(ProjectViewType::List),
            },
        )
        .expect("create project");

        let sec = project_service::create_section(
            &db,
            CreateSectionInput {
                project_id: proj.id.clone(),
                name: "API".to_string(),
            },
        )
        .expect("create section");

        let lbl = label_service::create_label(
            &db,
            CreateLabelInput {
                name: "Backend".to_string(),
                color: Some("#10B981".to_string()),
                description: None,
            },
        )
        .expect("create label");

        let ctx = make_ctx("2026-12-06", "09:00");
        let parsed = preview_natural_language_task(
            &db,
            "Build OAuth endpoint tomorrow at 3 PM under Engineering in API section tag as Backend, high priority",
            Some(ctx.clone()),
        )
        .expect("preview parsed task");

        assert_eq!(parsed.title, "Build OAuth endpoint");
        assert_eq!(parsed.due_date.as_deref(), Some("2026-12-07"));
        assert_eq!(parsed.due_time.as_deref(), Some("15:00"));
        assert_eq!(parsed.project_id.as_deref(), Some(proj.id.as_str()));
        assert_eq!(parsed.section_id.as_deref(), Some(sec.id.as_str()));
        assert_eq!(parsed.label_ids, vec![lbl.id.clone()]);
        assert_eq!(parsed.priority, Some(2));

        let created = task_service::create_task(
            &db,
            CreateTaskInput {
                title: parsed.title,
                description: parsed.description,
                priority: parsed.priority,
                due_date: parsed.due_date,
                due_time: parsed.due_time,
                deadline: parsed.deadline,
                estimated_duration: parsed.estimated_duration,
                is_favorite: Some(parsed.is_favorite),
                parent_task_id: None,
                project_id: parsed.project_id,
                section_id: parsed.section_id,
                subtasks: Some(parsed.subtasks),
                label_ids: Some(parsed.label_ids),
                reminders: None,
            },
        )
        .expect("persist parsed task");

        let reloaded = task_service::get_task(&db, &created.id).expect("reload task");
        assert_eq!(reloaded.title, "Build OAuth endpoint");
        assert_eq!(reloaded.due_date.as_deref(), Some("2026-12-07"));
        assert_eq!(reloaded.due_time.as_deref(), Some("15:00"));
        assert_eq!(reloaded.project_id.as_deref(), Some(proj.id.as_str()));
        assert_eq!(reloaded.section_id.as_deref(), Some(sec.id.as_str()));
        assert_eq!(reloaded.priority, 2);
        assert_eq!(reloaded.labels.len(), 1);

        // Preview NL update does NOT mutate SQLite until confirmed
        let update_preview = preview_natural_language_update(
            &db,
            &created.id,
            "Move this task to 2026-12-10 at 10:30, urgent",
            Some(ctx),
        )
        .expect("preview update");
        assert_eq!(
            update_preview.proposed_due_date,
            Some(Some("2026-12-10".to_string()))
        );
        assert_eq!(
            update_preview.proposed_due_time,
            Some(Some("10:30".to_string()))
        );
        assert_eq!(update_preview.proposed_priority, Some(1));

        let unchanged = task_service::get_task(&db, &created.id).expect("still unchanged");
        assert_eq!(unchanged.due_date.as_deref(), Some("2026-12-07"));
        assert_eq!(unchanged.priority, 2);

        // Confirmed apply persists to SQLite
        let applied = apply_natural_language_update(
            &db,
            ApplyNaturalLanguageUpdateInput {
                task_id: created.id.clone(),
                title: update_preview.proposed_title,
                description: update_preview.proposed_description,
                priority: update_preview.proposed_priority,
                due_date: update_preview.proposed_due_date,
                due_time: update_preview.proposed_due_time,
                deadline: update_preview.proposed_deadline,
                estimated_duration: update_preview.proposed_estimated_duration,
                is_favorite: update_preview.proposed_is_favorite,
                project_id: update_preview.proposed_project_id,
                section_id: update_preview.proposed_section_id,
                label_ids: None,
            },
        )
        .expect("apply update");
        assert_eq!(applied.due_date.as_deref(), Some("2026-12-10"));
        assert_eq!(applied.due_time.as_deref(), Some("10:30"));
        assert_eq!(applied.priority, 1);

        invalidate_reference_cache();
    }

    #[test]
    fn recurrence_expressions_and_sqlite_integration() {
        use crate::models::{CreateRecurrenceRuleInput, EndCondition, RecurrenceFrequency};
        use crate::services::recurrence::recurrence_manager;

        let refs = sample_refs();
        let ctx = make_ctx("2026-12-06", "09:00");

        let daily = parser::parse_with_references("Study Java every day", &ctx, &refs);
        assert_eq!(daily.title, "Study Java");
        let rec_daily = daily.recurrence.expect("daily recurrence parsed");
        assert_eq!(rec_daily.frequency, RecurrenceFrequency::Daily);
        assert_eq!(rec_daily.interval, 1);
        assert!(daily.confidence.recurrence.unwrap_or(0.0) > 0.8);

        let multi_wd = parser::parse_with_references(
            "Exercise every Monday, Wednesday, and Friday",
            &ctx,
            &refs,
        );
        assert_eq!(multi_wd.title, "Exercise");
        let rec_wd = multi_wd.recurrence.expect("multi-weekday parsed");
        assert_eq!(rec_wd.frequency, RecurrenceFrequency::Weekly);
        assert_eq!(rec_wd.days_of_week, vec![1, 3, 5]);

        let monthly = parser::parse_with_references(
            "Pay rent on the 1st day of every month",
            &ctx,
            &refs,
        );
        assert_eq!(monthly.title, "Pay rent");
        let rec_mon = monthly.recurrence.expect("monthly parsed");
        assert_eq!(rec_mon.frequency, RecurrenceFrequency::Monthly);
        assert_eq!(rec_mon.day_of_month, Some(1));

        let weekdays_dur = parser::parse_with_references(
            "Study operating systems for 2 hours every weekday",
            &ctx,
            &refs,
        );
        assert_eq!(weekdays_dur.title, "Study operating systems");
        assert_eq!(weekdays_dur.estimated_duration, Some(120));
        let rec_wday = weekdays_dur.recurrence.expect("weekday parsed");
        assert_eq!(rec_wday.days_of_week, vec![1, 2, 3, 4, 5]);

        let yearly = parser::parse_with_references(
            "Renew a subscription every year on December 15",
            &ctx,
            &refs,
        );
        let rec_yr = yearly.recurrence.expect("yearly parsed");
        assert_eq!(rec_yr.frequency, RecurrenceFrequency::Yearly);
        assert_eq!(rec_yr.month_of_year, Some(12));
        assert_eq!(rec_yr.day_of_month, Some(15));

        let bounded = parser::parse_with_references(
            "Back up important files every 3 months for 4 times",
            &ctx,
            &refs,
        );
        let rec_bounded = bounded.recurrence.expect("bounded parsed");
        assert_eq!(rec_bounded.frequency, RecurrenceFrequency::Monthly);
        assert_eq!(rec_bounded.interval, 3);
        assert_eq!(rec_bounded.end_condition, EndCondition::AfterCount);
        assert_eq!(rec_bounded.max_occurrences, Some(4));

        // End-to-end SQLite rule creation from NL parsed recurrence
        invalidate_reference_cache();
        let db = DatabaseState::initialize_in_memory().expect("in-memory db");
        let parsed = preview_natural_language_task(
            &db,
            "Submit timesheets every Friday at 5 PM",
            Some(ctx),
        )
        .expect("preview nl recurring");
        let rec = parsed.recurrence.expect("weekly friday recurrence");
        assert_eq!(rec.frequency, RecurrenceFrequency::Weekly);
        assert_eq!(rec.days_of_week, vec![5]);
        assert_eq!(parsed.due_time.as_deref(), Some("17:00"));

        let created = recurrence_manager::create_recurrence_rule(
            &db,
            CreateRecurrenceRuleInput {
                title_template: parsed.title,
                description_template: parsed.description,
                priority: parsed.priority,
                project_id: parsed.project_id,
                section_id: parsed.section_id,
                due_time: parsed.due_time,
                estimated_duration: parsed.estimated_duration,
                is_favorite: Some(parsed.is_favorite),
                label_ids: Some(parsed.label_ids),
                subtasks: Some(parsed.subtasks),
                frequency: rec.frequency,
                interval: Some(rec.interval),
                start_date: rec.start_date,
                end_date: rec.end_date,
                max_occurrences: rec.max_occurrences,
                days_of_week: Some(rec.days_of_week),
                day_of_month: rec.day_of_month,
                month_of_year: rec.month_of_year,
                week_of_month: rec.week_of_month,
                weekday_of_month: rec.weekday_of_month,
                monthly_policy: Some(rec.monthly_policy),
                end_condition: Some(rec.end_condition),
                timezone: None,
                window_days: Some(30),
                today_date: Some("2026-12-06".to_string()),
                default_reminders: None,
            },
        )
        .expect("create rule from parsed task");

        assert!(created.created_tasks.len() >= 4);
        assert!(created
            .created_tasks
            .iter()
            .all(|t| t.title == "Submit timesheets" && t.is_recurring));

        invalidate_reference_cache();
    }

    #[test]
    fn reminder_expressions_parsing_and_ambiguity() {
        use crate::models::ReminderType;

        let refs = sample_refs();
        let ctx = make_ctx("2026-12-06", "09:00");

        // Ordinary "Remind me to ..." task title does NOT fabricate reminder
        let ordinary = parser::parse_with_references("Remind me to buy milk tomorrow", &ctx, &refs);
        assert_eq!(ordinary.title, "buy milk");
        assert_eq!(ordinary.due_date.as_deref(), Some("2026-12-07"));
        assert!(ordinary.reminders.is_empty());

        // Relative before due
        let before = parser::parse_with_references(
            "Meeting preparation tomorrow at 2 PM and remind me 10 minutes before",
            &ctx,
            &refs,
        );
        assert_eq!(before.due_date.as_deref(), Some("2026-12-07"));
        assert_eq!(before.due_time.as_deref(), Some("14:00"));
        assert_eq!(before.reminders.len(), 1);
        assert_eq!(before.reminders[0].reminder_type, ReminderType::BeforeDue);
        assert_eq!(before.reminders[0].relative_offset_minutes, Some(10));

        // Absolute leading date + time reminder
        let abs = parser::parse_with_references(
            "Remind me at 9 AM tomorrow to submit the assignment",
            &ctx,
            &refs,
        );
        assert_eq!(abs.title, "submit the assignment");
        assert_eq!(abs.due_date.as_deref(), Some("2026-12-07"));
        assert_eq!(abs.reminders.len(), 1);
        assert_eq!(abs.reminders[0].reminder_type, ReminderType::Absolute);
        assert!(abs.reminders[0].trigger_at.is_some());

        // At due time
        let at_due = parser::parse_with_references(
            "Pay utility bill tomorrow, remind me when this task is due",
            &ctx,
            &refs,
        );
        assert_eq!(at_due.reminders.len(), 1);
        assert_eq!(at_due.reminders[0].reminder_type, ReminderType::AtDue);

        // After deadline
        let after_dl = parser::parse_with_references(
            "Submit tax docs by Dec 20, remind me 15 minutes after the deadline",
            &ctx,
            &refs,
        );
        assert_eq!(after_dl.deadline.as_deref(), Some("2026-12-20"));
        assert_eq!(after_dl.reminders.len(), 1);
        assert_eq!(after_dl.reminders[0].reminder_type, ReminderType::AfterDue);
        assert_eq!(after_dl.reminders[0].relative_offset_minutes, Some(15));

        // Combined recurring + relative reminder
        let rec_rem = parser::parse_with_references(
            "Pay rent on the first of every month and remind me one day before",
            &ctx,
            &refs,
        );
        assert_eq!(rec_rem.title, "Pay rent");
        assert!(rec_rem.recurrence.is_some());
        assert_eq!(rec_rem.reminders.len(), 1);
        assert_eq!(rec_rem.reminders[0].reminder_type, ReminderType::BeforeDue);
        assert_eq!(rec_rem.reminders[0].relative_offset_minutes, Some(1440));

        // Ambiguous reminder phrase warns and never invents a trigger
        let ambig = parser::parse_with_references(
            "Review proposal tomorrow, remind me earlier",
            &ctx,
            &refs,
        );
        assert!(ambig.reminders.is_empty());
        assert!(!ambig.warnings.is_empty());
        assert!(!ambig.unresolved_expressions.is_empty());
    }

    #[test]
    fn regression_preposition_isolation_section_keyword_in_title_and_comma_labels() {
        let refs = sample_refs();
        let ctx = make_ctx("2026-12-06", "09:00");

        let prep = parser::parse_with_references("Prep for interview in Backend project", &ctx, &refs);
        assert_eq!(prep.project_id.as_deref(), Some("proj-backend"));
        assert_eq!(prep.title, "Prep for interview");

        let sec_title = parser::parse_with_references(
            "Fix section layout under Work project in Code Review section",
            &ctx,
            &refs,
        );
        assert_eq!(sec_title.project_id.as_deref(), Some("proj-work"));
        assert_eq!(sec_title.section_id.as_deref(), Some("sec-review"));
        assert_eq!(sec_title.title, "Fix section layout");

        let comma_urgent = parser::parse_with_references(
            "Fix bug tag as Development, urgent",
            &ctx,
            &refs,
        );
        assert_eq!(comma_urgent.label_ids, vec!["lbl-dev".to_string()]);
        assert_eq!(comma_urgent.priority, Some(1));
        assert_eq!(comma_urgent.title, "Fix bug");
    }
}

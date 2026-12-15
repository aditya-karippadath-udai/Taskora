use std::collections::HashMap;

use chrono::{Local, Utc};
use thiserror::Error;
use uuid::Uuid;

use crate::database::queries::{project_queries, section_queries, task_queries, template_queries};
use crate::database::{DatabaseError, DatabaseState};
use crate::models::{
    CreateProjectFromTemplateInput, CreateProjectInput, CreateSectionInput, DeleteProjectMode,
    Project, ProjectStatistics, ProjectTemplate, ProjectViewType, ReorderProjectsInput,
    ReorderSectionsInput, SaveProjectAsTemplateInput, Section, UpdateProjectInput,
    UpdateSectionInput,
};
use crate::services::task_service::clone_task_recursive_into_scope;

#[derive(Debug, Error)]
pub enum ProjectServiceError {
    #[error("{0}")]
    Validation(String),
    #[error("{0}")]
    NotFound(String),
    #[error("A database error occurred while processing the project request.")]
    Database,
}

impl From<DatabaseError> for ProjectServiceError {
    fn from(_: DatabaseError) -> Self {
        ProjectServiceError::Database
    }
}

impl From<rusqlite::Error> for ProjectServiceError {
    fn from(_: rusqlite::Error) -> Self {
        ProjectServiceError::Database
    }
}

fn utc_now_iso() -> String {
    Utc::now().to_rfc3339()
}

fn local_today_ymd() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

fn validate_project_name(raw: &str) -> Result<String, ProjectServiceError> {
    let trimmed = raw.trim().to_string();
    if trimmed.is_empty() {
        return Err(ProjectServiceError::Validation(
            "Project name cannot be empty.".to_string(),
        ));
    }
    if trimmed.chars().count() > 200 {
        return Err(ProjectServiceError::Validation(
            "Project name cannot exceed 200 characters.".to_string(),
        ));
    }
    Ok(trimmed)
}

fn validate_section_name(raw: &str) -> Result<String, ProjectServiceError> {
    let trimmed = raw.trim().to_string();
    if trimmed.is_empty() {
        return Err(ProjectServiceError::Validation(
            "Section name cannot be empty.".to_string(),
        ));
    }
    if trimmed.chars().count() > 200 {
        return Err(ProjectServiceError::Validation(
            "Section name cannot exceed 200 characters.".to_string(),
        ));
    }
    Ok(trimmed)
}

fn validate_hex_color(raw: Option<String>) -> Result<String, ProjectServiceError> {
    let color = raw
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "#3B82F6".to_string());

    let valid = color.len() == 7
        && color.starts_with('#')
        && color.chars().skip(1).all(|c| c.is_ascii_hexdigit());

    if !valid {
        return Err(ProjectServiceError::Validation(
            "Project color must be a valid 6-digit hex code (e.g. #3B82F6).".to_string(),
        ));
    }
    Ok(color.to_uppercase())
}

fn validate_icon(raw: Option<String>) -> String {
    raw.map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "folder".to_string())
}

fn normalize_optional_text(raw: Option<String>) -> Option<String> {
    raw.and_then(|value| {
        let trimmed = value.trim().to_string();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        }
    })
}

pub fn create_project(
    db: &DatabaseState,
    input: CreateProjectInput,
) -> Result<Project, ProjectServiceError> {
    let name = validate_project_name(&input.name)?;
    let description = normalize_optional_text(input.description);
    let icon = validate_icon(input.icon);
    let color = validate_hex_color(input.color)?;
    let view_type = input.view_type.unwrap_or(ProjectViewType::List);
    let is_favorite = input.is_favorite.unwrap_or(false);

    db.with_connection(|conn| {
        if project_queries::project_name_exists(conn, &name, None)? {
            return Err(ProjectServiceError::Validation(format!(
                "A project named \"{}\" already exists.",
                name
            )));
        }

        let tx = conn.transaction()?;
        let now = utc_now_iso();
        let position = project_queries::next_project_position(&tx)?;
        let project = Project {
            id: Uuid::new_v4().to_string(),
            name,
            description,
            icon,
            color,
            is_favorite,
            is_archived: false,
            view_type,
            position,
            created_at: now.clone(),
            updated_at: now.clone(),
            completed_at: None,
            deleted_at: None,
            last_accessed_at: Some(now),
            task_count: 0,
            completed_task_count: 0,
        };

        project_queries::insert_project(&tx, &project)?;
        let persisted = project_queries::select_project_by_id(&tx, &project.id)?
            .ok_or(ProjectServiceError::Database)?;
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(persisted)
    })
}

pub fn get_projects(db: &DatabaseState) -> Result<Vec<Project>, ProjectServiceError> {
    db.with_connection(|conn| Ok(project_queries::select_active_projects(conn)?))
}

pub fn get_favorite_projects(db: &DatabaseState) -> Result<Vec<Project>, ProjectServiceError> {
    db.with_connection(|conn| Ok(project_queries::select_favorite_projects(conn)?))
}

pub fn get_archived_projects(db: &DatabaseState) -> Result<Vec<Project>, ProjectServiceError> {
    db.with_connection(|conn| Ok(project_queries::select_archived_projects(conn)?))
}

pub fn get_recent_projects(
    db: &DatabaseState,
    limit: Option<i64>,
) -> Result<Vec<Project>, ProjectServiceError> {
    let clamped = limit.unwrap_or(6).clamp(1, 24);
    db.with_connection(|conn| Ok(project_queries::select_recent_projects(conn, clamped)?))
}

pub fn touch_project_access(db: &DatabaseState, project_id: &str) -> Result<(), ProjectServiceError> {
    let now = utc_now_iso();
    db.with_connection(|conn| {
        let tx = conn.transaction()?;
        project_queries::touch_project_access(&tx, project_id, &now)?;
        tx.commit()?;
        Ok(())
    })
}

pub fn get_project(db: &DatabaseState, id: &str) -> Result<Project, ProjectServiceError> {
    db.with_connection(|conn| {
        let project = project_queries::select_project_by_id(conn, id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Project not found.".to_string()))?;
        if project.deleted_at.is_some() {
            return Err(ProjectServiceError::NotFound("Project not found.".to_string()));
        }
        Ok(project)
    })
}

pub fn update_project(
    db: &DatabaseState,
    input: UpdateProjectInput,
) -> Result<Project, ProjectServiceError> {
    db.with_connection(|conn| {
        let mut existing = project_queries::select_project_by_id(conn, &input.id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Project not found.".to_string()))?;
        if existing.deleted_at.is_some() {
            return Err(ProjectServiceError::NotFound("Project not found.".to_string()));
        }

        if let Some(name_raw) = input.name {
            let next_name = validate_project_name(&name_raw)?;
            if project_queries::project_name_exists(conn, &next_name, Some(&existing.id))? {
                return Err(ProjectServiceError::Validation(format!(
                    "A project named \"{}\" already exists.",
                    next_name
                )));
            }
            existing.name = next_name;
        }
        if let Some(desc_opt) = input.description {
            existing.description = normalize_optional_text(desc_opt);
        }
        if let Some(icon) = input.icon {
            existing.icon = validate_icon(Some(icon));
        }
        if let Some(color) = input.color {
            existing.color = validate_hex_color(Some(color))?;
        }
        if let Some(is_favorite) = input.is_favorite {
            existing.is_favorite = is_favorite;
        }
        if let Some(view_type) = input.view_type {
            existing.view_type = view_type;
        }

        existing.updated_at = utc_now_iso();

        let tx = conn.transaction()?;
        project_queries::update_project_record(&tx, &existing)?;
        let updated = project_queries::select_project_by_id(&tx, &existing.id)?
            .ok_or(ProjectServiceError::Database)?;
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(updated)
    })
}

pub fn archive_project(db: &DatabaseState, id: &str) -> Result<Project, ProjectServiceError> {
    db.with_connection(|conn| {
        let mut existing = project_queries::select_project_by_id(conn, id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Project not found.".to_string()))?;
        if existing.deleted_at.is_some() {
            return Err(ProjectServiceError::NotFound("Project not found.".to_string()));
        }

        let now = utc_now_iso();
        existing.is_archived = true;
        existing.is_favorite = false;
        existing.updated_at = now;

        let tx = conn.transaction()?;
        project_queries::update_project_record(&tx, &existing)?;
        let updated = project_queries::select_project_by_id(&tx, &existing.id)?
            .ok_or(ProjectServiceError::Database)?;
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(updated)
    })
}

pub fn restore_project(db: &DatabaseState, id: &str) -> Result<Project, ProjectServiceError> {
    db.with_connection(|conn| {
        let mut existing = project_queries::select_project_by_id(conn, id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Project not found.".to_string()))?;

        let now = utc_now_iso();
        existing.is_archived = false;
        existing.deleted_at = None;
        existing.position = project_queries::next_project_position(conn)?;
        existing.updated_at = now;

        let tx = conn.transaction()?;
        project_queries::update_project_record(&tx, &existing)?;
        let updated = project_queries::select_project_by_id(&tx, &existing.id)?
            .ok_or(ProjectServiceError::Database)?;
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(updated)
    })
}

pub fn delete_project(
    db: &DatabaseState,
    id: &str,
    mode: DeleteProjectMode,
) -> Result<(), ProjectServiceError> {
    db.with_connection(|conn| {
        let existing = project_queries::select_project_by_id(conn, id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Project not found.".to_string()))?;
        if existing.deleted_at.is_some() {
            return Err(ProjectServiceError::NotFound("Project not found.".to_string()));
        }

        let now = utc_now_iso();
        let tx = conn.transaction()?;
        match mode {
            DeleteProjectMode::MoveToInbox => {
                project_queries::move_project_tasks_to_inbox(&tx, id, &now)?;
            }
            DeleteProjectMode::SoftDeleteTasks => {
                project_queries::soft_delete_project_tasks(&tx, id, &now)?;
            }
        }
        project_queries::soft_delete_project(&tx, id, &now)?;
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(())
    })
}

pub fn permanently_delete_project(db: &DatabaseState, id: &str) -> Result<(), ProjectServiceError> {
    db.with_connection(|conn| {
        let now = utc_now_iso();
        let tx = conn.transaction()?;
        project_queries::move_project_tasks_to_inbox(&tx, id, &now)?;
        let affected = project_queries::permanently_delete_project(&tx, id)?;
        if affected == 0 {
            return Err(ProjectServiceError::NotFound("Project not found.".to_string()));
        }
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(())
    })
}

pub fn duplicate_project(db: &DatabaseState, id: &str) -> Result<Project, ProjectServiceError> {
    db.with_connection(|conn| {
        let source = project_queries::select_project_by_id(conn, id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Project not found.".to_string()))?;
        if source.deleted_at.is_some() {
            return Err(ProjectServiceError::NotFound("Project not found.".to_string()));
        }

        let base_copy_name = format!("{} (Copy)", source.name);
        let mut copy_name = base_copy_name.clone();
        let mut suffix = 2;
        while project_queries::project_name_exists(conn, &copy_name, None)? {
            copy_name = format!("{} (Copy {})", source.name, suffix);
            suffix += 1;
        }

        let now = utc_now_iso();
        let tx = conn.transaction()?;
        let new_project_id = Uuid::new_v4().to_string();
        let position = project_queries::next_project_position(&tx)?;

        let cloned_project = Project {
            id: new_project_id.clone(),
            name: copy_name,
            description: source.description.clone(),
            icon: source.icon.clone(),
            color: source.color.clone(),
            is_favorite: false,
            is_archived: false,
            view_type: source.view_type,
            position,
            created_at: now.clone(),
            updated_at: now.clone(),
            completed_at: None,
            deleted_at: None,
            last_accessed_at: Some(now.clone()),
            task_count: 0,
            completed_task_count: 0,
        };
        project_queries::insert_project(&tx, &cloned_project)?;

        let source_sections = section_queries::select_sections_by_project(&tx, &source.id)?;
        let mut section_map: HashMap<String, String> = HashMap::new();
        for sec in source_sections {
            let new_sec_id = Uuid::new_v4().to_string();
            section_map.insert(sec.id.clone(), new_sec_id.clone());
            let new_section = Section {
                id: new_sec_id,
                project_id: new_project_id.clone(),
                name: sec.name,
                position: sec.position,
                is_collapsed: sec.is_collapsed,
                created_at: now.clone(),
                updated_at: now.clone(),
                task_count: 0,
            };
            section_queries::insert_section(&tx, &new_section)?;
        }

        let source_tasks = task_queries::select_project_tasks(&tx, &source.id)?;
        for task in source_tasks {
            let mapped_section_id = task
                .section_id
                .as_ref()
                .and_then(|sid| section_map.get(sid).cloned());
            clone_task_recursive_into_scope(
                &tx,
                &task.id,
                None,
                Some(new_project_id.clone()),
                mapped_section_id,
                &now,
                true,
                false,
            )
            .map_err(|_| ProjectServiceError::Database)?;
        }

        let persisted = project_queries::select_project_by_id(&tx, &new_project_id)?
            .ok_or(ProjectServiceError::Database)?;
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(persisted)
    })
}

pub fn reorder_projects(
    db: &DatabaseState,
    input: ReorderProjectsInput,
) -> Result<(), ProjectServiceError> {
    db.with_connection(|conn| {
        let now = utc_now_iso();
        let tx = conn.transaction()?;
        project_queries::reorder_projects(&tx, &input.project_ids, &now)?;
        tx.commit()?;
        Ok(())
    })
}

pub fn search_projects(db: &DatabaseState, query: &str) -> Result<Vec<Project>, ProjectServiceError> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }
    db.with_connection(|conn| Ok(project_queries::search_projects(conn, trimmed)?))
}

pub fn get_project_statistics(
    db: &DatabaseState,
    project_id: &str,
) -> Result<ProjectStatistics, ProjectServiceError> {
    db.with_connection(|conn| {
        let project = project_queries::select_project_by_id(conn, project_id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Project not found.".to_string()))?;
        if project.deleted_at.is_some() {
            return Err(ProjectServiceError::NotFound("Project not found.".to_string()));
        }
        let today = local_today_ymd();
        Ok(project_queries::select_project_statistics(
            conn,
            project_id,
            &today,
        )?)
    })
}

pub fn create_section(
    db: &DatabaseState,
    input: CreateSectionInput,
) -> Result<Section, ProjectServiceError> {
    let name = validate_section_name(&input.name)?;

    db.with_connection(|conn| {
        let project = project_queries::select_project_by_id(conn, &input.project_id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Project not found.".to_string()))?;
        if project.deleted_at.is_some() {
            return Err(ProjectServiceError::Validation(
                "Cannot add a section to a deleted project.".to_string(),
            ));
        }

        let now = utc_now_iso();
        let tx = conn.transaction()?;
        let position = section_queries::next_section_position(&tx, &input.project_id)?;
        let section = Section {
            id: Uuid::new_v4().to_string(),
            project_id: input.project_id,
            name,
            position,
            is_collapsed: false,
            created_at: now.clone(),
            updated_at: now,
            task_count: 0,
        };
        section_queries::insert_section(&tx, &section)?;
        let persisted = section_queries::select_section_by_id(&tx, &section.id)?
            .ok_or(ProjectServiceError::Database)?;
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(persisted)
    })
}

pub fn get_project_sections(
    db: &DatabaseState,
    project_id: &str,
) -> Result<Vec<Section>, ProjectServiceError> {
    db.with_connection(|conn| {
        let project = project_queries::select_project_by_id(conn, project_id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Project not found.".to_string()))?;
        if project.deleted_at.is_some() {
            return Err(ProjectServiceError::NotFound("Project not found.".to_string()));
        }
        Ok(section_queries::select_sections_by_project(
            conn,
            project_id,
        )?)
    })
}

pub fn update_section(
    db: &DatabaseState,
    input: UpdateSectionInput,
) -> Result<Section, ProjectServiceError> {
    db.with_connection(|conn| {
        let mut existing = section_queries::select_section_by_id(conn, &input.id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Section not found.".to_string()))?;

        if let Some(name_raw) = input.name {
            existing.name = validate_section_name(&name_raw)?;
        }
        if let Some(is_collapsed) = input.is_collapsed {
            existing.is_collapsed = is_collapsed;
        }
        existing.updated_at = utc_now_iso();

        let tx = conn.transaction()?;
        section_queries::update_section_record(&tx, &existing)?;
        let updated = section_queries::select_section_by_id(&tx, &existing.id)?
            .ok_or(ProjectServiceError::Database)?;
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(updated)
    })
}

pub fn delete_section(db: &DatabaseState, id: &str) -> Result<(), ProjectServiceError> {
    db.with_connection(|conn| {
        let now = utc_now_iso();
        let tx = conn.transaction()?;
        section_queries::clear_section_from_tasks(&tx, id, &now)?;
        let affected = section_queries::delete_section_by_id(&tx, id)?;
        if affected == 0 {
            return Err(ProjectServiceError::NotFound("Section not found.".to_string()));
        }
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(())
    })
}

pub fn reorder_sections(
    db: &DatabaseState,
    input: ReorderSectionsInput,
) -> Result<(), ProjectServiceError> {
    db.with_connection(|conn| {
        if project_queries::select_project_by_id(conn, &input.project_id)?.is_none() {
            return Err(ProjectServiceError::NotFound("Project not found.".to_string()));
        }
        let now = utc_now_iso();
        let tx = conn.transaction()?;
        section_queries::reorder_sections(&tx, &input.project_id, &input.section_ids, &now)?;
        tx.commit()?;
        Ok(())
    })
}

pub fn get_project_templates(db: &DatabaseState) -> Result<Vec<ProjectTemplate>, ProjectServiceError> {
    db.with_connection(|conn| Ok(template_queries::select_all_templates(conn)?))
}

pub fn create_project_from_template(
    db: &DatabaseState,
    input: CreateProjectFromTemplateInput,
) -> Result<Project, ProjectServiceError> {
    db.with_connection(|conn| {
        let template = template_queries::select_template_by_id(conn, &input.template_id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Template not found.".to_string()))?;

        let raw_name = input.name.unwrap_or_else(|| template.name.clone());
        let name = validate_project_name(&raw_name)?;
        if project_queries::project_name_exists(conn, &name, None)? {
            return Err(ProjectServiceError::Validation(format!(
                "A project named \"{}\" already exists.",
                name
            )));
        }

        let description = match input.description {
            Some(desc) => normalize_optional_text(Some(desc)),
            None => template.description.clone(),
        };
        let icon = input
            .icon
            .map(|i| validate_icon(Some(i)))
            .unwrap_or(template.icon);
        let color = match input.color {
            Some(c) => validate_hex_color(Some(c))?,
            None => template.color,
        };
        let view_type = input.view_type.unwrap_or(template.view_type);
        let is_favorite = input.is_favorite.unwrap_or(false);

        let now = utc_now_iso();
        let tx = conn.transaction()?;
        let position = project_queries::next_project_position(&tx)?;
        let project_id = Uuid::new_v4().to_string();

        let project = Project {
            id: project_id.clone(),
            name,
            description,
            icon,
            color,
            is_favorite,
            is_archived: false,
            view_type,
            position,
            created_at: now.clone(),
            updated_at: now.clone(),
            completed_at: None,
            deleted_at: None,
            last_accessed_at: Some(now.clone()),
            task_count: 0,
            completed_task_count: 0,
        };

        project_queries::insert_project(&tx, &project)?;

        for (idx, sec_name) in template.sections.into_iter().enumerate() {
            let clean = sec_name.trim().to_string();
            if clean.is_empty() {
                continue;
            }
            let section = Section {
                id: Uuid::new_v4().to_string(),
                project_id: project_id.clone(),
                name: clean,
                position: idx as i32,
                is_collapsed: false,
                created_at: now.clone(),
                updated_at: now.clone(),
                task_count: 0,
            };
            section_queries::insert_section(&tx, &section)?;
        }

        let persisted = project_queries::select_project_by_id(&tx, &project_id)?
            .ok_or(ProjectServiceError::Database)?;
        tx.commit()?;
        crate::services::natural_language::invalidate_reference_cache();
        Ok(persisted)
    })
}

pub fn save_project_as_template(
    db: &DatabaseState,
    input: SaveProjectAsTemplateInput,
) -> Result<ProjectTemplate, ProjectServiceError> {
    let template_name = validate_project_name(&input.name)?;
    let description = normalize_optional_text(input.description);

    db.with_connection(|conn| {
        let project = project_queries::select_project_by_id(conn, &input.project_id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Project not found.".to_string()))?;
        if project.deleted_at.is_some() {
            return Err(ProjectServiceError::NotFound("Project not found.".to_string()));
        }

        let sections = section_queries::select_sections_by_project(conn, &project.id)?
            .into_iter()
            .map(|s| s.name)
            .collect::<Vec<_>>();

        let now = utc_now_iso();
        let template = ProjectTemplate {
            id: Uuid::new_v4().to_string(),
            name: template_name,
            description: description.or(project.description),
            icon: project.icon,
            color: project.color,
            view_type: project.view_type,
            sections,
            is_builtin: false,
            created_at: now.clone(),
            updated_at: now,
        };

        let tx = conn.transaction()?;
        template_queries::insert_template(&tx, &template)?;
        tx.commit()?;
        Ok(template)
    })
}

pub fn delete_project_template(db: &DatabaseState, id: &str) -> Result<(), ProjectServiceError> {
    db.with_connection(|conn| {
        let template = template_queries::select_template_by_id(conn, id)?
            .ok_or_else(|| ProjectServiceError::NotFound("Template not found.".to_string()))?;
        if template.is_builtin {
            return Err(ProjectServiceError::Validation(
                "Built-in templates cannot be deleted.".to_string(),
            ));
        }

        let tx = conn.transaction()?;
        let affected = template_queries::delete_custom_template(&tx, id)?;
        if affected == 0 {
            return Err(ProjectServiceError::NotFound("Template not found.".to_string()));
        }
        tx.commit()?;
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{CreateLabelInput, CreateSubtaskInput, CreateTaskInput};
    use crate::services::{label_service, task_service};

    fn make_project(name: &str) -> CreateProjectInput {
        CreateProjectInput {
            name: name.to_string(),
            description: Some("Phase 3 test project".to_string()),
            icon: Some("code".to_string()),
            color: Some("#3B82F6".to_string()),
            is_favorite: Some(true),
            view_type: Some(ProjectViewType::Board),
        }
    }

    #[test]
    fn test_project_crud_archive_restore_and_duplication() {
        let db = DatabaseState::initialize_in_memory().expect("db init");

        let proj = create_project(&db, make_project("  Taskora Desktop  ")).expect("create");
        assert_eq!(proj.name, "Taskora Desktop");
        assert!(proj.is_favorite);
        assert_eq!(proj.view_type, ProjectViewType::Board);

        // Reject duplicate case-insensitive project names
        assert!(create_project(&db, make_project("taskora desktop")).is_err());

        let sec = create_section(
            &db,
            CreateSectionInput {
                project_id: proj.id.clone(),
                name: "In Progress".to_string(),
            },
        )
        .expect("section");

        let task = task_service::create_task(
            &db,
            CreateTaskInput {
                title: "Build Kanban".to_string(),
                description: None,
                priority: Some(1),
                due_date: None,
                due_time: None,
                deadline: None,
                estimated_duration: None,
                is_favorite: None,
                parent_task_id: None,
                project_id: Some(proj.id.clone()),
                section_id: Some(sec.id.clone()),
                subtasks: Some(vec!["Drag cards".to_string()]),
                label_ids: None,
                reminders: None,
            },
        )
        .expect("task");

        let duplicated = duplicate_project(&db, &proj.id).expect("duplicate");
        assert_ne!(duplicated.id, proj.id);
        assert_eq!(duplicated.name, "Taskora Desktop (Copy)");
        assert_eq!(
            get_project_sections(&db, &duplicated.id).expect("sections").len(),
            1
        );
        let dup_tasks = task_service::get_project_tasks(&db, &duplicated.id).expect("dup tasks");
        assert_eq!(dup_tasks.len(), 1);
        assert_eq!(dup_tasks[0].subtask_count, 1);

        let archived = archive_project(&db, &proj.id).expect("archive");
        assert!(archived.is_archived);
        assert!(!archived.is_favorite);
        assert_eq!(get_archived_projects(&db).expect("archived").len(), 1);

        let restored = restore_project(&db, &proj.id).expect("restore");
        assert!(!restored.is_archived);

        // Verify original task still linked
        assert_eq!(
            task_service::get_task(&db, &task.id).expect("task").project_id.as_deref(),
            Some(proj.id.as_str())
        );
    }

    #[test]
    fn test_delete_project_options_and_statistics_accuracy() {
        let db = DatabaseState::initialize_in_memory().expect("db init");

        let proj_a = create_project(&db, make_project("Project A")).expect("proj A");
        let proj_b = create_project(&db, make_project("Project B")).expect("proj B");

        let root_a = task_service::create_task(
            &db,
            CreateTaskInput {
                title: "Task A1".to_string(),
                description: None,
                priority: Some(2),
                due_date: Some("2020-01-01".to_string()),
                due_time: None,
                deadline: None,
                estimated_duration: None,
                is_favorite: None,
                parent_task_id: None,
                project_id: Some(proj_a.id.clone()),
                section_id: None,
                subtasks: None,
                label_ids: None,
                reminders: None,
            },
        )
        .expect("root A");

        // Subtask should NOT be double-counted in project statistics
        let _sub_a = task_service::create_subtask(
            &db,
            CreateSubtaskInput {
                parent_task_id: root_a.id.clone(),
                title: "Sub A1".to_string(),
                description: None,
                priority: None,
                due_date: None,
                due_time: None,
            },
        )
        .expect("sub A");

        let root_a2 = task_service::create_task(
            &db,
            CreateTaskInput {
                title: "Task A2".to_string(),
                description: None,
                priority: None,
                due_date: None,
                due_time: None,
                deadline: None,
                estimated_duration: None,
                is_favorite: None,
                parent_task_id: None,
                project_id: Some(proj_a.id.clone()),
                section_id: None,
                subtasks: None,
                label_ids: None,
                reminders: None,
            },
        )
        .expect("root A2");
        task_service::complete_task(&db, &root_a2.id).expect("complete A2");

        let stats = get_project_statistics(&db, &proj_a.id).expect("stats");
        assert_eq!(stats.total_tasks, 2);
        assert_eq!(stats.completed_tasks, 1);
        assert_eq!(stats.remaining_tasks, 1);
        assert_eq!(stats.overdue_tasks, 1);
        assert_eq!(stats.completion_percentage, 50);

        // Option A: move tasks to Inbox
        delete_project(&db, &proj_a.id, DeleteProjectMode::MoveToInbox).expect("delete A");
        let moved = task_service::get_task(&db, &root_a.id).expect("moved");
        assert!(moved.project_id.is_none());
        assert!(moved.deleted_at.is_none());

        // Option B: soft-delete project tasks
        let task_b = task_service::create_task(
            &db,
            CreateTaskInput {
                title: "Task B1".to_string(),
                description: None,
                priority: None,
                due_date: None,
                due_time: None,
                deadline: None,
                estimated_duration: None,
                is_favorite: None,
                parent_task_id: None,
                project_id: Some(proj_b.id.clone()),
                section_id: None,
                subtasks: None,
                label_ids: None,
                reminders: None,
            },
        )
        .expect("task B");

        delete_project(&db, &proj_b.id, DeleteProjectMode::SoftDeleteTasks).expect("delete B");
        let deleted_b = task_service::get_task(&db, &task_b.id).expect("task B still in trash");
        assert!(deleted_b.deleted_at.is_some());
    }

    #[test]
    fn test_sections_cross_project_guard_templates_and_labels() {
        let db = DatabaseState::initialize_in_memory().expect("db init");

        let templates = get_project_templates(&db).expect("templates");
        assert!(templates.len() >= 6);

        let from_tpl = create_project_from_template(
            &db,
            CreateProjectFromTemplateInput {
                template_id: "tpl-software-dev".to_string(),
                name: Some("Backend Refactor".to_string()),
                description: None,
                icon: None,
                color: None,
                is_favorite: Some(true),
                view_type: None,
            },
        )
        .expect("from template");

        let sections = get_project_sections(&db, &from_tpl.id).expect("sections");
        assert_eq!(sections.len(), 5);

        let other_proj = create_project(&db, make_project("Other Project")).expect("other");

        // Cross-project section assignment must fail
        let bad_task = task_service::create_task(
            &db,
            CreateTaskInput {
                title: "Bad section".to_string(),
                description: None,
                priority: None,
                due_date: None,
                due_time: None,
                deadline: None,
                estimated_duration: None,
                is_favorite: None,
                parent_task_id: None,
                project_id: Some(other_proj.id.clone()),
                section_id: Some(sections[0].id.clone()),
                subtasks: None,
                label_ids: None,
                reminders: None,
            },
        );
        assert!(bad_task.is_err());

        // Labels CRUD & task attachment
        let label = label_service::create_label(
            &db,
            CreateLabelInput {
                name: "Deep Work".to_string(),
                color: Some("#8B5CF6".to_string()),
                description: Some("Requires uninterrupted focus".to_string()),
            },
        )
        .expect("label");

        assert!(
            label_service::create_label(
                &db,
                CreateLabelInput {
                    name: "deep work".to_string(),
                    color: None,
                    description: None,
                }
            )
            .is_err()
        );

        let labeled_task = task_service::create_task(
            &db,
            CreateTaskInput {
                title: "Implement SQLite queries".to_string(),
                description: None,
                priority: Some(1),
                due_date: None,
                due_time: None,
                deadline: None,
                estimated_duration: None,
                is_favorite: None,
                parent_task_id: None,
                project_id: Some(from_tpl.id.clone()),
                section_id: Some(sections[2].id.clone()),
                subtasks: None,
                label_ids: Some(vec![label.id.clone()]),
                reminders: None,
            },
        )
        .expect("labeled task");
        assert_eq!(labeled_task.labels.len(), 1);
        assert_eq!(
            label_service::get_tasks_by_label(&db, &label.id)
                .expect("tasks by label")
                .len(),
            1
        );

        // Save custom template
        let saved_tpl = save_project_as_template(
            &db,
            SaveProjectAsTemplateInput {
                project_id: from_tpl.id.clone(),
                name: "My Custom Engineering".to_string(),
                description: None,
            },
        )
        .expect("save template");
        assert!(!saved_tpl.is_builtin);
        assert_eq!(saved_tpl.sections.len(), 5);
    }
}

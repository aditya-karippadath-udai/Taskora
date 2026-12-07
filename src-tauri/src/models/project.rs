use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ProjectViewType {
    List,
    Board,
    Table,
}

impl ProjectViewType {
    pub fn as_str(&self) -> &'static str {
        match self {
            ProjectViewType::List => "list",
            ProjectViewType::Board => "board",
            ProjectViewType::Table => "table",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "board" => ProjectViewType::Board,
            "table" => ProjectViewType::Table,
            _ => ProjectViewType::List,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DeleteProjectMode {
    MoveToInbox,
    SoftDeleteTasks,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub icon: String,
    pub color: String,
    pub is_favorite: bool,
    pub is_archived: bool,
    pub view_type: ProjectViewType,
    pub position: i32,
    pub created_at: String,
    pub updated_at: String,
    pub completed_at: Option<String>,
    pub deleted_at: Option<String>,
    pub last_accessed_at: Option<String>,
    pub task_count: i64,
    pub completed_task_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectStatistics {
    pub project_id: String,
    pub total_tasks: i64,
    pub completed_tasks: i64,
    pub remaining_tasks: i64,
    pub overdue_tasks: i64,
    pub completion_percentage: i32,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateProjectInput {
    pub name: String,
    pub description: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub is_favorite: Option<bool>,
    pub view_type: Option<ProjectViewType>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProjectInput {
    pub id: String,
    pub name: Option<String>,
    pub description: Option<Option<String>>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub is_favorite: Option<bool>,
    pub view_type: Option<ProjectViewType>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReorderProjectsInput {
    pub project_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Section {
    pub id: String,
    pub project_id: String,
    pub name: String,
    pub position: i32,
    pub is_collapsed: bool,
    pub created_at: String,
    pub updated_at: String,
    pub task_count: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSectionInput {
    pub project_id: String,
    pub name: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSectionInput {
    pub id: String,
    pub name: Option<String>,
    pub is_collapsed: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReorderSectionsInput {
    pub project_id: String,
    pub section_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectTemplate {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub icon: String,
    pub color: String,
    pub view_type: ProjectViewType,
    pub sections: Vec<String>,
    pub is_builtin: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateProjectFromTemplateInput {
    pub template_id: String,
    pub name: Option<String>,
    pub description: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub is_favorite: Option<bool>,
    pub view_type: Option<ProjectViewType>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveProjectAsTemplateInput {
    pub project_id: String,
    pub name: String,
    pub description: Option<String>,
}

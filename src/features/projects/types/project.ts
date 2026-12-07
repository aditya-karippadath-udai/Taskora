export type ProjectViewType = 'list' | 'board' | 'table';

export type DeleteProjectMode = 'move_to_inbox' | 'soft_delete_tasks';

export interface Project {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  isFavorite: boolean;
  isArchived: boolean;
  viewType: ProjectViewType;
  position: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  deletedAt: string | null;
  lastAccessedAt?: string | null;
  taskCount: number;
  completedTaskCount: number;
}

export interface ProjectStatistics {
  projectId: string;
  totalTasks: number;
  completedTasks: number;
  remainingTasks: number;
  overdueTasks: number;
  completionPercentage: number;
}

export interface CreateProjectInput {
  name: string;
  description?: string | null;
  icon?: string;
  color?: string;
  isFavorite?: boolean;
  viewType?: ProjectViewType;
}

export interface UpdateProjectInput {
  id: string;
  name?: string;
  description?: string | null;
  icon?: string;
  color?: string;
  isFavorite?: boolean;
  viewType?: ProjectViewType;
}

export interface ReorderProjectsInput {
  projectIds: string[];
}

export interface Section {
  id: string;
  projectId: string;
  name: string;
  position: number;
  isCollapsed: boolean;
  createdAt: string;
  updatedAt: string;
  taskCount: number;
}

export interface CreateSectionInput {
  projectId: string;
  name: string;
}

export interface UpdateSectionInput {
  id: string;
  name?: string;
  isCollapsed?: boolean;
}

export interface ReorderSectionsInput {
  projectId: string;
  sectionIds: string[];
}

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  viewType: ProjectViewType;
  sections: string[];
  isBuiltin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectFromTemplateInput {
  templateId: string;
  name?: string;
  description?: string | null;
  icon?: string;
  color?: string;
  isFavorite?: boolean;
  viewType?: ProjectViewType;
}

export interface SaveProjectAsTemplateInput {
  projectId: string;
  name: string;
  description?: string | null;
}

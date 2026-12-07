import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {webProjectStorage} from '@/features/projects/services/webProjectStorage';
import type {
  CreateProjectInput,
  CreateSectionInput,
  DeleteProjectMode,
  Project,
  ProjectStatistics,
  ReorderProjectsInput,
  ReorderSectionsInput,
  Section,
  UpdateProjectInput,
  UpdateSectionInput,
} from '@/features/projects/types/project';

export const projectService = {
  async createProject(input: CreateProjectInput): Promise<Project> {
    if (!isTauriRuntime()) {
      return webProjectStorage.createProject(input);
    }
    return invoke<Project>('create_project', {input});
  },

  async getProjects(): Promise<Project[]> {
    if (!isTauriRuntime()) {
      return webProjectStorage.getProjects();
    }
    return invoke<Project[]>('get_projects');
  },

  async getFavoriteProjects(): Promise<Project[]> {
    if (!isTauriRuntime()) {
      return webProjectStorage.getFavoriteProjects();
    }
    return invoke<Project[]>('get_favorite_projects');
  },

  async getArchivedProjects(): Promise<Project[]> {
    if (!isTauriRuntime()) {
      return webProjectStorage.getArchivedProjects();
    }
    return invoke<Project[]>('get_archived_projects');
  },

  async getProject(id: string): Promise<Project> {
    if (!isTauriRuntime()) {
      return webProjectStorage.getProject(id);
    }
    return invoke<Project>('get_project', {id});
  },

  async getRecentProjects(limit: number = 6): Promise<Project[]> {
    if (!isTauriRuntime()) {
      return webProjectStorage.getRecentProjects(limit);
    }
    return invoke<Project[]>('get_recent_projects', {limit});
  },

  async touchProjectAccess(projectId: string): Promise<void> {
    if (!isTauriRuntime()) {
      webProjectStorage.touchProjectAccess(projectId);
      return;
    }
    return invoke<void>('touch_project_access', {projectId});
  },

  async updateProject(input: UpdateProjectInput): Promise<Project> {
    if (!isTauriRuntime()) {
      return webProjectStorage.updateProject(input);
    }
    return invoke<Project>('update_project', {input});
  },

  async archiveProject(id: string): Promise<Project> {
    if (!isTauriRuntime()) {
      return webProjectStorage.archiveProject(id);
    }
    return invoke<Project>('archive_project', {id});
  },

  async restoreProject(id: string): Promise<Project> {
    if (!isTauriRuntime()) {
      return webProjectStorage.restoreProject(id);
    }
    return invoke<Project>('restore_project', {id});
  },

  async deleteProject(id: string, mode: DeleteProjectMode): Promise<void> {
    if (!isTauriRuntime()) {
      webProjectStorage.deleteProject(id, mode);
      return;
    }
    return invoke<void>('delete_project', {id, mode});
  },

  async permanentlyDeleteProject(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      webProjectStorage.permanentlyDeleteProject(id);
      return;
    }
    return invoke<void>('permanently_delete_project', {id});
  },

  async duplicateProject(id: string): Promise<Project> {
    if (!isTauriRuntime()) {
      return webProjectStorage.duplicateProject(id);
    }
    return invoke<Project>('duplicate_project', {id});
  },

  async reorderProjects(input: ReorderProjectsInput): Promise<void> {
    if (!isTauriRuntime()) {
      webProjectStorage.reorderProjects(input);
      return;
    }
    return invoke<void>('reorder_projects', {input});
  },

  async searchProjects(query: string): Promise<Project[]> {
    if (!isTauriRuntime()) {
      return webProjectStorage.searchProjects(query);
    }
    return invoke<Project[]>('search_projects', {query});
  },

  async getProjectStatistics(projectId: string): Promise<ProjectStatistics> {
    if (!isTauriRuntime()) {
      return webProjectStorage.getProjectStatistics(projectId);
    }
    return invoke<ProjectStatistics>('get_project_statistics', {projectId});
  },

  async createSection(input: CreateSectionInput): Promise<Section> {
    if (!isTauriRuntime()) {
      return webProjectStorage.createSection(input);
    }
    return invoke<Section>('create_section', {input});
  },

  async getProjectSections(projectId: string): Promise<Section[]> {
    if (!isTauriRuntime()) {
      return webProjectStorage.getProjectSections(projectId);
    }
    return invoke<Section[]>('get_project_sections', {projectId});
  },

  async updateSection(input: UpdateSectionInput): Promise<Section> {
    if (!isTauriRuntime()) {
      return webProjectStorage.updateSection(input);
    }
    return invoke<Section>('update_section', {input});
  },

  async deleteSection(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      webProjectStorage.deleteSection(id);
      return;
    }
    return invoke<void>('delete_section', {id});
  },

  async reorderSections(input: ReorderSectionsInput): Promise<void> {
    if (!isTauriRuntime()) {
      webProjectStorage.reorderSections(input);
      return;
    }
    return invoke<void>('reorder_sections', {input});
  },
};

import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {webProjectStorage} from '@/features/projects/services/webProjectStorage';
import type {
  CreateProjectFromTemplateInput,
  Project,
  ProjectTemplate,
  SaveProjectAsTemplateInput,
} from '@/features/projects/types/project';

export const templateService = {
  async getProjectTemplates(): Promise<ProjectTemplate[]> {
    if (!isTauriRuntime()) {
      return webProjectStorage.getProjectTemplates();
    }
    return invoke<ProjectTemplate[]>('get_project_templates');
  },

  async createProjectFromTemplate(input: CreateProjectFromTemplateInput): Promise<Project> {
    if (!isTauriRuntime()) {
      return webProjectStorage.createProjectFromTemplate(input);
    }
    return invoke<Project>('create_project_from_template', {input});
  },

  async saveProjectAsTemplate(input: SaveProjectAsTemplateInput): Promise<ProjectTemplate> {
    if (!isTauriRuntime()) {
      return webProjectStorage.saveProjectAsTemplate(input);
    }
    return invoke<ProjectTemplate>('save_project_as_template', {input});
  },

  async deleteProjectTemplate(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      webProjectStorage.deleteProjectTemplate(id);
      return;
    }
    return invoke<void>('delete_project_template', {id});
  },
};

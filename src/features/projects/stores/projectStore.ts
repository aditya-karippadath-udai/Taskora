import {create} from 'zustand';
import {projectService} from '@/features/projects/services/projectService';
import {templateService} from '@/features/projects/services/templateService';
import type {
  CreateProjectFromTemplateInput,
  CreateProjectInput,
  CreateSectionInput,
  DeleteProjectMode,
  Project,
  ProjectStatistics,
  ProjectTemplate,
  SaveProjectAsTemplateInput,
  Section,
  UpdateProjectInput,
  UpdateSectionInput,
} from '@/features/projects/types/project';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {taskService} from '@/features/tasks/services/taskService';
import {
  recordProjectCreatedUndo,
  recordProjectDeletedUndo,
  recordProjectUpdatedUndo,
} from '@/features/undo/utils/undoRecorder';

interface ProjectStoreState {
  projects: Project[];
  favoriteProjects: Project[];
  recentProjects: Project[];
  archivedProjects: Project[];
  sectionsByProject: Record<string, Section[]>;
  statisticsByProject: Record<string, ProjectStatistics>;
  templates: ProjectTemplate[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;

  refreshProjects: () => Promise<void>;
  touchProjectAccess: (projectId: string) => Promise<void>;
  loadProjectDetails: (projectId: string) => Promise<{
    project: Project;
    sections: Section[];
    statistics: ProjectStatistics;
  }>;
  loadTemplates: () => Promise<ProjectTemplate[]>;

  createProject: (input: CreateProjectInput) => Promise<Project>;
  updateProject: (input: UpdateProjectInput) => Promise<Project>;
  archiveProject: (id: string) => Promise<Project>;
  restoreProject: (id: string) => Promise<Project>;
  deleteProject: (id: string, mode: DeleteProjectMode) => Promise<void>;
  permanentlyDeleteProject: (id: string) => Promise<void>;
  duplicateProject: (id: string) => Promise<Project>;
  reorderProjects: (projectIds: string[]) => Promise<void>;
  searchProjects: (query: string) => Promise<Project[]>;

  createSection: (input: CreateSectionInput) => Promise<Section>;
  updateSection: (input: UpdateSectionInput) => Promise<Section>;
  deleteSection: (id: string, projectId: string) => Promise<void>;
  reorderSections: (projectId: string, sectionIds: string[]) => Promise<void>;

  createProjectFromTemplate: (input: CreateProjectFromTemplateInput) => Promise<Project>;
  saveProjectAsTemplate: (input: SaveProjectAsTemplateInput) => Promise<ProjectTemplate>;
  deleteProjectTemplate: (id: string) => Promise<void>;
}

function getErrorMessage(error: unknown): string {
  if (typeof error === 'string') {
    return error;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred while managing projects.';
}

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  projects: [],
  favoriteProjects: [],
  recentProjects: [],
  archivedProjects: [],
  sectionsByProject: {},
  statisticsByProject: {},
  templates: [],
  isLoading: false,
  hasLoaded: false,
  error: null,

  refreshProjects: async () => {
    set({isLoading: true, error: null});
    try {
      const [projects, favoriteProjects, recentProjects, archivedProjects, templates] =
        await Promise.all([
          projectService.getProjects(),
          projectService.getFavoriteProjects(),
          projectService.getRecentProjects(6),
          projectService.getArchivedProjects(),
          templateService.getProjectTemplates(),
        ]);

      set({
        projects,
        favoriteProjects,
        recentProjects,
        archivedProjects,
        templates,
        isLoading: false,
        hasLoaded: true,
      });
    } catch (error) {
      set({isLoading: false, error: getErrorMessage(error)});
    }
  },

  touchProjectAccess: async (projectId) => {
    await projectService.touchProjectAccess(projectId);
    const recentProjects = await projectService.getRecentProjects(6);
    set({recentProjects});
  },

  loadProjectDetails: async (projectId) => {
    const [project, sections, statistics] = await Promise.all([
      projectService.getProject(projectId),
      projectService.getProjectSections(projectId),
      projectService.getProjectStatistics(projectId),
    ]);

    set((state) => ({
      sectionsByProject: {
        ...state.sectionsByProject,
        [projectId]: sections,
      },
      statisticsByProject: {
        ...state.statisticsByProject,
        [projectId]: statistics,
      },
    }));

    return {project, sections, statistics};
  },

  loadTemplates: async () => {
    const templates = await templateService.getProjectTemplates();
    set({templates});
    return templates;
  },

  createProject: async (input) => {
    const created = await projectService.createProject(input);
    recordProjectCreatedUndo(created);
    await get().refreshProjects();
    return created;
  },

  updateProject: async (input) => {
    const prev = await projectService.getProject(input.id).catch(() => null);
    const updated = await projectService.updateProject(input);
    if (prev) {
      recordProjectUpdatedUndo(prev, updated);
    }
    await get().refreshProjects();
    if (get().sectionsByProject[updated.id] || get().statisticsByProject[updated.id]) {
      await get().loadProjectDetails(updated.id);
    }
    return updated;
  },

  archiveProject: async (id) => {
    const archived = await projectService.archiveProject(id);
    await get().refreshProjects();
    return archived;
  },

  restoreProject: async (id) => {
    const restored = await projectService.restoreProject(id);
    await get().refreshProjects();
    return restored;
  },

  deleteProject: async (id, mode) => {
    const existing = await projectService.getProject(id).catch(() => null);
    const affectedTasks = existing
      ? (await taskService.getProjectTasks(id).catch(() => [])).map((t) => ({
          id: t.id,
          projectId: t.projectId,
          sectionId: t.sectionId,
        }))
      : [];
    await projectService.deleteProject(id, mode);
    if (existing) {
      recordProjectDeletedUndo(existing, mode, affectedTasks);
    }
    await Promise.all([get().refreshProjects(), useTaskStore.getState().refreshAllViews()]);
  },

  permanentlyDeleteProject: async (id) => {
    await projectService.permanentlyDeleteProject(id);
    await Promise.all([get().refreshProjects(), useTaskStore.getState().refreshAllViews()]);
  },

  duplicateProject: async (id) => {
    const duplicated = await projectService.duplicateProject(id);
    await Promise.all([get().refreshProjects(), useTaskStore.getState().refreshAllViews()]);
    return duplicated;
  },

  reorderProjects: async (projectIds) => {
    await projectService.reorderProjects({projectIds});
    await get().refreshProjects();
  },

  searchProjects: async (query) => {
    return projectService.searchProjects(query);
  },

  createSection: async (input) => {
    const section = await projectService.createSection(input);
    const sections = await projectService.getProjectSections(input.projectId);
    set((state) => ({
      sectionsByProject: {
        ...state.sectionsByProject,
        [input.projectId]: sections,
      },
    }));
    return section;
  },

  updateSection: async (input) => {
    const updated = await projectService.updateSection(input);
    const sections = await projectService.getProjectSections(updated.projectId);
    set((state) => ({
      sectionsByProject: {
        ...state.sectionsByProject,
        [updated.projectId]: sections,
      },
    }));
    return updated;
  },

  deleteSection: async (id, projectId) => {
    await projectService.deleteSection(id);
    await Promise.all([
      get().loadProjectDetails(projectId),
      useTaskStore.getState().loadProjectTasks(projectId),
      useTaskStore.getState().refreshAllViews(),
    ]);
  },

  reorderSections: async (projectId, sectionIds) => {
    await projectService.reorderSections({projectId, sectionIds});
    const sections = await projectService.getProjectSections(projectId);
    set((state) => ({
      sectionsByProject: {
        ...state.sectionsByProject,
        [projectId]: sections,
      },
    }));
  },

  createProjectFromTemplate: async (input) => {
    const project = await templateService.createProjectFromTemplate(input);
    await get().refreshProjects();
    await get().loadProjectDetails(project.id);
    return project;
  },

  saveProjectAsTemplate: async (input) => {
    const template = await templateService.saveProjectAsTemplate(input);
    await get().loadTemplates();
    return template;
  },

  deleteProjectTemplate: async (id) => {
    await templateService.deleteProjectTemplate(id);
    await get().loadTemplates();
  },
}));

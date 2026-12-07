import type {
  CreateProjectFromTemplateInput,
  CreateProjectInput,
  CreateSectionInput,
  DeleteProjectMode,
  Project,
  ProjectStatistics,
  ProjectTemplate,
  ReorderProjectsInput,
  ReorderSectionsInput,
  SaveProjectAsTemplateInput,
  Section,
  UpdateProjectInput,
  UpdateSectionInput,
} from '@/features/projects/types/project';
import {
  validateHexColor,
  validateProjectName,
  validateSectionName,
} from '@/features/projects/utils/projectMeta';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import type {Task} from '@/features/tasks/types/task';
import {
  hydrateProject,
  hydrateSection,
  readProjects,
  readSections,
  readTaskLabelLinks,
  readTasks,
  readTemplates,
  writeProjects,
  writeSections,
  writeTaskLabelLinks,
  writeTasks,
  writeTemplates,
} from '@/services/webStorageCore';

function projectNameExists(projects: Project[], name: string, excludeId?: string): boolean {
  const lower = name.toLowerCase();
  return projects.some(
    (p) => p.deletedAt === null && p.id !== excludeId && p.name.toLowerCase() === lower,
  );
}

function nextProjectPosition(projects: Project[]): number {
  const active = projects.filter((p) => p.deletedAt === null && !p.isArchived);
  return active.length > 0 ? Math.max(...active.map((p) => p.position)) + 1 : 0;
}

export const webProjectStorage = {
  createProject(input: CreateProjectInput): Project {
    const projects = readProjects();
    const name = validateProjectName(input.name);
    if (projectNameExists(projects, name)) {
      throw new Error(`A project named "${name}" already exists.`);
    }

    const color = validateHexColor(input.color);
    const icon = input.icon?.trim() || 'folder';
    const description = input.description?.trim() || null;
    const now = new Date().toISOString();

    const project: Project = {
      id: crypto.randomUUID(),
      name,
      description,
      icon,
      color,
      isFavorite: Boolean(input.isFavorite),
      isArchived: false,
      viewType: input.viewType ?? 'list',
      position: nextProjectPosition(projects),
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      deletedAt: null,
      lastAccessedAt: now,
      taskCount: 0,
      completedTaskCount: 0,
    };

    projects.push(project);
    writeProjects(projects);
    return hydrateProject(project, readTasks());
  },

  getProjects(): Project[] {
    const tasks = readTasks();
    return readProjects()
      .filter((p) => p.deletedAt === null && !p.isArchived)
      .sort((a, b) => a.position - b.position)
      .map((p) => hydrateProject(p, tasks));
  },

  getFavoriteProjects(): Project[] {
    const tasks = readTasks();
    return readProjects()
      .filter((p) => p.deletedAt === null && !p.isArchived && p.isFavorite)
      .sort((a, b) => a.position - b.position)
      .map((p) => hydrateProject(p, tasks));
  },

  getArchivedProjects(): Project[] {
    const tasks = readTasks();
    return readProjects()
      .filter((p) => p.deletedAt === null && p.isArchived)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((p) => hydrateProject(p, tasks));
  },

  getProject(id: string): Project {
    const found = readProjects().find((p) => p.id === id && p.deletedAt === null);
    if (!found) {
      throw new Error('Project not found.');
    }
    return hydrateProject(found, readTasks());
  },

  getRecentProjects(limit: number = 6): Project[] {
    const tasks = readTasks();
    return readProjects()
      .filter((p) => p.deletedAt === null && !p.isArchived)
      .sort((a, b) => {
        const aTime = a.lastAccessedAt ?? a.updatedAt;
        const bTime = b.lastAccessedAt ?? b.updatedAt;
        return bTime.localeCompare(aTime) || a.position - b.position;
      })
      .slice(0, Math.max(1, limit))
      .map((p) => hydrateProject(p, tasks));
  },

  touchProjectAccess(projectId: string): void {
    const projects = readProjects();
    const idx = projects.findIndex((p) => p.id === projectId && p.deletedAt === null);
    if (idx === -1) {
      return;
    }
    projects[idx] = {
      ...projects[idx],
      lastAccessedAt: new Date().toISOString(),
    };
    writeProjects(projects);
  },

  updateProject(input: UpdateProjectInput): Project {
    const projects = readProjects();
    const index = projects.findIndex((p) => p.id === input.id && p.deletedAt === null);
    if (index === -1) {
      throw new Error('Project not found.');
    }

    const existing = {...projects[index]};
    if (input.name !== undefined) {
      const nextName = validateProjectName(input.name);
      if (projectNameExists(projects, nextName, existing.id)) {
        throw new Error(`A project named "${nextName}" already exists.`);
      }
      existing.name = nextName;
    }
    if (input.description !== undefined) {
      existing.description = input.description?.trim() || null;
    }
    if (input.icon !== undefined) {
      existing.icon = input.icon.trim() || 'folder';
    }
    if (input.color !== undefined) {
      existing.color = validateHexColor(input.color);
    }
    if (input.isFavorite !== undefined) {
      existing.isFavorite = input.isFavorite;
    }
    if (input.viewType !== undefined) {
      existing.viewType = input.viewType;
    }

    existing.updatedAt = new Date().toISOString();
    projects[index] = existing;
    writeProjects(projects);
    return hydrateProject(existing, readTasks());
  },

  archiveProject(id: string): Project {
    const projects = readProjects();
    const index = projects.findIndex((p) => p.id === id && p.deletedAt === null);
    if (index === -1) {
      throw new Error('Project not found.');
    }
    const updated: Project = {
      ...projects[index],
      isArchived: true,
      isFavorite: false,
      updatedAt: new Date().toISOString(),
    };
    projects[index] = updated;
    writeProjects(projects);
    return hydrateProject(updated, readTasks());
  },

  restoreProject(id: string): Project {
    const projects = readProjects();
    const index = projects.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new Error('Project not found.');
    }
    const updated: Project = {
      ...projects[index],
      isArchived: false,
      deletedAt: null,
      position: nextProjectPosition(projects),
      updatedAt: new Date().toISOString(),
    };
    projects[index] = updated;
    writeProjects(projects);
    return hydrateProject(updated, readTasks());
  },

  deleteProject(id: string, mode: DeleteProjectMode): void {
    const projects = readProjects();
    const index = projects.findIndex((p) => p.id === id && p.deletedAt === null);
    if (index === -1) {
      throw new Error('Project not found.');
    }

    const now = new Date().toISOString();
    const tasks = readTasks();
    const nextTasks = tasks.map((t) => {
      if (t.projectId !== id) {
        return t;
      }
      if (mode === 'move_to_inbox') {
        return {...t, projectId: null, sectionId: null, updatedAt: now};
      }
      return t.deletedAt === null ? {...t, deletedAt: now, updatedAt: now} : t;
    });
    writeTasks(nextTasks);

    projects[index] = {
      ...projects[index],
      isFavorite: false,
      deletedAt: now,
      updatedAt: now,
    };
    writeProjects(projects);
  },

  permanentlyDeleteProject(id: string): void {
    const projects = readProjects();
    if (!projects.some((p) => p.id === id)) {
      throw new Error('Project not found.');
    }
    const now = new Date().toISOString();
    writeTasks(
      readTasks().map((t) =>
        t.projectId === id ? {...t, projectId: null, sectionId: null, updatedAt: now} : t,
      ),
    );
    writeSections(readSections().filter((s) => s.projectId !== id));
    writeProjects(projects.filter((p) => p.id !== id));
  },

  duplicateProject(id: string): Project {
    const projects = readProjects();
    const source = projects.find((p) => p.id === id && p.deletedAt === null);
    if (!source) {
      throw new Error('Project not found.');
    }

    let copyName = `${source.name} (Copy)`;
    let suffix = 2;
    while (projectNameExists(projects, copyName)) {
      copyName = `${source.name} (Copy ${suffix})`;
      suffix += 1;
    }

    const now = new Date().toISOString();
    const newProjectId = crypto.randomUUID();
    const clonedProject: Project = {
      ...source,
      id: newProjectId,
      name: copyName,
      isFavorite: false,
      isArchived: false,
      position: nextProjectPosition(projects),
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      deletedAt: null,
      lastAccessedAt: now,
      taskCount: 0,
      completedTaskCount: 0,
    };
    projects.push(clonedProject);
    writeProjects(projects);

    const sections = readSections();
    const sourceSections = sections
      .filter((s) => s.projectId === source.id)
      .sort((a, b) => a.position - b.position);
    const sectionMap = new Map<string, string>();
    const newSections: Section[] = sourceSections.map((sec) => {
      const newSecId = crypto.randomUUID();
      sectionMap.set(sec.id, newSecId);
      return {
        ...sec,
        id: newSecId,
        projectId: newProjectId,
        createdAt: now,
        updatedAt: now,
        taskCount: 0,
      };
    });
    writeSections([...sections, ...newSections]);

    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const addedLinks: typeof links = [];
    const addedTasks: Task[] = [];

    const cloneTree = (src: Task, newParentId: string | null, mappedSectionId: string | null) => {
      const copyId = crypto.randomUUID();
      addedTasks.push({
        ...src,
        id: copyId,
        status: 'todo',
        actualDuration: 0,
        parentTaskId: newParentId,
        projectId: newProjectId,
        sectionId: mappedSectionId,
        isArchived: false,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
        deletedAt: null,
        subtaskCount: 0,
        completedSubtaskCount: 0,
        labels: [],
      });
      links
        .filter((link) => link.taskId === src.id)
        .forEach((link) => {
          addedLinks.push({taskId: copyId, labelId: link.labelId, createdAt: now});
        });

      tasks
        .filter((t) => t.parentTaskId === src.id && t.deletedAt === null)
        .forEach((child) => cloneTree(child, copyId, mappedSectionId));
    };

    tasks
      .filter((t) => t.projectId === source.id && t.parentTaskId === null && t.deletedAt === null)
      .forEach((root) => {
        const mappedSectionId = root.sectionId ? (sectionMap.get(root.sectionId) ?? null) : null;
        cloneTree(root, null, mappedSectionId);
      });

    const allTasks = [...tasks, ...addedTasks];
    writeTasks(allTasks);
    if (addedLinks.length > 0) {
      writeTaskLabelLinks([...links, ...addedLinks]);
    }

    return hydrateProject(clonedProject, allTasks);
  },

  reorderProjects(input: ReorderProjectsInput): void {
    const projects = readProjects();
    const now = new Date().toISOString();
    const orderMap = new Map<string, number>();
    input.projectIds.forEach((id, idx) => orderMap.set(id, idx));

    const updated = projects.map((p) =>
      p.deletedAt === null && orderMap.has(p.id)
        ? {...p, position: orderMap.get(p.id)!, updatedAt: now}
        : p,
    );
    writeProjects(updated);
  },

  searchProjects(query: string): Project[] {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return [];
    }
    const tasks = readTasks();
    return readProjects()
      .filter(
        (p) =>
          p.deletedAt === null &&
          (p.name.toLowerCase().includes(trimmed) ||
            (p.description ?? '').toLowerCase().includes(trimmed)),
      )
      .sort((a, b) => Number(a.isArchived) - Number(b.isArchived) || a.position - b.position)
      .map((p) => hydrateProject(p, tasks));
  },

  getProjectStatistics(projectId: string): ProjectStatistics {
    const projects = readProjects();
    const project = projects.find((p) => p.id === projectId && p.deletedAt === null);
    if (!project) {
      throw new Error('Project not found.');
    }
    const todayYmd = getLocalTodayYmd();
    const projectRoots = readTasks().filter(
      (t) => t.projectId === projectId && t.deletedAt === null && t.parentTaskId === null,
    );
    const totalTasks = projectRoots.length;
    const completedTasks = projectRoots.filter((t) => t.status === 'completed').length;
    const remainingTasks = Math.max(totalTasks - completedTasks, 0);
    const overdueTasks = projectRoots.filter(
      (t) => t.status === 'todo' && t.dueDate !== null && t.dueDate < todayYmd,
    ).length;
    const completionPercentage =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return {
      projectId,
      totalTasks,
      completedTasks,
      remainingTasks,
      overdueTasks,
      completionPercentage,
    };
  },

  createSection(input: CreateSectionInput): Section {
    const project = readProjects().find((p) => p.id === input.projectId && p.deletedAt === null);
    if (!project) {
      throw new Error('Project not found.');
    }
    const name = validateSectionName(input.name);
    const sections = readSections();
    const siblings = sections.filter((s) => s.projectId === input.projectId);
    const position = siblings.length > 0 ? Math.max(...siblings.map((s) => s.position)) + 1 : 0;
    const now = new Date().toISOString();

    const section: Section = {
      id: crypto.randomUUID(),
      projectId: input.projectId,
      name,
      position,
      isCollapsed: false,
      createdAt: now,
      updatedAt: now,
      taskCount: 0,
    };
    sections.push(section);
    writeSections(sections);
    return hydrateSection(section, readTasks());
  },

  getProjectSections(projectId: string): Section[] {
    const project = readProjects().find((p) => p.id === projectId && p.deletedAt === null);
    if (!project) {
      throw new Error('Project not found.');
    }
    const tasks = readTasks();
    return readSections()
      .filter((s) => s.projectId === projectId)
      .sort((a, b) => a.position - b.position)
      .map((s) => hydrateSection(s, tasks));
  },

  updateSection(input: UpdateSectionInput): Section {
    const sections = readSections();
    const index = sections.findIndex((s) => s.id === input.id);
    if (index === -1) {
      throw new Error('Section not found.');
    }
    const existing = {...sections[index]};
    if (input.name !== undefined) {
      existing.name = validateSectionName(input.name);
    }
    if (input.isCollapsed !== undefined) {
      existing.isCollapsed = input.isCollapsed;
    }
    existing.updatedAt = new Date().toISOString();
    sections[index] = existing;
    writeSections(sections);
    return hydrateSection(existing, readTasks());
  },

  deleteSection(id: string): void {
    const sections = readSections();
    if (!sections.some((s) => s.id === id)) {
      throw new Error('Section not found.');
    }
    const now = new Date().toISOString();
    writeTasks(
      readTasks().map((t) => (t.sectionId === id ? {...t, sectionId: null, updatedAt: now} : t)),
    );
    writeSections(sections.filter((s) => s.id !== id));
  },

  reorderSections(input: ReorderSectionsInput): void {
    const sections = readSections();
    const now = new Date().toISOString();
    const orderMap = new Map<string, number>();
    input.sectionIds.forEach((id, idx) => orderMap.set(id, idx));

    const updated = sections.map((s) =>
      s.projectId === input.projectId && orderMap.has(s.id)
        ? {...s, position: orderMap.get(s.id)!, updatedAt: now}
        : s,
    );
    writeSections(updated);
  },

  getProjectTemplates(): ProjectTemplate[] {
    return readTemplates().sort(
      (a, b) => Number(b.isBuiltin) - Number(a.isBuiltin) || a.createdAt.localeCompare(b.createdAt),
    );
  },

  createProjectFromTemplate(input: CreateProjectFromTemplateInput): Project {
    const template = readTemplates().find((tpl) => tpl.id === input.templateId);
    if (!template) {
      throw new Error('Template not found.');
    }

    const project = this.createProject({
      name: input.name ?? template.name,
      description: input.description !== undefined ? input.description : template.description,
      icon: input.icon ?? template.icon,
      color: input.color ?? template.color,
      isFavorite: input.isFavorite ?? false,
      viewType: input.viewType ?? template.viewType,
    });

    for (const secName of template.sections) {
      if (secName.trim()) {
        this.createSection({projectId: project.id, name: secName});
      }
    }

    return this.getProject(project.id);
  },

  saveProjectAsTemplate(input: SaveProjectAsTemplateInput): ProjectTemplate {
    const project = this.getProject(input.projectId);
    const name = validateProjectName(input.name);
    const sections = this.getProjectSections(project.id).map((s) => s.name);
    const now = new Date().toISOString();

    const template: ProjectTemplate = {
      id: crypto.randomUUID(),
      name,
      description: input.description?.trim() || project.description,
      icon: project.icon,
      color: project.color,
      viewType: project.viewType,
      sections,
      isBuiltin: false,
      createdAt: now,
      updatedAt: now,
    };

    const templates = readTemplates();
    templates.push(template);
    writeTemplates(templates);
    return template;
  },

  deleteProjectTemplate(id: string): void {
    const templates = readTemplates();
    const target = templates.find((tpl) => tpl.id === id);
    if (!target) {
      throw new Error('Template not found.');
    }
    if (target.isBuiltin) {
      throw new Error('Built-in templates cannot be deleted.');
    }
    writeTemplates(templates.filter((tpl) => tpl.id !== id));
  },
};

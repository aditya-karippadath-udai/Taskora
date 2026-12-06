import {beforeEach, describe, expect, it} from 'vitest';
import {webTaskStorage} from '@/features/tasks/services/webTaskStorage';
import {webProjectStorage} from '@/features/projects/services/webProjectStorage';
import {webLabelStorage} from '@/features/labels/services/webLabelStorage';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {addDaysLocalYmd} from '@/features/tasks/utils/taskValidation';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('Taskora Phase 3 Projects, Sections, Labels & Templates', () => {
  beforeEach(() => {
    const memoryStorage = new MemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: {localStorage: memoryStorage},
      writable: true,
      configurable: true,
    });
  });

  it('supports project CRUD, duplicate case-insensitive rejection, archiving, restore, and reordering', () => {
    const p1 = webProjectStorage.createProject({
      name: '  Product Launch  ',
      description: 'Q2 release milestones',
      icon: 'rocket',
      color: '#3B82F6',
      isFavorite: true,
      viewType: 'board',
    });

    expect(p1.name).toBe('Product Launch');
    expect(p1.viewType).toBe('board');
    expect(p1.isFavorite).toBe(true);

    // Duplicate case-insensitive check
    expect(() => webProjectStorage.createProject({name: 'product launch'})).toThrow();
    expect(() => webProjectStorage.createProject({name: '   '})).toThrow();

    const p2 = webProjectStorage.createProject({name: 'Engineering Ops'});
    expect(webProjectStorage.getProjects().map((p) => p.id)).toEqual([p1.id, p2.id]);
    expect(webProjectStorage.getFavoriteProjects().map((p) => p.id)).toEqual([p1.id]);

    // Reorder projects
    webProjectStorage.reorderProjects({projectIds: [p2.id, p1.id]});
    expect(webProjectStorage.getProjects().map((p) => p.id)).toEqual([p2.id, p1.id]);

    // Archive and restore
    const archived = webProjectStorage.archiveProject(p1.id);
    expect(archived.isArchived).toBe(true);
    expect(archived.isFavorite).toBe(false);
    expect(webProjectStorage.getProjects().map((p) => p.id)).toEqual([p2.id]);
    expect(webProjectStorage.getArchivedProjects().map((p) => p.id)).toEqual([p1.id]);

    const restored = webProjectStorage.restoreProject(p1.id);
    expect(restored.isArchived).toBe(false);
    expect(webProjectStorage.getProjects()).toHaveLength(2);
  });

  it('deletes projects safely via Option A (move_to_inbox) and Option B (soft_delete_tasks)', () => {
    const projA = webProjectStorage.createProject({name: 'Alpha'});
    const secA = webProjectStorage.createSection({projectId: projA.id, name: 'Phase 1'});
    const taskA = webTaskStorage.createTask({
      title: 'Alpha task',
      projectId: projA.id,
      sectionId: secA.id,
    });

    // Option A: Move to Inbox
    webProjectStorage.deleteProject(projA.id, 'move_to_inbox');
    const movedTaskA = webTaskStorage.getTask(taskA.id);
    expect(movedTaskA.projectId).toBeNull();
    expect(movedTaskA.sectionId).toBeNull();
    expect(movedTaskA.deletedAt).toBeNull();
    expect(webTaskStorage.getInboxTasks().map((t) => t.id)).toContain(taskA.id);

    // Option B: Soft delete tasks
    const projB = webProjectStorage.createProject({name: 'Beta'});
    const taskB = webTaskStorage.createTask({title: 'Beta task', projectId: projB.id});
    webProjectStorage.deleteProject(projB.id, 'soft_delete_tasks');

    expect(webTaskStorage.getTask(taskB.id).deletedAt).not.toBeNull();
    expect(webTaskStorage.getDeletedTasks().map((t) => t.id)).toContain(taskB.id);

    // Restoring task whose project was deleted moves it safely to Inbox
    const restoredB = webTaskStorage.restoreTask(taskB.id);
    expect(restoredB.deletedAt).toBeNull();
    expect(restoredB.projectId).toBeNull();
  });

  it('manages sections, prevents cross-project section mismatches, and preserves tasks when deleting a section', () => {
    const p1 = webProjectStorage.createProject({name: 'Project One'});
    const p2 = webProjectStorage.createProject({name: 'Project Two'});

    const s1 = webProjectStorage.createSection({projectId: p1.id, name: 'Backlog'});
    const s2 = webProjectStorage.createSection({projectId: p1.id, name: 'Active'});
    const sOther = webProjectStorage.createSection({projectId: p2.id, name: 'Other'});

    webProjectStorage.reorderSections({projectId: p1.id, sectionIds: [s2.id, s1.id]});
    expect(webProjectStorage.getProjectSections(p1.id).map((s) => s.id)).toEqual([s2.id, s1.id]);

    // Cross-project section assignment rejection
    expect(() =>
      webTaskStorage.createTask({title: 'Mismatch', projectId: p1.id, sectionId: sOther.id}),
    ).toThrow();

    const task = webTaskStorage.createTask({
      title: 'Sectioned work',
      projectId: p1.id,
      sectionId: s1.id,
    });
    expect(webTaskStorage.getSectionTasks(s1.id).map((t) => t.id)).toEqual([task.id]);

    // Move task to another section in same project
    const moved = webTaskStorage.moveTaskToSection(task.id, s2.id);
    expect(moved.sectionId).toBe(s2.id);

    // Deleting a section keeps tasks in the project as Unsectioned
    webProjectStorage.deleteSection(s2.id);
    const afterSecDelete = webTaskStorage.getTask(task.id);
    expect(afterSecDelete.projectId).toBe(p1.id);
    expect(afterSecDelete.sectionId).toBeNull();
  });

  it('duplicates a project with sections, tasks, subtasks, and labels while resetting completion', () => {
    const label = webLabelStorage.createLabel({name: 'Backend', color: '#8B5CF6'});
    const source = webProjectStorage.createProject({name: 'Core Platform', viewType: 'table'});
    const sec = webProjectStorage.createSection({projectId: source.id, name: 'API'});
    const rootTask = webTaskStorage.createTask({
      title: 'Implement auth',
      projectId: source.id,
      sectionId: sec.id,
      subtasks: ['Write tests'],
      labelIds: [label.id],
    });
    webTaskStorage.completeTask(rootTask.id);

    const copy = webProjectStorage.duplicateProject(source.id);
    expect(copy.name).toBe('Core Platform (Copy)');
    expect(copy.viewType).toBe('table');

    const copySections = webProjectStorage.getProjectSections(copy.id);
    expect(copySections).toHaveLength(1);
    expect(copySections[0].name).toBe('API');

    const copyTasks = webTaskStorage.getProjectTasks(copy.id);
    expect(copyTasks).toHaveLength(1);
    expect(copyTasks[0].status).toBe('todo');
    expect(copyTasks[0].completedAt).toBeNull();
    expect(copyTasks[0].sectionId).toBe(copySections[0].id);
    expect(copyTasks[0].subtaskCount).toBe(1);
    expect(copyTasks[0].labels.map((l) => l.id)).toEqual([label.id]);
  });

  it('handles global labels, uniqueness, task filtering, and cleanup on label delete', () => {
    const l1 = webLabelStorage.createLabel({name: 'Deep Work', color: '#3B82F6'});
    const l2 = webLabelStorage.createLabel({name: 'Urgent', color: '#EF4444'});
    expect(() => webLabelStorage.createLabel({name: 'deep work'})).toThrow();

    const task = webTaskStorage.createTask({
      title: 'Refactor query engine',
      labelIds: [l1.id],
    });
    expect(task.labels.map((l) => l.id)).toEqual([l1.id]);

    const attached = webLabelStorage.assignLabelToTask(task.id, l2.id);
    expect(attached.labels).toHaveLength(2);
    expect(webLabelStorage.getTasksByLabel(l2.id).map((t) => t.id)).toEqual([task.id]);

    const detached = webLabelStorage.removeLabelFromTask(task.id, l1.id);
    expect(detached.labels.map((l) => l.id)).toEqual([l2.id]);

    webLabelStorage.deleteLabel(l2.id);
    expect(webTaskStorage.getTask(task.id).labels).toHaveLength(0);
  });

  it('supports built-in and custom project templates with built-in deletion protection', () => {
    const templates = webProjectStorage.getProjectTemplates();
    expect(templates.some((t) => t.id === 'tpl-software-dev' && t.isBuiltin)).toBe(true);
    expect(() => webProjectStorage.deleteProjectTemplate('tpl-software-dev')).toThrow();

    const created = webProjectStorage.createProjectFromTemplate({
      templateId: 'tpl-software-dev',
      name: 'Desktop App v3',
    });
    const sections = webProjectStorage.getProjectSections(created.id);
    expect(sections.map((s) => s.name)).toEqual([
      'Planning',
      'Backlog',
      'In Progress',
      'Testing',
      'Completed',
    ]);

    const customTpl = webProjectStorage.saveProjectAsTemplate({
      projectId: created.id,
      name: 'Engineering Blueprint',
    });
    expect(customTpl.isBuiltin).toBe(false);
    expect(customTpl.sections).toHaveLength(5);

    webProjectStorage.deleteProjectTemplate(customTpl.id);
    expect(webProjectStorage.getProjectTemplates().some((t) => t.id === customTpl.id)).toBe(false);
  });

  it('calculates project statistics accurately without double-counting subtasks and syncs stores', async () => {
    const emptyProj = webProjectStorage.createProject({name: 'Empty Project'});
    expect(webProjectStorage.getProjectStatistics(emptyProj.id)).toEqual({
      projectId: emptyProj.id,
      totalTasks: 0,
      completedTasks: 0,
      remainingTasks: 0,
      overdueTasks: 0,
      completionPercentage: 0,
    });

    const proj = webProjectStorage.createProject({name: 'Metrics Check'});
    const yesterday = addDaysLocalYmd(-1);
    const t1 = webTaskStorage.createTask({
      title: 'Root 1',
      projectId: proj.id,
      dueDate: yesterday,
      subtasks: ['Sub 1', 'Sub 2'],
    });
    const t2 = webTaskStorage.createTask({
      title: 'Root 2',
      projectId: proj.id,
    });
    webTaskStorage.completeTask(t2.id);

    const stats = webProjectStorage.getProjectStatistics(proj.id);
    expect(stats.totalTasks).toBe(2);
    expect(stats.completedTasks).toBe(1);
    expect(stats.remainingTasks).toBe(1);
    expect(stats.overdueTasks).toBe(1);
    expect(stats.completionPercentage).toBe(50);

    // Store synchronization check
    await useProjectStore.getState().refreshProjects();
    await useLabelStore.getState().refreshLabels();
    await useTaskStore.getState().loadProjectTasks(proj.id);
    await useProjectStore.getState().loadProjectDetails(proj.id);

    expect(useProjectStore.getState().projects.some((p) => p.id === proj.id)).toBe(true);
    expect(useTaskStore.getState().projectTasksByProject[proj.id]?.map((t) => t.id)).toContain(
      t1.id,
    );
    expect(useProjectStore.getState().statisticsByProject[proj.id]?.completionPercentage).toBe(50);
  });
});

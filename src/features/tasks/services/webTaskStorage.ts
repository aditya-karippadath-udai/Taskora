import type {
  CreateSubtaskInput,
  CreateTaskInput,
  ReorderTasksInput,
  SearchTasksResponse,
  Task,
  TaskActivity,
  TodayTasksResponse,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '@/features/tasks/types/task';
import {
  getLocalTodayYmd,
  validateDateString,
  validateDuration,
  validatePriority,
  validateTaskTitle,
  validateTimeString,
} from '@/features/tasks/utils/taskValidation';
import {
  addActivity,
  collectDescendantIds,
  hydrateTask,
  readActivities,
  readLabels,
  readProjects,
  readSections,
  readTaskLabelLinks,
  readTasks,
  validateProjectAndSectionScope,
  writeActivities,
  writeTaskLabelLinks,
  writeTasks,
} from '@/services/webStorageCore';

function validateParentRelation(tasks: Task[], taskId: string | null, parentId: string): void {
  if (taskId && taskId === parentId) {
    throw new Error('A task cannot be its own parent.');
  }
  const parent = tasks.find((t) => t.id === parentId);
  if (!parent) {
    throw new Error('Parent task not found.');
  }
  if (parent.deletedAt !== null) {
    throw new Error('Cannot attach a subtask to a deleted parent task.');
  }

  let cursor: string | null = parentId;
  let guard = 0;
  while (cursor && guard < 64) {
    guard += 1;
    if (taskId && cursor === taskId) {
      throw new Error('Circular parent relationship detected.');
    }
    const found = tasks.find((t) => t.id === cursor);
    cursor = found?.parentTaskId ?? null;
  }
}

function syncTaskLabelsWeb(taskId: string, labelIds: string[], now: string): void {
  const labels = readLabels();
  const labelSet = new Set(labels.map((l) => l.id));
  const cleanIds: string[] = [];
  for (const rawId of labelIds) {
    const trimmed = rawId.trim();
    if (!trimmed) {
      continue;
    }
    if (!labelSet.has(trimmed)) {
      throw new Error('Selected label not found.');
    }
    if (!cleanIds.includes(trimmed)) {
      cleanIds.push(trimmed);
    }
  }

  const remaining = readTaskLabelLinks().filter((link) => link.taskId !== taskId);
  const nextLinks = [
    ...remaining,
    ...cleanIds.map((labelId) => ({taskId, labelId, createdAt: now})),
  ];
  writeTaskLabelLinks(nextLinks);
}

export const webTaskStorage = {
  createTask(input: CreateTaskInput): Task {
    const tasks = readTasks();
    const title = validateTaskTitle(input.title);
    const priority = validatePriority(input.priority ?? 4);
    const dueDate = validateDateString(input.dueDate, 'Due date');
    const dueTime = validateTimeString(input.dueTime);
    const deadline = validateDateString(input.deadline, 'Deadline');
    const estimatedDuration = validateDuration(input.estimatedDuration);
    const parentTaskId = input.parentTaskId?.trim() || null;

    let projectId = input.projectId?.trim() || null;
    let sectionId = input.sectionId?.trim() || null;

    if (parentTaskId) {
      validateParentRelation(tasks, null, parentTaskId);
      if (!projectId) {
        const parent = tasks.find((t) => t.id === parentTaskId);
        if (parent) {
          projectId = parent.projectId;
          sectionId = parent.sectionId;
        }
      }
    }

    validateProjectAndSectionScope(projectId, sectionId);

    const siblings = tasks.filter((t) => t.parentTaskId === parentTaskId && t.deletedAt === null);
    const nextPos = siblings.length > 0 ? Math.max(...siblings.map((s) => s.position)) + 1 : 0;

    const now = new Date().toISOString();
    const newTask: Task = {
      id: crypto.randomUUID(),
      title,
      description: input.description?.trim() || null,
      priority,
      status: 'todo',
      dueDate,
      dueTime,
      deadline,
      estimatedDuration,
      actualDuration: 0,
      parentTaskId,
      projectId,
      sectionId,
      position: nextPos,
      isFavorite: Boolean(input.isFavorite),
      isArchived: false,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      deletedAt: null,
      subtaskCount: 0,
      completedSubtaskCount: 0,
      labels: [],
    };

    tasks.push(newTask);
    addActivity(newTask.id, 'created', `Created task "${newTask.title}"`, now);

    if (input.labelIds) {
      syncTaskLabelsWeb(newTask.id, input.labelIds, now);
    }

    if (input.subtasks && input.subtasks.length > 0) {
      input.subtasks.forEach((rawSub, index) => {
        const subTitle = rawSub.trim();
        if (!subTitle) {
          return;
        }
        const subTask: Task = {
          id: crypto.randomUUID(),
          title: subTitle,
          description: null,
          priority: 4,
          status: 'todo',
          dueDate: null,
          dueTime: null,
          deadline: null,
          estimatedDuration: null,
          actualDuration: 0,
          parentTaskId: newTask.id,
          projectId: newTask.projectId,
          sectionId: newTask.sectionId,
          position: index,
          isFavorite: false,
          isArchived: false,
          createdAt: now,
          updatedAt: now,
          completedAt: null,
          deletedAt: null,
          subtaskCount: 0,
          completedSubtaskCount: 0,
          labels: [],
        };
        tasks.push(subTask);
        addActivity(subTask.id, 'created', `Created subtask "${subTask.title}"`, now);
      });
    }

    writeTasks(tasks);
    return hydrateTask(tasks, newTask);
  },

  getTask(id: string): Task {
    const tasks = readTasks();
    const found = tasks.find((t) => t.id === id);
    if (!found) {
      throw new Error('Task not found.');
    }
    return hydrateTask(tasks, found);
  },

  getAllTasks(): Task[] {
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    return tasks
      .filter((t) => t.deletedAt === null && t.parentTaskId === null)
      .sort((a, b) => a.position - b.position)
      .map((t) => hydrateTask(tasks, t, links, labels));
  },

  getInboxTasks(): Task[] {
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    return tasks
      .filter(
        (t) =>
          t.deletedAt === null &&
          t.parentTaskId === null &&
          t.projectId === null &&
          t.status === 'todo',
      )
      .sort((a, b) => a.position - b.position)
      .map((t) => hydrateTask(tasks, t, links, labels));
  },

  getProjectTasks(projectId: string): Task[] {
    const projects = readProjects();
    const project = projects.find((p) => p.id === projectId);
    if (!project || project.deletedAt !== null) {
      throw new Error('Project not found.');
    }
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    return tasks
      .filter((t) => t.deletedAt === null && t.parentTaskId === null && t.projectId === projectId)
      .sort((a, b) => a.position - b.position)
      .map((t) => hydrateTask(tasks, t, links, labels));
  },

  getSectionTasks(sectionId: string): Task[] {
    const sections = readSections();
    if (!sections.some((s) => s.id === sectionId)) {
      throw new Error('Section not found.');
    }
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    return tasks
      .filter((t) => t.deletedAt === null && t.parentTaskId === null && t.sectionId === sectionId)
      .sort((a, b) => a.position - b.position)
      .map((t) => hydrateTask(tasks, t, links, labels));
  },

  getTodayTasks(todayOverride?: string): TodayTasksResponse {
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    const todayYmd = todayOverride
      ? (validateDateString(todayOverride, 'Date') ?? getLocalTodayYmd())
      : getLocalTodayYmd();

    const roots = tasks.filter((t) => t.deletedAt === null && t.parentTaskId === null);

    const overdue = roots
      .filter((t) => t.status === 'todo' && t.dueDate !== null && t.dueDate < todayYmd)
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || a.priority - b.priority)
      .map((t) => hydrateTask(tasks, t, links, labels));

    const dueToday = roots
      .filter((t) => t.status === 'todo' && t.dueDate === todayYmd)
      .sort((a, b) => a.priority - b.priority || a.position - b.position)
      .map((t) => hydrateTask(tasks, t, links, labels));

    const completedToday = roots
      .filter((t) => {
        if (t.status !== 'completed') {
          return false;
        }
        if (t.dueDate === todayYmd) {
          return true;
        }
        if (t.completedAt) {
          return getLocalTodayYmd(new Date(t.completedAt)) === todayYmd;
        }
        return false;
      })
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
      .map((t) => hydrateTask(tasks, t, links, labels));

    return {overdue, dueToday, completedToday};
  },

  getAnytimeTasks(): Task[] {
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    return tasks
      .filter(
        (t) =>
          t.deletedAt === null &&
          t.parentTaskId === null &&
          t.status === 'todo' &&
          t.dueDate === null,
      )
      .sort((a, b) => a.position - b.position || a.priority - b.priority)
      .map((t) => hydrateTask(tasks, t, links, labels));
  },

  getCompletedTasks(): Task[] {
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    return tasks
      .filter((t) => t.deletedAt === null && t.parentTaskId === null && t.status === 'completed')
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
      .map((t) => hydrateTask(tasks, t, links, labels));
  },

  getDeletedTasks(): Task[] {
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    return tasks
      .filter((t) => {
        if (t.deletedAt === null) {
          return false;
        }
        if (!t.parentTaskId) {
          return true;
        }
        const parent = tasks.find((p) => p.id === t.parentTaskId);
        return !parent || parent.deletedAt === null;
      })
      .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''))
      .map((t) => hydrateTask(tasks, t, links, labels));
  },

  updateTask(input: UpdateTaskInput): Task {
    const tasks = readTasks();
    const index = tasks.findIndex((t) => t.id === input.id);
    if (index === -1) {
      throw new Error('Task not found.');
    }

    const existing = {...tasks[index]};
    const prevPriority = existing.priority;
    const prevDueDate = existing.dueDate;
    const prevProjectId = existing.projectId;

    if (input.title !== undefined) {
      existing.title = validateTaskTitle(input.title);
    }
    if (input.description !== undefined) {
      existing.description = input.description?.trim() || null;
    }
    if (input.priority !== undefined) {
      existing.priority = validatePriority(input.priority);
    }
    if (input.dueDate !== undefined) {
      existing.dueDate = validateDateString(input.dueDate, 'Due date');
    }
    if (input.dueTime !== undefined) {
      existing.dueTime = validateTimeString(input.dueTime);
    }
    if (input.deadline !== undefined) {
      existing.deadline = validateDateString(input.deadline, 'Deadline');
    }
    if (input.estimatedDuration !== undefined) {
      existing.estimatedDuration = validateDuration(input.estimatedDuration);
    }
    if (input.isFavorite !== undefined) {
      existing.isFavorite = input.isFavorite;
    }
    if (input.parentTaskId !== undefined) {
      const normalized = input.parentTaskId?.trim() || null;
      if (normalized) {
        validateParentRelation(tasks, existing.id, normalized);
      }
      existing.parentTaskId = normalized;
    }
    if (input.projectId !== undefined) {
      const nextProject = input.projectId?.trim() || null;
      if (nextProject !== existing.projectId && input.sectionId === undefined) {
        existing.sectionId = null;
      }
      existing.projectId = nextProject;
    }
    if (input.sectionId !== undefined) {
      existing.sectionId = input.sectionId?.trim() || null;
    }

    validateProjectAndSectionScope(existing.projectId, existing.sectionId);

    const now = new Date().toISOString();
    existing.updatedAt = now;

    let nextTasks = tasks.map((item, idx) => (idx === index ? existing : item));
    if (existing.projectId !== prevProjectId) {
      const descendants = new Set(collectDescendantIds(nextTasks, existing.id));
      nextTasks = nextTasks.map((item) =>
        descendants.has(item.id)
          ? {
              ...item,
              projectId: existing.projectId,
              sectionId: existing.sectionId,
              updatedAt: now,
            }
          : item,
      );
    }

    writeTasks(nextTasks);

    if (input.labelIds !== undefined) {
      syncTaskLabelsWeb(existing.id, input.labelIds, now);
    }

    if (existing.priority !== prevPriority) {
      addActivity(
        existing.id,
        'priority_changed',
        `Changed priority from P${prevPriority} to P${existing.priority}`,
        now,
      );
    }
    if (existing.dueDate !== prevDueDate) {
      addActivity(
        existing.id,
        'due_date_changed',
        `Updated due date to ${existing.dueDate ?? 'None'}`,
        now,
      );
    }
    if (existing.priority === prevPriority && existing.dueDate === prevDueDate) {
      addActivity(existing.id, 'updated', 'Updated task details', now);
    }

    return hydrateTask(nextTasks, existing);
  },

  moveTaskToProject(
    taskId: string,
    projectId: string | null,
    sectionId: string | null = null,
  ): Task {
    const tasks = readTasks();
    const target = tasks.find((t) => t.id === taskId);
    if (!target) {
      throw new Error('Task not found.');
    }
    if (target.deletedAt !== null) {
      throw new Error('Cannot move a deleted task. Restore it first.');
    }

    const nextProjectId = projectId?.trim() || null;
    const nextSectionId = nextProjectId ? sectionId?.trim() || null : null;
    validateProjectAndSectionScope(nextProjectId, nextSectionId);

    const treeIds = new Set([taskId, ...collectDescendantIds(tasks, taskId)]);
    const now = new Date().toISOString();

    const updated = tasks.map((t) =>
      treeIds.has(t.id)
        ? {...t, projectId: nextProjectId, sectionId: nextSectionId, updatedAt: now}
        : t,
    );
    writeTasks(updated);

    const destName = nextProjectId
      ? (readProjects().find((p) => p.id === nextProjectId)?.name ?? 'Project')
      : 'Inbox';
    addActivity(taskId, 'moved', `Moved task to ${destName}`, now);

    const fresh = updated.find((t) => t.id === taskId)!;
    return hydrateTask(updated, fresh);
  },

  moveTaskToSection(taskId: string, sectionId: string | null): Task {
    const tasks = readTasks();
    const target = tasks.find((t) => t.id === taskId);
    if (!target) {
      throw new Error('Task not found.');
    }
    if (target.deletedAt !== null) {
      throw new Error('Cannot move a deleted task. Restore it first.');
    }

    const nextSectionId = sectionId?.trim() || null;
    validateProjectAndSectionScope(target.projectId, nextSectionId);

    const treeIds = new Set([taskId, ...collectDescendantIds(tasks, taskId)]);
    const now = new Date().toISOString();

    const updated = tasks.map((t) =>
      treeIds.has(t.id) ? {...t, sectionId: nextSectionId, updatedAt: now} : t,
    );
    writeTasks(updated);
    addActivity(taskId, 'moved_section', 'Updated task section', now);

    const fresh = updated.find((t) => t.id === taskId)!;
    return hydrateTask(updated, fresh);
  },

  completeTask(id: string): Task {
    const tasks = readTasks();
    const index = tasks.findIndex((t) => t.id === id);
    if (index === -1) {
      throw new Error('Task not found.');
    }
    if (tasks[index].deletedAt !== null) {
      throw new Error('Cannot complete a deleted task. Restore it first.');
    }

    const now = new Date().toISOString();
    const updated: Task = {
      ...tasks[index],
      status: 'completed',
      completedAt: now,
      updatedAt: now,
    };
    tasks[index] = updated;
    writeTasks(tasks);
    addActivity(updated.id, 'completed', `Completed "${updated.title}"`, now);
    return hydrateTask(tasks, updated);
  },

  reopenTask(id: string): Task {
    const tasks = readTasks();
    const index = tasks.findIndex((t) => t.id === id);
    if (index === -1) {
      throw new Error('Task not found.');
    }

    const now = new Date().toISOString();
    const updated: Task = {
      ...tasks[index],
      status: 'todo',
      completedAt: null,
      updatedAt: now,
    };
    tasks[index] = updated;
    writeTasks(tasks);
    addActivity(updated.id, 'reopened', `Reopened "${updated.title}"`, now);
    return hydrateTask(tasks, updated);
  },

  deleteTask(id: string): void {
    const tasks = readTasks();
    const target = tasks.find((t) => t.id === id);
    if (!target) {
      throw new Error('Task not found.');
    }

    const ids = new Set([id, ...collectDescendantIds(tasks, id)]);
    const now = new Date().toISOString();

    const updated = tasks.map((t) =>
      ids.has(t.id) && t.deletedAt === null ? {...t, deletedAt: now, updatedAt: now} : t,
    );
    writeTasks(updated);
    addActivity(target.id, 'deleted', `Moved "${target.title}" to Trash`, now);
  },

  restoreTask(id: string): Task {
    const tasks = readTasks();
    const target = tasks.find((t) => t.id === id);
    if (!target) {
      throw new Error('Task not found.');
    }

    if (target.parentTaskId) {
      const parent = tasks.find((p) => p.id === target.parentTaskId);
      if (parent && parent.deletedAt !== null) {
        throw new Error('Restore the parent task to restore this subtask.');
      }
    }

    const ids = new Set([id, ...collectDescendantIds(tasks, id)]);
    const now = new Date().toISOString();

    const projects = readProjects();
    const sections = readSections();
    const targetProjectValid =
      target.projectId && projects.some((p) => p.id === target.projectId && p.deletedAt === null);
    const targetSectionValid =
      targetProjectValid &&
      target.sectionId &&
      sections.some((s) => s.id === target.sectionId && s.projectId === target.projectId);

    const updated = tasks.map((t) => {
      if (!ids.has(t.id)) {
        return t;
      }
      return {
        ...t,
        deletedAt: null,
        projectId: targetProjectValid ? t.projectId : null,
        sectionId: targetSectionValid ? t.sectionId : null,
        updatedAt: now,
      };
    });
    writeTasks(updated);
    addActivity(target.id, 'restored', `Restored "${target.title}" from Trash`, now);

    const restored = updated.find((t) => t.id === id)!;
    return hydrateTask(updated, restored);
  },

  permanentlyDeleteTask(id: string): void {
    const tasks = readTasks();
    const exists = tasks.some((t) => t.id === id);
    if (!exists) {
      throw new Error('Task not found.');
    }
    const ids = new Set([id, ...collectDescendantIds(tasks, id)]);
    writeTasks(tasks.filter((t) => !ids.has(t.id)));
    writeTaskLabelLinks(readTaskLabelLinks().filter((link) => !ids.has(link.taskId)));
    writeActivities(readActivities().filter((a) => !ids.has(a.taskId)));
  },

  createSubtask(input: CreateSubtaskInput): Task {
    return this.createTask({
      title: input.title,
      description: input.description,
      priority: input.priority,
      dueDate: input.dueDate,
      dueTime: input.dueTime,
      parentTaskId: input.parentTaskId,
      isFavorite: false,
    });
  },

  getSubtasks(parentTaskId: string): Task[] {
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    return tasks
      .filter((t) => t.deletedAt === null && t.parentTaskId === parentTaskId)
      .sort((a, b) => a.position - b.position)
      .map((t) => hydrateTask(tasks, t, links, labels));
  },

  updateSubtask(input: UpdateSubtaskInput): Task {
    return this.updateTask({
      id: input.id,
      title: input.title,
      description: input.description,
      priority: input.priority,
      dueDate: input.dueDate,
      dueTime: input.dueTime,
      isFavorite: input.isFavorite,
    });
  },

  reorderTasks(input: ReorderTasksInput): void {
    const tasks = readTasks();
    const parentId = input.parentTaskId ?? null;
    const now = new Date().toISOString();
    const orderMap = new Map<string, number>();
    input.taskIds.forEach((id, idx) => orderMap.set(id, idx));

    const updated = tasks.map((t) => {
      if (t.deletedAt === null && t.parentTaskId === parentId && orderMap.has(t.id)) {
        return {...t, position: orderMap.get(t.id)!, updatedAt: now};
      }
      return t;
    });
    writeTasks(updated);
  },

  searchTasks(query: string): SearchTasksResponse {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return {todo: [], completed: []};
    }

    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    const matched = tasks
      .filter(
        (t) =>
          t.deletedAt === null &&
          (t.title.toLowerCase().includes(trimmed) ||
            (t.description ?? '').toLowerCase().includes(trimmed)),
      )
      .map((t) => hydrateTask(tasks, t, links, labels));

    return {
      todo: matched.filter((t) => t.status === 'todo'),
      completed: matched.filter((t) => t.status === 'completed'),
    };
  },

  duplicateTask(id: string): Task {
    const tasks = readTasks();
    const source = tasks.find((t) => t.id === id);
    if (!source) {
      throw new Error('Task not found.');
    }

    const now = new Date().toISOString();
    const links = readTaskLabelLinks();
    const addedLinks: typeof links = [];

    const cloneRecursive = (src: Task, newParentId: string | null, isRoot: boolean): Task => {
      const siblings = tasks.filter((t) => t.parentTaskId === newParentId && t.deletedAt === null);
      const nextPos = isRoot
        ? siblings.length > 0
          ? Math.max(...siblings.map((s) => s.position)) + 1
          : 0
        : src.position;

      const copyId = crypto.randomUUID();
      const copy: Task = {
        ...src,
        id: copyId,
        title: isRoot ? `${src.title} (Copy)` : src.title,
        status: 'todo',
        actualDuration: 0,
        parentTaskId: newParentId,
        position: nextPos,
        isArchived: false,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
        deletedAt: null,
        subtaskCount: 0,
        completedSubtaskCount: 0,
        labels: [],
      };
      tasks.push(copy);

      links
        .filter((link) => link.taskId === src.id)
        .forEach((link) => {
          addedLinks.push({taskId: copyId, labelId: link.labelId, createdAt: now});
        });

      const children = tasks.filter((t) => t.parentTaskId === src.id && t.deletedAt === null);
      for (const child of children) {
        cloneRecursive(child, copy.id, false);
      }
      return copy;
    };

    const duplicatedRoot = cloneRecursive(source, source.parentTaskId, true);
    writeTasks(tasks);
    if (addedLinks.length > 0) {
      writeTaskLabelLinks([...links, ...addedLinks]);
    }
    addActivity(duplicatedRoot.id, 'created', `Duplicated from "${source.title}"`, now);
    return hydrateTask(tasks, duplicatedRoot);
  },

  getTaskActivity(taskId: string): TaskActivity[] {
    return readActivities().filter((a) => a.taskId === taskId);
  },
};

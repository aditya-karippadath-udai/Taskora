import type {
  BulkUpdateTasksInput,
  CompletedDateGroup,
  CreateSubtaskInput,
  CreateTaskInput,
  ReorderTasksInput,
  SearchTasksResponse,
  Task,
  TaskActivity,
  TaskViewPageResult,
  TaskViewQuery,
  TodayTasksResponse,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '@/features/tasks/types/task';
import {
  getCompletedDateGroup,
  getLocalTodayYmd,
  sortTasks,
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
  readTaskRecurrenceLinks,
  readTasks,
  validateProjectAndSectionScope,
  writeActivities,
  writeTaskLabelLinks,
  writeTaskRecurrenceLinks,
  writeTasks,
} from '@/services/webStorageCore';
import {
  cancelPendingRemindersForTaskWeb,
  createRemindersForTaskWeb,
  purgeRemindersForTasksWeb,
  recalculateRelativeRemindersForTaskWeb,
  sanitizeReminderTemplatesWeb,
  softDeleteRemindersForTaskWeb,
  utcNowIso,
} from '@/features/reminders/services/webReminderHelpers';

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

export function syncTaskLabelsWeb(taskId: string, labelIds: string[], now: string): void {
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

export function createTaskInternalWeb(
  input: CreateTaskInput,
  options?: {
    recurrenceRuleId?: string | null;
    occurrenceDate?: string | null;
    isRecurring?: boolean;
    now?: string;
  },
): Task {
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

  const now = options?.now ?? new Date().toISOString();
  const recurrenceRuleId = options?.recurrenceRuleId ?? null;
  const occurrenceDate = options?.occurrenceDate ?? null;
  const isRecurring = Boolean(options?.isRecurring);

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
    recurrenceRuleId,
    occurrenceDate,
    isRecurring,
    recurrenceSummary: null,
    isRecurrenceModified: false,
  };

  const reminderTemplates = input.reminders ? sanitizeReminderTemplatesWeb(input.reminders) : [];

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
        recurrenceRuleId: null,
        occurrenceDate: null,
        isRecurring: false,
        recurrenceSummary: null,
        isRecurrenceModified: false,
      };
      tasks.push(subTask);
      addActivity(subTask.id, 'created', `Created subtask "${subTask.title}"`, now);
    });
  }

  writeTasks(tasks);
  if (reminderTemplates.length > 0) {
    createRemindersForTaskWeb(newTask, reminderTemplates, utcNowIso());
  }
  return hydrateTask(tasks, newTask);
}

export const webTaskStorage = {
  createTask(input: CreateTaskInput): Task {
    return createTaskInternalWeb(input);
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
    const skippedTaskIds = new Set(
      readTaskRecurrenceLinks()
        .filter((l) => l.isSkipped)
        .map((l) => l.taskId),
    );
    return tasks
      .filter((t) => {
        if (t.deletedAt === null || skippedTaskIds.has(t.id)) {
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
    const prevDueTime = existing.dueTime;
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

    if (existing.dueDate !== prevDueDate || existing.dueTime !== prevDueTime) {
      recalculateRelativeRemindersForTaskWeb(existing, utcNowIso());
    }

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
    cancelPendingRemindersForTaskWeb(updated.id, utcNowIso());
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
    const remNow = utcNowIso();
    for (const delId of ids) {
      softDeleteRemindersForTaskWeb(delId, remNow);
    }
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
    writeTaskRecurrenceLinks(readTaskRecurrenceLinks().filter((link) => !ids.has(link.taskId)));
    writeActivities(readActivities().filter((a) => !ids.has(a.taskId)));
    purgeRemindersForTasksWeb(ids);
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
        recurrenceRuleId: null,
        occurrenceDate: null,
        isRecurring: false,
        recurrenceSummary: null,
        isRecurrenceModified: false,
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

  getTasksByDateRange(
    startDate: string,
    endDate: string,
    includeCompleted: boolean = true,
  ): Task[] {
    const start = validateDateString(startDate, 'Start date');
    const end = validateDateString(endDate, 'End date');
    if (!start || !end || end < start) {
      throw new Error('Invalid date range.');
    }
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    return tasks
      .filter(
        (t) =>
          t.deletedAt === null &&
          t.parentTaskId === null &&
          t.dueDate !== null &&
          t.dueDate >= start &&
          t.dueDate <= end &&
          (includeCompleted || t.status === 'todo'),
      )
      .sort(
        (a, b) =>
          (a.dueDate ?? '').localeCompare(b.dueDate ?? '') ||
          (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') ||
          a.priority - b.priority ||
          a.position - b.position,
      )
      .map((t) => hydrateTask(tasks, t, links, labels));
  },

  getUpcomingTasks(todayOverride?: string, limit: number = 500, offset: number = 0): Task[] {
    const todayYmd = todayOverride
      ? (validateDateString(todayOverride, 'Date') ?? getLocalTodayYmd())
      : getLocalTodayYmd();
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    return tasks
      .filter(
        (t) =>
          t.deletedAt === null &&
          t.parentTaskId === null &&
          t.status === 'todo' &&
          t.dueDate !== null &&
          t.dueDate >= todayYmd,
      )
      .sort(
        (a, b) =>
          (a.dueDate ?? '').localeCompare(b.dueDate ?? '') ||
          (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') ||
          a.priority - b.priority ||
          a.position - b.position,
      )
      .slice(offset, offset + limit)
      .map((t) => hydrateTask(tasks, t, links, labels));
  },

  getOverdueTasks(todayOverride?: string): Task[] {
    const todayYmd = todayOverride
      ? (validateDateString(todayOverride, 'Date') ?? getLocalTodayYmd())
      : getLocalTodayYmd();
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    return tasks
      .filter(
        (t) =>
          t.deletedAt === null &&
          t.parentTaskId === null &&
          t.status === 'todo' &&
          t.dueDate !== null &&
          t.dueDate < todayYmd,
      )
      .sort(
        (a, b) =>
          (a.dueDate ?? '').localeCompare(b.dueDate ?? '') ||
          a.priority - b.priority ||
          a.position - b.position,
      )
      .map((t) => hydrateTask(tasks, t, links, labels));
  },

  getCompletedTasksByDate(
    options: {
      limit?: number;
      offset?: number;
      dateGroup?: CompletedDateGroup | 'all';
      search?: string;
      todayDate?: string;
    } = {},
  ): TaskViewPageResult {
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    const searchTerm = options.search?.trim().toLowerCase() ?? '';
    const refNow = options.todayDate ? new Date(`${options.todayDate}T12:00:00`) : new Date();

    const filtered = tasks
      .filter((t) => t.deletedAt === null && t.parentTaskId === null && t.status === 'completed')
      .filter((t) => {
        if (options.dateGroup && options.dateGroup !== 'all') {
          if (getCompletedDateGroup(t.completedAt ?? t.updatedAt, refNow) !== options.dateGroup) {
            return false;
          }
        }
        if (searchTerm) {
          const hay = `${t.title} ${t.description ?? ''}`.toLowerCase();
          if (!hay.includes(searchTerm)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt));

    const limit = Math.max(1, Math.min(options.limit ?? 100, 500));
    const offset = Math.max(0, options.offset ?? 0);
    const slice = filtered
      .slice(offset, offset + limit)
      .map((t) => hydrateTask(tasks, t, links, labels));

    return {
      items: slice,
      totalCount: filtered.length,
      hasMore: offset + slice.length < filtered.length,
    };
  },

  getTaskViewData(query: TaskViewQuery = {}): TaskViewPageResult {
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();
    const projects = readProjects();
    const projectNamesById = Object.fromEntries(projects.map((p) => [p.id, p.name]));
    const todayYmd = query.todayDate
      ? (validateDateString(query.todayDate, 'Date') ?? getLocalTodayYmd())
      : getLocalTodayYmd();
    const searchTerm = query.search?.trim().toLowerCase() ?? '';

    const labelTaskSet = query.labelId
      ? new Set(links.filter((l) => l.labelId === query.labelId).map((l) => l.taskId))
      : null;

    let filtered = tasks
      .filter((t) => t.deletedAt === null && t.parentTaskId === null)
      .filter((t) => {
        if (query.scope === 'inbox' && t.projectId !== null) return false;
        if (query.scope === 'today' && !(t.dueDate !== null && t.dueDate <= todayYmd)) return false;
        if (query.scope === 'upcoming' && !(t.dueDate !== null && t.dueDate >= todayYmd)) {
          return false;
        }
        if (query.scope === 'anytime' && !(t.dueDate === null && t.status === 'todo')) return false;
        if (query.scope === 'completed' && t.status !== 'completed') return false;
        if (query.projectId && t.projectId !== query.projectId) return false;
        if (labelTaskSet && !labelTaskSet.has(t.id)) return false;
        if (query.status && t.status !== query.status) return false;
        if (!query.status && query.includeCompleted === false && t.status !== 'todo') return false;
        if (query.priority && t.priority !== query.priority) return false;
        if (searchTerm) {
          const hay = `${t.title} ${t.description ?? ''}`.toLowerCase();
          if (!hay.includes(searchTerm)) return false;
        }
        return true;
      })
      .map((t) => hydrateTask(tasks, t, links, labels));

    filtered = sortTasks(filtered, query.sortBy ?? 'manual', query.sortDirection ?? 'asc', {
      projectNamesById,
    });

    const limit = Math.max(1, Math.min(query.limit ?? 200, 1000));
    const offset = Math.max(0, query.offset ?? 0);
    const items = filtered.slice(offset, offset + limit);

    return {
      items,
      totalCount: filtered.length,
      hasMore: offset + items.length < filtered.length,
    };
  },

  bulkCompleteTasks(taskIds: string[], completed: boolean): Task[] {
    if (taskIds.length === 0) {
      return [];
    }
    const idSet = new Set(taskIds);
    const now = new Date().toISOString();
    const tasks = readTasks();
    const nextTasks = tasks.map((t) => {
      if (!idSet.has(t.id) || t.deletedAt !== null) {
        return t;
      }
      addActivity(
        t.id,
        completed ? 'completed' : 'reopened',
        completed ? `Completed "${t.title}"` : `Reopened "${t.title}"`,
        now,
      );
      return {
        ...t,
        status: completed ? ('completed' as const) : ('todo' as const),
        completedAt: completed ? now : null,
        updatedAt: now,
      };
    });
    writeTasks(nextTasks);
    if (completed) {
      const remNow = utcNowIso();
      for (const id of taskIds) {
        cancelPendingRemindersForTaskWeb(id, remNow);
      }
    }

    const links = readTaskLabelLinks();
    const labels = readLabels();
    return taskIds
      .map((id) => nextTasks.find((t) => t.id === id))
      .filter((t): t is Task => Boolean(t))
      .map((t) => hydrateTask(nextTasks, t, links, labels));
  },

  bulkUpdateTasks(input: BulkUpdateTasksInput): Task[] {
    if (input.taskIds.length === 0) {
      return [];
    }
    if (input.priority !== undefined) {
      validatePriority(input.priority);
    }
    const validatedDueDate =
      input.dueDate !== undefined ? validateDateString(input.dueDate, 'Due date') : undefined;
    const normalizedProjectId =
      input.projectId !== undefined ? input.projectId?.trim() || null : undefined;
    const normalizedSectionId =
      input.sectionId !== undefined ? input.sectionId?.trim() || null : undefined;

    if (normalizedProjectId !== undefined) {
      validateProjectAndSectionScope(normalizedProjectId, normalizedSectionId ?? null);
    }

    const idSet = new Set(input.taskIds);
    const now = new Date().toISOString();
    const tasks = readTasks();

    const nextTasks = tasks.map((t) => {
      if (!idSet.has(t.id) || t.deletedAt !== null) {
        return t;
      }
      let projectId = t.projectId;
      let sectionId = t.sectionId;
      if (normalizedProjectId !== undefined) {
        if (normalizedProjectId !== projectId && normalizedSectionId === undefined) {
          sectionId = null;
        }
        projectId = normalizedProjectId;
      }
      if (normalizedSectionId !== undefined) {
        sectionId = normalizedSectionId;
      }
      validateProjectAndSectionScope(projectId, sectionId);
      addActivity(t.id, 'updated', 'Bulk updated task', now);

      return {
        ...t,
        priority: input.priority ?? t.priority,
        dueDate: validatedDueDate !== undefined ? validatedDueDate : t.dueDate,
        projectId,
        sectionId,
        isArchived: input.isArchived ?? t.isArchived,
        updatedAt: now,
      };
    });
    writeTasks(nextTasks);
    if (validatedDueDate !== undefined) {
      const remNow = utcNowIso();
      for (const task of nextTasks) {
        if (idSet.has(task.id) && task.deletedAt === null) {
          recalculateRelativeRemindersForTaskWeb(task, remNow);
        }
      }
    }

    if (
      (input.addLabelIds && input.addLabelIds.length > 0) ||
      (input.removeLabelIds && input.removeLabelIds.length > 0)
    ) {
      const validLabelIds = new Set(readLabels().map((l) => l.id));
      let links = readTaskLabelLinks();

      if (input.removeLabelIds && input.removeLabelIds.length > 0) {
        const removeSet = new Set(input.removeLabelIds);
        links = links.filter((l) => !(idSet.has(l.taskId) && removeSet.has(l.labelId)));
      }

      if (input.addLabelIds && input.addLabelIds.length > 0) {
        for (const taskId of input.taskIds) {
          for (const rawLabelId of input.addLabelIds) {
            const lid = rawLabelId.trim();
            if (!lid || !validLabelIds.has(lid)) continue;
            const exists = links.some((l) => l.taskId === taskId && l.labelId === lid);
            if (!exists) {
              links.push({taskId, labelId: lid, createdAt: now});
            }
          }
        }
      }
      writeTaskLabelLinks(links);
    }

    const links = readTaskLabelLinks();
    const labels = readLabels();
    return input.taskIds
      .map((id) => nextTasks.find((t) => t.id === id))
      .filter((t): t is Task => Boolean(t))
      .map((t) => hydrateTask(nextTasks, t, links, labels));
  },

  bulkDeleteTasks(taskIds: string[]): void {
    if (taskIds.length === 0) {
      return;
    }
    const tasks = readTasks();
    const allIds = new Set<string>();
    for (const id of taskIds) {
      const target = tasks.find((t) => t.id === id);
      if (target && target.deletedAt === null) {
        allIds.add(id);
        for (const childId of collectDescendantIds(tasks, id)) {
          allIds.add(childId);
        }
      }
    }
    const now = new Date().toISOString();
    const updated = tasks.map((t) =>
      allIds.has(t.id) && t.deletedAt === null ? {...t, deletedAt: now, updatedAt: now} : t,
    );
    writeTasks(updated);
    const remNow = utcNowIso();
    for (const delId of allIds) {
      softDeleteRemindersForTaskWeb(delId, remNow);
    }
    for (const id of taskIds) {
      const target = tasks.find((t) => t.id === id);
      if (target) {
        addActivity(id, 'deleted', `Moved "${target.title}" to Trash`, now);
      }
    }
  },
};

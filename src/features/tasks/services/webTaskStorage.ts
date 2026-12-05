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

const TASKS_STORAGE_KEY = 'taskora-web-tasks-v1';
const ACTIVITY_STORAGE_KEY = 'taskora-web-activity-v1';

function getStorage(): Storage | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  return window.localStorage;
}

function readTasks(): Task[] {
  const storage = getStorage();
  if (!storage) {
    return [];
  }
  try {
    const raw = storage.getItem(TASKS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Task[]) : [];
  } catch {
    return [];
  }
}

function writeTasks(tasks: Task[]): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  storage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
}

function readActivities(): TaskActivity[] {
  const storage = getStorage();
  if (!storage) {
    return [];
  }
  try {
    const raw = storage.getItem(ACTIVITY_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TaskActivity[]) : [];
  } catch {
    return [];
  }
}

function writeActivities(items: TaskActivity[]): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  storage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify(items));
}

function addActivity(
  taskId: string,
  eventType: string,
  eventDescription: string,
  timestamp: string,
): void {
  const activities = readActivities();
  activities.unshift({
    id: crypto.randomUUID(),
    taskId,
    eventType,
    eventDescription,
    timestamp,
  });
  writeActivities(activities);
}

function withSubtaskCounts(tasks: Task[], target: Task): Task {
  const children = tasks.filter(
    (item) => item.parentTaskId === target.id && item.deletedAt === null,
  );
  return {
    ...target,
    subtaskCount: children.length,
    completedSubtaskCount: children.filter((item) => item.status === 'completed').length,
  };
}

function collectDescendantIds(tasks: Task[], rootId: string): string[] {
  const result: string[] = [];
  const queue = [rootId];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const item of tasks) {
      if (item.parentTaskId === current && !visited.has(item.id)) {
        visited.add(item.id);
        result.push(item.id);
        queue.push(item.id);
      }
    }
  }
  return result;
}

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

    if (parentTaskId) {
      validateParentRelation(tasks, null, parentTaskId);
    }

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
      projectId: input.projectId?.trim() || null,
      sectionId: input.sectionId?.trim() || null,
      position: nextPos,
      isFavorite: Boolean(input.isFavorite),
      isArchived: false,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      deletedAt: null,
      subtaskCount: 0,
      completedSubtaskCount: 0,
    };

    tasks.push(newTask);
    addActivity(newTask.id, 'created', `Created task "${newTask.title}"`, now);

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
        };
        tasks.push(subTask);
        addActivity(subTask.id, 'created', `Created subtask "${subTask.title}"`, now);
      });
    }

    writeTasks(tasks);
    return withSubtaskCounts(tasks, newTask);
  },

  getTask(id: string): Task {
    const tasks = readTasks();
    const found = tasks.find((t) => t.id === id);
    if (!found) {
      throw new Error('Task not found.');
    }
    return withSubtaskCounts(tasks, found);
  },

  getAllTasks(): Task[] {
    const tasks = readTasks();
    return tasks
      .filter((t) => t.deletedAt === null && t.parentTaskId === null)
      .sort((a, b) => a.position - b.position)
      .map((t) => withSubtaskCounts(tasks, t));
  },

  getInboxTasks(): Task[] {
    const tasks = readTasks();
    return tasks
      .filter(
        (t) =>
          t.deletedAt === null &&
          t.parentTaskId === null &&
          t.projectId === null &&
          t.status === 'todo',
      )
      .sort((a, b) => a.position - b.position)
      .map((t) => withSubtaskCounts(tasks, t));
  },

  getTodayTasks(todayOverride?: string): TodayTasksResponse {
    const tasks = readTasks();
    const todayYmd = todayOverride
      ? (validateDateString(todayOverride, 'Date') ?? getLocalTodayYmd())
      : getLocalTodayYmd();

    const roots = tasks.filter((t) => t.deletedAt === null && t.parentTaskId === null);

    const overdue = roots
      .filter((t) => t.status === 'todo' && t.dueDate !== null && t.dueDate < todayYmd)
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || a.priority - b.priority)
      .map((t) => withSubtaskCounts(tasks, t));

    const dueToday = roots
      .filter((t) => t.status === 'todo' && t.dueDate === todayYmd)
      .sort((a, b) => a.priority - b.priority || a.position - b.position)
      .map((t) => withSubtaskCounts(tasks, t));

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
      .map((t) => withSubtaskCounts(tasks, t));

    return {overdue, dueToday, completedToday};
  },

  getAnytimeTasks(): Task[] {
    const tasks = readTasks();
    return tasks
      .filter(
        (t) =>
          t.deletedAt === null &&
          t.parentTaskId === null &&
          t.status === 'todo' &&
          t.dueDate === null,
      )
      .sort((a, b) => a.position - b.position || a.priority - b.priority)
      .map((t) => withSubtaskCounts(tasks, t));
  },

  getCompletedTasks(): Task[] {
    const tasks = readTasks();
    return tasks
      .filter((t) => t.deletedAt === null && t.parentTaskId === null && t.status === 'completed')
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
      .map((t) => withSubtaskCounts(tasks, t));
  },

  getDeletedTasks(): Task[] {
    const tasks = readTasks();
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
      .map((t) => withSubtaskCounts(tasks, t));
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
      existing.projectId = input.projectId?.trim() || null;
    }
    if (input.sectionId !== undefined) {
      existing.sectionId = input.sectionId?.trim() || null;
    }

    const now = new Date().toISOString();
    existing.updatedAt = now;
    tasks[index] = existing;
    writeTasks(tasks);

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

    return withSubtaskCounts(tasks, existing);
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
    return withSubtaskCounts(tasks, updated);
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
    return withSubtaskCounts(tasks, updated);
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
    const updated = tasks.map((t) => (ids.has(t.id) ? {...t, deletedAt: null, updatedAt: now} : t));
    writeTasks(updated);
    addActivity(target.id, 'restored', `Restored "${target.title}" from Trash`, now);

    const restored = updated.find((t) => t.id === id)!;
    return withSubtaskCounts(updated, restored);
  },

  permanentlyDeleteTask(id: string): void {
    const tasks = readTasks();
    const exists = tasks.some((t) => t.id === id);
    if (!exists) {
      throw new Error('Task not found.');
    }
    const ids = new Set([id, ...collectDescendantIds(tasks, id)]);
    writeTasks(tasks.filter((t) => !ids.has(t.id)));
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
    return tasks
      .filter((t) => t.deletedAt === null && t.parentTaskId === parentTaskId)
      .sort((a, b) => a.position - b.position)
      .map((t) => withSubtaskCounts(tasks, t));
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
    const matched = tasks
      .filter(
        (t) =>
          t.deletedAt === null &&
          (t.title.toLowerCase().includes(trimmed) ||
            (t.description ?? '').toLowerCase().includes(trimmed)),
      )
      .map((t) => withSubtaskCounts(tasks, t));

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

    const cloneRecursive = (src: Task, newParentId: string | null, isRoot: boolean): Task => {
      const siblings = tasks.filter((t) => t.parentTaskId === newParentId && t.deletedAt === null);
      const nextPos = isRoot
        ? siblings.length > 0
          ? Math.max(...siblings.map((s) => s.position)) + 1
          : 0
        : src.position;

      const copy: Task = {
        ...src,
        id: crypto.randomUUID(),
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
      };
      tasks.push(copy);

      const children = tasks.filter((t) => t.parentTaskId === src.id && t.deletedAt === null);
      for (const child of children) {
        cloneRecursive(child, copy.id, false);
      }
      return copy;
    };

    const duplicatedRoot = cloneRecursive(source, source.parentTaskId, true);
    writeTasks(tasks);
    addActivity(duplicatedRoot.id, 'created', `Duplicated from "${source.title}"`, now);
    return withSubtaskCounts(tasks, duplicatedRoot);
  },

  getTaskActivity(taskId: string): TaskActivity[] {
    return readActivities().filter((a) => a.taskId === taskId);
  },
};

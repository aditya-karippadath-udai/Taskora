import {beforeEach, describe, expect, it} from 'vitest';
import {webTaskStorage} from '@/features/tasks/services/webTaskStorage';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {addDaysLocalYmd, getLocalTodayYmd, sortTasks} from '@/features/tasks/utils/taskValidation';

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

describe('Taskora Phase 2 Core Task Management', () => {
  beforeEach(() => {
    const memoryStorage = new MemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: {localStorage: memoryStorage},
      writable: true,
      configurable: true,
    });
  });

  it('performs full CRUD, soft-delete, restore, and permanent deletion', () => {
    const created = webTaskStorage.createTask({
      title: '  Build SQLite persistence  ',
      description: 'Use rusqlite with migrations',
      priority: 2,
      estimatedDuration: 45,
      isFavorite: true,
    });

    expect(created.title).toBe('Build SQLite persistence');
    expect(created.priority).toBe(2);
    expect(created.isFavorite).toBe(true);
    expect(webTaskStorage.getAllTasks()).toHaveLength(1);

    const updated = webTaskStorage.updateTask({
      id: created.id,
      title: 'Build SQLite persistence layer',
      priority: 1,
    });
    expect(updated.title).toBe('Build SQLite persistence layer');
    expect(updated.priority).toBe(1);

    webTaskStorage.deleteTask(created.id);
    expect(webTaskStorage.getAllTasks()).toHaveLength(0);
    expect(webTaskStorage.getDeletedTasks()).toHaveLength(1);

    const restored = webTaskStorage.restoreTask(created.id);
    expect(restored.deletedAt).toBeNull();
    expect(webTaskStorage.getAllTasks()).toHaveLength(1);

    webTaskStorage.permanentlyDeleteTask(created.id);
    expect(() => webTaskStorage.getTask(created.id)).toThrow();
  });

  it('handles completion and reopening timestamps accurately', () => {
    const task = webTaskStorage.createTask({title: 'Complete unit tests'});
    expect(task.completedAt).toBeNull();

    const completed = webTaskStorage.completeTask(task.id);
    expect(completed.status).toBe('completed');
    expect(completed.completedAt).not.toBeNull();

    const reopened = webTaskStorage.reopenTask(task.id);
    expect(reopened.status).toBe('todo');
    expect(reopened.completedAt).toBeNull();
  });

  it('validates priority levels and sorts by priority', () => {
    expect(() => webTaskStorage.createTask({title: '   '})).toThrow();
    expect(() => webTaskStorage.createTask({title: 'Bad', priority: 9 as 4})).toThrow();

    const low = webTaskStorage.createTask({title: 'Low', priority: 4});
    const urgent = webTaskStorage.createTask({title: 'Urgent', priority: 1});
    const medium = webTaskStorage.createTask({title: 'Medium', priority: 3});

    const sorted = sortTasks([low, urgent, medium], 'priority', 'asc');
    expect(sorted.map((t) => t.title)).toEqual(['Urgent', 'Medium', 'Low']);
  });

  it('supports 3-level nested subtasks and prevents circular relationships', () => {
    const root = webTaskStorage.createTask({title: 'Root project task'});
    const lvl1 = webTaskStorage.createSubtask({parentTaskId: root.id, title: 'Level 1'});
    const lvl2 = webTaskStorage.createSubtask({parentTaskId: lvl1.id, title: 'Level 2'});
    const lvl3 = webTaskStorage.createSubtask({parentTaskId: lvl2.id, title: 'Level 3'});

    expect(webTaskStorage.getSubtasks(root.id)).toHaveLength(1);
    expect(webTaskStorage.getSubtasks(lvl1.id)).toHaveLength(1);
    expect(webTaskStorage.getSubtasks(lvl2.id)).toHaveLength(1);

    // Self-parent rejection
    expect(() => webTaskStorage.updateTask({id: root.id, parentTaskId: root.id})).toThrow();

    // Circular relationship rejection
    expect(() => webTaskStorage.updateTask({id: root.id, parentTaskId: lvl3.id})).toThrow();

    // Soft-delete cascades to descendants and restore preserves tree
    webTaskStorage.deleteTask(root.id);
    expect(webTaskStorage.getSubtasks(root.id)).toHaveLength(0);

    webTaskStorage.restoreTask(root.id);
    expect(webTaskStorage.getSubtasks(root.id)).toHaveLength(1);
    expect(webTaskStorage.getSubtasks(lvl2.id)).toHaveLength(1);
  });

  it('routes tasks correctly across Today, Overdue, Anytime, Completed, Search, and Duplication', async () => {
    const today = getLocalTodayYmd();
    const yesterday = addDaysLocalYmd(-1);

    const overdue = webTaskStorage.createTask({title: 'Overdue task', dueDate: yesterday});
    const dueToday = webTaskStorage.createTask({
      title: 'Today focus task',
      dueDate: today,
      subtasks: ['Sub A', 'Sub B'],
    });
    const anytime = webTaskStorage.createTask({title: 'Unscheduled idea'});

    const todayView = webTaskStorage.getTodayTasks(today);
    expect(todayView.overdue.map((t) => t.id)).toContain(overdue.id);
    expect(todayView.dueToday.map((t) => t.id)).toContain(dueToday.id);
    expect(webTaskStorage.getAnytimeTasks().map((t) => t.id)).toContain(anytime.id);

    const searchRes = webTaskStorage.searchTasks('focus');
    expect(searchRes.todo).toHaveLength(1);
    expect(searchRes.todo[0].id).toBe(dueToday.id);

    webTaskStorage.completeTask(dueToday.id);
    const duplicate = webTaskStorage.duplicateTask(dueToday.id);
    expect(duplicate.id).not.toBe(dueToday.id);
    expect(duplicate.status).toBe('todo');
    expect(duplicate.completedAt).toBeNull();
    expect(duplicate.subtaskCount).toBe(2);

    const activity = webTaskStorage.getTaskActivity(dueToday.id);
    expect(activity.length).toBeGreaterThanOrEqual(2);

    // Store integration synchronization check
    await useTaskStore.getState().refreshAllViews();
    const storeState = useTaskStore.getState();
    expect(storeState.inboxTasks.some((t) => t.id === duplicate.id)).toBe(true);
    expect(storeState.completedTasks.some((t) => t.id === dueToday.id)).toBe(true);
  });
});

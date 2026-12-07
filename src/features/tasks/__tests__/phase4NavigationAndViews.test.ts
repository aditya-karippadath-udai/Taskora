import {beforeEach, describe, expect, it} from 'vitest';
import {webTaskStorage} from '@/features/tasks/services/webTaskStorage';
import {webWorkspaceStorage} from '@/features/workspace/services/webWorkspaceStorage';
import {webProjectStorage} from '@/features/projects/services/webProjectStorage';
import {webLabelStorage} from '@/features/labels/services/webLabelStorage';
import {writeTasks} from '@/services/webStorageCore';
import {useSidebarStore} from '@/stores/sidebarStore';
import {useViewPreferencesStore} from '@/stores/viewPreferencesStore';
import {
  addDaysToYmdString,
  applySavedFilterCriteria,
  filterTasksByPriority,
  formatLongLocalDate,
  getCompletedDateGroup,
  getLocalTodayYmd,
  getMonthGridDays,
  getWeekDaysYmd,
  groupTasks,
  sortTasks,
} from '@/features/tasks/utils/taskValidation';
import type {Task} from '@/features/tasks/types/task';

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

describe('Taskora Phase 4 Main Navigation & Advanced Task Views', () => {
  beforeEach(() => {
    const memoryStorage = new MemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      value: memoryStorage,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: {localStorage: memoryStorage},
      writable: true,
      configurable: true,
    });
    useSidebarStore.getState().resetSectionVisibility();
    useViewPreferencesStore.setState({
      prefsByScope: {},
      collapsedGroupsByScope: {},
    });
  });

  it('persists sidebar visibility customization and per-scope view preferences', async () => {
    const sidebar = useSidebarStore.getState();
    expect(sidebar.visibleSections).toEqual({
      favorites: true,
      projects: true,
      labels: true,
      filters: true,
    });

    sidebar.setSectionVisibility('filters', false);
    sidebar.setSectionVisibility('labels', false);
    expect(useSidebarStore.getState().visibleSections).toEqual({
      favorites: true,
      projects: true,
      labels: false,
      filters: false,
    });

    sidebar.resetSectionVisibility();
    expect(useSidebarStore.getState().visibleSections.filters).toBe(true);

    const viewPrefs = useViewPreferencesStore.getState();
    await viewPrefs.updatePreferences('inbox', {
      viewMode: 'table',
      density: 'compact',
      visibleColumns: ['task', 'priority', 'dueDate'],
      columnWidths: {task: 360, priority: 110},
      showDescriptions: false,
    });
    viewPrefs.toggleGroupCollapsed('inbox', 'p1');

    const loaded = await useViewPreferencesStore.getState().loadPreferences('inbox');
    expect(loaded.viewMode).toBe('table');
    expect(loaded.density).toBe('compact');
    expect(loaded.visibleColumns).toEqual(['task', 'priority', 'dueDate']);
    expect(loaded.columnWidths).toEqual({task: 360, priority: 110});
    expect(loaded.showDescriptions).toBe(false);
    expect(useViewPreferencesStore.getState().isGroupCollapsed('inbox', 'p1')).toBe(true);
  });

  it('sorts across all 8 modes without mutating manual positions and groups across all 8 group modes', () => {
    const work = webProjectStorage.createProject({name: 'Work', color: '#3B82F6'});
    const alphaSection = webProjectStorage.createSection({projectId: work.id, name: 'Alpha'});
    const urgentLabel = webLabelStorage.createLabel({name: 'Urgent', color: '#EF4444'});
    const today = getLocalTodayYmd();
    const tomorrow = addDaysToYmdString(today, 1);

    const t1 = webTaskStorage.createTask({
      title: 'Zeta task',
      priority: 3,
      dueDate: tomorrow,
      projectId: work.id,
      sectionId: alphaSection.id,
      labelIds: [urgentLabel.id],
    });
    const t2 = webTaskStorage.createTask({
      title: 'Alpha task',
      priority: 1,
      dueDate: today,
    });
    const t3 = webTaskStorage.createTask({
      title: 'Beta task',
      priority: 2,
    });
    webTaskStorage.completeTask(t3.id);
    const t3Done = webTaskStorage.getTask(t3.id);

    const all = [t1, t2, t3Done];
    const originalPositions = all.map((t) => t.position);

    expect(sortTasks(all, 'manual', 'asc').map((t) => t.id)).toEqual([t1.id, t2.id, t3Done.id]);
    expect(sortTasks(all, 'manual', 'desc').map((t) => t.id)).toEqual([t3Done.id, t2.id, t1.id]);
    expect(sortTasks(all, 'priority', 'asc').map((t) => t.id)).toEqual([t2.id, t3Done.id, t1.id]);
    expect(sortTasks(all, 'priority', 'desc').map((t) => t.id)).toEqual([t1.id, t3Done.id, t2.id]);
    expect(sortTasks(all, 'title', 'asc').map((t) => t.title)).toEqual([
      'Alpha task',
      'Beta task',
      'Zeta task',
    ]);
    expect(sortTasks(all, 'due_date', 'asc').map((t) => t.id)).toEqual([t2.id, t1.id, t3Done.id]);
    expect(sortTasks(all, 'status', 'asc')[2].status).toBe('completed');
    expect(sortTasks(all, 'status', 'desc')[0].status).toBe('completed');
    expect(sortTasks(all, 'project', 'asc', {projectNamesById: {[work.id]: 'Work'}})[0].id).toBe(
      t1.id,
    );
    expect(sortTasks(all, 'created_at', 'asc')).toHaveLength(3);
    expect(sortTasks(all, 'updated_at', 'desc')).toHaveLength(3);

    // Positions remain untouched by sorting
    expect(all.map((t) => t.position)).toEqual(originalPositions);

    expect(groupTasks(all, 'none')).toHaveLength(1);
    expect(groupTasks(all, 'priority')).toHaveLength(3);
    expect(groupTasks(all, 'status').map((g) => g.key)).toEqual(['todo', 'completed']);
    expect(groupTasks(all, 'due_date', today).map((g) => g.key)).toEqual([
      'today',
      'upcoming',
      'no_date',
    ]);
    expect(
      groupTasks(all, 'project', {
        projectNamesById: {[work.id]: 'Work'},
        projectColorsById: {[work.id]: work.color},
      }).map((g) => g.label),
    ).toEqual(['Work', 'Inbox']);
    expect(
      groupTasks(all, 'section', {sectionNamesById: {[alphaSection.id]: 'Alpha'}}).map(
        (g) => g.label,
      ),
    ).toEqual(['No Section', 'Alpha']);
    expect(groupTasks(all, 'label').map((g) => g.label)).toEqual(['Urgent', 'No Label']);
    expect(groupTasks(all, 'created_at', today).map((g) => g.key)).toEqual(['created_today']);
  });

  it('supports SavedFilter CRUD, criteria evaluation, and Favorites aggregation', () => {
    const project = webProjectStorage.createProject({
      name: 'Product Roadmap',
      isFavorite: true,
    });
    const label = webLabelStorage.createLabel({name: 'Backend', color: '#8B5CF6'});
    const today = getLocalTodayYmd();

    const matchTask = webTaskStorage.createTask({
      title: 'Implement SQLite indexes',
      priority: 1,
      dueDate: today,
      projectId: project.id,
      labelIds: [label.id],
      isFavorite: true,
    });
    webTaskStorage.createTask({
      title: 'Unrelated low task',
      priority: 4,
      dueDate: addDaysToYmdString(today, 3),
    });

    const filter = webWorkspaceStorage.createSavedFilter({
      name: 'Critical Today',
      description: 'Urgent backend work due today',
      color: '#EF4444',
      isFavorite: true,
      filterJson: JSON.stringify({
        status: 'todo',
        priority: 1,
        projectId: project.id,
        labelId: label.id,
        dueRange: 'today',
        search: 'SQLite',
      }),
    });

    expect(webWorkspaceStorage.getSavedFilters()).toHaveLength(1);
    const updatedFilter = webWorkspaceStorage.updateSavedFilter({
      id: filter.id,
      name: 'Critical Backend Today',
    });
    expect(updatedFilter.name).toBe('Critical Backend Today');

    const criteria = JSON.parse(updatedFilter.filterJson);
    const matched = applySavedFilterCriteria(webTaskStorage.getAllTasks(), criteria, today);
    expect(matched.map((t) => t.id)).toEqual([matchTask.id]);

    const favorites = webWorkspaceStorage.getFavoriteItems();
    expect(favorites.projects.map((p) => p.id)).toEqual([project.id]);
    expect(favorites.filters.map((f) => f.id)).toEqual([filter.id]);
    expect(favorites.tasks.map((t) => t.id)).toEqual([matchTask.id]);

    webWorkspaceStorage.deleteSavedFilter(filter.id);
    expect(webWorkspaceStorage.getSavedFilters()).toHaveLength(0);
  });

  it('generates Monday-start local calendar grids without UTC drift and reschedules tasks', () => {
    const grid = getMonthGridDays(2026, 11); // December 2026 (Dec 1 = Tuesday)
    expect(grid).toHaveLength(42);
    expect(grid[0].ymd).toBe('2026-11-30');
    expect(grid[0].inCurrentMonth).toBe(false);
    expect(grid[1].ymd).toBe('2026-12-01');
    expect(grid[1].inCurrentMonth).toBe(true);

    const week = getWeekDaysYmd('2026-12-09'); // Wednesday
    expect(week).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ]);
    expect(formatLongLocalDate('2026-12-07')).toContain('December 7');

    const task = webTaskStorage.createTask({title: 'Calendar drag task', dueDate: '2026-12-07'});
    const rescheduled = webTaskStorage.updateTask({id: task.id, dueDate: '2026-12-11'});
    expect(rescheduled.dueDate).toBe('2026-12-11');
  });

  it('executes bulk task operations and groups completed tasks into previous_30_days', () => {
    const project = webProjectStorage.createProject({name: 'Bulk Target'});
    const lblA = webLabelStorage.createLabel({name: 'Review', color: '#3B82F6'});
    const lblB = webLabelStorage.createLabel({name: 'Release', color: '#22C55E'});

    const t1 = webTaskStorage.createTask({title: 'Bulk 1', labelIds: [lblA.id]});
    const t2 = webTaskStorage.createTask({title: 'Bulk 2', labelIds: [lblA.id]});
    const t3 = webTaskStorage.createTask({title: 'Bulk 3'});

    const updated = webTaskStorage.bulkUpdateTasks({
      taskIds: [t1.id, t2.id],
      priority: 1,
      dueDate: '2026-12-15',
      projectId: project.id,
      addLabelIds: [lblB.id],
      removeLabelIds: [lblA.id],
    });
    expect(updated).toHaveLength(2);
    expect(updated[0].priority).toBe(1);
    expect(updated[0].dueDate).toBe('2026-12-15');
    expect(updated[0].projectId).toBe(project.id);
    expect(updated[0].labels.map((l) => l.id)).toEqual([lblB.id]);

    const completed = webTaskStorage.bulkCompleteTasks([t1.id, t2.id], true);
    expect(completed.every((t) => t.status === 'completed')).toBe(true);

    const reopened = webTaskStorage.bulkCompleteTasks([t1.id], false);
    expect(reopened[0].status).toBe('todo');

    webTaskStorage.bulkDeleteTasks([t2.id, t3.id]);
    expect(webTaskStorage.getDeletedTasks().map((t) => t.id)).toEqual(
      expect.arrayContaining([t2.id, t3.id]),
    );

    const refNow = new Date('2026-12-15T12:00:00');
    expect(getCompletedDateGroup('2026-12-15T09:00:00', refNow)).toBe('today');
    expect(getCompletedDateGroup('2026-12-14T09:00:00', refNow)).toBe('yesterday');
    expect(getCompletedDateGroup('2026-12-10T09:00:00', refNow)).toBe('previous_7_days');
    expect(getCompletedDateGroup('2026-11-25T09:00:00', refNow)).toBe('previous_30_days');
    expect(getCompletedDateGroup('2026-10-01T09:00:00', refNow)).toBe('older');
  });

  it('persists deduplicated search history and computes dashboard summary analytics', () => {
    webWorkspaceStorage.saveRecentSearch('roadmap');
    webWorkspaceStorage.saveRecentSearch('sqlite');
    webWorkspaceStorage.saveRecentSearch('Roadmap'); // deduplicates case-insensitively to front

    const searches = webWorkspaceStorage.getRecentSearches();
    expect(searches).toHaveLength(2);
    expect(searches[0].query).toBe('Roadmap');
    expect(searches[1].query).toBe('sqlite');

    webWorkspaceStorage.clearSearchHistory();
    expect(webWorkspaceStorage.getRecentSearches()).toHaveLength(0);

    const today = getLocalTodayYmd();
    const yesterday = addDaysToYmdString(today, -1);
    const tomorrow = addDaysToYmdString(today, 1);

    webTaskStorage.createTask({title: 'Due today', dueDate: today});
    webTaskStorage.createTask({title: 'Overdue', dueDate: yesterday});
    webTaskStorage.createTask({title: 'Upcoming', dueDate: tomorrow});
    const doneToday = webTaskStorage.createTask({title: 'Finished today', dueDate: today});
    webTaskStorage.completeTask(doneToday.id);

    const summary = webWorkspaceStorage.getDashboardSummary(today);
    expect(summary.dueTodayCount).toBe(1);
    expect(summary.completedTodayCount).toBe(1);
    expect(summary.overdueCount).toBe(1);
    expect(summary.upcomingCount).toBe(1);
    expect(summary.dailyCompletions).toHaveLength(7);
    expect(summary.completedThisWeekCount).toBe(1);
    expect(summary.completedPreviousWeekCount).toBe(0);
  });

  it('handles 10,000+ tasks efficiently with paginated getTaskViewData and sorting/filtering', () => {
    const now = new Date().toISOString();
    const today = getLocalTodayYmd();
    const bulkTasks: Task[] = [];

    for (let i = 0; i < 10000; i += 1) {
      const priority = ((i % 4) + 1) as 1 | 2 | 3 | 4;
      bulkTasks.push({
        id: `bulk-${i}`,
        title: `Benchmark Task #${i}`,
        description: null,
        priority,
        status: 'todo',
        dueDate: i % 3 === 0 ? today : null,
        dueTime: null,
        deadline: null,
        estimatedDuration: null,
        actualDuration: 0,
        parentTaskId: null,
        projectId: null,
        sectionId: null,
        position: i,
        isFavorite: false,
        isArchived: false,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
        deletedAt: null,
        subtaskCount: 0,
        completedSubtaskCount: 0,
        labels: [],
      });
    }

    writeTasks(bulkTasks);

    const start = performance.now();
    const page1 = webTaskStorage.getTaskViewData({
      scope: 'all',
      sortBy: 'priority',
      sortDirection: 'asc',
      limit: 100,
      offset: 0,
    });
    const p1Only = filterTasksByPriority(bulkTasks, 1);
    const sorted = sortTasks(p1Only, 'title', 'asc');
    const elapsedMs = performance.now() - start;

    expect(page1.totalCount).toBe(10000);
    expect(page1.items).toHaveLength(100);
    expect(page1.hasMore).toBe(true);
    expect(page1.items[0].priority).toBe(1);
    expect(p1Only).toHaveLength(2500);
    expect(sorted).toHaveLength(2500);
    expect(elapsedMs).toBeLessThan(1500);
  });
});

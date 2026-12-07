import type {
  CreateSavedFilterInput,
  DailyCompletionStat,
  DashboardSummary,
  FavoriteItemsResponse,
  RecentSearchItem,
  SavedFilter,
  TableColumnKey,
  UpdateSavedFilterInput,
  ViewPreferences,
} from '@/features/tasks/types/task';
import {
  addDaysToYmdString,
  getLocalTodayYmd,
  parseLocalYmd,
} from '@/features/tasks/utils/taskValidation';
import {validateHexColor} from '@/features/projects/utils/projectMeta';
import {
  hydrateProject,
  hydrateTask,
  readLabels,
  readProjects,
  readRecentSearches,
  readSavedFilters,
  readTaskLabelLinks,
  readTasks,
  readViewPreferencesMap,
  writeRecentSearches,
  writeSavedFilters,
  writeViewPreferencesMap,
} from '@/services/webStorageCore';

const DEFAULT_VISIBLE_COLUMNS: TableColumnKey[] = [
  'task',
  'priority',
  'status',
  'dueDate',
  'project',
  'section',
  'labels',
  'createdAt',
];

export function createDefaultViewPreferences(scopeKey: string): ViewPreferences {
  return {
    scopeKey,
    viewMode: 'list',
    sortBy: 'manual',
    sortDirection: 'asc',
    groupBy: 'none',
    showCompleted: true,
    showDescriptions: true,
    density: 'comfortable',
    showLabels: true,
    showDueTimes: true,
    visibleColumns: [...DEFAULT_VISIBLE_COLUMNS],
    columnWidths: {},
    updatedAt: new Date().toISOString(),
  };
}

export const webWorkspaceStorage = {
  getDashboardSummary(todayOverride?: string): DashboardSummary {
    const todayYmd = todayOverride ?? getLocalTodayYmd();
    const tasks = readTasks().filter((t) => t.deletedAt === null && t.parentTaskId === null);

    const dueTodayCount = tasks.filter((t) => t.status === 'todo' && t.dueDate === todayYmd).length;

    const completedTodayCount = tasks.filter((t) => {
      if (t.status !== 'completed') return false;
      if (t.dueDate === todayYmd) return true;
      if (!t.completedAt) return false;
      return getLocalTodayYmd(new Date(t.completedAt)) === todayYmd;
    }).length;

    const overdueCount = tasks.filter(
      (t) => t.status === 'todo' && t.dueDate !== null && t.dueDate < todayYmd,
    ).length;

    const upcomingCount = tasks.filter(
      (t) => t.status === 'todo' && t.dueDate !== null && t.dueDate > todayYmd,
    ).length;

    const dailyCompletions: DailyCompletionStat[] = [];
    let completedThisWeekCount = 0;

    for (let offset = 6; offset >= 0; offset -= 1) {
      const dayYmd = addDaysToYmdString(todayYmd, -offset);
      const dayDate = parseLocalYmd(dayYmd);
      const label = new Intl.DateTimeFormat('en-US', {weekday: 'short'}).format(dayDate);
      const count = tasks.filter((t) => {
        if (t.status !== 'completed' || !t.completedAt) return false;
        return getLocalTodayYmd(new Date(t.completedAt)) === dayYmd;
      }).length;
      completedThisWeekCount += count;
      dailyCompletions.push({date: dayYmd, label, count});
    }

    const prevStart = addDaysToYmdString(todayYmd, -13);
    const prevEnd = addDaysToYmdString(todayYmd, -7);
    const completedPreviousWeekCount = tasks.filter((t) => {
      if (t.status !== 'completed' || !t.completedAt) return false;
      const ymd = getLocalTodayYmd(new Date(t.completedAt));
      return ymd >= prevStart && ymd <= prevEnd;
    }).length;

    return {
      dueTodayCount,
      completedTodayCount,
      overdueCount,
      upcomingCount,
      completedThisWeekCount,
      completedPreviousWeekCount,
      dailyCompletions,
    };
  },

  getFavoriteItems(): FavoriteItemsResponse {
    const allTasks = readTasks();
    const links = readTaskLabelLinks();
    const labels = readLabels();

    const projects = readProjects()
      .filter((p) => p.deletedAt === null && !p.isArchived && p.isFavorite)
      .sort((a, b) => a.position - b.position)
      .map((p) => hydrateProject(p, allTasks));

    const tasks = allTasks
      .filter((t) => t.deletedAt === null && t.parentTaskId === null && t.isFavorite)
      .sort((a, b) => {
        const sA = a.status === 'todo' ? 0 : 1;
        const sB = b.status === 'todo' ? 0 : 1;
        return sA - sB || a.priority - b.priority || a.position - b.position;
      })
      .map((t) => hydrateTask(allTasks, t, links, labels));

    const filters = readSavedFilters()
      .filter((f) => f.isFavorite)
      .sort((a, b) => a.position - b.position);

    return {projects, tasks, filters};
  },

  getRecentSearches(): RecentSearchItem[] {
    return readRecentSearches()
      .sort((a, b) => b.searchedAt.localeCompare(a.searchedAt))
      .slice(0, 10);
  },

  saveRecentSearch(query: string): RecentSearchItem[] {
    const trimmed = query.trim();
    if (!trimmed) {
      return this.getRecentSearches();
    }
    const now = new Date().toISOString();
    const existing = readRecentSearches().filter(
      (item) => item.query.toLowerCase() !== trimmed.toLowerCase(),
    );
    const next: RecentSearchItem[] = [
      {id: crypto.randomUUID(), query: trimmed, searchedAt: now},
      ...existing,
    ].slice(0, 10);
    writeRecentSearches(next);
    return next;
  },

  clearSearchHistory(): void {
    writeRecentSearches([]);
  },

  getViewPreferences(scopeKey: string): ViewPreferences {
    const trimmed = scopeKey.trim();
    if (!trimmed) {
      throw new Error('Scope key cannot be empty.');
    }
    const map = readViewPreferencesMap();
    return map[trimmed] ?? createDefaultViewPreferences(trimmed);
  },

  saveViewPreferences(prefs: ViewPreferences): ViewPreferences {
    const trimmed = prefs.scopeKey.trim();
    if (!trimmed) {
      throw new Error('Scope key cannot be empty.');
    }
    const map = readViewPreferencesMap();
    const saved: ViewPreferences = {
      ...prefs,
      scopeKey: trimmed,
      updatedAt: new Date().toISOString(),
    };
    map[trimmed] = saved;
    writeViewPreferencesMap(map);
    return saved;
  },

  getSavedFilters(): SavedFilter[] {
    return readSavedFilters().sort(
      (a, b) => Number(b.isFavorite) - Number(a.isFavorite) || a.position - b.position,
    );
  },

  createSavedFilter(input: CreateSavedFilterInput): SavedFilter {
    const name = input.name.trim();
    if (!name) {
      throw new Error('Filter name cannot be empty.');
    }
    if (name.length > 120) {
      throw new Error('Filter name cannot exceed 120 characters.');
    }
    const filters = readSavedFilters();
    if (filters.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
      throw new Error(`A filter named "${name}" already exists.`);
    }
    const color = validateHexColor(input.color);
    const now = new Date().toISOString();
    const nextPos = filters.length > 0 ? Math.max(...filters.map((f) => f.position)) + 1 : 0;
    const filter: SavedFilter = {
      id: crypto.randomUUID(),
      name,
      description: input.description?.trim() || null,
      filterJson: input.filterJson,
      color,
      isFavorite: Boolean(input.isFavorite),
      position: nextPos,
      createdAt: now,
      updatedAt: now,
    };
    filters.push(filter);
    writeSavedFilters(filters);
    return filter;
  },

  updateSavedFilter(input: UpdateSavedFilterInput): SavedFilter {
    const filters = readSavedFilters();
    const idx = filters.findIndex((f) => f.id === input.id);
    if (idx === -1) {
      throw new Error('Filter not found.');
    }
    const existing = {...filters[idx]};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) {
        throw new Error('Filter name cannot be empty.');
      }
      if (
        filters.some((f) => f.id !== existing.id && f.name.toLowerCase() === name.toLowerCase())
      ) {
        throw new Error(`A filter named "${name}" already exists.`);
      }
      existing.name = name;
    }
    if (input.description !== undefined) {
      existing.description = input.description?.trim() || null;
    }
    if (input.filterJson !== undefined) {
      existing.filterJson = input.filterJson;
    }
    if (input.color !== undefined) {
      existing.color = validateHexColor(input.color);
    }
    if (input.isFavorite !== undefined) {
      existing.isFavorite = input.isFavorite;
    }
    existing.updatedAt = new Date().toISOString();
    filters[idx] = existing;
    writeSavedFilters(filters);
    return existing;
  },

  deleteSavedFilter(id: string): void {
    const filters = readSavedFilters();
    if (!filters.some((f) => f.id === id)) {
      throw new Error('Filter not found.');
    }
    writeSavedFilters(filters.filter((f) => f.id !== id));
  },
};

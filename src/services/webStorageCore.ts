import type {CustomFilter, FilterConditionNode} from '@/features/filters/types/filter';
import type {Label} from '@/features/labels/types/label';
import type {ProductivitySettings} from '@/features/productivity/types/analytics';
import type {GoalProgressHistoryEntry, ProductivityGoal} from '@/features/productivity/types/goals';
import type {Project, ProjectTemplate, Section} from '@/features/projects/types/project';
import type {RecurrenceRule, TaskRecurrenceLink} from '@/features/recurrence/types/recurrence';
import type {
  NotificationHistoryItem,
  NotificationSettings,
} from '@/features/reminders/types/notification';
import type {Reminder} from '@/features/reminders/types/reminder';
import type {SearchHistoryEntry, SearchSettings} from '@/features/search/types/search';
import type {
  RecentSearchItem,
  SavedFilter,
  Task,
  TaskActivity,
  ViewPreferences,
} from '@/features/tasks/types/task';

export const STORAGE_KEYS = {
  TASKS: 'taskora-web-tasks-v1',
  ACTIVITY: 'taskora-web-activity-v1',
  PROJECTS: 'taskora-web-projects-v1',
  SECTIONS: 'taskora-web-sections-v1',
  LABELS: 'taskora-web-labels-v1',
  TASK_LABELS: 'taskora-web-task-labels-v1',
  TEMPLATES: 'taskora-web-templates-v1',
  RECENT_SEARCHES: 'taskora-web-recent-searches-v1',
  VIEW_PREFERENCES: 'taskora-web-view-preferences-v1',
  SAVED_FILTERS: 'taskora-web-saved-filters-v1',
  CUSTOM_FILTERS: 'taskora-web-custom-filters-v1',
  SEARCH_SETTINGS: 'taskora-web-search-settings-v1',
  RECURRENCE_RULES: 'taskora-web-recurrence-rules-v1',
  TASK_RECURRENCE: 'taskora-web-task-recurrence-v1',
  REMINDERS: 'taskora-web-reminders-v1',
  NOTIFICATION_HISTORY: 'taskora-web-notification-history-v1',
  NOTIFICATION_SETTINGS: 'taskora-web-notification-settings-v1',
  PRODUCTIVITY_GOALS: 'taskora-web-productivity-goals-v1',
  GOAL_PROGRESS_HISTORY: 'taskora-web-goal-progress-history-v1',
  PRODUCTIVITY_SETTINGS: 'taskora-web-productivity-settings-v1',
  STREAK_TARGET_HISTORY: 'taskora-web-streak-target-history-v1',
  INSIGHT_DISMISSALS: 'taskora-web-insight-dismissals-v1',
} as const;

export interface TaskLabelLink {
  taskId: string;
  labelId: string;
  createdAt: string;
}

const BUILTIN_TEMPLATES: Omit<ProjectTemplate, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'tpl-software-dev',
    name: 'Software Development',
    description: 'Structured engineering workflow from planning through QA and release.',
    icon: 'code',
    color: '#3B82F6',
    viewType: 'board',
    sections: ['Planning', 'Backlog', 'In Progress', 'Testing', 'Completed'],
    isBuiltin: true,
  },
  {
    id: 'tpl-study-plan',
    name: 'Study Plan',
    description: 'Organize topics across learning, hands-on practice, and spaced revision.',
    icon: 'book-open',
    color: '#8B5CF6',
    viewType: 'list',
    sections: ['To Learn', 'Learning', 'Practice', 'Revision', 'Completed'],
    isBuiltin: true,
  },
  {
    id: 'tpl-personal-goals',
    name: 'Personal Goals',
    description: 'Track personal milestones and steady progress at your own pace.',
    icon: 'target',
    color: '#22C55E',
    viewType: 'list',
    sections: ['Not Started', 'In Progress', 'Completed'],
    isBuiltin: true,
  },
  {
    id: 'tpl-work-management',
    name: 'Work Management',
    description: 'Coordinate deliverables across backlog, active execution, and review.',
    icon: 'briefcase',
    color: '#F59E0B',
    viewType: 'board',
    sections: ['Backlog', 'In Review', 'Active', 'Done'],
    isBuiltin: true,
  },
  {
    id: 'tpl-research-project',
    name: 'Research Project',
    description: 'Manage literature review, methodology, experiments, and final write-up.',
    icon: 'microscope',
    color: '#06B6D4',
    viewType: 'list',
    sections: ['Literature Review', 'Methodology', 'Experiments', 'Drafting', 'Completed'],
    isBuiltin: true,
  },
  {
    id: 'tpl-empty',
    name: 'Custom Empty Project',
    description: 'Start from a clean canvas with no predefined sections.',
    icon: 'folder',
    color: '#64748B',
    viewType: 'list',
    sections: [],
    isBuiltin: true,
  },
];

export function getLocalStorage(): Storage | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  return window.localStorage;
}

function readArray<T>(key: string): T[] {
  const storage = getLocalStorage();
  if (!storage) {
    return [];
  }
  try {
    const raw = storage.getItem(key);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeArray<T>(key: string, items: T[]): void {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  storage.setItem(key, JSON.stringify(items));
}

export function readTasks(): Task[] {
  return readArray<Task>(STORAGE_KEYS.TASKS);
}

export function writeTasks(tasks: Task[]): void {
  writeArray(STORAGE_KEYS.TASKS, tasks);
}

export function readActivities(): TaskActivity[] {
  return readArray<TaskActivity>(STORAGE_KEYS.ACTIVITY);
}

export function writeActivities(items: TaskActivity[]): void {
  writeArray(STORAGE_KEYS.ACTIVITY, items);
}

export function addActivity(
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

export function readProjects(): Project[] {
  return readArray<Project>(STORAGE_KEYS.PROJECTS);
}

export function writeProjects(projects: Project[]): void {
  writeArray(STORAGE_KEYS.PROJECTS, projects);
}

export function readSections(): Section[] {
  return readArray<Section>(STORAGE_KEYS.SECTIONS);
}

export function writeSections(sections: Section[]): void {
  writeArray(STORAGE_KEYS.SECTIONS, sections);
}

export function readLabels(): Label[] {
  return readArray<Label>(STORAGE_KEYS.LABELS);
}

export function writeLabels(labels: Label[]): void {
  writeArray(STORAGE_KEYS.LABELS, labels);
}

export function readTaskLabelLinks(): TaskLabelLink[] {
  return readArray<TaskLabelLink>(STORAGE_KEYS.TASK_LABELS);
}

export function writeTaskLabelLinks(links: TaskLabelLink[]): void {
  writeArray(STORAGE_KEYS.TASK_LABELS, links);
}

export function readTemplates(): ProjectTemplate[] {
  const stored = readArray<ProjectTemplate>(STORAGE_KEYS.TEMPLATES);
  const now = new Date().toISOString();
  const existingIds = new Set(stored.map((item) => item.id));
  const missingBuiltins = BUILTIN_TEMPLATES.filter((tpl) => !existingIds.has(tpl.id)).map(
    (tpl) => ({
      ...tpl,
      createdAt: now,
      updatedAt: now,
    }),
  );
  if (missingBuiltins.length > 0) {
    const merged = [...missingBuiltins, ...stored];
    writeArray(STORAGE_KEYS.TEMPLATES, merged);
    return merged;
  }
  return stored;
}

export function writeTemplates(templates: ProjectTemplate[]): void {
  writeArray(STORAGE_KEYS.TEMPLATES, templates);
}

export function readRecentSearches(): RecentSearchItem[] {
  return readArray<RecentSearchItem>(STORAGE_KEYS.RECENT_SEARCHES);
}

export function writeRecentSearches(items: RecentSearchItem[]): void {
  writeArray(STORAGE_KEYS.RECENT_SEARCHES, items);
}

export function readSavedFilters(): SavedFilter[] {
  return readArray<SavedFilter>(STORAGE_KEYS.SAVED_FILTERS);
}

export function writeSavedFilters(filters: SavedFilter[]): void {
  writeArray(STORAGE_KEYS.SAVED_FILTERS, filters);
}

export function readSearchHistoryEntries(): SearchHistoryEntry[] {
  return readArray<RecentSearchItem & Partial<SearchHistoryEntry>>(
    STORAGE_KEYS.RECENT_SEARCHES,
  ).map((item) => ({
    id: item.id,
    query: item.query,
    searchedAt: item.searchedAt,
    resultCount: typeof item.resultCount === 'number' ? item.resultCount : 0,
    isSavedAsFilter: Boolean(item.isSavedAsFilter),
  }));
}

export function writeSearchHistoryEntries(items: SearchHistoryEntry[]): void {
  writeArray(STORAGE_KEYS.RECENT_SEARCHES, items);
}

function convertLegacySavedFilter(legacy: SavedFilter): CustomFilter {
  const conditions: FilterConditionNode[] = [];
  let idx = 0;
  try {
    const parsed = JSON.parse(legacy.filterJson) as {
      priority?: string | number;
      status?: string;
      projectId?: string;
      labelId?: string;
      dueWindow?: string;
      search?: string;
    };
    if (
      parsed.priority &&
      parsed.priority !== 'all' &&
      [1, 2, 3, 4].includes(Number(parsed.priority))
    ) {
      idx += 1;
      conditions.push({
        kind: 'condition',
        id: `migrated-${idx}`,
        field: 'priority',
        operator: 'is',
        value: Number(parsed.priority),
      });
    }
    if (parsed.status && parsed.status !== 'all') {
      idx += 1;
      conditions.push({
        kind: 'condition',
        id: `migrated-${idx}`,
        field: 'status',
        operator: 'is',
        value: parsed.status === 'todo' ? 'active' : parsed.status,
      });
    }
    if (parsed.projectId && parsed.projectId !== 'all') {
      idx += 1;
      conditions.push({
        kind: 'condition',
        id: `migrated-${idx}`,
        field: 'project',
        operator: 'is',
        value: parsed.projectId,
      });
    }
    if (parsed.labelId && parsed.labelId !== 'all') {
      idx += 1;
      conditions.push({
        kind: 'condition',
        id: `migrated-${idx}`,
        field: 'label',
        operator: 'has',
        value: parsed.labelId,
      });
    }
    if (parsed.dueWindow && parsed.dueWindow !== 'all') {
      idx += 1;
      if (parsed.dueWindow === 'no_date') {
        conditions.push({
          kind: 'condition',
          id: `migrated-${idx}`,
          field: 'due_date',
          operator: 'is_empty',
          value: null,
        });
      } else {
        const mapped =
          parsed.dueWindow === 'this_week'
            ? 'this_week'
            : parsed.dueWindow === 'today' || parsed.dueWindow === 'overdue'
              ? parsed.dueWindow
              : null;
        if (mapped) {
          conditions.push({
            kind: 'condition',
            id: `migrated-${idx}`,
            field: 'due_date',
            operator: 'is',
            value: mapped,
          });
        }
      }
    }
    if (parsed.search && parsed.search.trim()) {
      idx += 1;
      conditions.push({
        kind: 'condition',
        id: `migrated-${idx}`,
        field: 'keyword',
        operator: 'contains',
        value: parsed.search.trim(),
      });
    }
  } catch {
    // Ignore malformed legacy filterJson
  }

  return {
    id: legacy.id,
    name: legacy.name,
    description: legacy.description,
    icon: 'filter',
    color: legacy.color || '#3B82F6',
    queryDefinition: {
      version: 1,
      logic: 'all',
      conditions,
    },
    queryVersion: 1,
    position: legacy.position,
    isFavorite: legacy.isFavorite,
    createdAt: legacy.createdAt,
    updatedAt: legacy.updatedAt,
    deletedAt: null,
  };
}

export function readCustomFilters(): CustomFilter[] {
  const storage = getLocalStorage();
  if (!storage) {
    return [];
  }
  const raw = storage.getItem(STORAGE_KEYS.CUSTOM_FILTERS);
  if (raw === null) {
    const legacy = readSavedFilters();
    if (legacy.length > 0) {
      const migrated = legacy.map(convertLegacySavedFilter);
      writeArray(STORAGE_KEYS.CUSTOM_FILTERS, migrated);
      return migrated;
    }
    return [];
  }
  return readArray<CustomFilter>(STORAGE_KEYS.CUSTOM_FILTERS);
}

export function writeCustomFilters(filters: CustomFilter[]): void {
  writeArray(STORAGE_KEYS.CUSTOM_FILTERS, filters);
}

export function readStoredSearchSettings(): Partial<SearchSettings> | null {
  const storage = getLocalStorage();
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(STORAGE_KEYS.SEARCH_SETTINGS);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Partial<SearchSettings>)
      : null;
  } catch {
    return null;
  }
}

export function writeStoredSearchSettings(settings: SearchSettings): void {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  storage.setItem(STORAGE_KEYS.SEARCH_SETTINGS, JSON.stringify(settings));
}

export function readRecurrenceRules(): RecurrenceRule[] {
  return readArray<RecurrenceRule>(STORAGE_KEYS.RECURRENCE_RULES).map((rule) => ({
    ...rule,
    defaultReminders: Array.isArray(rule.defaultReminders) ? rule.defaultReminders : [],
  }));
}

export function writeRecurrenceRules(rules: RecurrenceRule[]): void {
  writeArray(STORAGE_KEYS.RECURRENCE_RULES, rules);
}

export function readTaskRecurrenceLinks(): TaskRecurrenceLink[] {
  return readArray<TaskRecurrenceLink>(STORAGE_KEYS.TASK_RECURRENCE);
}

export function writeTaskRecurrenceLinks(links: TaskRecurrenceLink[]): void {
  writeArray(STORAGE_KEYS.TASK_RECURRENCE, links);
}

export function readReminders(): Reminder[] {
  return readArray<Reminder>(STORAGE_KEYS.REMINDERS);
}

export function writeReminders(reminders: Reminder[]): void {
  writeArray(STORAGE_KEYS.REMINDERS, reminders);
}

export function readNotificationHistory(): NotificationHistoryItem[] {
  return readArray<NotificationHistoryItem>(STORAGE_KEYS.NOTIFICATION_HISTORY);
}

export function writeNotificationHistory(items: NotificationHistoryItem[]): void {
  writeArray(STORAGE_KEYS.NOTIFICATION_HISTORY, items);
}

export function readStoredNotificationSettings(): Partial<NotificationSettings> | null {
  const storage = getLocalStorage();
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(STORAGE_KEYS.NOTIFICATION_SETTINGS);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Partial<NotificationSettings>)
      : null;
  } catch {
    return null;
  }
}

export function writeStoredNotificationSettings(settings: NotificationSettings): void {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  storage.setItem(STORAGE_KEYS.NOTIFICATION_SETTINGS, JSON.stringify(settings));
}

export function readViewPreferencesMap(): Record<string, ViewPreferences> {
  const storage = getLocalStorage();
  if (!storage) {
    return {};
  }
  try {
    const raw = storage.getItem(STORAGE_KEYS.VIEW_PREFERENCES);
    if (!raw) {
      return {};
    }
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, ViewPreferences>)
      : {};
  } catch {
    return {};
  }
}

export function writeViewPreferencesMap(map: Record<string, ViewPreferences>): void {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  storage.setItem(STORAGE_KEYS.VIEW_PREFERENCES, JSON.stringify(map));
}

export interface StreakTargetHistoryEntry {
  effectiveDate: string;
  dailyTarget: number;
  updatedAt: string;
}

export interface InsightDismissalRecord {
  id: string;
  insightKey: string;
  metricFingerprint: string;
  dismissedAt: string;
}

export function readProductivityGoals(): ProductivityGoal[] {
  return readArray<ProductivityGoal>(STORAGE_KEYS.PRODUCTIVITY_GOALS);
}

export function writeProductivityGoals(goals: ProductivityGoal[]): void {
  writeArray(STORAGE_KEYS.PRODUCTIVITY_GOALS, goals);
}

export function readGoalProgressHistory(): GoalProgressHistoryEntry[] {
  return readArray<GoalProgressHistoryEntry>(STORAGE_KEYS.GOAL_PROGRESS_HISTORY);
}

export function writeGoalProgressHistory(entries: GoalProgressHistoryEntry[]): void {
  writeArray(STORAGE_KEYS.GOAL_PROGRESS_HISTORY, entries);
}

export function readStoredProductivitySettings(): Partial<ProductivitySettings> | null {
  const storage = getLocalStorage();
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(STORAGE_KEYS.PRODUCTIVITY_SETTINGS);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Partial<ProductivitySettings>)
      : null;
  } catch {
    return null;
  }
}

export function writeStoredProductivitySettings(settings: ProductivitySettings): void {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  storage.setItem(STORAGE_KEYS.PRODUCTIVITY_SETTINGS, JSON.stringify(settings));
}

export function readStreakTargetHistory(): StreakTargetHistoryEntry[] {
  return readArray<StreakTargetHistoryEntry>(STORAGE_KEYS.STREAK_TARGET_HISTORY);
}

export function writeStreakTargetHistory(entries: StreakTargetHistoryEntry[]): void {
  writeArray(STORAGE_KEYS.STREAK_TARGET_HISTORY, entries);
}

export function readInsightDismissals(): InsightDismissalRecord[] {
  return readArray<InsightDismissalRecord>(STORAGE_KEYS.INSIGHT_DISMISSALS);
}

export function writeInsightDismissals(entries: InsightDismissalRecord[]): void {
  writeArray(STORAGE_KEYS.INSIGHT_DISMISSALS, entries);
}

export function hydrateLabel(label: Label, tasks: Task[], links: TaskLabelLink[]): Label {
  const activeTaskIds = new Set(
    tasks
      .filter((t) => t.deletedAt === null && t.parentTaskId === null && t.status === 'todo')
      .map((t) => t.id),
  );
  const taskCount = links.filter(
    (link) => link.labelId === label.id && activeTaskIds.has(link.taskId),
  ).length;
  return {...label, taskCount};
}

export function hydrateTask(
  tasks: Task[],
  target: Task,
  links: TaskLabelLink[] = readTaskLabelLinks(),
  labels: Label[] = readLabels(),
  recurrenceRules: RecurrenceRule[] = readRecurrenceRules(),
  recurrenceLinks: TaskRecurrenceLink[] = readTaskRecurrenceLinks(),
): Task {
  const children = tasks.filter(
    (item) => item.parentTaskId === target.id && item.deletedAt === null,
  );
  const attachedLabelIds = new Set(
    links.filter((link) => link.taskId === target.id).map((link) => link.labelId),
  );
  const attachedLabels = labels
    .filter((label) => attachedLabelIds.has(label.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((label) => hydrateLabel(label, tasks, links));

  const recLink = recurrenceLinks.find((item) => item.taskId === target.id);
  const recRuleId = target.recurrenceRuleId ?? recLink?.recurrenceRuleId ?? null;
  const recRule = recRuleId ? recurrenceRules.find((r) => r.id === recRuleId) : undefined;

  return {
    ...target,
    subtaskCount: children.length,
    completedSubtaskCount: children.filter((item) => item.status === 'completed').length,
    labels: attachedLabels,
    recurrenceRuleId: recRuleId,
    occurrenceDate: target.occurrenceDate ?? recLink?.occurrenceDate ?? null,
    isRecurring: Boolean(target.isRecurring || recRuleId),
    recurrenceSummary: recRule?.ruleSummary ?? target.recurrenceSummary ?? null,
    isRecurrenceModified: Boolean(recLink?.isIndividuallyModified ?? target.isRecurrenceModified),
  };
}

export function hydrateProject(project: Project, tasks: Task[]): Project {
  const projectRoots = tasks.filter(
    (t) => t.projectId === project.id && t.deletedAt === null && t.parentTaskId === null,
  );
  return {
    ...project,
    taskCount: projectRoots.length,
    completedTaskCount: projectRoots.filter((t) => t.status === 'completed').length,
  };
}

export function hydrateSection(section: Section, tasks: Task[]): Section {
  const taskCount = tasks.filter(
    (t) =>
      t.sectionId === section.id &&
      t.deletedAt === null &&
      t.parentTaskId === null &&
      t.status === 'todo',
  ).length;
  return {...section, taskCount};
}

export function collectDescendantIds(tasks: Task[], rootId: string): string[] {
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

export function validateProjectAndSectionScope(
  projectId: string | null,
  sectionId: string | null,
): void {
  if (projectId) {
    const projects = readProjects();
    const project = projects.find((p) => p.id === projectId);
    if (!project || project.deletedAt !== null) {
      throw new Error('Target project not found.');
    }
  }

  if (sectionId) {
    if (!projectId) {
      throw new Error('Cannot assign a section without a valid project.');
    }
    const sections = readSections();
    const section = sections.find((s) => s.id === sectionId);
    if (!section) {
      throw new Error('Target section not found.');
    }
    if (section.projectId !== projectId) {
      throw new Error('Selected section does not belong to the selected project.');
    }
  }
}

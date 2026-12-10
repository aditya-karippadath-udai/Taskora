import {parseSearchQuery, resolveDateBounds} from '@/features/search/services/searchQueryParser';
import type {
  DateCondition,
  ParsedSearchQuery,
  SearchAllResponse,
  SearchCondition,
  SearchHistoryEntry,
  SearchLabelHit,
  SearchProjectHit,
  SearchRequest,
  SearchSectionHit,
  SearchSettings,
  SearchSuggestionItem,
  SearchTaskHit,
  SearchTasksPage,
  UpdateSearchSettingsInput,
} from '@/features/search/types/search';
import type {Label} from '@/features/labels/types/label';
import type {Project, Section} from '@/features/projects/types/project';
import type {Task} from '@/features/tasks/types/task';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {
  hydrateProject,
  hydrateSection,
  readLabels,
  readProjects,
  readReminders,
  readSearchHistoryEntries,
  readSections,
  readStoredSearchSettings,
  readTaskLabelLinks,
  readTasks,
  writeSearchHistoryEntries,
  writeStoredSearchSettings,
} from '@/services/webStorageCore';

interface SearchIndexContext {
  projectsById: Map<string, Project>;
  sectionsById: Map<string, Section>;
  labelsByTaskId: Map<string, Label[]>;
  activeReminderCountByTaskId: Map<string, number>;
  subtaskCountsByTaskId: Map<string, {total: number; completed: number}>;
}

function buildSearchContext(
  allTasks: Task[],
  projects: Project[],
  sections: Section[],
  labels: Label[],
): SearchIndexContext {
  const projectsById = new Map<string, Project>();
  for (const p of projects) {
    if (p.deletedAt === null) {
      projectsById.set(p.id, p);
    }
  }

  const sectionsById = new Map<string, Section>();
  for (const s of sections) {
    sectionsById.set(s.id, s);
  }

  const labelsById = new Map<string, Label>();
  for (const l of labels) {
    labelsById.set(l.id, l);
  }

  const links = readTaskLabelLinks();
  const labelsByTaskId = new Map<string, Label[]>();
  for (const link of links) {
    const label = labelsById.get(link.labelId);
    if (!label) continue;
    const list = labelsByTaskId.get(link.taskId);
    if (list) {
      list.push(label);
    } else {
      labelsByTaskId.set(link.taskId, [label]);
    }
  }
  for (const list of labelsByTaskId.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name));
  }

  const reminders = readReminders();
  const activeReminderCountByTaskId = new Map<string, number>();
  for (const r of reminders) {
    if (
      r.deletedAt === null &&
      r.isEnabled &&
      (r.status === 'scheduled' || r.status === 'snoozed')
    ) {
      activeReminderCountByTaskId.set(
        r.taskId,
        (activeReminderCountByTaskId.get(r.taskId) ?? 0) + 1,
      );
    }
  }

  const subtaskCountsByTaskId = new Map<string, {total: number; completed: number}>();
  for (const t of allTasks) {
    if (t.deletedAt === null && t.parentTaskId) {
      const prev = subtaskCountsByTaskId.get(t.parentTaskId) ?? {total: 0, completed: 0};
      prev.total += 1;
      if (t.status === 'completed') prev.completed += 1;
      subtaskCountsByTaskId.set(t.parentTaskId, prev);
    }
  }

  return {
    projectsById,
    sectionsById,
    labelsByTaskId,
    activeReminderCountByTaskId,
    subtaskCountsByTaskId,
  };
}

function toLocalYmdFromIso(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    return iso.slice(0, 10);
  }
  return getLocalTodayYmd(dt);
}

function matchDateValue(
  dateYmd: string | null,
  cond: DateCondition,
  todayYmd: string,
  isDueField: boolean,
  status: Task['status'],
): boolean {
  const bounds = resolveDateBounds(cond, todayYmd);
  switch (bounds.kind) {
    case 'null':
      return dateYmd === null;
    case 'eq':
      return dateYmd === bounds.date;
    case 'lt':
      return dateYmd !== null && dateYmd < bounds.date;
    case 'gt':
      return dateYmd !== null && dateYmd > bounds.date;
    case 'overdue_before':
      return isDueField
        ? status === 'todo' && dateYmd !== null && dateYmd < bounds.cutoff
        : dateYmd !== null && dateYmd < bounds.cutoff;
    case 'between':
      return dateYmd !== null && dateYmd >= bounds.start && dateYmd <= bounds.end;
  }
}

function evalCondition(
  task: Task,
  node: SearchCondition,
  todayYmd: string,
  searchInDescriptions: boolean,
  ctx: SearchIndexContext,
): boolean {
  switch (node.kind) {
    case 'text':
    case 'phrase': {
      const needle = node.value.toLowerCase();
      if (task.title.toLowerCase().includes(needle)) return true;
      if (
        searchInDescriptions &&
        task.description &&
        task.description.toLowerCase().includes(needle)
      ) {
        return true;
      }
      if (task.id.toLowerCase().includes(needle)) return true;
      const proj = task.projectId ? ctx.projectsById.get(task.projectId) : undefined;
      if (proj && proj.name.toLowerCase().includes(needle)) return true;
      const sec = task.sectionId ? ctx.sectionsById.get(task.sectionId) : undefined;
      if (sec && sec.name.toLowerCase().includes(needle)) return true;
      const lbls = ctx.labelsByTaskId.get(task.id) ?? task.labels;
      if (lbls.some((l) => l.name.toLowerCase().includes(needle))) return true;
      return false;
    }
    case 'exclude_text': {
      const needle = node.value.toLowerCase();
      if (task.title.toLowerCase().includes(needle)) return false;
      if (
        searchInDescriptions &&
        task.description &&
        task.description.toLowerCase().includes(needle)
      ) {
        return false;
      }
      return true;
    }
    case 'priority':
      return task.priority === node.value;
    case 'status':
      switch (node.value) {
        case 'active':
          return task.status === 'todo' && !task.isArchived;
        case 'completed':
          return task.status === 'completed';
        case 'overdue':
          return task.status === 'todo' && task.dueDate !== null && task.dueDate < todayYmd;
        case 'archived':
          return task.isArchived;
      }
    case 'due_date':
      return matchDateValue(task.dueDate, node.value, todayYmd, true, task.status);
    case 'project': {
      const target = node.value.trim().toLowerCase();
      if (target === 'inbox' || target === 'none') {
        return task.projectId === null;
      }
      const proj = task.projectId ? ctx.projectsById.get(task.projectId) : undefined;
      return Boolean(proj && proj.name.toLowerCase().includes(target));
    }
    case 'section': {
      const target = node.value.trim().toLowerCase();
      if (target === 'none' || target === 'unsectioned') {
        return task.sectionId === null;
      }
      const sec = task.sectionId ? ctx.sectionsById.get(task.sectionId) : undefined;
      return Boolean(sec && sec.name.toLowerCase().includes(target));
    }
    case 'label': {
      const target = node.value.trim().toLowerCase();
      const lbls = ctx.labelsByTaskId.get(task.id) ?? task.labels;
      if (target === 'none') {
        return lbls.length === 0;
      }
      return lbls.some((l) => l.name.toLowerCase().includes(target));
    }
    case 'recurring':
      return Boolean(task.isRecurring) === node.value;
    case 'has_reminder': {
      const count = ctx.activeReminderCountByTaskId.get(task.id) ?? 0;
      return node.value ? count > 0 : count === 0;
    }
    case 'favorite':
      return Boolean(task.isFavorite) === node.value;
    case 'duration': {
      if (task.estimatedDuration === null) return false;
      const mins = task.estimatedDuration;
      switch (node.value.op) {
        case 'eq':
          return mins === node.value.minutes;
        case 'gt':
          return mins > node.value.minutes;
        case 'gte':
          return mins >= node.value.minutes;
        case 'lt':
          return mins < node.value.minutes;
        case 'lte':
          return mins <= node.value.minutes;
      }
    }
    case 'created':
      return matchDateValue(
        toLocalYmdFromIso(task.createdAt),
        node.value,
        todayYmd,
        false,
        task.status,
      );
    case 'completed':
      if (node.value.type === 'none') {
        return task.completedAt === null;
      }
      return (
        task.status === 'completed' &&
        task.completedAt !== null &&
        matchDateValue(
          toLocalYmdFromIso(task.completedAt),
          node.value,
          todayYmd,
          false,
          task.status,
        )
      );
    case 'and':
      return node.value.every((child) =>
        evalCondition(task, child, todayYmd, searchInDescriptions, ctx),
      );
    case 'or':
      return node.value.some((child) =>
        evalCondition(task, child, todayYmd, searchInDescriptions, ctx),
      );
    case 'not':
      return !evalCondition(task, node.value, todayYmd, searchInDescriptions, ctx);
  }
}

function astContainsOverdueDue(node: SearchCondition): boolean {
  if (node.kind === 'due_date') {
    return node.value.type === 'overdue' || node.value.type === 'overdue_more_than_days';
  }
  if (node.kind === 'and' || node.kind === 'or') {
    return node.value.some(astContainsOverdueDue);
  }
  if (node.kind === 'not') {
    return astContainsOverdueDue(node.value);
  }
  return false;
}

function hydrateHit(
  task: Task,
  ctx: SearchIndexContext,
  highlightTerms: string[],
  operatorsDetected: string[],
): SearchTaskHit {
  const proj = task.projectId ? ctx.projectsById.get(task.projectId) : undefined;
  const sec = task.sectionId ? ctx.sectionsById.get(task.sectionId) : undefined;
  const lbls = ctx.labelsByTaskId.get(task.id) ?? task.labels ?? [];
  const counts = ctx.subtaskCountsByTaskId.get(task.id) ?? {total: 0, completed: 0};
  const activeReminderCount = ctx.activeReminderCountByTaskId.get(task.id) ?? 0;

  const matched = new Set<string>(operatorsDetected);
  const titleL = task.title.toLowerCase();
  const descL = (task.description ?? '').toLowerCase();
  const idL = task.id.toLowerCase();
  const projL = (proj?.name ?? '').toLowerCase();
  const secL = (sec?.name ?? '').toLowerCase();

  for (const term of highlightTerms) {
    const tL = term.toLowerCase();
    if (titleL.includes(tL)) matched.add('title');
    if (descL && descL.includes(tL)) matched.add('description');
    if (idL.includes(tL)) matched.add('id');
    if (projL && projL.includes(tL)) matched.add('project');
    if (secL && secL.includes(tL)) matched.add('section');
    if (lbls.some((l) => l.name.toLowerCase().includes(tL))) matched.add('label');
  }

  return {
    task: {
      ...task,
      labels: lbls,
      subtaskCount: counts.total,
      completedSubtaskCount: counts.completed,
    },
    projectName: proj?.name ?? null,
    projectColor: proj?.color ?? null,
    sectionName: sec?.name ?? null,
    hasActiveReminder: activeReminderCount > 0,
    activeReminderCount,
    matchedFields: Array.from(matched).sort(),
  };
}

function executeWebTaskSearch(
  parsed: ParsedSearchQuery,
  todayYmd: string,
  includeCompleted: boolean,
  searchInDescriptions: boolean,
  limit: number,
  offset: number,
  ctx: SearchIndexContext,
  allTasks: Task[],
): {items: SearchTaskHit[]; totalCount: number; hasMore: boolean} {
  const hasExplicitStatus = parsed.operatorsDetected.some(
    (op) => op === 'status' || op === 'completed',
  );
  const hasOverdueDue = parsed.ast ? astContainsOverdueDue(parsed.ast) : false;
  const requireTodo = !includeCompleted && !hasExplicitStatus && !hasOverdueDue;

  const matching: Task[] = [];
  for (const task of allTasks) {
    if (task.deletedAt !== null) continue;
    if (requireTodo && task.status !== 'todo') continue;
    if (parsed.ast && !evalCondition(task, parsed.ast, todayYmd, searchInDescriptions, ctx)) {
      continue;
    }
    matching.push(task);
  }

  matching.sort((a, b) => {
    const statusDiff = (a.status === 'todo' ? 0 : 1) - (b.status === 'todo' ? 0 : 1);
    if (statusDiff !== 0) return statusDiff;
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate);
    }
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  const clampedLimit = Math.max(1, Math.min(500, limit));
  const clampedOffset = Math.max(0, offset);
  const slice = matching.slice(clampedOffset, clampedOffset + clampedLimit);
  const items = slice.map((t) =>
    hydrateHit(t, ctx, parsed.highlightTerms, parsed.operatorsDetected),
  );
  return {
    items,
    totalCount: matching.length,
    hasMore: clampedOffset + items.length < matching.length,
  };
}

function defaultSearchSettings(): SearchSettings {
  return {
    id: 'default',
    enableSearchHistory: true,
    defaultSearchScope: 'all',
    defaultResultLimit: 50,
    searchInDescriptions: true,
    includeCompletedInSearch: true,
    showSearchSuggestions: true,
    enableAdvancedQuerySyntax: true,
    updatedAt: new Date().toISOString(),
  };
}

export const webSearchStorage = {
  getSearchSettings(): SearchSettings {
    const base = defaultSearchSettings();
    const stored = readStoredSearchSettings();
    return stored ? {...base, ...stored, id: 'default'} : base;
  },

  updateSearchSettings(input: UpdateSearchSettingsInput): SearchSettings {
    const current = webSearchStorage.getSearchSettings();
    const updated: SearchSettings = {
      ...current,
      ...input,
      defaultResultLimit:
        input.defaultResultLimit !== undefined
          ? Math.max(5, Math.min(500, input.defaultResultLimit))
          : current.defaultResultLimit,
      updatedAt: new Date().toISOString(),
    };
    writeStoredSearchSettings(updated);
    return updated;
  },

  getSearchHistory(limit = 25): SearchHistoryEntry[] {
    return readSearchHistoryEntries()
      .sort((a, b) => b.searchedAt.localeCompare(a.searchedAt))
      .slice(0, Math.max(1, Math.min(100, limit)));
  },

  saveSearchHistory(query: string, resultCount: number): SearchHistoryEntry[] {
    const trimmed = query.trim();
    if (!trimmed) return webSearchStorage.getSearchHistory(25);
    const now = new Date().toISOString();
    const existing = readSearchHistoryEntries().filter((e) => e.query !== trimmed);
    const previous = readSearchHistoryEntries().find((e) => e.query === trimmed);
    const next: SearchHistoryEntry[] = [
      {
        id: previous?.id ?? crypto.randomUUID(),
        query: trimmed,
        searchedAt: now,
        resultCount,
        isSavedAsFilter: previous?.isSavedAsFilter ?? false,
      },
      ...existing,
    ].slice(0, 25);
    writeSearchHistoryEntries(next);
    return next;
  },

  deleteSearchHistoryEntry(id: string): void {
    const next = readSearchHistoryEntries().filter((e) => e.id !== id);
    writeSearchHistoryEntries(next);
  },

  clearSearchHistory(): void {
    writeSearchHistoryEntries([]);
  },

  markSearchSavedAsFilter(query: string): void {
    const trimmed = query.trim();
    if (!trimmed) return;
    const next = readSearchHistoryEntries().map((e) =>
      e.query === trimmed ? {...e, isSavedAsFilter: true} : e,
    );
    writeSearchHistoryEntries(next);
  },

  searchAll(request: SearchRequest): SearchAllResponse {
    const started = performance.now();
    const settings = webSearchStorage.getSearchSettings();
    const useAdvanced = request.useAdvancedSyntax ?? settings.enableAdvancedQuerySyntax;
    const includeCompleted = request.includeCompleted ?? settings.includeCompletedInSearch;
    const searchInDescriptions = request.searchInDescriptions ?? settings.searchInDescriptions;
    const limit = request.limit ?? settings.defaultResultLimit;
    const offset = request.offset ?? 0;
    const scope = request.scope ?? settings.defaultSearchScope;
    const todayYmd = request.todayDate ?? getLocalTodayYmd();

    const parsed = parseSearchQuery(request.query, useAdvanced);
    if (!parsed.isValid || !parsed.normalizedQuery) {
      return {
        query: request.query,
        parsed,
        tasks: [],
        totalTasks: 0,
        hasMoreTasks: false,
        projects: [],
        sections: [],
        labels: [],
        highlightTerms: parsed.highlightTerms,
        durationMs: Math.round(performance.now() - started),
      };
    }

    const allTasks = readTasks();
    const allProjects = readProjects();
    const allSections = readSections();
    const allLabels = readLabels();
    const ctx = buildSearchContext(allTasks, allProjects, allSections, allLabels);

    const taskRes =
      scope === 'all' || scope === 'tasks'
        ? executeWebTaskSearch(
            parsed,
            todayYmd,
            includeCompleted,
            searchInDescriptions,
            limit,
            offset,
            ctx,
            allTasks,
          )
        : {items: [], totalCount: 0, hasMore: false};

    const terms = parsed.highlightTerms.map((t) => t.toLowerCase());
    const projects: SearchProjectHit[] =
      (scope === 'all' || scope === 'projects') && terms.length > 0
        ? allProjects
            .filter(
              (p) =>
                p.deletedAt === null &&
                terms.every(
                  (t) =>
                    p.name.toLowerCase().includes(t) ||
                    (p.description ?? '').toLowerCase().includes(t),
                ),
            )
            .slice(0, 25)
            .map((p) => {
              const matchedFields: string[] = [];
              if (terms.some((t) => p.name.toLowerCase().includes(t))) matchedFields.push('name');
              if (p.description && terms.some((t) => p.description!.toLowerCase().includes(t))) {
                matchedFields.push('description');
              }
              return {project: hydrateProject(p, allTasks), matchedFields};
            })
        : [];

    const sections: SearchSectionHit[] =
      (scope === 'all' || scope === 'sections') && terms.length > 0
        ? allSections
            .filter((s) => {
              const proj = ctx.projectsById.get(s.projectId);
              if (!proj) return false;
              return terms.every(
                (t) => s.name.toLowerCase().includes(t) || proj.name.toLowerCase().includes(t),
              );
            })
            .slice(0, 25)
            .map((s) => {
              const proj = ctx.projectsById.get(s.projectId)!;
              return {
                section: hydrateSection(s, allTasks),
                projectName: proj.name,
                projectColor: proj.color,
              };
            })
        : [];

    const labels: SearchLabelHit[] =
      (scope === 'all' || scope === 'labels') && terms.length > 0
        ? allLabels
            .filter((l) =>
              terms.every((t) => {
                const clean = t.replace(/^[@#]+/, '');
                return (
                  l.name.toLowerCase().includes(clean) ||
                  (l.description ?? '').toLowerCase().includes(clean)
                );
              }),
            )
            .slice(0, 25)
            .map((label) => ({label}))
        : [];

    const totalCombined = taskRes.totalCount + projects.length + sections.length + labels.length;
    if (request.saveHistory && settings.enableSearchHistory) {
      webSearchStorage.saveSearchHistory(parsed.normalizedQuery, totalCombined);
    }

    return {
      query: request.query,
      parsed,
      tasks: taskRes.items,
      totalTasks: taskRes.totalCount,
      hasMoreTasks: taskRes.hasMore,
      projects,
      sections,
      labels,
      highlightTerms: parsed.highlightTerms,
      durationMs: Math.round(performance.now() - started),
    };
  },

  searchTasksPage(request: SearchRequest): SearchTasksPage {
    const settings = webSearchStorage.getSearchSettings();
    const useAdvanced = request.useAdvancedSyntax ?? settings.enableAdvancedQuerySyntax;
    const includeCompleted = request.includeCompleted ?? settings.includeCompletedInSearch;
    const searchInDescriptions = request.searchInDescriptions ?? settings.searchInDescriptions;
    const limit = request.limit ?? settings.defaultResultLimit;
    const offset = request.offset ?? 0;
    const todayYmd = request.todayDate ?? getLocalTodayYmd();

    const parsed = parseSearchQuery(request.query, useAdvanced);
    if (!parsed.isValid || !parsed.normalizedQuery) {
      return {
        items: [],
        totalCount: 0,
        hasMore: false,
        parsed,
        highlightTerms: parsed.highlightTerms,
      };
    }

    const allTasks = readTasks();
    const ctx = buildSearchContext(allTasks, readProjects(), readSections(), readLabels());
    const res = executeWebTaskSearch(
      parsed,
      todayYmd,
      includeCompleted,
      searchInDescriptions,
      limit,
      offset,
      ctx,
      allTasks,
    );

    if (request.saveHistory && settings.enableSearchHistory) {
      webSearchStorage.saveSearchHistory(parsed.normalizedQuery, res.totalCount);
    }

    return {
      items: res.items,
      totalCount: res.totalCount,
      hasMore: res.hasMore,
      parsed,
      highlightTerms: parsed.highlightTerms,
    };
  },

  getSearchSuggestions(partialQuery: string, cursorPosition?: number): SearchSuggestionItem[] {
    const settings = webSearchStorage.getSearchSettings();
    if (!settings.showSearchSuggestions) return [];

    const cursor = Math.min(cursorPosition ?? partialQuery.length, partialQuery.length);
    const prefixSlice = partialQuery.slice(0, cursor);
    const lastSep = Math.max(prefixSlice.lastIndexOf(' '), prefixSlice.lastIndexOf('('));
    const tokenStart = lastSep + 1;
    const activeToken = prefixSlice.slice(tokenStart);
    const activeLower = activeToken.toLowerCase();

    const quoteIfNeeded = (val: string) => (val.includes(' ') ? `"${val}"` : val);

    if (!partialQuery.trim()) {
      const suggestions: SearchSuggestionItem[] = [];
      if (settings.enableSearchHistory) {
        for (const h of webSearchStorage.getSearchHistory(6)) {
          suggestions.push({
            kind: 'history',
            label: h.query,
            detail: `Recent · ${h.resultCount} matches`,
            insertText: h.query,
            replacementStart: 0,
            replacementEnd: partialQuery.length,
            color: null,
          });
        }
      }
      for (const [preset, detail] of [
        ['priority:p1 status:active', 'Urgent active tasks'],
        ['due:overdue>3d', 'Overdue by more than 3 days'],
        ['due:thisweek status:active', 'Due this week'],
        ['has:reminder status:active', 'Tasks with active reminders'],
        ['duration:>1h status:active', 'Tasks longer than 1 hour'],
      ] as const) {
        suggestions.push({
          kind: 'preset',
          label: preset,
          detail,
          insertText: preset,
          replacementStart: 0,
          replacementEnd: partialQuery.length,
          color: null,
        });
      }
      return suggestions;
    }

    const colonIdx = activeToken.indexOf(':');
    if (colonIdx > 0) {
      const opRaw = activeToken.slice(0, colonIdx);
      const valRaw = activeToken.slice(colonIdx + 1);
      const prefixSign = opRaw.startsWith('-') ? '-' : '';
      const opLower = opRaw.replace(/^-/, '').toLowerCase();
      const valClean = valRaw.replace(/^"/, '').toLowerCase();
      const out: SearchSuggestionItem[] = [];

      const pushOpVal = (
        kind: SearchSuggestionItem['kind'],
        label: string,
        detail: string,
        insertText: string,
        color: string | null = null,
      ) => {
        out.push({
          kind,
          label,
          detail,
          insertText,
          replacementStart: tokenStart,
          replacementEnd: cursor,
          color,
        });
      };

      if (opLower === 'priority' || opLower === 'p') {
        for (const [v, d] of [
          ['p1', 'Urgent (Priority 1)'],
          ['p2', 'High (Priority 2)'],
          ['p3', 'Medium (Priority 3)'],
          ['p4', 'Low (Priority 4)'],
        ]) {
          if (v.startsWith(valClean)) {
            pushOpVal(
              'operator_value',
              `${prefixSign}priority:${v}`,
              d,
              `${prefixSign}priority:${v} `,
            );
          }
        }
      } else if (opLower === 'status' || opLower === 'is') {
        for (const [v, d] of [
          ['active', 'Incomplete non-archived tasks'],
          ['completed', 'Completed tasks'],
          ['overdue', 'Past due incomplete tasks'],
          ['archived', 'Archived tasks'],
        ]) {
          if (v.startsWith(valClean)) {
            pushOpVal('operator_value', `${prefixSign}status:${v}`, d, `${prefixSign}status:${v} `);
          }
        }
      } else if (opLower === 'due') {
        for (const [v, d] of [
          ['today', 'Due today'],
          ['tomorrow', 'Due tomorrow'],
          ['overdue', 'Overdue tasks'],
          ['overdue>3d', 'Overdue by more than 3 days'],
          ['thisweek', 'Due this week'],
          ['nextweek', 'Due next week'],
          ['thismonth', 'Due this month'],
          ['next7days', 'Due in the next 7 days'],
          ['none', 'No due date'],
        ]) {
          if (v.startsWith(valClean)) {
            pushOpVal('operator_value', `${prefixSign}due:${v}`, d, `${prefixSign}due:${v} `);
          }
        }
      } else if (opLower === 'project') {
        for (const p of readProjects().filter((p) => p.deletedAt === null && !p.isArchived)) {
          if (p.name.toLowerCase().includes(valClean)) {
            const q = quoteIfNeeded(p.name);
            pushOpVal(
              'project',
              `${prefixSign}project:${q}`,
              `Project · ${p.name}`,
              `${prefixSign}project:${q} `,
              p.color,
            );
          }
        }
      } else if (opLower === 'section') {
        const projMap = new Map(
          readProjects()
            .filter((p) => p.deletedAt === null)
            .map((p) => [p.id, p]),
        );
        for (const s of readSections()) {
          const proj = projMap.get(s.projectId);
          if (proj && s.name.toLowerCase().includes(valClean)) {
            const q = quoteIfNeeded(s.name);
            pushOpVal(
              'section',
              `${prefixSign}section:${q}`,
              `Section in ${proj.name}`,
              `${prefixSign}section:${q} `,
            );
          }
        }
      } else if (opLower === 'label' || opLower === 'tag') {
        for (const l of readLabels()) {
          if (l.name.toLowerCase().includes(valClean)) {
            const q = quoteIfNeeded(l.name);
            pushOpVal(
              'label',
              `${prefixSign}label:${q}`,
              `Label · #${l.name}`,
              `${prefixSign}label:${q} `,
              l.color,
            );
          }
        }
      } else if (opLower === 'has') {
        for (const [v, d] of [
          ['reminder', 'Has active scheduled reminder'],
          ['no-reminder', 'No active scheduled reminder'],
        ]) {
          if (v.startsWith(valClean)) {
            pushOpVal('operator_value', `${prefixSign}has:${v}`, d, `${prefixSign}has:${v} `);
          }
        }
      } else if (opLower === 'recurring' || opLower === 'favorite') {
        for (const v of ['true', 'false']) {
          if (v.startsWith(valClean)) {
            pushOpVal(
              'operator_value',
              `${prefixSign}${opLower}:${v}`,
              `Match ${opLower} = ${v}`,
              `${prefixSign}${opLower}:${v} `,
            );
          }
        }
      } else if (opLower === 'duration') {
        for (const [v, d] of [
          ['>30m', 'Longer than 30 minutes'],
          ['>1h', 'Longer than 1 hour'],
          ['<30m', 'Under 30 minutes'],
          ['>=90m', '90 minutes or more'],
        ]) {
          if (v.startsWith(valClean)) {
            pushOpVal(
              'operator_value',
              `${prefixSign}duration:${v}`,
              d,
              `${prefixSign}duration:${v} `,
            );
          }
        }
      } else if (opLower === 'created' || opLower === 'completed') {
        for (const [v, d] of [
          ['today', 'Today'],
          ['yesterday', 'Yesterday'],
          ['thisweek', 'This week'],
          ['thismonth', 'This month'],
        ]) {
          if (v.startsWith(valClean)) {
            pushOpVal(
              'operator_value',
              `${prefixSign}${opLower}:${v}`,
              d,
              `${prefixSign}${opLower}:${v} `,
            );
          }
        }
      }
      return out.slice(0, 12);
    }

    const suggestions: SearchSuggestionItem[] = [];
    for (const [op, detail] of [
      ['priority:', 'Filter by priority (p1–p4)'],
      ['status:', 'active, completed, overdue, archived'],
      ['due:', 'today, tomorrow, overdue, overdue>3d, thisweek, none'],
      ['project:', 'Filter by project name'],
      ['section:', 'Filter by section name'],
      ['label:', 'Filter by label name'],
      ['recurring:', 'true or false'],
      ['has:', 'reminder or no-reminder'],
      ['favorite:', 'true or false'],
      ['duration:', '>30m, <2h, >=90m'],
      ['created:', 'today, thisweek, YYYY-MM-DD'],
      ['completed:', 'today, thisweek, YYYY-MM-DD'],
    ]) {
      if (!activeLower || op.startsWith(activeLower)) {
        suggestions.push({
          kind: 'operator',
          label: op,
          detail,
          insertText: op,
          replacementStart: tokenStart,
          replacementEnd: cursor,
          color: null,
        });
      }
    }

    if (activeToken.length >= 2 && !activeToken.startsWith('-')) {
      const seen = new Set<string>();
      for (const t of readTasks()) {
        if (t.deletedAt !== null) continue;
        if (t.title.toLowerCase().includes(activeLower) && !seen.has(t.title)) {
          seen.add(t.title);
          suggestions.push({
            kind: 'task',
            label: t.title,
            detail: 'Matching task title',
            insertText: quoteIfNeeded(t.title),
            replacementStart: tokenStart,
            replacementEnd: cursor,
            color: null,
          });
          if (seen.size >= 5) break;
        }
      }
    }

    return suggestions.slice(0, 14);
  },
};

import {beforeEach, describe, expect, it} from 'vitest';
import {
  webFilterStorage,
  validateFilterDefinition,
} from '@/features/filters/services/webFilterStorage';
import type {FilterDefinition} from '@/features/filters/types/filter';
import {webLabelStorage} from '@/features/labels/services/webLabelStorage';
import {webProjectStorage} from '@/features/projects/services/webProjectStorage';
import {webRecurrenceStorage} from '@/features/recurrence/services/webRecurrenceStorage';
import {webReminderStorage} from '@/features/reminders/services/webReminderStorage';
import {
  convertSearchAstToFilterDefinition,
  parseSearchQuery,
} from '@/features/search/services/searchQueryParser';
import {webSearchStorage} from '@/features/search/services/webSearchStorage';
import {webTaskStorage} from '@/features/tasks/services/webTaskStorage';
import {readTasks, writeTasks} from '@/services/webStorageCore';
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

const TODAY = '2026-12-09'; // Wednesday

describe('Taskora Phase 8 Advanced Search & Custom Filters', () => {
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
  });

  function seedRichWorkspace() {
    const backendProj = webProjectStorage.createProject({
      name: 'Backend',
      description: 'Core API & SQLite infrastructure',
      color: '#3B82F6',
    });
    const personalProj = webProjectStorage.createProject({
      name: 'Personal',
      description: 'Errands and reading list',
      color: '#16A34A',
    });

    const authSec = webProjectStorage.createSection({
      projectId: backendProj.id,
      name: 'Authentication',
    });
    const perfSec = webProjectStorage.createSection({
      projectId: backendProj.id,
      name: 'Performance',
    });

    const urgentLbl = webLabelStorage.createLabel({
      name: 'urgent',
      color: '#EF4444',
      description: 'Immediate attention required',
    });
    const deepLbl = webLabelStorage.createLabel({
      name: 'deep-work',
      color: '#8B5CF6',
      description: 'Focused engineering blocks',
    });

    const t1 = webTaskStorage.createTask({
      title: 'Fix OAuth token refresh bug',
      description: 'Investigate refresh race condition in Backend API',
      priority: 1,
      dueDate: '2026-12-04', // 5 days overdue relative to 2026-12-09
      projectId: backendProj.id,
      sectionId: authSec.id,
      labelIds: [urgentLbl.id],
      estimatedDuration: 90,
      isFavorite: true,
    });

    const recRes = webRecurrenceStorage.createRecurrenceRule({
      titleTemplate: 'Benchmark SQLite FTS5 query latency',
      descriptionTemplate: 'Verify 10k task search speed under 200ms',
      priority: 2,
      projectId: backendProj.id,
      sectionId: perfSec.id,
      labelIds: [deepLbl.id],
      estimatedDuration: 120,
      frequency: 'weekly',
      interval: 1,
      daysOfWeek: [5],
      startDate: '2026-12-11',
      endCondition: 'after_count',
      maxOccurrences: 1,
      todayDate: TODAY,
      windowDays: 14,
    });
    const t2 = recRes.createdTasks[0];

    const t3 = webTaskStorage.createTask({
      title: 'Buy groceries and coffee beans',
      description: 'Organic whole bean espresso',
      priority: 4,
      dueDate: TODAY,
      projectId: personalProj.id,
      estimatedDuration: 25,
    });

    const t4 = webTaskStorage.createTask({
      title: 'Read database internals chapter 7',
      description: 'B-Tree write amplification notes',
      priority: 3,
      dueDate: null,
      estimatedDuration: 45,
    });

    const t5 = webTaskStorage.createTask({
      title: 'Deploy migration v7 tests',
      description: 'Verify schema index creation',
      priority: 2,
      dueDate: '2026-12-07',
      projectId: backendProj.id,
      sectionId: perfSec.id,
      labelIds: [urgentLbl.id],
      estimatedDuration: 30,
    });
    webTaskStorage.completeTask(t5.id);

    webReminderStorage.createReminder({
      taskId: t1.id,
      reminderType: 'absolute',
      triggerAt: '2026-12-09T15:00:00.000Z',
    });

    return {
      backendProj,
      personalProj,
      authSec,
      perfSec,
      urgentLbl,
      deepLbl,
      t1,
      t2,
      t3,
      t4,
      t5,
    };
  }

  it('parses structured queries, boolean precedence, parentheses, exclusions, and surfaces syntax errors', () => {
    const valid = parseSearchQuery(
      '(priority:p1 OR priority:p2) project:Backend -legacy "token refresh" due:thisweek',
      true,
    );
    expect(valid.isValid).toBe(true);
    expect(valid.error).toBeNull();
    expect(valid.operatorsDetected).toEqual(expect.arrayContaining(['priority', 'project', 'due']));
    expect(valid.highlightTerms).toContain('token refresh');
    expect(valid.highlightTerms).not.toContain('legacy');

    const badParen = parseSearchQuery('(priority:p1 AND due:today', true);
    expect(badParen.isValid).toBe(false);
    expect(badParen.error).toMatch(/parenthes/i);

    const badOp = parseSearchQuery('unknownop:value', true);
    expect(badOp.isValid).toBe(false);
    expect(badOp.error).toMatch(/Unknown search operator/i);

    const badDate = parseSearchQuery('due:2026-13-45', true);
    expect(badDate.isValid).toBe(false);

    const empty = parseSearchQuery('   ', true);
    expect(empty.isValid).toBe(true);
    expect(empty.ast).toBeNull();
  });

  it('evaluates keyword, partial, quoted, negative, all 12 operators, boolean expressions, and categorized hits', () => {
    const {t1, t2, t3, t4, t5} = seedRichWorkspace();

    // Partial & case-insensitive + quoted phrase + exclude
    const kw = webSearchStorage.searchAll({
      query: '"token refresh" -coffee',
      todayDate: TODAY,
    });
    expect(kw.tasks.map((h) => h.task.id)).toEqual([t1.id]);
    expect(kw.tasks[0].matchedFields).toContain('title');

    // High-priority incomplete tasks
    const highActive = webSearchStorage.searchAll({
      query: '(priority:p1 OR priority:p2) status:active',
      todayDate: TODAY,
    });
    expect(highActive.tasks.map((h) => h.task.id).sort()).toEqual([t1.id, t2.id].sort());

    // Overdue by more than 3 days (t1 is 5 days overdue; t5 is completed)
    const overdue3 = webSearchStorage.searchAll({
      query: 'due:overdue>3d',
      todayDate: TODAY,
    });
    expect(overdue3.tasks.map((h) => h.task.id)).toEqual([t1.id]);

    // Due this week under Backend project
    const weekBackend = webSearchStorage.searchAll({
      query: 'due:thisweek project:Backend status:active',
      todayDate: TODAY,
    });
    expect(weekBackend.tasks.map((h) => h.task.id)).toEqual([t2.id]);

    // Label, section, recurring, favorite, duration, reminder, no due date, completed
    expect(
      webSearchStorage
        .searchAll({query: 'label:urgent status:active', todayDate: TODAY})
        .tasks.map((h) => h.task.id),
    ).toEqual([t1.id]);

    expect(
      webSearchStorage.searchAll({query: 'section:Performance status:active', todayDate: TODAY})
        .tasks[0].task.id,
    ).toBe(t2.id);

    expect(
      webSearchStorage
        .searchAll({query: 'recurring:true', todayDate: TODAY})
        .tasks.map((h) => h.task.id),
    ).toEqual([t2.id]);

    expect(
      webSearchStorage
        .searchAll({query: 'has:reminder status:active', todayDate: TODAY})
        .tasks.map((h) => h.task.id),
    ).toEqual([t1.id]);

    expect(
      webSearchStorage
        .searchAll({query: 'favorite:true', todayDate: TODAY})
        .tasks.map((h) => h.task.id),
    ).toEqual([t1.id]);

    expect(
      webSearchStorage
        .searchAll({query: 'duration:>1h', todayDate: TODAY})
        .tasks.map((h) => h.task.id)
        .sort(),
    ).toEqual([t1.id, t2.id].sort());

    expect(
      webSearchStorage
        .searchAll({query: 'duration:>=2h', todayDate: TODAY})
        .tasks.map((h) => h.task.id),
    ).toEqual([t2.id]);

    expect(
      webSearchStorage.searchAll({query: 'due:none', todayDate: TODAY}).tasks.map((h) => h.task.id),
    ).toEqual([t4.id]);

    expect(
      webSearchStorage
        .searchAll({query: 'status:completed', todayDate: TODAY})
        .tasks.map((h) => h.task.id),
    ).toEqual([t5.id]);

    expect(
      webSearchStorage
        .searchAll({query: 'NOT project:Backend status:active', todayDate: TODAY})
        .tasks.map((h) => h.task.id)
        .sort(),
    ).toEqual([t3.id, t4.id].sort());

    // Categorized hits across projects, sections, and labels
    const cat = webSearchStorage.searchAll({query: 'Backend', todayDate: TODAY});
    expect(cat.projects.length).toBe(1);
    expect(cat.projects[0].project.name).toBe('Backend');
  });

  it('tracks search history, respects search settings toggles, and generates contextual autocomplete suggestions', () => {
    seedRichWorkspace();

    const emptySug = webSearchStorage.getSearchSuggestions('', 0);
    expect(emptySug.some((s) => s.kind === 'preset')).toBe(true);

    const projSug = webSearchStorage.getSearchSuggestions('priority:p1 project:Back', 24);
    expect(projSug.some((s) => s.kind === 'project' && s.label.includes('Backend'))).toBe(true);

    const lblSug = webSearchStorage.getSearchSuggestions('label:urg', 9);
    expect(lblSug.some((s) => s.kind === 'label' && s.label.includes('urgent'))).toBe(true);

    // Save search history with resultCount & markSavedAsFilter
    const res = webSearchStorage.searchAll({
      query: 'priority:p1',
      todayDate: TODAY,
      saveHistory: true,
    });
    expect(res.totalTasks).toBe(1);

    let history = webSearchStorage.getSearchHistory(10);
    expect(history).toHaveLength(1);
    expect(history[0].resultCount).toBe(1);
    expect(history[0].isSavedAsFilter).toBe(false);

    webSearchStorage.markSearchSavedAsFilter('priority:p1');
    history = webSearchStorage.getSearchHistory(10);
    expect(history[0].isSavedAsFilter).toBe(true);

    webSearchStorage.deleteSearchHistoryEntry(history[0].id);
    expect(webSearchStorage.getSearchHistory(10)).toHaveLength(0);

    // Disabling searchInDescriptions omits description-only hits
    webSearchStorage.updateSearchSettings({searchInDescriptions: false});
    const noDesc = webSearchStorage.searchAll({query: 'espresso', todayDate: TODAY});
    expect(noDesc.totalTasks).toBe(0);

    webSearchStorage.updateSearchSettings({searchInDescriptions: true});
    const withDesc = webSearchStorage.searchAll({query: 'espresso', todayDate: TODAY});
    expect(withDesc.totalTasks).toBe(1);
  });

  it('validates, previews, creates, duplicates, soft-deletes without losing tasks, restores, and reorders custom filters', () => {
    const {backendProj, urgentLbl, t1, t2} = seedRichWorkspace();

    const badDef: FilterDefinition = {
      version: 1,
      logic: 'all',
      conditions: [
        {
          kind: 'condition',
          id: 'bad-1',
          field: 'priority',
          operator: 'is',
          value: [9],
        },
      ],
    };
    const badVal = validateFilterDefinition(badDef);
    expect(badVal.valid).toBe(false);

    const nestedDef: FilterDefinition = {
      version: 1,
      logic: 'all',
      conditions: [
        {
          kind: 'condition',
          id: 'c1',
          field: 'project',
          operator: 'is',
          value: backendProj.id,
        },
        {
          kind: 'group',
          id: 'g1',
          logic: 'any',
          conditions: [
            {kind: 'condition', id: 'c2', field: 'label', operator: 'has', value: urgentLbl.id},
            {kind: 'condition', id: 'c3', field: 'recurring', operator: 'is', value: true},
          ],
        },
        {
          kind: 'condition',
          id: 'c4',
          field: 'status',
          operator: 'is',
          value: 'active',
        },
      ],
    };

    const preview = webFilterStorage.previewCustomFilter({
      queryDefinition: nestedDef,
      todayDate: TODAY,
    });
    expect(preview.valid).toBe(true);
    expect(preview.totalCount).toBe(2);
    expect(preview.sampleTasks.map((t) => t.id).sort()).toEqual([t1.id, t2.id].sort());

    const created = webFilterStorage.createCustomFilter({
      name: 'Backend Critical & Recurring',
      description: 'Active Backend items that are urgent or recurring',
      icon: 'flame',
      color: '#ef4444',
      queryDefinition: nestedDef,
      isFavorite: true,
    });
    expect(created.color).toBe('#EF4444');

    const executed = webFilterStorage.executeCustomFilter({
      filterId: created.id,
      todayDate: TODAY,
    });
    expect(executed.totalCount).toBe(2);

    // Scope override isolates Today view
    const scopedToday = webFilterStorage.executeCustomFilter({
      filterId: created.id,
      todayDate: TODAY,
      scopeOverride: {scope: 'today', includeCompleted: false},
    });
    expect(scopedToday.items.map((t) => t.id)).toEqual([t1.id]);

    // Duplicate & Reorder
    const dup = webFilterStorage.duplicateCustomFilter(created.id);
    expect(dup.name).toBe('Backend Critical & Recurring (Copy)');
    const reordered = webFilterStorage.reorderCustomFilters({orderedIds: [dup.id, created.id]});
    expect(reordered).toHaveLength(2);

    // Deleting custom filter never deletes underlying tasks
    webFilterStorage.deleteCustomFilter(created.id);
    expect(webFilterStorage.listCustomFilters(false).map((f) => f.id)).toEqual([dup.id]);
    expect(readTasks().filter((t) => t.deletedAt === null).length).toBeGreaterThanOrEqual(5);

    const restored = webFilterStorage.restoreCustomFilter(created.id);
    expect(restored.deletedAt).toBeNull();
  });

  it('converts parsed search ASTs into FilterDefinitions accurately', () => {
    const {backendProj, urgentLbl} = seedRichWorkspace();
    const parsed = parseSearchQuery(
      'priority:p1 project:Backend label:urgent due:overdue>3d',
      true,
    );
    expect(parsed.isValid).toBe(true);

    const def = convertSearchAstToFilterDefinition(parsed, [backendProj], [], [urgentLbl]);
    const preview = webFilterStorage.previewCustomFilter({
      queryDefinition: def,
      todayDate: TODAY,
    });
    expect(preview.valid).toBe(true);
    expect(preview.totalCount).toBe(1);
  });

  it('benchmarks 10,000+ task search and custom filter execution under strict latency targets', () => {
    const backendProj = webProjectStorage.createProject({
      name: 'ScaleBenchmark',
      color: '#3B82F6',
    });
    const urgentLbl = webLabelStorage.createLabel({
      name: 'bench-urgent',
      color: '#EF4444',
    });

    const seeded: Task[] = [];
    const baseIso = '2026-12-01T10:00:00.000Z';
    for (let i = 0; i < 10000; i += 1) {
      seeded.push({
        id: `bench-task-${i}`,
        title:
          i % 50 === 0
            ? `Benchmark critical API gateway issue #${i}`
            : `Routine backlog item #${i}`,
        description: i % 25 === 0 ? 'Distributed cache invalidation audit' : null,
        status: i % 10 === 1 ? 'completed' : 'todo',
        priority: ((i % 4) + 1) as 1 | 2 | 3 | 4,
        dueDate: i % 5 === 0 ? '2026-12-05' : i % 3 === 0 ? TODAY : '2026-12-20',
        dueTime: null,
        deadline: null,
        projectId: i % 4 === 0 ? backendProj.id : null,
        sectionId: null,
        parentTaskId: null,
        position: i,
        estimatedDuration: i % 2 === 0 ? 90 : 20,
        actualDuration: 0,
        isFavorite: i % 100 === 0,
        isArchived: false,
        recurrenceRuleId: null,
        occurrenceDate: null,
        isRecurring: i % 20 === 0,
        recurrenceSummary: null,
        isRecurrenceModified: false,
        completedAt: i % 10 === 1 ? baseIso : null,
        createdAt: baseIso,
        updatedAt: baseIso,
        deletedAt: null,
        labels: i % 10 === 0 ? [urgentLbl] : [],
        subtaskCount: 0,
        completedSubtaskCount: 0,
      });
    }
    writeTasks(seeded);

    const tStart1 = performance.now();
    const searchPage = webSearchStorage.searchTasksPage({
      query: 'priority:p1 due:overdue status:active "gateway"',
      todayDate: TODAY,
      limit: 50,
      offset: 0,
    });
    const searchMs = performance.now() - tStart1;
    expect(searchPage.totalCount).toBeGreaterThan(0);
    expect(searchPage.items.length).toBeLessThanOrEqual(50);
    expect(searchMs).toBeLessThan(250);

    const tStart2 = performance.now();
    const allRes = webSearchStorage.searchAll({
      query: 'cache invalidation',
      todayDate: TODAY,
      limit: 25,
    });
    const allMs = performance.now() - tStart2;
    expect(allRes.totalTasks).toBe(400);
    expect(allRes.hasMoreTasks).toBe(true);
    expect(allMs).toBeLessThan(250);

    const benchFilterDef: FilterDefinition = {
      version: 1,
      logic: 'all',
      conditions: [
        {kind: 'condition', id: 'b1', field: 'project', operator: 'is', value: backendProj.id},
        {kind: 'condition', id: 'b2', field: 'priority', operator: 'at_least', value: 2},
        {kind: 'condition', id: 'b3', field: 'duration', operator: 'gt', value: 60},
        {kind: 'condition', id: 'b4', field: 'status', operator: 'is', value: 'active'},
      ],
    };
    const tStart3 = performance.now();
    const filterPage = webFilterStorage.executeCustomFilter({
      queryDefinition: benchFilterDef,
      todayDate: TODAY,
      limit: 50,
      offset: 0,
    });
    const filterMs = performance.now() - tStart3;
    expect(filterPage.totalCount).toBeGreaterThan(500);
    expect(filterPage.hasMore).toBe(true);
    expect(filterPage.items).toHaveLength(50);
    expect(filterMs).toBeLessThan(250);
  });
});

import type {
  CreateRecurrenceRuleInput,
  CreateRecurrenceRuleResponse,
  DeleteOccurrenceInput,
  EditOccurrenceInput,
  GenerationResult,
  RecurrencePreviewRequest,
  RecurrencePreviewResponse,
  RecurrenceRule,
  RescheduleOccurrenceInput,
  SeriesOccurrenceItem,
  SeriesOccurrencesResponse,
  TaskRecurrenceLink,
  UpdateRecurrenceRuleInput,
} from '@/features/recurrence/types/recurrence';
import {
  addDays,
  formatRuleSummary,
  formatYmd,
  generateOccurrenceDates,
  parseYmd,
  previewRecurrenceInWeb,
  validateAndNormalizeSpec,
  type NormalizedRuleSpec,
} from '@/features/recurrence/services/recurrenceDateCalculator';
import type {Task} from '@/features/tasks/types/task';
import {createTaskInternalWeb, syncTaskLabelsWeb} from '@/features/tasks/services/webTaskStorage';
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
  readLabels,
  readRecurrenceRules,
  readTaskLabelLinks,
  readTaskRecurrenceLinks,
  readTasks,
  validateProjectAndSectionScope,
  writeRecurrenceRules,
  writeTaskRecurrenceLinks,
  writeTasks,
} from '@/services/webStorageCore';
import {
  cancelPendingRemindersForTaskWeb,
  purgeRemindersForTasksWeb,
  recalculateRelativeRemindersForTaskWeb,
  sanitizeReminderTemplatesWeb,
  softDeleteRemindersForTaskWeb,
  syncOccurrenceRemindersForTaskWeb,
  utcNowIso,
} from '@/features/reminders/services/webReminderHelpers';

export const DEFAULT_ROLLING_WINDOW_DAYS = 30;
const MAX_OCCURRENCES_PER_PASS = 366;

function resolveToday(todayOverride?: string | null): {ymd: string; date: Date} {
  const ymd = todayOverride
    ? (validateDateString(todayOverride, 'Date') ?? getLocalTodayYmd())
    : getLocalTodayYmd();
  const date = parseYmd(ymd);
  if (!date) {
    throw new Error('Invalid reference date.');
  }
  return {ymd, date};
}

function validateLabelIdsWeb(labelIds: string[]): string[] {
  const validIds = new Set(readLabels().map((l) => l.id));
  const clean: string[] = [];
  for (const raw of labelIds) {
    const trimmed = raw.trim();
    if (!trimmed || clean.includes(trimmed)) {
      continue;
    }
    if (!validIds.has(trimmed)) {
      throw new Error('Selected label not found.');
    }
    clean.push(trimmed);
  }
  return clean;
}

function ruleToSpec(rule: RecurrenceRule): NormalizedRuleSpec {
  const result = validateAndNormalizeSpec({
    frequency: rule.frequency,
    interval: rule.interval,
    startDate: rule.startDate,
    endDate: rule.endDate,
    maxOccurrences: rule.maxOccurrences,
    daysOfWeek: rule.daysOfWeek,
    dayOfMonth: rule.dayOfMonth,
    monthOfYear: rule.monthOfYear,
    weekOfMonth: rule.weekOfMonth,
    weekdayOfMonth: rule.weekdayOfMonth,
    monthlyPolicy: rule.monthlyPolicy,
    endCondition: rule.endCondition,
  });
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.spec;
}

function generateOccurrencesForRuleWeb(
  rule: RecurrenceRule,
  todayDate: Date,
  todayStr: string,
  windowDays: number,
  now: string,
): {updatedRule: RecurrenceRule; createdIds: string[]} {
  if (!rule.isActive || rule.status !== 'active' || rule.deletedAt !== null) {
    return {updatedRule: rule, createdIds: []};
  }

  const spec = ruleToSpec(rule);
  const clampedWindow = Math.min(Math.max(windowDays, 1), 365);
  const horizon = addDays(todayDate, clampedWindow);
  const maxItems =
    spec.endCondition === 'after_count'
      ? Math.min(Math.max(spec.maxOccurrences ?? 1, 1), MAX_OCCURRENCES_PER_PASS)
      : MAX_OCCURRENCES_PER_PASS;

  const scheduled = generateOccurrenceDates(spec, horizon, maxItems);
  const backfillFloorStr = formatYmd(addDays(todayDate, -90));

  let allLinks = readTaskRecurrenceLinks();
  let ruleLinks = allLinks.filter((l) => l.recurrenceRuleId === rule.id);
  let nextIndex = ruleLinks.reduce((max, l) => Math.max(max, l.occurrenceIndex), 0);
  let lastDateSeen = rule.lastGeneratedDate;
  const createdIds: string[] = [];

  for (const item of scheduled) {
    if (spec.endCondition === 'never' && item.ymd < backfillFloorStr) {
      continue;
    }

    const existingLink = ruleLinks.find((l) => l.occurrenceDate === item.ymd);
    if (existingLink) {
      if (!lastDateSeen || item.ymd > lastDateSeen) {
        lastDateSeen = item.ymd;
      }
      continue;
    }

    nextIndex = Math.max(nextIndex, item.index - 1) + 1;

    const created = createTaskInternalWeb(
      {
        title: rule.titleTemplate,
        description: rule.descriptionTemplate,
        priority: rule.priority,
        dueDate: item.ymd,
        dueTime: rule.dueTime,
        deadline: null,
        estimatedDuration: rule.estimatedDuration,
        isFavorite: rule.isFavorite,
        parentTaskId: null,
        projectId: rule.projectId,
        sectionId: rule.sectionId,
        subtasks: rule.subtasks.length > 0 ? rule.subtasks : undefined,
        labelIds: rule.labelIds.length > 0 ? rule.labelIds : undefined,
        reminders: rule.defaultReminders.length > 0 ? rule.defaultReminders : undefined,
      },
      {
        recurrenceRuleId: rule.id,
        occurrenceDate: item.ymd,
        isRecurring: true,
        now,
      },
    );

    const newLink: TaskRecurrenceLink = {
      taskId: created.id,
      recurrenceRuleId: rule.id,
      occurrenceDate: item.ymd,
      occurrenceIndex: nextIndex,
      isTemplate: false,
      isSkipped: false,
      isIndividuallyModified: false,
      generatedAt: now,
    };

    allLinks = [...allLinks, newLink];
    ruleLinks = [...ruleLinks, newLink];
    writeTaskRecurrenceLinks(allLinks);

    createdIds.push(created.id);
    if (!lastDateSeen || item.ymd > lastDateSeen) {
      lastDateSeen = item.ymd;
    }
  }

  const tasks = readTasks();
  const tasksById = new Map(tasks.map((t) => [t.id, t]));
  const totalLinks = ruleLinks.length;

  const lookaheadHorizon = addDays(horizon, 370);
  const futureCandidates = generateOccurrenceDates(spec, lookaheadHorizon, 512);
  let nextOcc: string | null = null;

  for (const cand of futureCandidates) {
    if (cand.ymd < todayStr) {
      continue;
    }
    const existingLink = ruleLinks.find((l) => l.occurrenceDate === cand.ymd);
    if (existingLink) {
      if (existingLink.isSkipped) {
        continue;
      }
      const linkedTask = tasksById.get(existingLink.taskId);
      if (linkedTask && (linkedTask.deletedAt !== null || linkedTask.status === 'completed')) {
        continue;
      }
    }
    nextOcc = cand.ymd;
    break;
  }

  let seriesFinished = false;
  if (spec.endCondition === 'after_count') {
    seriesFinished = totalLinks >= (spec.maxOccurrences ?? 1) && nextOcc === null;
  } else if (spec.endCondition === 'on_date' && spec.endDateStr) {
    seriesFinished = spec.endDateStr < todayStr && nextOcc === null;
  }

  const updatedRule: RecurrenceRule = {
    ...rule,
    generatedCount: totalLinks,
    lastGeneratedDate: lastDateSeen,
    nextOccurrenceDate: nextOcc,
    status: seriesFinished ? 'completed' : rule.status,
    isActive: seriesFinished ? false : rule.isActive,
    updatedAt: now,
  };

  const rules = readRecurrenceRules().map((r) => (r.id === updatedRule.id ? updatedRule : r));
  writeRecurrenceRules(rules);

  return {updatedRule, createdIds};
}

function refreshRuleNextOccurrenceWeb(rule: RecurrenceRule, todayStr: string): RecurrenceRule {
  const links = readTaskRecurrenceLinks().filter((l) => l.recurrenceRuleId === rule.id);
  const tasksById = new Map(readTasks().map((t) => [t.id, t]));
  let best: string | null = null;

  for (const link of links) {
    if (link.isSkipped) continue;
    const task = tasksById.get(link.taskId);
    if (task && task.deletedAt === null && task.status === 'todo') {
      const effectiveDue = task.dueDate ?? link.occurrenceDate;
      if (effectiveDue >= todayStr && (best === null || effectiveDue < best)) {
        best = effectiveDue;
      }
    }
  }

  return {
    ...rule,
    nextOccurrenceDate: best,
  };
}

function applyTemplateToTaskWeb(
  tasks: Task[],
  taskId: string,
  rule: RecurrenceRule,
  now: string,
): Task[] {
  const descendants = new Set(collectDescendantIds(tasks, taskId));
  let updatedOccurrenceTask: Task | undefined;
  const nextTasks = tasks.map((t) => {
    if (t.id === taskId) {
      updatedOccurrenceTask = {
        ...t,
        title: rule.titleTemplate,
        description: rule.descriptionTemplate,
        priority: rule.priority,
        projectId: rule.projectId,
        sectionId: rule.sectionId,
        dueTime: rule.dueTime,
        estimatedDuration: rule.estimatedDuration,
        isFavorite: rule.isFavorite,
        updatedAt: now,
      };
      return updatedOccurrenceTask;
    }
    if (descendants.has(t.id)) {
      return {
        ...t,
        projectId: rule.projectId,
        sectionId: rule.sectionId,
        updatedAt: now,
      };
    }
    return t;
  });

  syncTaskLabelsWeb(taskId, rule.labelIds, now);
  if (updatedOccurrenceTask) {
    syncOccurrenceRemindersForTaskWeb(updatedOccurrenceTask, rule.defaultReminders, utcNowIso());
  }
  return nextTasks;
}

export const webRecurrenceStorage = {
  createRecurrenceRule(input: CreateRecurrenceRuleInput): CreateRecurrenceRuleResponse {
    const titleTemplate = validateTaskTitle(input.titleTemplate);
    const descriptionTemplate = input.descriptionTemplate?.trim() || null;
    const priority = validatePriority(input.priority ?? 4);
    const projectId = input.projectId?.trim() || null;
    const sectionId = projectId ? input.sectionId?.trim() || null : null;
    const dueTime = validateTimeString(input.dueTime);
    const estimatedDuration = validateDuration(input.estimatedDuration);
    const isFavorite = Boolean(input.isFavorite);
    const subtasks = (input.subtasks ?? []).map((s) => s.trim()).filter(Boolean);

    validateProjectAndSectionScope(projectId, sectionId);
    const labelIds = validateLabelIdsWeb(input.labelIds ?? []);
    const defaultReminders = sanitizeReminderTemplatesWeb(input.defaultReminders);

    const validated = validateAndNormalizeSpec({
      frequency: input.frequency,
      interval: input.interval ?? 1,
      startDate: input.startDate,
      endDate: input.endDate,
      maxOccurrences: input.maxOccurrences,
      daysOfWeek: input.daysOfWeek,
      dayOfMonth: input.dayOfMonth,
      monthOfYear: input.monthOfYear,
      weekOfMonth: input.weekOfMonth,
      weekdayOfMonth: input.weekdayOfMonth,
      monthlyPolicy: input.monthlyPolicy,
      endCondition: input.endCondition,
    });
    if (!validated.ok) {
      throw new Error(validated.error);
    }

    const spec = validated.spec;
    const {ymd: todayStr, date: todayDate} = resolveToday(input.todayDate);
    const windowDays = input.windowDays ?? DEFAULT_ROLLING_WINDOW_DAYS;
    const now = new Date().toISOString();

    const newRule: RecurrenceRule = {
      id: crypto.randomUUID(),
      titleTemplate,
      descriptionTemplate,
      priority,
      projectId,
      sectionId,
      dueTime,
      estimatedDuration,
      isFavorite,
      labelIds,
      subtasks,
      frequency: spec.frequency,
      interval: spec.interval,
      startDate: spec.startDateStr,
      endDate: spec.endDateStr,
      maxOccurrences: spec.maxOccurrences,
      daysOfWeek: spec.daysOfWeek,
      dayOfMonth: spec.dayOfMonth,
      monthOfYear: spec.monthOfYear,
      weekOfMonth: spec.weekOfMonth,
      weekdayOfMonth: spec.weekdayOfMonth,
      monthlyPolicy: spec.monthlyPolicy,
      endCondition: spec.endCondition,
      timezone: input.timezone?.trim() || 'local',
      status: 'active',
      ruleSummary: formatRuleSummary(spec),
      nextOccurrenceDate: spec.startDateStr,
      lastGeneratedDate: null,
      generatedCount: 0,
      isActive: true,
      defaultReminders,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    const rules = readRecurrenceRules();
    writeRecurrenceRules([newRule, ...rules]);

    const {updatedRule, createdIds} = generateOccurrencesForRuleWeb(
      newRule,
      todayDate,
      todayStr,
      windowDays,
      now,
    );

    const allTasks = readTasks();
    const labelLinks = readTaskLabelLinks();
    const labels = readLabels();
    const updatedRules = readRecurrenceRules();
    const recLinks = readTaskRecurrenceLinks();

    const createdTasks = createdIds
      .map((id) => allTasks.find((t) => t.id === id))
      .filter((t): t is Task => Boolean(t))
      .map((t) => hydrateTask(allTasks, t, labelLinks, labels, updatedRules, recLinks));

    return {
      rule: updatedRule,
      createdTasks,
    };
  },

  updateRecurrenceRule(input: UpdateRecurrenceRuleInput): RecurrenceRule {
    const rules = readRecurrenceRules();
    const existing = rules.find((r) => r.id === input.id && r.deletedAt === null);
    if (!existing) {
      throw new Error('Recurrence series not found.');
    }

    const {ymd: todayStr, date: todayDate} = resolveToday(input.todayDate);
    const windowDays = input.windowDays ?? DEFAULT_ROLLING_WINDOW_DAYS;
    const overwriteModified = Boolean(input.overwriteModified);

    const nextProjectId =
      input.projectId !== undefined ? input.projectId?.trim() || null : existing.projectId;
    let nextSectionId =
      input.sectionId !== undefined
        ? input.sectionId?.trim() || null
        : nextProjectId !== existing.projectId
          ? null
          : existing.sectionId;
    if (!nextProjectId) {
      nextSectionId = null;
    }
    validateProjectAndSectionScope(nextProjectId, nextSectionId);

    const nextLabelIds =
      input.labelIds !== undefined ? validateLabelIdsWeb(input.labelIds) : existing.labelIds;
    const nextDefaultReminders =
      input.defaultReminders !== undefined
        ? sanitizeReminderTemplatesWeb(input.defaultReminders)
        : existing.defaultReminders;

    const nextFrequency = input.frequency ?? existing.frequency;
    const nextInterval = input.interval ?? existing.interval;
    const nextStartDate = input.startDate ?? existing.startDate;
    const nextEndDate = input.endDate !== undefined ? input.endDate : existing.endDate;
    const nextMaxOccurrences =
      input.maxOccurrences !== undefined ? input.maxOccurrences : existing.maxOccurrences;
    const nextDaysOfWeek = input.daysOfWeek ?? existing.daysOfWeek;
    const nextDayOfMonth = input.dayOfMonth !== undefined ? input.dayOfMonth : existing.dayOfMonth;
    const nextMonthOfYear =
      input.monthOfYear !== undefined ? input.monthOfYear : existing.monthOfYear;
    const nextWeekOfMonth =
      input.weekOfMonth !== undefined ? input.weekOfMonth : existing.weekOfMonth;
    const nextWeekdayOfMonth =
      input.weekdayOfMonth !== undefined ? input.weekdayOfMonth : existing.weekdayOfMonth;
    const nextMonthlyPolicy = input.monthlyPolicy ?? existing.monthlyPolicy;
    const nextEndCondition = input.endCondition ?? existing.endCondition;

    const validated = validateAndNormalizeSpec({
      frequency: nextFrequency,
      interval: nextInterval,
      startDate: nextStartDate,
      endDate: nextEndDate,
      maxOccurrences: nextMaxOccurrences,
      daysOfWeek: nextDaysOfWeek,
      dayOfMonth: nextDayOfMonth,
      monthOfYear: nextMonthOfYear,
      weekOfMonth: nextWeekOfMonth,
      weekdayOfMonth: nextWeekdayOfMonth,
      monthlyPolicy: nextMonthlyPolicy,
      endCondition: nextEndCondition,
    });
    if (!validated.ok) {
      throw new Error(validated.error);
    }

    const spec = validated.spec;
    const scheduleChanged =
      existing.frequency !== spec.frequency ||
      existing.interval !== spec.interval ||
      existing.startDate !== spec.startDateStr ||
      existing.endDate !== spec.endDateStr ||
      existing.maxOccurrences !== spec.maxOccurrences ||
      JSON.stringify(existing.daysOfWeek) !== JSON.stringify(spec.daysOfWeek) ||
      existing.dayOfMonth !== spec.dayOfMonth ||
      existing.monthOfYear !== spec.monthOfYear ||
      existing.weekOfMonth !== spec.weekOfMonth ||
      existing.weekdayOfMonth !== spec.weekdayOfMonth ||
      existing.monthlyPolicy !== spec.monthlyPolicy ||
      existing.endCondition !== spec.endCondition;

    const now = new Date().toISOString();
    let updatedRule: RecurrenceRule = {
      ...existing,
      titleTemplate:
        input.titleTemplate !== undefined
          ? validateTaskTitle(input.titleTemplate)
          : existing.titleTemplate,
      descriptionTemplate:
        input.descriptionTemplate !== undefined
          ? input.descriptionTemplate?.trim() || null
          : existing.descriptionTemplate,
      priority: input.priority !== undefined ? validatePriority(input.priority) : existing.priority,
      projectId: nextProjectId,
      sectionId: nextSectionId,
      dueTime: input.dueTime !== undefined ? validateTimeString(input.dueTime) : existing.dueTime,
      estimatedDuration:
        input.estimatedDuration !== undefined
          ? validateDuration(input.estimatedDuration)
          : existing.estimatedDuration,
      isFavorite: input.isFavorite !== undefined ? input.isFavorite : existing.isFavorite,
      labelIds: nextLabelIds,
      frequency: spec.frequency,
      interval: spec.interval,
      startDate: spec.startDateStr,
      endDate: spec.endDateStr,
      maxOccurrences: spec.maxOccurrences,
      daysOfWeek: spec.daysOfWeek,
      dayOfMonth: spec.dayOfMonth,
      monthOfYear: spec.monthOfYear,
      weekOfMonth: spec.weekOfMonth,
      weekdayOfMonth: spec.weekdayOfMonth,
      monthlyPolicy: spec.monthlyPolicy,
      endCondition: spec.endCondition,
      ruleSummary: formatRuleSummary(spec),
      status: scheduleChanged && existing.status === 'completed' ? 'active' : existing.status,
      isActive: scheduleChanged && existing.status === 'completed' ? true : existing.isActive,
      defaultReminders: nextDefaultReminders,
      updatedAt: now,
    };

    const allLinks = readTaskRecurrenceLinks();
    const ruleLinks = allLinks.filter((l) => l.recurrenceRuleId === updatedRule.id);
    let tasks = readTasks();

    if (scheduleChanged) {
      const removeTaskIds = new Set<string>();
      for (const link of ruleLinks) {
        if (link.isSkipped) continue;
        if (
          link.occurrenceDate >= todayStr &&
          (!link.isIndividuallyModified || overwriteModified)
        ) {
          const task = tasks.find((t) => t.id === link.taskId);
          if (task && task.status === 'todo' && task.deletedAt === null) {
            removeTaskIds.add(task.id);
            for (const desc of collectDescendantIds(tasks, task.id)) {
              removeTaskIds.add(desc);
            }
          }
        }
      }
      if (removeTaskIds.size > 0) {
        tasks = tasks.filter((t) => !removeTaskIds.has(t.id));
        writeTasks(tasks);
        writeTaskRecurrenceLinks(allLinks.filter((l) => !removeTaskIds.has(l.taskId)));
        purgeRemindersForTasksWeb(removeTaskIds);
      }
    } else {
      let nextLinks = [...allLinks];
      for (const link of ruleLinks) {
        if (link.isSkipped) continue;
        if (link.isIndividuallyModified && !overwriteModified) continue;
        const task = tasks.find((t) => t.id === link.taskId);
        if (task && task.status === 'todo' && task.deletedAt === null) {
          tasks = applyTemplateToTaskWeb(tasks, task.id, updatedRule, now);
          if (overwriteModified && link.isIndividuallyModified) {
            nextLinks = nextLinks.map((item) =>
              item.taskId === task.id ? {...item, isIndividuallyModified: false} : item,
            );
          }
        }
      }
      writeTasks(tasks);
      writeTaskRecurrenceLinks(nextLinks);
    }

    writeRecurrenceRules(rules.map((r) => (r.id === updatedRule.id ? updatedRule : r)));

    if (updatedRule.isActive && updatedRule.status === 'active') {
      const result = generateOccurrencesForRuleWeb(
        updatedRule,
        todayDate,
        todayStr,
        windowDays,
        now,
      );
      updatedRule = result.updatedRule;
    } else {
      updatedRule = refreshRuleNextOccurrenceWeb(updatedRule, todayStr);
      writeRecurrenceRules(
        readRecurrenceRules().map((r) => (r.id === updatedRule.id ? updatedRule : r)),
      );
    }

    return updatedRule;
  },

  getRecurrenceRule(ruleId: string): RecurrenceRule {
    const found = readRecurrenceRules().find((r) => r.id === ruleId && r.deletedAt === null);
    if (!found) {
      throw new Error('Recurrence series not found.');
    }
    return found;
  },

  listRecurrenceRules(includeInactive: boolean = true): RecurrenceRule[] {
    return readRecurrenceRules()
      .filter(
        (r) => r.deletedAt === null && (includeInactive || (r.isActive && r.status === 'active')),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  previewRecurrenceDates(request: RecurrencePreviewRequest): RecurrencePreviewResponse {
    return previewRecurrenceInWeb(request);
  },

  generateOccurrences(todayOverride?: string | null, windowDays?: number | null): GenerationResult {
    const {ymd: todayStr, date: todayDate} = resolveToday(todayOverride);
    const window = windowDays ?? DEFAULT_ROLLING_WINDOW_DAYS;
    const now = new Date().toISOString();
    const activeRules = readRecurrenceRules().filter(
      (r) => r.deletedAt === null && r.isActive && r.status === 'active',
    );
    const createdTaskIds: string[] = [];

    for (const rule of activeRules) {
      const res = generateOccurrencesForRuleWeb(rule, todayDate, todayStr, window, now);
      createdTaskIds.push(...res.createdIds);
    }

    return {
      rulesProcessed: activeRules.length,
      occurrencesCreated: createdTaskIds.length,
      createdTaskIds,
    };
  },

  getSeriesOccurrences(
    ruleId: string,
    todayOverride?: string | null,
    limit: number = 50,
    offset: number = 0,
  ): SeriesOccurrencesResponse {
    const {ymd: todayStr} = resolveToday(todayOverride);
    const rule = readRecurrenceRules().find((r) => r.id === ruleId && r.deletedAt === null);
    if (!rule) {
      throw new Error('Recurrence series not found.');
    }

    const links = readTaskRecurrenceLinks()
      .filter((l) => l.recurrenceRuleId === ruleId)
      .sort(
        (a, b) =>
          a.occurrenceDate.localeCompare(b.occurrenceDate) || a.occurrenceIndex - b.occurrenceIndex,
      );

    const tasksById = new Map(readTasks().map((t) => [t.id, t]));
    const allItems: SeriesOccurrenceItem[] = [];
    let completedCount = 0;
    let overdueCount = 0;
    let futureCount = 0;
    let previousOccurrenceDate: string | null = null;
    let nextOccurrenceDate: string | null = null;

    for (const link of links) {
      const task = tasksById.get(link.taskId);
      if (!task) continue;

      const isCompleted = task.status === 'completed' && task.deletedAt === null;
      const isActiveTodo = task.status === 'todo' && task.deletedAt === null && !link.isSkipped;
      const effectiveDue = task.dueDate ?? link.occurrenceDate;
      const isOverdue = isActiveTodo && effectiveDue < todayStr;

      if (isCompleted) {
        completedCount += 1;
        if (!previousOccurrenceDate || link.occurrenceDate > previousOccurrenceDate) {
          previousOccurrenceDate = link.occurrenceDate;
        }
      } else if (isActiveTodo) {
        if (isOverdue) {
          overdueCount += 1;
        } else {
          futureCount += 1;
          if (!nextOccurrenceDate || effectiveDue < nextOccurrenceDate) {
            nextOccurrenceDate = effectiveDue;
          }
        }
      }

      allItems.push({
        taskId: task.id,
        title: task.title,
        status: link.isSkipped ? 'skipped' : task.status,
        scheduledOccurrenceDate: link.occurrenceDate,
        dueDate: task.dueDate,
        dueTime: task.dueTime,
        occurrenceIndex: link.occurrenceIndex,
        isSkipped: link.isSkipped,
        isIndividuallyModified: link.isIndividuallyModified,
        isOverdue,
        completedAt: task.completedAt,
        deletedAt: task.deletedAt,
      });
    }

    if (!nextOccurrenceDate) {
      nextOccurrenceDate = rule.nextOccurrenceDate;
    }

    const remainingCount =
      rule.maxOccurrences !== null ? Math.max(0, rule.maxOccurrences - completedCount) : null;

    const totalCount = allItems.length;
    const off = Math.min(Math.max(offset, 0), allItems.length);
    const lim = Math.min(Math.max(limit, 1), 200);
    const end = Math.min(off + lim, allItems.length);
    const occurrences = allItems.slice(off, end);

    return {
      rule,
      occurrences,
      totalCount,
      completedCount,
      overdueCount,
      futureCount,
      remainingCount,
      previousOccurrenceDate,
      nextOccurrenceDate,
      hasMore: end < allItems.length,
    };
  },

  completeOccurrence(taskId: string, todayOverride?: string | null): Task {
    const {ymd: todayStr, date: todayDate} = resolveToday(todayOverride);
    const now = new Date().toISOString();
    const tasks = readTasks();
    const idx = tasks.findIndex((t) => t.id === taskId);
    if (idx === -1) {
      throw new Error('Task not found.');
    }
    if (tasks[idx].deletedAt !== null) {
      throw new Error('Cannot complete a deleted task. Restore it first.');
    }

    const completedTask: Task = {
      ...tasks[idx],
      status: 'completed',
      completedAt: now,
      updatedAt: now,
    };
    const nextTasks = tasks.map((t, i) => (i === idx ? completedTask : t));
    writeTasks(nextTasks);
    cancelPendingRemindersForTaskWeb(completedTask.id, utcNowIso());
    addActivity(
      completedTask.id,
      'completed',
      `Completed recurring occurrence "${completedTask.title}"`,
      now,
    );

    if (completedTask.recurrenceRuleId) {
      const rule = readRecurrenceRules().find(
        (r) => r.id === completedTask.recurrenceRuleId && r.deletedAt === null,
      );
      if (rule) {
        if (rule.isActive && rule.status === 'active') {
          generateOccurrencesForRuleWeb(
            rule,
            todayDate,
            todayStr,
            DEFAULT_ROLLING_WINDOW_DAYS,
            now,
          );
        } else {
          const refreshed = {...refreshRuleNextOccurrenceWeb(rule, todayStr), updatedAt: now};
          writeRecurrenceRules(
            readRecurrenceRules().map((r) => (r.id === refreshed.id ? refreshed : r)),
          );
        }
      }
    }

    const finalTasks = readTasks();
    const fresh = finalTasks.find((t) => t.id === taskId)!;
    return hydrateTask(finalTasks, fresh);
  },

  editOccurrence(input: EditOccurrenceInput): Task {
    const {ymd: todayStr, date: todayDate} = resolveToday(input.todayDate);
    const overwriteModified = Boolean(input.overwriteModified);
    const now = new Date().toISOString();

    let tasks = readTasks();
    const targetIdx = tasks.findIndex((t) => t.id === input.taskId);
    if (targetIdx === -1) {
      throw new Error('Task not found.');
    }

    const allLinks = readTaskRecurrenceLinks();
    const anchorLink = allLinks.find((l) => l.taskId === input.taskId);

    if (input.scope === 'this_occurrence' || !anchorLink) {
      const target = {...tasks[targetIdx]};
      if (input.title !== undefined) target.title = validateTaskTitle(input.title);
      if (input.description !== undefined) target.description = input.description?.trim() || null;
      if (input.priority !== undefined) target.priority = validatePriority(input.priority);
      if (input.dueDate !== undefined)
        target.dueDate = validateDateString(input.dueDate, 'Due date');
      if (input.dueTime !== undefined) target.dueTime = validateTimeString(input.dueTime);
      if (input.estimatedDuration !== undefined) {
        target.estimatedDuration = validateDuration(input.estimatedDuration);
      }
      if (input.isFavorite !== undefined) target.isFavorite = input.isFavorite;
      if (input.projectId !== undefined) {
        const nextProj = input.projectId?.trim() || null;
        if (nextProj !== target.projectId && input.sectionId === undefined) {
          target.sectionId = null;
        }
        target.projectId = nextProj;
      }
      if (input.sectionId !== undefined) {
        target.sectionId = input.sectionId?.trim() || null;
      }
      if (!target.projectId) {
        target.sectionId = null;
      }
      validateProjectAndSectionScope(target.projectId, target.sectionId);
      target.updatedAt = now;

      tasks = tasks.map((t, i) => (i === targetIdx ? target : t));
      writeTasks(tasks);
      if (input.labelIds !== undefined) {
        syncTaskLabelsWeb(target.id, input.labelIds, now);
      }
      if (anchorLink) {
        writeTaskRecurrenceLinks(
          allLinks.map((l) => (l.taskId === target.id ? {...l, isIndividuallyModified: true} : l)),
        );
      }
      recalculateRelativeRemindersForTaskWeb(target, utcNowIso());
      addActivity(target.id, 'updated', 'Edited recurring occurrence', now);
      return hydrateTask(readTasks(), target);
    }

    const rules = readRecurrenceRules();
    const existingRule = rules.find(
      (r) => r.id === anchorLink.recurrenceRuleId && r.deletedAt === null,
    );
    if (!existingRule) {
      throw new Error('Recurrence series not found.');
    }

    const ruleLinks = allLinks.filter((l) => l.recurrenceRuleId === existingRule.id);
    const hasEarlier =
      input.scope === 'this_and_future' &&
      ruleLinks.some((l) => l.occurrenceDate < anchorLink.occurrenceDate);

    const resolveRuleFields = (base: RecurrenceRule): RecurrenceRule => {
      const nextProj =
        input.projectId !== undefined ? input.projectId?.trim() || null : base.projectId;
      let nextSec =
        input.sectionId !== undefined
          ? input.sectionId?.trim() || null
          : nextProj !== base.projectId
            ? null
            : base.sectionId;
      if (!nextProj) nextSec = null;
      validateProjectAndSectionScope(nextProj, nextSec);
      const nextLabels =
        input.labelIds !== undefined ? validateLabelIdsWeb(input.labelIds) : base.labelIds;

      return {
        ...base,
        titleTemplate:
          input.title !== undefined ? validateTaskTitle(input.title) : base.titleTemplate,
        descriptionTemplate:
          input.description !== undefined
            ? input.description?.trim() || null
            : base.descriptionTemplate,
        priority: input.priority !== undefined ? validatePriority(input.priority) : base.priority,
        dueTime: input.dueTime !== undefined ? validateTimeString(input.dueTime) : base.dueTime,
        estimatedDuration:
          input.estimatedDuration !== undefined
            ? validateDuration(input.estimatedDuration)
            : base.estimatedDuration,
        isFavorite: input.isFavorite !== undefined ? input.isFavorite : base.isFavorite,
        projectId: nextProj,
        sectionId: nextSec,
        labelIds: nextLabels,
        updatedAt: now,
      };
    };

    if (input.scope === 'entire_series' || !hasEarlier) {
      const updatedRule = resolveRuleFields(existingRule);
      writeRecurrenceRules(rules.map((r) => (r.id === updatedRule.id ? updatedRule : r)));

      let nextLinks = [...allLinks];
      for (const l of ruleLinks) {
        if (l.isSkipped) continue;
        if (input.scope === 'this_and_future' && l.occurrenceDate < anchorLink.occurrenceDate) {
          continue;
        }
        const isAnchor = l.taskId === anchorLink.taskId;
        if (l.isIndividuallyModified && !overwriteModified && !isAnchor) {
          continue;
        }
        const task = tasks.find((t) => t.id === l.taskId);
        if (task && task.status === 'todo' && task.deletedAt === null) {
          tasks = applyTemplateToTaskWeb(tasks, task.id, updatedRule, now);
          if ((overwriteModified || isAnchor) && l.isIndividuallyModified) {
            nextLinks = nextLinks.map((item) =>
              item.taskId === task.id ? {...item, isIndividuallyModified: false} : item,
            );
          }
        }
      }
      writeTasks(tasks);
      writeTaskRecurrenceLinks(nextLinks);
    } else {
      const anchorDate = parseYmd(anchorLink.occurrenceDate);
      if (!anchorDate) {
        throw new Error('Invalid occurrence date.');
      }
      const prevEndStr = formatYmd(addDays(anchorDate, -1));
      const earlierCount = ruleLinks.filter(
        (l) => l.occurrenceDate < anchorLink.occurrenceDate,
      ).length;

      let cappedRule: RecurrenceRule = {
        ...existingRule,
        endCondition: 'on_date',
        endDate: prevEndStr,
        maxOccurrences: null,
        status: 'completed',
        isActive: false,
        generatedCount: earlierCount,
        updatedAt: now,
      };
      try {
        cappedRule.ruleSummary = formatRuleSummary(ruleToSpec(cappedRule));
      } catch {
        // Keep existing summary if range collapsed below 1 day
      }

      const newRuleBase = resolveRuleFields({
        ...existingRule,
        id: crypto.randomUUID(),
        startDate: anchorLink.occurrenceDate,
        endCondition: existingRule.endCondition,
        endDate: existingRule.endDate,
        maxOccurrences:
          existingRule.endCondition === 'after_count' && existingRule.maxOccurrences !== null
            ? Math.max(1, existingRule.maxOccurrences - earlierCount)
            : null,
        status: 'active',
        isActive: true,
        lastGeneratedDate: null,
        generatedCount: 0,
        createdAt: now,
        updatedAt: now,
      });
      try {
        newRuleBase.ruleSummary = formatRuleSummary(ruleToSpec(newRuleBase));
      } catch {
        // Keep summary
      }

      const migratingLinks = ruleLinks
        .filter((l) => l.occurrenceDate >= anchorLink.occurrenceDate)
        .sort((a, b) => a.occurrenceDate.localeCompare(b.occurrenceDate));
      const migratingMap = new Map(migratingLinks.map((l, i) => [l.taskId, i + 1]));

      const updatedLinks = allLinks.map((l) => {
        const nextIdx = migratingMap.get(l.taskId);
        if (nextIdx === undefined) return l;
        const isAnchor = l.taskId === anchorLink.taskId;
        const shouldResetMod =
          !l.isSkipped && (overwriteModified || isAnchor) && l.isIndividuallyModified;
        return {
          ...l,
          recurrenceRuleId: newRuleBase.id,
          occurrenceIndex: nextIdx,
          isIndividuallyModified: shouldResetMod ? false : l.isIndividuallyModified,
        };
      });

      tasks = tasks.map((t) =>
        migratingMap.has(t.id) ? {...t, recurrenceRuleId: newRuleBase.id, updatedAt: now} : t,
      );

      for (const l of migratingLinks) {
        if (l.isSkipped) continue;
        const isAnchor = l.taskId === anchorLink.taskId;
        if (l.isIndividuallyModified && !overwriteModified && !isAnchor) continue;
        const task = tasks.find((t) => t.id === l.taskId);
        if (task && task.status === 'todo' && task.deletedAt === null) {
          tasks = applyTemplateToTaskWeb(tasks, task.id, newRuleBase, now);
        }
      }

      writeTasks(tasks);
      writeTaskRecurrenceLinks(updatedLinks);

      cappedRule = refreshRuleNextOccurrenceWeb(cappedRule, todayStr);
      newRuleBase.generatedCount = migratingLinks.length;
      writeRecurrenceRules([
        newRuleBase,
        ...rules.map((r) => (r.id === cappedRule.id ? cappedRule : r)),
      ]);

      generateOccurrencesForRuleWeb(
        newRuleBase,
        todayDate,
        todayStr,
        DEFAULT_ROLLING_WINDOW_DAYS,
        now,
      );
    }

    const finalTasks = readTasks();
    const persisted = finalTasks.find((t) => t.id === input.taskId)!;
    return hydrateTask(finalTasks, persisted);
  },

  deleteOccurrence(input: DeleteOccurrenceInput): void {
    const now = new Date().toISOString();
    const tasks = readTasks();
    const target = tasks.find((t) => t.id === input.taskId);
    if (!target) {
      throw new Error('Task not found.');
    }

    const allLinks = readTaskRecurrenceLinks();
    const anchorLink = allLinks.find((l) => l.taskId === input.taskId);

    if (input.scope === 'this_occurrence' || !anchorLink) {
      const ids = new Set([target.id, ...collectDescendantIds(tasks, target.id)]);
      writeTasks(
        tasks.map((t) =>
          ids.has(t.id) && t.deletedAt === null ? {...t, deletedAt: now, updatedAt: now} : t,
        ),
      );
      const remNow = utcNowIso();
      for (const delId of ids) {
        softDeleteRemindersForTaskWeb(delId, remNow);
      }
      addActivity(target.id, 'deleted', `Moved "${target.title}" to Trash`, now);
      return;
    }

    const rules = readRecurrenceRules();
    const rule = rules.find((r) => r.id === anchorLink.recurrenceRuleId && r.deletedAt === null);
    if (!rule) {
      throw new Error('Recurrence series not found.');
    }
    const ruleLinks = allLinks.filter((l) => l.recurrenceRuleId === rule.id);
    const deleteIds = new Set<string>();

    if (input.scope === 'this_and_future') {
      for (const l of ruleLinks) {
        if (l.occurrenceDate >= anchorLink.occurrenceDate) {
          const occTask = tasks.find((t) => t.id === l.taskId);
          if (occTask && occTask.status === 'todo' && occTask.deletedAt === null) {
            deleteIds.add(occTask.id);
            for (const d of collectDescendantIds(tasks, occTask.id)) {
              deleteIds.add(d);
            }
          }
        }
      }

      const earlierExists = ruleLinks.some((l) => l.occurrenceDate < anchorLink.occurrenceDate);
      let updatedRule: RecurrenceRule = {
        ...rule,
        status: 'stopped',
        isActive: false,
        nextOccurrenceDate: null,
        updatedAt: now,
      };
      if (earlierExists) {
        const anchorDate = parseYmd(anchorLink.occurrenceDate) ?? parseYmd(rule.startDate)!;
        updatedRule = {
          ...updatedRule,
          endCondition: 'on_date',
          endDate: formatYmd(addDays(anchorDate, -1)),
          maxOccurrences: null,
        };
        try {
          updatedRule.ruleSummary = formatRuleSummary(ruleToSpec(updatedRule));
        } catch {
          // ignore
        }
      } else {
        updatedRule = {...updatedRule, deletedAt: now};
      }
      writeTasks(
        tasks.map((t) =>
          deleteIds.has(t.id) && t.deletedAt === null ? {...t, deletedAt: now, updatedAt: now} : t,
        ),
      );
      const remNow = utcNowIso();
      for (const delId of deleteIds) {
        softDeleteRemindersForTaskWeb(delId, remNow);
      }
      writeRecurrenceRules(rules.map((r) => (r.id === updatedRule.id ? updatedRule : r)));
    } else {
      // entire_series: preserve completed history, soft-delete todo tasks
      for (const l of ruleLinks) {
        const occTask = tasks.find((t) => t.id === l.taskId);
        if (occTask && occTask.status === 'todo' && occTask.deletedAt === null) {
          deleteIds.add(occTask.id);
          for (const d of collectDescendantIds(tasks, occTask.id)) {
            deleteIds.add(d);
          }
        }
      }
      writeTasks(
        tasks.map((t) =>
          deleteIds.has(t.id) && t.deletedAt === null ? {...t, deletedAt: now, updatedAt: now} : t,
        ),
      );
      const remNow = utcNowIso();
      for (const delId of deleteIds) {
        softDeleteRemindersForTaskWeb(delId, remNow);
      }
      const updatedRule: RecurrenceRule = {
        ...rule,
        status: 'stopped',
        isActive: false,
        deletedAt: now,
        nextOccurrenceDate: null,
        updatedAt: now,
      };
      writeRecurrenceRules(rules.map((r) => (r.id === updatedRule.id ? updatedRule : r)));
    }
  },

  pauseSeries(ruleId: string): RecurrenceRule {
    const now = new Date().toISOString();
    const rules = readRecurrenceRules();
    const found = rules.find((r) => r.id === ruleId && r.deletedAt === null);
    if (!found) {
      throw new Error('Recurrence series not found.');
    }
    const updated: RecurrenceRule = {
      ...found,
      status: 'paused',
      isActive: false,
      updatedAt: now,
    };
    writeRecurrenceRules(rules.map((r) => (r.id === ruleId ? updated : r)));
    return updated;
  },

  resumeSeries(ruleId: string, todayOverride?: string | null): RecurrenceRule {
    const {ymd: todayStr, date: todayDate} = resolveToday(todayOverride);
    const now = new Date().toISOString();
    const rules = readRecurrenceRules();
    const found = rules.find((r) => r.id === ruleId);
    if (!found) {
      throw new Error('Recurrence series not found.');
    }
    if (found.deletedAt !== null) {
      throw new Error('Cannot resume a deleted recurrence series.');
    }
    const activeRule: RecurrenceRule = {
      ...found,
      status: 'active',
      isActive: true,
      updatedAt: now,
    };
    writeRecurrenceRules(rules.map((r) => (r.id === ruleId ? activeRule : r)));
    const {updatedRule} = generateOccurrencesForRuleWeb(
      activeRule,
      todayDate,
      todayStr,
      DEFAULT_ROLLING_WINDOW_DAYS,
      now,
    );
    return updatedRule;
  },

  stopSeries(
    ruleId: string,
    deleteFutureUncompleted: boolean = false,
    todayOverride?: string | null,
  ): RecurrenceRule {
    const {ymd: todayStr} = resolveToday(todayOverride);
    const now = new Date().toISOString();
    const rules = readRecurrenceRules();
    const found = rules.find((r) => r.id === ruleId && r.deletedAt === null);
    if (!found) {
      throw new Error('Recurrence series not found.');
    }

    if (deleteFutureUncompleted) {
      const tasks = readTasks();
      const ruleLinks = readTaskRecurrenceLinks().filter((l) => l.recurrenceRuleId === ruleId);
      const deleteIds = new Set<string>();
      for (const l of ruleLinks) {
        const occTask = tasks.find((t) => t.id === l.taskId);
        if (!occTask) continue;
        const effectiveDue = occTask.dueDate ?? l.occurrenceDate;
        if (occTask.status === 'todo' && occTask.deletedAt === null && effectiveDue >= todayStr) {
          deleteIds.add(occTask.id);
          for (const d of collectDescendantIds(tasks, occTask.id)) {
            deleteIds.add(d);
          }
        }
      }
      if (deleteIds.size > 0) {
        writeTasks(
          tasks.map((t) =>
            deleteIds.has(t.id) && t.deletedAt === null
              ? {...t, deletedAt: now, updatedAt: now}
              : t,
          ),
        );
        const remNow = utcNowIso();
        for (const delId of deleteIds) {
          softDeleteRemindersForTaskWeb(delId, remNow);
        }
      }
    }

    const updated: RecurrenceRule = {
      ...found,
      status: 'stopped',
      isActive: false,
      nextOccurrenceDate: null,
      updatedAt: now,
    };
    writeRecurrenceRules(rules.map((r) => (r.id === ruleId ? updated : r)));
    return updated;
  },

  skipOccurrence(taskId: string, todayOverride?: string | null): void {
    const {ymd: todayStr, date: todayDate} = resolveToday(todayOverride);
    const now = new Date().toISOString();
    const tasks = readTasks();
    const task = tasks.find((t) => t.id === taskId);
    if (!task) {
      throw new Error('Task not found.');
    }
    const links = readTaskRecurrenceLinks();
    const link = links.find((l) => l.taskId === taskId);
    if (!link) {
      throw new Error('Only recurring occurrences can be skipped.');
    }

    writeTaskRecurrenceLinks(links.map((l) => (l.taskId === taskId ? {...l, isSkipped: true} : l)));
    writeTasks(
      tasks.map((t) =>
        t.id === taskId ? {...t, isArchived: true, deletedAt: now, updatedAt: now} : t,
      ),
    );
    softDeleteRemindersForTaskWeb(taskId, utcNowIso());
    addActivity(task.id, 'skipped', `Skipped occurrence for ${link.occurrenceDate}`, now);

    const rule = readRecurrenceRules().find(
      (r) => r.id === link.recurrenceRuleId && r.deletedAt === null,
    );
    if (rule) {
      if (rule.isActive && rule.status === 'active') {
        generateOccurrencesForRuleWeb(rule, todayDate, todayStr, DEFAULT_ROLLING_WINDOW_DAYS, now);
      } else {
        const refreshed = {...refreshRuleNextOccurrenceWeb(rule, todayStr), updatedAt: now};
        writeRecurrenceRules(
          readRecurrenceRules().map((r) => (r.id === refreshed.id ? refreshed : r)),
        );
      }
    }
  },

  rescheduleOccurrence(input: RescheduleOccurrenceInput): Task {
    const nextDueDate =
      input.dueDate !== undefined ? validateDateString(input.dueDate, 'Due date') : undefined;
    const nextDueTime = input.dueTime !== undefined ? validateTimeString(input.dueTime) : undefined;
    const now = new Date().toISOString();

    const tasks = readTasks();
    const idx = tasks.findIndex((t) => t.id === input.taskId);
    if (idx === -1) {
      throw new Error('Task not found.');
    }

    const updatedTask: Task = {
      ...tasks[idx],
      dueDate: nextDueDate !== undefined ? nextDueDate : tasks[idx].dueDate,
      dueTime: nextDueTime !== undefined ? nextDueTime : tasks[idx].dueTime,
      updatedAt: now,
    };
    const nextTasks = tasks.map((t, i) => (i === idx ? updatedTask : t));
    writeTasks(nextTasks);
    recalculateRelativeRemindersForTaskWeb(updatedTask, utcNowIso());

    const links = readTaskRecurrenceLinks();
    const link = links.find((l) => l.taskId === updatedTask.id);
    if (link) {
      writeTaskRecurrenceLinks(
        links.map((l) => (l.taskId === updatedTask.id ? {...l, isIndividuallyModified: true} : l)),
      );
      const rule = readRecurrenceRules().find(
        (r) => r.id === link.recurrenceRuleId && r.deletedAt === null,
      );
      if (rule) {
        const refreshed = {
          ...refreshRuleNextOccurrenceWeb(rule, getLocalTodayYmd()),
          updatedAt: now,
        };
        writeRecurrenceRules(
          readRecurrenceRules().map((r) => (r.id === refreshed.id ? refreshed : r)),
        );
      }
    }

    addActivity(
      updatedTask.id,
      'rescheduled',
      `Rescheduled occurrence to ${updatedTask.dueDate ?? 'Unscheduled'}`,
      now,
    );

    const freshTasks = readTasks();
    const persisted = freshTasks.find((t) => t.id === updatedTask.id)!;
    return hydrateTask(freshTasks, persisted);
  },
};

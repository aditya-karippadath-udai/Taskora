import type {
  ActivityHistoryEntry,
  ActivityHistoryPage,
  ActivityHistoryQuery,
  AnalyticsDateRangeQuery,
  CompletionHeatmapResponse,
  CompletionTrendPoint,
  CompletionTrendsResponse,
  EstimatedWorkloadBucket,
  EstimatedWorkloadResponse,
  HeatmapDayCell,
  PeriodComparisonDelta,
  PriorityBucketMetric,
  PriorityDistributionResponse,
  ProductivityInsight,
  ProductivityOverview,
  ProductivitySettings,
  ProjectAnalyticsDetail,
  ProjectAnalyticsItem,
  SchedulingInsightsResponse,
  SectionProgressMetric,
  TaskCreationCompletionStats,
  UpdateProductivitySettingsInput,
  WeekdayCompletionMetric,
} from '@/features/productivity/types/analytics';
import type {
  CreateGoalInput,
  GoalProgressHistoryEntry,
  GoalStatus,
  GoalWithProgress,
  ProductivityGoal,
  StreakDayStatus,
  StreakHistoryResponse,
  StreakPeriodSummary,
  UpdateGoalInput,
} from '@/features/productivity/types/goals';
import {
  addDaysToYmdString,
  getLocalTodayYmd,
  isValidYmdDate,
  parseLocalYmd,
} from '@/features/tasks/utils/taskValidation';
import {
  readActivities,
  readGoalProgressHistory,
  readInsightDismissals,
  readProductivityGoals,
  readProjects,
  readSections,
  readStoredProductivitySettings,
  readStreakTargetHistory,
  readTaskRecurrenceLinks,
  readTasks,
  writeGoalProgressHistory,
  writeInsightDismissals,
  writeProductivityGoals,
  writeStoredProductivitySettings,
  writeStreakTargetHistory,
  type StreakTargetHistoryEntry,
} from '@/services/webStorageCore';

interface IndexedAnalyticsTask {
  id: string;
  priority: number;
  status: 'todo' | 'completed';
  dueDate: string | null;
  estimatedDuration: number | null;
  parentTaskId: string | null;
  projectId: string | null;
  sectionId: string | null;
  createdLocalDate: string | null;
  completedLocalDate: string | null;
  deletedAt: string | null;
  hasActiveChildren: boolean;
  projectIsArchived: boolean;
}

const DEFAULT_SETTINGS: ProductivitySettings = {
  id: 'default',
  firstDayOfWeek: 1,
  dailyResetTime: '00:00',
  defaultDateRange: '30d',
  preferredChartType: 'bar',
  countSubtasksInGoals: false,
  includeArchivedProjects: false,
  excludeDeletedTasks: true,
  streakDailyTarget: 1,
  streakCountNonWorkingDays: true,
  streakWorkingDays: [1, 2, 3, 4, 5],
  updatedAt: new Date().toISOString(),
};

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function toLocalYmdFromTimestamp(ts: string | null | undefined): string | null {
  if (!ts) return null;
  const trimmed = ts.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) {
    return trimmed.length >= 10 && isValidYmdDate(trimmed.slice(0, 10))
      ? trimmed.slice(0, 10)
      : null;
  }
  return getLocalTodayYmd(dt);
}

function getEffectiveLocalToday(dailyResetTime: string, todayOverride?: string): string {
  if (todayOverride && todayOverride.trim()) {
    const trimmed = todayOverride.trim();
    if (!isValidYmdDate(trimmed)) {
      throw new Error('Today date must be a valid YYYY-MM-DD date.');
    }
    return trimmed;
  }
  const now = new Date();
  const [rh, rm] = dailyResetTime.split(':').map((x) => Number(x) || 0);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const resetMinutes = rh * 60 + rm;
  const today = getLocalTodayYmd(now);
  return nowMinutes < resetMinutes ? addDaysToYmdString(today, -1) : today;
}

function isoWeekdayMon1(ymd: string): number {
  const d = parseLocalYmd(ymd).getDay(); // 0=Sun..6=Sat
  return d === 0 ? 7 : d; // 1=Mon..7=Sun
}

function getStartOfWeekConfigured(ymd: string, firstDayOfWeek: number): string {
  const current = isoWeekdayMon1(ymd);
  const target = Math.min(7, Math.max(1, firstDayOfWeek));
  const diff = (current - target + 7) % 7;
  return addDaysToYmdString(ymd, -diff);
}

function getStartOfMonthYmd(ymd: string): string {
  return `${ymd.slice(0, 7)}-01`;
}

function getEndOfMonthYmd(ymd: string): string {
  const d = parseLocalYmd(ymd);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return getLocalTodayYmd(last);
}

function diffDaysInclusive(startYmd: string, endYmd: string): number {
  const s = parseLocalYmd(startYmd);
  const e = parseLocalYmd(endYmd);
  const utcS = Date.UTC(s.getFullYear(), s.getMonth(), s.getDate());
  const utcE = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate());
  return Math.round((utcE - utcS) / 86_400_000) + 1;
}

function formatMonthDayLabel(ymd: string): string {
  const d = parseLocalYmd(ymd);
  return new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric'}).format(d);
}

function formatMonthYearLabel(ymd: string): string {
  const d = parseLocalYmd(ymd);
  return new Intl.DateTimeFormat('en-US', {month: 'short', year: 'numeric'}).format(d);
}

function formatFullMonthYearLabel(ymd: string): string {
  const d = parseLocalYmd(ymd);
  return new Intl.DateTimeFormat('en-US', {month: 'long', year: 'numeric'}).format(d);
}

function formatLongYmd(ymd: string): string {
  const d = parseLocalYmd(ymd);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

function loadAnalyticsTasks(
  settings: ProductivitySettings,
  projectIdFilter?: string,
): IndexedAnalyticsTask[] {
  const rawTasks = readTasks();
  const projects = readProjects();
  const recurrenceLinks = readTaskRecurrenceLinks();

  const templateTaskIds = new Set<string>();
  for (const link of recurrenceLinks) {
    if (link.isTemplate) {
      templateTaskIds.add(link.taskId);
    }
  }

  const archivedProjectIds = new Set<string>();
  for (const project of projects) {
    if (project.isArchived) {
      archivedProjectIds.add(project.id);
    }
  }

  const parentIdsWithChildren = new Set<string>();
  for (const t of rawTasks) {
    if (t.parentTaskId && t.deletedAt === null) {
      parentIdsWithChildren.add(t.parentTaskId);
    }
  }

  const out: IndexedAnalyticsTask[] = [];
  for (const t of rawTasks) {
    if (templateTaskIds.has(t.id)) continue;
    if (settings.excludeDeletedTasks && t.deletedAt !== null) continue;
    const isArchivedProj = t.projectId ? archivedProjectIds.has(t.projectId) : false;
    if (!settings.includeArchivedProjects && isArchivedProj) continue;
    if (projectIdFilter && t.projectId !== projectIdFilter) continue;

    out.push({
      id: t.id,
      priority: t.priority,
      status: t.status,
      dueDate: t.dueDate,
      estimatedDuration: t.estimatedDuration,
      parentTaskId: t.parentTaskId,
      projectId: t.projectId,
      sectionId: t.sectionId,
      createdLocalDate: toLocalYmdFromTimestamp(t.createdAt),
      completedLocalDate: t.completedAt ? toLocalYmdFromTimestamp(t.completedAt) : null,
      deletedAt: t.deletedAt,
      hasActiveChildren: parentIdsWithChildren.has(t.id),
      projectIsArchived: isArchivedProj,
    });
  }
  return out;
}

function isCountable(task: IndexedAnalyticsTask, countSubtasks: boolean): boolean {
  return countSubtasks ? !task.hasActiveChildren : task.parentTaskId === null;
}

function isCompletedTask(task: IndexedAnalyticsTask): boolean {
  return task.status === 'completed' && task.completedLocalDate !== null;
}

function buildDelta(
  currentValue: number,
  previousValue: number,
  hasSufficientPriorData: boolean,
  previousPeriodLabel: string,
): PeriodComparisonDelta | null {
  if (!hasSufficientPriorData) return null;
  const delta = roundOneDecimal(currentValue - previousValue);
  const percentageChange =
    previousValue > 0
      ? roundOneDecimal(((currentValue - previousValue) / previousValue) * 100)
      : currentValue > 0
        ? null
        : 0;
  return {
    currentValue,
    previousValue,
    delta,
    percentageChange,
    hasSufficientPriorData,
    previousPeriodLabel,
  };
}

function resolveDateRange(
  query: AnalyticsDateRangeQuery,
  settings: ProductivitySettings,
  today: string,
): {start: string; end: string; granularity: 'daily' | 'weekly' | 'monthly'} {
  const preset = query.preset ?? settings.defaultDateRange;
  if (preset === 'custom' || (query.startDate && query.endDate)) {
    const start = query.startDate ?? addDaysToYmdString(today, -29);
    const end = query.endDate ?? today;
    if (!isValidYmdDate(start) || !isValidYmdDate(end)) {
      throw new Error('Start and end dates must be valid YYYY-MM-DD dates.');
    }
    if (end < start) {
      throw new Error('End date must be on or after start date.');
    }
    const span = diffDaysInclusive(start, end);
    const gran =
      query.granularity && query.granularity !== 'auto'
        ? query.granularity
        : span > 180
          ? 'monthly'
          : span > 62
            ? 'weekly'
            : 'daily';
    return {start, end, granularity: gran};
  }

  let daysBack = 29;
  let defaultGran: 'daily' | 'weekly' | 'monthly' = 'daily';
  if (preset === '7d') {
    daysBack = 6;
    defaultGran = 'daily';
  } else if (preset === '30d') {
    daysBack = 29;
    defaultGran = 'daily';
  } else if (preset === '90d') {
    daysBack = 89;
    defaultGran = 'weekly';
  } else if (preset === '6m') {
    daysBack = 182;
    defaultGran = 'weekly';
  } else if (preset === '12m') {
    daysBack = 364;
    defaultGran = 'monthly';
  }

  const start = addDaysToYmdString(today, -daysBack);
  const gran = query.granularity && query.granularity !== 'auto' ? query.granularity : defaultGran;
  return {start, end: today, granularity: gran};
}

function buildTrendPointsFromTasks(
  tasks: IndexedAnalyticsTask[],
  settings: ProductivitySettings,
  start: string,
  end: string,
  granularity: 'daily' | 'weekly' | 'monthly',
  today: string,
): {
  points: CompletionTrendPoint[];
  totalCompleted: number;
  totalCreated: number;
  previousPeriodCompleted: number | null;
  hasSufficientPriorData: boolean;
} {
  const completedByDay = new Map<string, number>();
  const createdByDay = new Map<string, number>();
  let earliestActivity: string | null = null;

  for (const t of tasks) {
    if (!isCountable(t, settings.countSubtasksInGoals)) continue;
    if (t.createdLocalDate) {
      createdByDay.set(t.createdLocalDate, (createdByDay.get(t.createdLocalDate) ?? 0) + 1);
      if (!earliestActivity || t.createdLocalDate < earliestActivity) {
        earliestActivity = t.createdLocalDate;
      }
    }
    if (isCompletedTask(t) && t.completedLocalDate) {
      completedByDay.set(t.completedLocalDate, (completedByDay.get(t.completedLocalDate) ?? 0) + 1);
      if (!earliestActivity || t.completedLocalDate < earliestActivity) {
        earliestActivity = t.completedLocalDate;
      }
    }
  }

  const spanDays = diffDaysInclusive(start, end);
  const prevEnd = addDaysToYmdString(start, -1);
  const prevStart = addDaysToYmdString(prevEnd, -(spanDays - 1));
  const hasSufficientPriorData = earliestActivity !== null && earliestActivity <= prevEnd;

  let previousPeriodCompleted = 0;
  if (hasSufficientPriorData) {
    for (let i = 0; i < spanDays; i += 1) {
      const d = addDaysToYmdString(prevStart, i);
      previousPeriodCompleted += completedByDay.get(d) ?? 0;
    }
  }

  const dailyPoints: CompletionTrendPoint[] = [];
  let cumulative = 0;
  let totalCompleted = 0;
  let totalCreated = 0;
  const rolling: number[] = [];

  for (let i = 0; i < spanDays; i += 1) {
    const day = addDaysToYmdString(start, i);
    const comp = completedByDay.get(day) ?? 0;
    const cre = createdByDay.get(day) ?? 0;
    cumulative += comp;
    totalCompleted += comp;
    totalCreated += cre;
    rolling.push(comp);
    const winStart = Math.max(0, rolling.length - 7);
    let winSum = 0;
    for (let k = winStart; k < rolling.length; k += 1) {
      winSum += rolling[k];
    }
    const avg = winSum / Math.max(1, rolling.length - winStart);
    dailyPoints.push({
      date: day,
      label: formatMonthDayLabel(day),
      completedCount: comp,
      createdCount: cre,
      cumulativeCompleted: cumulative,
      netBacklogChange: cre - comp,
      movingAverage7d: roundOneDecimal(avg),
      isCurrentPeriod: day === today,
    });
  }

  if (granularity === 'daily') {
    return {
      points: dailyPoints,
      totalCompleted,
      totalCreated,
      previousPeriodCompleted: hasSufficientPriorData ? previousPeriodCompleted : null,
      hasSufficientPriorData,
    };
  }

  if (granularity === 'weekly') {
    const buckets: {weekStart: string; items: CompletionTrendPoint[]}[] = [];
    for (const pt of dailyPoints) {
      const ws = getStartOfWeekConfigured(pt.date, settings.firstDayOfWeek);
      const last = buckets[buckets.length - 1];
      if (last && last.weekStart === ws) {
        last.items.push(pt);
      } else {
        buckets.push({weekStart: ws, items: [pt]});
      }
    }
    const todayWeek = getStartOfWeekConfigured(today, settings.firstDayOfWeek);
    let cum = 0;
    const points = buckets.map(({weekStart, items}) => {
      const comp = items.reduce((sum, x) => sum + x.completedCount, 0);
      const cre = items.reduce((sum, x) => sum + x.createdCount, 0);
      cum += comp;
      return {
        date: weekStart,
        label: `Wk ${formatMonthDayLabel(weekStart)}`,
        completedCount: comp,
        createdCount: cre,
        cumulativeCompleted: cum,
        netBacklogChange: cre - comp,
        movingAverage7d: roundOneDecimal(comp / Math.max(1, items.length)),
        isCurrentPeriod: weekStart === todayWeek,
      };
    });
    return {
      points,
      totalCompleted,
      totalCreated,
      previousPeriodCompleted: hasSufficientPriorData ? previousPeriodCompleted : null,
      hasSufficientPriorData,
    };
  }

  // Monthly aggregation
  const monthBuckets: {monthKey: string; items: CompletionTrendPoint[]}[] = [];
  for (const pt of dailyPoints) {
    const mk = pt.date.slice(0, 7);
    const last = monthBuckets[monthBuckets.length - 1];
    if (last && last.monthKey === mk) {
      last.items.push(pt);
    } else {
      monthBuckets.push({monthKey: mk, items: [pt]});
    }
  }
  const todayMonth = today.slice(0, 7);
  let cum = 0;
  const points = monthBuckets.map(({monthKey, items}) => {
    const comp = items.reduce((sum, x) => sum + x.completedCount, 0);
    const cre = items.reduce((sum, x) => sum + x.createdCount, 0);
    cum += comp;
    const monthStart = `${monthKey}-01`;
    return {
      date: monthStart,
      label: formatMonthYearLabel(monthStart),
      completedCount: comp,
      createdCount: cre,
      cumulativeCompleted: cum,
      netBacklogChange: cre - comp,
      movingAverage7d: roundOneDecimal(comp / Math.max(1, items.length)),
      isCurrentPeriod: monthKey === todayMonth,
    };
  });

  return {
    points,
    totalCompleted,
    totalCreated,
    previousPeriodCompleted: hasSufficientPriorData ? previousPeriodCompleted : null,
    hasSufficientPriorData,
  };
}

function getEffectiveTargetForDate(
  ymd: string,
  history: StreakTargetHistoryEntry[],
  fallbackTarget: number,
): number {
  if (history.length === 0) {
    return Math.max(1, fallbackTarget);
  }
  let chosen = history[0].dailyTarget;
  for (const entry of history) {
    if (entry.effectiveDate <= ymd) {
      chosen = entry.dailyTarget;
    } else {
      break;
    }
  }
  return Math.max(1, chosen);
}

function isWorkingDayYmd(ymd: string, settings: ProductivitySettings): boolean {
  if (settings.streakCountNonWorkingDays) return true;
  return settings.streakWorkingDays.includes(isoWeekdayMon1(ymd));
}

function computeStreakHistoryFromTasks(
  tasks: IndexedAnalyticsTask[],
  settings: ProductivitySettings,
  today: string,
  displayDays: number,
): StreakHistoryResponse {
  const history = [...readStreakTargetHistory()].sort((a, b) =>
    a.effectiveDate.localeCompare(b.effectiveDate),
  );
  const completedByDay = new Map<string, number>();
  let firstActivity: string | null = null;

  for (const t of tasks) {
    if (!isCountable(t, settings.countSubtasksInGoals)) continue;
    if (t.createdLocalDate && t.createdLocalDate <= today) {
      if (!earliestAfter(firstActivity, t.createdLocalDate)) {
        firstActivity = t.createdLocalDate;
      }
    }
    if (isCompletedTask(t) && t.completedLocalDate && t.completedLocalDate <= today) {
      completedByDay.set(t.completedLocalDate, (completedByDay.get(t.completedLocalDate) ?? 0) + 1);
      if (!earliestAfter(firstActivity, t.completedLocalDate)) {
        firstActivity = t.completedLocalDate;
      }
    }
  }

  const todayCompleted = completedByDay.get(today) ?? 0;
  const todayTarget = getEffectiveTargetForDate(today, history, settings.streakDailyTarget);
  const todayMet = todayCompleted >= todayTarget;
  const span = Math.min(365, Math.max(7, displayDays));

  if (!firstActivity) {
    const emptyDays: StreakDayStatus[] = [];
    for (let offset = span - 1; offset >= 0; offset -= 1) {
      const d = addDaysToYmdString(today, -offset);
      emptyDays.push({
        date: d,
        completedCount: 0,
        targetCount: getEffectiveTargetForDate(d, history, settings.streakDailyTarget),
        metTarget: false,
        isWorkingDay: isWorkingDayYmd(d, settings),
        isToday: d === today,
      });
    }
    return {
      summary: {
        currentStreak: 0,
        longestStreak: 0,
        longestStreakStart: null,
        longestStreakEnd: null,
        currentStreakStart: null,
        todayCompleted: 0,
        todayTarget,
        todayMet: false,
        totalQualifiedDays: 0,
        effectiveToday: today,
      },
      days: emptyDays,
    };
  }

  let longestStreak = 0;
  let longestStart: string | null = null;
  let longestEnd: string | null = null;
  let totalQualifiedDays = 0;
  let runLen = 0;
  let runStart: string | null = null;

  const totalEvalDays = diffDaysInclusive(firstActivity, today);
  for (let i = 0; i < totalEvalDays; i += 1) {
    const cursor = addDaysToYmdString(firstActivity, i);
    const count = completedByDay.get(cursor) ?? 0;
    const target = getEffectiveTargetForDate(cursor, history, settings.streakDailyTarget);
    const met = count >= target;
    const working = isWorkingDayYmd(cursor, settings);

    if (met) {
      totalQualifiedDays += 1;
      runLen += 1;
      if (!runStart) runStart = cursor;
      if (runLen >= longestStreak) {
        longestStreak = runLen;
        longestStart = runStart;
        longestEnd = cursor;
      }
    } else if (working && cursor < today) {
      runLen = 0;
      runStart = null;
    }
  }

  let currentStreak = 0;
  let currentStreakStart: string | null = null;
  let backCursor = todayMet ? today : addDaysToYmdString(today, -1);

  while (backCursor >= firstActivity) {
    const count = completedByDay.get(backCursor) ?? 0;
    const target = getEffectiveTargetForDate(backCursor, history, settings.streakDailyTarget);
    const met = count >= target;
    const working = isWorkingDayYmd(backCursor, settings);
    if (met) {
      currentStreak += 1;
      currentStreakStart = backCursor;
    } else if (working) {
      break;
    }
    backCursor = addDaysToYmdString(backCursor, -1);
  }

  const days: StreakDayStatus[] = [];
  for (let offset = span - 1; offset >= 0; offset -= 1) {
    const d = addDaysToYmdString(today, -offset);
    const count = completedByDay.get(d) ?? 0;
    const target = getEffectiveTargetForDate(d, history, settings.streakDailyTarget);
    days.push({
      date: d,
      completedCount: count,
      targetCount: target,
      metTarget: count >= target,
      isWorkingDay: isWorkingDayYmd(d, settings),
      isToday: d === today,
    });
  }

  return {
    summary: {
      currentStreak,
      longestStreak,
      longestStreakStart: longestStart,
      longestStreakEnd: longestEnd,
      currentStreakStart,
      todayCompleted,
      todayTarget,
      todayMet,
      totalQualifiedDays,
      effectiveToday: today,
    },
    days,
  };
}

function earliestAfter(current: string | null, candidate: string): boolean {
  if (!current) return false;
  return current <= candidate;
}

function computePriorityBuckets(
  tasks: IndexedAnalyticsTask[],
  settings: ProductivitySettings,
  today: string,
): PriorityDistributionResponse {
  const active = [0, 0, 0, 0, 0];
  const completed = [0, 0, 0, 0, 0];
  const overdue = [0, 0, 0, 0, 0];

  for (const t of tasks) {
    if (!isCountable(t, settings.countSubtasksInGoals)) continue;
    const p = Math.min(4, Math.max(1, t.priority));
    if (isCompletedTask(t)) {
      completed[p] += 1;
    } else if (t.status === 'todo') {
      active[p] += 1;
      if (t.dueDate && t.dueDate < today) {
        overdue[p] += 1;
      }
    }
  }

  const meta: Record<number, {label: string; color: string}> = {
    1: {label: 'P1 · Urgent', color: '#EF4444'},
    2: {label: 'P2 · High', color: '#F59E0B'},
    3: {label: 'P3 · Medium', color: '#3B82F6'},
    4: {label: 'P4 · Low', color: '#64748B'},
  };

  const buckets: PriorityBucketMetric[] = [1, 2, 3, 4].map((p) => {
    const a = active[p];
    const c = completed[p];
    const total = a + c;
    return {
      priority: p,
      label: meta[p].label,
      color: meta[p].color,
      activeCount: a,
      completedCount: c,
      overdueCount: overdue[p],
      totalCount: total,
      completionRate: total > 0 ? roundOneDecimal((c / total) * 100) : 0,
    };
  });

  return {
    buckets,
    totalActive: active[1] + active[2] + active[3] + active[4],
    totalCompleted: completed[1] + completed[2] + completed[3] + completed[4],
    highPriorityActiveCount: active[1] + active[2],
    highPriorityCompletedCount: completed[1] + completed[2],
  };
}

function computeGoalPeriodWindow(
  goal: ProductivityGoal,
  settings: ProductivitySettings,
  today: string,
): {start: string; end: string; label: string} {
  const anchor = goal.endDate && goal.endDate < today ? goal.endDate : today;
  if (goal.goalType === 'daily') {
    const day = anchor >= goal.startDate ? anchor : goal.startDate;
    return {
      start: day,
      end: day,
      label: day === today ? 'Today' : formatLongYmd(day),
    };
  }
  if (goal.goalType === 'weekly') {
    let ws = getStartOfWeekConfigured(anchor, settings.firstDayOfWeek);
    const we = addDaysToYmdString(ws, 6);
    if (ws < goal.startDate && we >= goal.startDate) {
      ws = goal.startDate;
    }
    return {
      start: ws,
      end: we,
      label: `${formatMonthDayLabel(ws)} – ${formatMonthDayLabel(we)}`,
    };
  }
  if (goal.goalType === 'monthly') {
    let ms = getStartOfMonthYmd(anchor);
    const me = getEndOfMonthYmd(anchor);
    if (ms < goal.startDate && me >= goal.startDate) {
      ms = goal.startDate;
    }
    return {
      start: ms,
      end: me,
      label: formatFullMonthYearLabel(ms),
    };
  }
  const end =
    goal.endDate && goal.endDate >= goal.startDate
      ? goal.endDate
      : today >= goal.startDate
        ? today
        : goal.startDate;
  return {
    start: goal.startDate,
    end,
    label: goal.endDate
      ? `${formatMonthDayLabel(goal.startDate)} – ${formatLongYmd(goal.endDate)}`
      : `Since ${formatLongYmd(goal.startDate)}`,
  };
}

function evaluateGoalActual(
  goal: ProductivityGoal,
  tasks: IndexedAnalyticsTask[],
  settings: ProductivitySettings,
  periodStart: string,
  periodEnd: string,
): {actual: number; explanation: string} {
  const pf = goal.projectId;
  const countSub = settings.countSubtasksInGoals;

  if (goal.metricType === 'tasks_completed') {
    let count = 0;
    for (const t of tasks) {
      if (!isCountable(t, countSub)) continue;
      if (pf && t.projectId !== pf) continue;
      if (
        isCompletedTask(t) &&
        t.completedLocalDate &&
        t.completedLocalDate >= periodStart &&
        t.completedLocalDate <= periodEnd
      ) {
        count += 1;
      }
    }
    return {
      actual: count,
      explanation: `${count} tasks completed between ${periodStart} and ${periodEnd}`,
    };
  }

  if (goal.metricType === 'tasks_created') {
    let count = 0;
    for (const t of tasks) {
      if (!isCountable(t, countSub)) continue;
      if (pf && t.projectId !== pf) continue;
      if (
        t.createdLocalDate &&
        t.createdLocalDate >= periodStart &&
        t.createdLocalDate <= periodEnd
      ) {
        count += 1;
      }
    }
    return {
      actual: count,
      explanation: `${count} tasks created between ${periodStart} and ${periodEnd}`,
    };
  }

  if (goal.metricType === 'project_completion') {
    let total = 0;
    let completed = 0;
    for (const t of tasks) {
      if (!isCountable(t, countSub)) continue;
      if (!pf || t.projectId !== pf) continue;
      total += 1;
      if (isCompletedTask(t)) completed += 1;
    }
    const pct = total > 0 ? roundOneDecimal((completed / total) * 100) : 0;
    return {
      actual: pct,
      explanation: `${completed} of ${total} project tasks completed (${pct.toFixed(1)}%)`,
    };
  }

  let completedInPeriod = 0;
  let openDueInPeriod = 0;
  let openCreatedInPeriod = 0;

  for (const t of tasks) {
    if (!isCountable(t, countSub)) continue;
    if (pf && t.projectId !== pf) continue;
    if (isCompletedTask(t)) {
      if (
        t.completedLocalDate &&
        t.completedLocalDate >= periodStart &&
        t.completedLocalDate <= periodEnd
      ) {
        completedInPeriod += 1;
      }
    } else {
      if (t.dueDate && t.dueDate >= periodStart && t.dueDate <= periodEnd) {
        openDueInPeriod += 1;
      } else if (
        t.createdLocalDate &&
        t.createdLocalDate >= periodStart &&
        t.createdLocalDate <= periodEnd
      ) {
        openCreatedInPeriod += 1;
      }
    }
  }
  const openDenom = openDueInPeriod > 0 ? openDueInPeriod : openCreatedInPeriod;
  const total = completedInPeriod + openDenom;
  const rate = total > 0 ? roundOneDecimal(Math.min(100, (completedInPeriod / total) * 100)) : 0;
  return {
    actual: rate,
    explanation: `${completedInPeriod} completed vs ${openDenom} remaining in period (${rate.toFixed(1)}%)`,
  };
}

function evaluateGoalWithProgress(
  goal: ProductivityGoal,
  tasks: IndexedAnalyticsTask[],
  settings: ProductivitySettings,
  today: string,
  historyEntries: GoalProgressHistoryEntry[],
  persistSnapshot: boolean,
): GoalWithProgress {
  const window = computeGoalPeriodWindow(goal, settings, today);
  const isClosedPeriod = window.end < today;

  if (isClosedPeriod) {
    const existing = historyEntries.find(
      (h) => h.goalId === goal.id && h.periodStart === window.start && h.periodEnd === window.end,
    );
    if (existing) {
      const status: GoalStatus = goal.isPaused
        ? 'paused'
        : existing.isCompleted
          ? 'completed'
          : 'missed';
      return {
        goal,
        periodStart: existing.periodStart,
        periodEnd: existing.periodEnd,
        actualValue: existing.actualValue,
        targetValue: existing.targetValue,
        completionPercentage: existing.completionPercentage,
        remainingValue: roundOneDecimal(Math.max(0, existing.targetValue - existing.actualValue)),
        status,
        isCompleted: existing.isCompleted,
        periodLabel: window.label,
        explanation: `Historical snapshot preserved for ${window.label} (${existing.actualValue} / ${existing.targetValue})`,
        calculatedAt: existing.calculatedAt,
      };
    }
  }

  const {actual, explanation} = evaluateGoalActual(goal, tasks, settings, window.start, window.end);
  const target = Math.max(1, goal.targetValue);
  const pct = roundOneDecimal(Math.min(100, Math.max(0, (actual / target) * 100)));
  const isCompleted = actual >= target;
  const remaining = roundOneDecimal(Math.max(0, target - actual));

  let status: GoalStatus;
  if (goal.isPaused) {
    status = 'paused';
  } else if (isCompleted) {
    status = 'completed';
  } else if (isClosedPeriod) {
    status = 'missed';
  } else {
    const totalDays = Math.max(1, diffDaysInclusive(window.start, window.end));
    const elapsedDays = Math.max(1, diffDaysInclusive(window.start, today));
    const elapsedRatio = Math.min(1, Math.max(0, elapsedDays / totalDays));
    status =
      totalDays >= 3 && elapsedRatio >= 0.5 && pct < elapsedRatio * 50 ? 'at_risk' : 'in_progress';
  }

  const now = new Date().toISOString();
  if (persistSnapshot) {
    const idx = historyEntries.findIndex(
      (h) => h.goalId === goal.id && h.periodStart === window.start && h.periodEnd === window.end,
    );
    const entry: GoalProgressHistoryEntry = {
      id: idx >= 0 ? historyEntries[idx].id : crypto.randomUUID(),
      goalId: goal.id,
      periodStart: window.start,
      periodEnd: window.end,
      actualValue: actual,
      targetValue: target,
      completionPercentage: pct,
      isCompleted,
      calculatedAt: now,
    };
    if (idx >= 0) {
      historyEntries[idx] = entry;
    } else {
      historyEntries.push(entry);
    }
  }

  return {
    goal,
    periodStart: window.start,
    periodEnd: window.end,
    actualValue: actual,
    targetValue: target,
    completionPercentage: pct,
    remainingValue: remaining,
    status,
    isCompleted,
    periodLabel: window.label,
    explanation,
    calculatedAt: now,
  };
}

function hydrateGoalProjectMeta(goal: ProductivityGoal): ProductivityGoal {
  if (!goal.projectId) {
    return {...goal, projectName: null, projectColor: null};
  }
  const proj = readProjects().find((p) => p.id === goal.projectId && p.deletedAt === null);
  return {
    ...goal,
    projectName: proj?.name ?? goal.projectName ?? null,
    projectColor: proj?.color ?? goal.projectColor ?? null,
  };
}

export const webAnalyticsStorage = {
  getProductivitySettings(): ProductivitySettings {
    const stored = readStoredProductivitySettings();
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      id: 'default',
      streakWorkingDays:
        Array.isArray(stored?.streakWorkingDays) && stored.streakWorkingDays.length > 0
          ? stored.streakWorkingDays
          : DEFAULT_SETTINGS.streakWorkingDays,
      updatedAt: stored?.updatedAt ?? DEFAULT_SETTINGS.updatedAt,
    };
  },

  updateProductivitySettings(input: UpdateProductivitySettingsInput): ProductivitySettings {
    const current = this.getProductivitySettings();
    const prevTarget = current.streakDailyTarget;
    const next: ProductivitySettings = {...current};

    if (input.firstDayOfWeek !== undefined) {
      if (input.firstDayOfWeek < 1 || input.firstDayOfWeek > 7) {
        throw new Error('First day of week must be between 1 (Monday) and 7 (Sunday).');
      }
      next.firstDayOfWeek = input.firstDayOfWeek;
    }
    if (input.dailyResetTime !== undefined) {
      const trimmed = input.dailyResetTime.trim();
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) {
        throw new Error('Daily reset time must be in 24-hour HH:MM format.');
      }
      next.dailyResetTime = trimmed;
    }
    if (input.defaultDateRange !== undefined) {
      next.defaultDateRange = input.defaultDateRange;
    }
    if (input.preferredChartType !== undefined) {
      next.preferredChartType = input.preferredChartType;
    }
    if (input.countSubtasksInGoals !== undefined) {
      next.countSubtasksInGoals = input.countSubtasksInGoals;
    }
    if (input.includeArchivedProjects !== undefined) {
      next.includeArchivedProjects = input.includeArchivedProjects;
    }
    if (input.excludeDeletedTasks !== undefined) {
      next.excludeDeletedTasks = input.excludeDeletedTasks;
    }
    if (input.streakDailyTarget !== undefined) {
      if (
        !Number.isInteger(input.streakDailyTarget) ||
        input.streakDailyTarget < 1 ||
        input.streakDailyTarget > 500
      ) {
        throw new Error('Streak daily target must be between 1 and 500 tasks.');
      }
      next.streakDailyTarget = input.streakDailyTarget;
    }
    if (input.streakCountNonWorkingDays !== undefined) {
      next.streakCountNonWorkingDays = input.streakCountNonWorkingDays;
    }
    if (input.streakWorkingDays !== undefined) {
      const valid = Array.from(
        new Set(input.streakWorkingDays.filter((d) => d >= 1 && d <= 7)),
      ).sort();
      if (valid.length === 0) {
        throw new Error('Select at least one working day for streak schedules.');
      }
      next.streakWorkingDays = valid;
    }

    const now = new Date().toISOString();
    next.updatedAt = now;
    writeStoredProductivitySettings(next);

    if (next.streakDailyTarget !== prevTarget) {
      const today = getEffectiveLocalToday(next.dailyResetTime, input.todayDate);
      const history = readStreakTargetHistory();
      if (!history.some((h) => h.effectiveDate < today)) {
        history.push({effectiveDate: '1970-01-01', dailyTarget: prevTarget, updatedAt: now});
      }
      const existingToday = history.findIndex((h) => h.effectiveDate === today);
      if (existingToday >= 0) {
        history[existingToday] = {
          effectiveDate: today,
          dailyTarget: next.streakDailyTarget,
          updatedAt: now,
        };
      } else {
        history.push({effectiveDate: today, dailyTarget: next.streakDailyTarget, updatedAt: now});
      }
      writeStreakTargetHistory(history);
    }

    return next;
  },

  getProductivityOverview(todayDate?: string): ProductivityOverview {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, todayDate);
    const yesterday = addDaysToYmdString(today, -1);

    const weekStart = getStartOfWeekConfigured(today, settings.firstDayOfWeek);
    const prevWeekEnd = addDaysToYmdString(weekStart, -1);
    const prevWeekStart = addDaysToYmdString(weekStart, -7);

    const monthStart = getStartOfMonthYmd(today);
    const prevMonthEnd = addDaysToYmdString(monthStart, -1);
    const prevMonthStart = getStartOfMonthYmd(prevMonthEnd);

    const rolling30Start = addDaysToYmdString(today, -29);
    const prev30End = addDaysToYmdString(rolling30Start, -1);
    const prev30Start = addDaysToYmdString(prev30End, -29);

    const tasks = loadAnalyticsTasks(settings);
    let todayCompleted = 0;
    let yesterdayCompleted = 0;
    let todayDue = 0;
    let weekCompleted = 0;
    let prevWeekCompleted = 0;
    let monthCompleted = 0;
    let prevMonthCompleted = 0;
    let rolling30Completed = 0;
    let prev30Completed = 0;
    let overdueTasksCount = 0;
    let totalActiveTasksCount = 0;
    let totalCompletedTasksCount = 0;
    let earliest: string | null = null;

    for (const t of tasks) {
      if (!isCountable(t, settings.countSubtasksInGoals)) continue;
      if (t.createdLocalDate && (!earliest || t.createdLocalDate < earliest)) {
        earliest = t.createdLocalDate;
      }
      if (isCompletedTask(t) && t.completedLocalDate) {
        totalCompletedTasksCount += 1;
        const comp = t.completedLocalDate;
        if (!earliest || comp < earliest) earliest = comp;
        if (comp === today) todayCompleted += 1;
        if (comp === yesterday) yesterdayCompleted += 1;
        if (comp >= weekStart && comp <= today) weekCompleted += 1;
        if (comp >= prevWeekStart && comp <= prevWeekEnd) prevWeekCompleted += 1;
        if (comp >= monthStart && comp <= today) monthCompleted += 1;
        if (comp >= prevMonthStart && comp <= prevMonthEnd) prevMonthCompleted += 1;
        if (comp >= rolling30Start && comp <= today) rolling30Completed += 1;
        if (comp >= prev30Start && comp <= prev30End) prev30Completed += 1;
      } else if (t.status === 'todo') {
        totalActiveTasksCount += 1;
        if (t.dueDate === today) {
          todayDue += 1;
        } else if (t.dueDate && t.dueDate < today) {
          overdueTasksCount += 1;
        }
      }
    }

    const avgDays = earliest ? Math.min(30, Math.max(1, diffDaysInclusive(earliest, today))) : 1;
    const averageDailyCompletions = roundOneDecimal(rolling30Completed / avgDays);
    const prevAverageDaily = roundOneDecimal(prev30Completed / 30);

    const streak = computeStreakHistoryFromTasks(tasks, settings, today, 30).summary;
    const goals = this.getGoals(today);

    const activeGoalsCount = goals.filter((g) => g.goal.isActive && !g.goal.isPaused).length;
    const completedGoalsCount = goals.filter((g) => g.isCompleted).length;

    const total30Window = rolling30Completed + overdueTasksCount + todayDue;
    const completionRate30d =
      total30Window > 0
        ? roundOneDecimal((rolling30Completed / total30Window) * 100)
        : rolling30Completed > 0
          ? 100
          : 0;

    return {
      todayCompleted,
      todayDue,
      weekCompleted,
      monthCompleted,
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      averageDailyCompletions,
      activeGoalsCount,
      completedGoalsCount,
      overdueTasksCount,
      totalActiveTasksCount,
      totalCompletedTasksCount,
      completionRate30d,
      todayDelta: buildDelta(
        todayCompleted,
        yesterdayCompleted,
        Boolean(earliest && earliest <= yesterday),
        'vs yesterday',
      ),
      weekDelta: buildDelta(
        weekCompleted,
        prevWeekCompleted,
        Boolean(earliest && earliest <= prevWeekEnd),
        'vs previous week',
      ),
      monthDelta: buildDelta(
        monthCompleted,
        prevMonthCompleted,
        Boolean(earliest && earliest <= prevMonthEnd),
        'vs previous month',
      ),
      averageDelta: buildDelta(
        averageDailyCompletions,
        prevAverageDaily,
        Boolean(earliest && earliest <= prev30End),
        'vs prior 30 days',
      ),
      countingPolicySummary: [
        settings.countSubtasksInGoals ? 'Leaf subtasks counted' : 'Top-level tasks only',
        settings.includeArchivedProjects
          ? 'Includes archived projects'
          : 'Excludes archived projects',
        settings.excludeDeletedTasks ? 'Excludes deleted tasks' : 'Includes deleted tasks',
      ].join(' · '),
      effectiveToday: today,
    };
  },

  getCompletionTrends(query: AnalyticsDateRangeQuery = {}): CompletionTrendsResponse {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, query.todayDate);
    const {start, end, granularity} = resolveDateRange(query, settings, today);
    const tasks = loadAnalyticsTasks(settings, query.projectId);
    const built = buildTrendPointsFromTasks(tasks, settings, start, end, granularity, today);
    return {
      startDate: start,
      endDate: end,
      granularity,
      ...built,
    };
  },

  getCompletionHeatmap(
    year?: number,
    months?: number,
    todayDate?: string,
  ): CompletionHeatmapResponse {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, todayDate);
    const start = year
      ? `${year}-01-01`
      : addDaysToYmdString(today, -(months === 3 ? 89 : months === 6 ? 182 : 364));
    const end = year ? `${year}-12-31` : today;

    const tasks = loadAnalyticsTasks(settings);
    const counts = new Map<string, number>();
    for (const t of tasks) {
      if (!isCountable(t, settings.countSubtasksInGoals) || !isCompletedTask(t)) continue;
      if (t.completedLocalDate && t.completedLocalDate >= start && t.completedLocalDate <= end) {
        counts.set(t.completedLocalDate, (counts.get(t.completedLocalDate) ?? 0) + 1);
      }
    }

    let maxDailyCount = 0;
    counts.forEach((v) => {
      if (v > maxDailyCount) maxDailyCount = v;
    });

    const span = diffDaysInclusive(start, end);
    const cells: HeatmapDayCell[] = [];
    let totalCompletions = 0;
    let activeDaysCount = 0;

    for (let i = 0; i < span; i += 1) {
      const date = addDaysToYmdString(start, i);
      const isFuture = date > today;
      const count = isFuture ? 0 : (counts.get(date) ?? 0);
      if (count > 0) {
        totalCompletions += count;
        activeDaysCount += 1;
      }
      let level = 0;
      if (count > 0 && maxDailyCount > 0) {
        const ratio = count / maxDailyCount;
        level = ratio <= 0.25 ? 1 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 3 : 4;
      }
      cells.push({
        date,
        count,
        level,
        isFuture,
        weekday: isoWeekdayMon1(date),
      });
    }

    return {
      startDate: start,
      endDate: end,
      year: year ?? null,
      totalCompletions,
      activeDaysCount,
      maxDailyCount,
      cells,
    };
  },

  getTaskCreationCompletionStats(query: AnalyticsDateRangeQuery = {}): TaskCreationCompletionStats {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, query.todayDate);
    const {start, end, granularity} = resolveDateRange(query, settings, today);
    const tasks = loadAnalyticsTasks(settings, query.projectId);
    const openBacklogCount = tasks.filter(
      (t) => isCountable(t, settings.countSubtasksInGoals) && t.status === 'todo',
    ).length;
    const built = buildTrendPointsFromTasks(tasks, settings, start, end, granularity, today);
    const completionRatio =
      built.totalCreated > 0
        ? roundOneDecimal((built.totalCompleted / built.totalCreated) * 100)
        : built.totalCompleted > 0
          ? 100
          : 0;
    return {
      startDate: start,
      endDate: end,
      totalCreated: built.totalCreated,
      totalCompleted: built.totalCompleted,
      netBacklogChange: built.totalCreated - built.totalCompleted,
      completionRatio,
      openBacklogCount,
      points: built.points,
    };
  },

  getPriorityDistribution(projectId?: string, todayDate?: string): PriorityDistributionResponse {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, todayDate);
    const tasks = loadAnalyticsTasks(settings, projectId);
    return computePriorityBuckets(tasks, settings, today);
  },

  getSchedulingInsights(todayDate?: string): SchedulingInsightsResponse {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, todayDate);
    const tasks = loadAnalyticsTasks(settings);

    let totalActiveTasks = 0;
    let tasksWithDueDate = 0;
    let tasksWithoutDueDate = 0;
    let overdueTasksCount = 0;
    let completedOnTimeCount = 0;
    let completedLateCount = 0;
    let completedWithoutDueDateCount = 0;
    const weekdayCounts = [0, 0, 0, 0, 0, 0, 0, 0];
    let earliestCompletion: string | null = null;

    for (const t of tasks) {
      if (!isCountable(t, settings.countSubtasksInGoals)) continue;
      if (t.status === 'todo') {
        totalActiveTasks += 1;
        if (t.dueDate) {
          tasksWithDueDate += 1;
          if (t.dueDate < today) overdueTasksCount += 1;
        } else {
          tasksWithoutDueDate += 1;
        }
      } else if (isCompletedTask(t) && t.completedLocalDate) {
        const wd = isoWeekdayMon1(t.completedLocalDate);
        weekdayCounts[wd] += 1;
        if (!earliestCompletion || t.completedLocalDate < earliestCompletion) {
          earliestCompletion = t.completedLocalDate;
        }
        if (t.dueDate) {
          if (t.completedLocalDate <= t.dueDate) {
            completedOnTimeCount += 1;
          } else {
            completedLateCount += 1;
          }
        } else {
          completedWithoutDueDateCount += 1;
        }
      }
    }

    const schedCompleted = completedOnTimeCount + completedLateCount;
    const onTimeCompletionRate =
      schedCompleted > 0 ? roundOneDecimal((completedOnTimeCount / schedCompleted) * 100) : null;
    const weeksObserved = earliestCompletion
      ? Math.max(7, diffDaysInclusive(earliestCompletion, today)) / 7
      : 1;

    const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    let bestDay: string | null = null;
    let bestCount = 0;
    const weekdayBreakdown: WeekdayCompletionMetric[] = names.map((name, idx) => {
      const wd = idx + 1;
      const count = weekdayCounts[wd];
      if (count > bestCount) {
        bestCount = count;
        bestDay = name;
      }
      return {
        weekday: wd,
        label: name.slice(0, 3),
        completedCount: count,
        averagePerWeek: roundOneDecimal(count / weeksObserved),
      };
    });

    return {
      totalActiveTasks,
      tasksWithDueDate,
      tasksWithoutDueDate,
      overdueTasksCount,
      completedOnTimeCount,
      completedLateCount,
      completedWithoutDueDateCount,
      onTimeCompletionRate,
      mostProductiveWeekday: bestDay,
      mostProductiveWeekdayCount: bestCount,
      weekdayBreakdown,
    };
  },

  getEstimatedWorkload(todayDate?: string): EstimatedWorkloadResponse {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, todayDate);
    const end7d = addDaysToYmdString(today, 6);
    const tasks = loadAnalyticsTasks(settings);

    let totalActiveEstimatedMinutes = 0;
    let tasksWithEstimateCount = 0;
    let tasksWithoutEstimateCount = 0;
    let dueTodayEstimatedMinutes = 0;
    let overdueEstimatedMinutes = 0;
    let next7DaysEstimatedMinutes = 0;
    const dailyMap = new Map<string, {count: number; minutes: number}>();

    for (const t of tasks) {
      if (!isCountable(t, settings.countSubtasksInGoals) || t.status !== 'todo') continue;
      if (t.estimatedDuration && t.estimatedDuration > 0) {
        const mins = t.estimatedDuration;
        tasksWithEstimateCount += 1;
        totalActiveEstimatedMinutes += mins;
        if (t.dueDate) {
          if (t.dueDate === today) dueTodayEstimatedMinutes += mins;
          else if (t.dueDate < today) overdueEstimatedMinutes += mins;
          if (t.dueDate >= today && t.dueDate <= end7d) {
            next7DaysEstimatedMinutes += mins;
            const prev = dailyMap.get(t.dueDate) ?? {count: 0, minutes: 0};
            prev.count += 1;
            prev.minutes += mins;
            dailyMap.set(t.dueDate, prev);
          }
        }
      } else {
        tasksWithoutEstimateCount += 1;
      }
    }

    const upcomingDailyWorkload: EstimatedWorkloadBucket[] = [];
    for (let offset = 0; offset < 7; offset += 1) {
      const date = addDaysToYmdString(today, offset);
      const entry = dailyMap.get(date) ?? {count: 0, minutes: 0};
      const d = parseLocalYmd(date);
      upcomingDailyWorkload.push({
        date,
        label:
          offset === 0
            ? 'Today'
            : new Intl.DateTimeFormat('en-US', {weekday: 'short', day: 'numeric'}).format(d),
        taskCount: entry.count,
        estimatedMinutes: entry.minutes,
      });
    }

    return {
      totalActiveEstimatedMinutes,
      tasksWithEstimateCount,
      tasksWithoutEstimateCount,
      dueTodayEstimatedMinutes,
      overdueEstimatedMinutes,
      next7DaysEstimatedMinutes,
      upcomingDailyWorkload,
      disclaimer:
        'Calculated strictly from estimated duration fields on open tasks. Taskora does not track actual time spent.',
    };
  },

  getProjectAnalytics(includeArchived?: boolean, todayDate?: string): ProjectAnalyticsItem[] {
    const baseSettings = this.getProductivitySettings();
    const includeArch = includeArchived ?? baseSettings.includeArchivedProjects;
    const effectiveSettings = {...baseSettings, includeArchivedProjects: includeArch};
    const today = getEffectiveLocalToday(effectiveSettings.dailyResetTime, todayDate);
    const thirtyDaysAgo = addDaysToYmdString(today, -29);

    const projects = readProjects().filter(
      (p) => p.deletedAt === null && (includeArch || !p.isArchived),
    );
    const tasks = loadAnalyticsTasks(effectiveSettings);

    const byProj = new Map<string, IndexedAnalyticsTask[]>();
    for (const t of tasks) {
      if (!t.projectId) continue;
      const list = byProj.get(t.projectId);
      if (list) list.push(t);
      else byProj.set(t.projectId, [t]);
    }

    return projects
      .map((proj) => {
        const list = byProj.get(proj.id) ?? [];
        let total = 0;
        let completed = 0;
        let remaining = 0;
        let overdue = 0;
        let last30 = 0;
        let estMins = 0;
        for (const t of list) {
          if (!isCountable(t, effectiveSettings.countSubtasksInGoals)) continue;
          total += 1;
          if (isCompletedTask(t)) {
            completed += 1;
            if (
              t.completedLocalDate &&
              t.completedLocalDate >= thirtyDaysAgo &&
              t.completedLocalDate <= today
            ) {
              last30 += 1;
            }
          } else if (t.status === 'todo') {
            remaining += 1;
            if (t.dueDate && t.dueDate < today) overdue += 1;
            if (t.estimatedDuration && t.estimatedDuration > 0) estMins += t.estimatedDuration;
          }
        }
        return {
          projectId: proj.id,
          projectName: proj.name,
          projectColor: proj.color,
          projectIcon: proj.icon,
          isArchived: proj.isArchived,
          totalTasks: total,
          completedTasks: completed,
          remainingTasks: remaining,
          overdueTasks: overdue,
          completionPercentage: total > 0 ? roundOneDecimal((completed / total) * 100) : 0,
          completedLast30Days: last30,
          estimatedRemainingMinutes: estMins,
        };
      })
      .sort(
        (a, b) =>
          b.remainingTasks - a.remainingTasks ||
          b.totalTasks - a.totalTasks ||
          a.projectName.localeCompare(b.projectName),
      );
  },

  getProjectComparison(projectIds?: string[], todayDate?: string): ProjectAnalyticsItem[] {
    const all = this.getProjectAnalytics(undefined, todayDate);
    if (!projectIds || projectIds.length === 0) return all;
    const wanted = new Set(projectIds);
    return all.filter((p) => wanted.has(p.projectId));
  },

  getProjectAnalyticsDetail(
    projectId: string,
    query: AnalyticsDateRangeQuery = {},
  ): ProjectAnalyticsDetail {
    const project = readProjects().find((p) => p.id === projectId && p.deletedAt === null);
    if (!project) {
      throw new Error('Project not found.');
    }
    const baseSettings = this.getProductivitySettings();
    const settings = {...baseSettings, includeArchivedProjects: true};
    const today = getEffectiveLocalToday(settings.dailyResetTime, query.todayDate);
    const sevenDaysAgo = addDaysToYmdString(today, -6);

    const tasks = loadAnalyticsTasks(settings, projectId);
    const summaryItem = this.getProjectAnalytics(true, today).find(
      (p) => p.projectId === projectId,
    ) ?? {
      projectId: project.id,
      projectName: project.name,
      projectColor: project.color,
      projectIcon: project.icon,
      isArchived: project.isArchived,
      totalTasks: 0,
      completedTasks: 0,
      remainingTasks: 0,
      overdueTasks: 0,
      completionPercentage: 0,
      completedLast30Days: 0,
      estimatedRemainingMinutes: 0,
    };

    const {start, end, granularity} = resolveDateRange(query, settings, today);
    const trends = buildTrendPointsFromTasks(
      tasks,
      settings,
      start,
      end,
      granularity,
      today,
    ).points;
    const priorityDistribution = computePriorityBuckets(tasks, settings, today).buckets;

    const sections = readSections()
      .filter((s) => s.projectId === projectId)
      .sort((a, b) => a.position - b.position);

    const sectionEntries: {id: string | null; name: string}[] = [
      ...sections.map((s) => ({id: s.id, name: s.name})),
      {id: null, name: 'No Section'},
    ];

    const sectionBreakdown: SectionProgressMetric[] = [];
    for (const sec of sectionEntries) {
      let total = 0;
      let comp = 0;
      let rem = 0;
      let overdue = 0;
      for (const t of tasks) {
        if (!isCountable(t, settings.countSubtasksInGoals)) continue;
        if (t.sectionId !== sec.id) continue;
        total += 1;
        if (isCompletedTask(t)) comp += 1;
        else if (t.status === 'todo') {
          rem += 1;
          if (t.dueDate && t.dueDate < today) overdue += 1;
        }
      }
      if (sec.id === null && total === 0) continue;
      sectionBreakdown.push({
        sectionId: sec.id,
        sectionName: sec.name,
        totalTasks: total,
        completedTasks: comp,
        remainingTasks: rem,
        overdueTasks: overdue,
        completionPercentage: total > 0 ? roundOneDecimal((comp / total) * 100) : 0,
      });
    }

    const upcomingDueCount = tasks.filter(
      (t) =>
        isCountable(t, settings.countSubtasksInGoals) &&
        t.status === 'todo' &&
        t.dueDate !== null &&
        t.dueDate >= today,
    ).length;

    const recentCompletedCount7d = tasks.filter(
      (t) =>
        isCountable(t, settings.countSubtasksInGoals) &&
        isCompletedTask(t) &&
        t.completedLocalDate !== null &&
        t.completedLocalDate >= sevenDaysAgo &&
        t.completedLocalDate <= today,
    ).length;

    return {
      summary: summaryItem,
      trends,
      sectionBreakdown,
      priorityDistribution,
      upcomingDueCount,
      recentCompletedCount7d,
    };
  },

  getActivityHistory(query: ActivityHistoryQuery = {}): ActivityHistoryPage {
    const settings = this.getProductivitySettings();
    const tasksById = new Map(readTasks().map((t) => [t.id, t]));
    const projectsById = new Map(readProjects().map((p) => [p.id, p]));

    const activities = readActivities().sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    const filtered: ActivityHistoryEntry[] = [];

    for (const act of activities) {
      const task = tasksById.get(act.taskId);
      if (!task) continue;
      if (settings.excludeDeletedTasks && task.deletedAt !== null) continue;
      if (query.eventType && query.eventType !== 'all' && act.eventType !== query.eventType)
        continue;
      if (query.projectId && query.projectId !== 'all' && task.projectId !== query.projectId)
        continue;

      const localDate = toLocalYmdFromTimestamp(act.timestamp) ?? act.timestamp.slice(0, 10);
      if (query.startDate && localDate < query.startDate) continue;
      if (query.endDate && localDate > query.endDate) continue;

      const project = task.projectId ? projectsById.get(task.projectId) : undefined;
      filtered.push({
        id: act.id,
        taskId: act.taskId,
        taskTitle: task.title,
        projectId: task.projectId,
        projectName: project?.name ?? null,
        projectColor: project?.color ?? null,
        eventType: act.eventType,
        eventDescription: act.eventDescription,
        timestamp: act.timestamp,
        localDate,
      });
    }

    const limit = Math.min(200, Math.max(1, query.limit ?? 50));
    const offset = Math.max(0, query.offset ?? 0);
    const items = filtered.slice(offset, offset + limit);

    return {
      items,
      totalCount: filtered.length,
      hasMore: offset + items.length < filtered.length,
    };
  },

  getGoals(todayDate?: string): GoalWithProgress[] {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, todayDate);
    const goals = readProductivityGoals()
      .filter((g) => g.deletedAt === null)
      .sort(
        (a, b) =>
          Number(a.isPaused) - Number(b.isPaused) ||
          a.position - b.position ||
          b.createdAt.localeCompare(a.createdAt),
      )
      .map(hydrateGoalProjectMeta);

    if (goals.length === 0) return [];
    const tasks = loadAnalyticsTasks(settings);
    const historyEntries = readGoalProgressHistory();
    const results = goals.map((goal) =>
      evaluateGoalWithProgress(goal, tasks, settings, today, historyEntries, true),
    );
    writeGoalProgressHistory(historyEntries);
    return results;
  },

  getGoalProgress(goalId: string, todayDate?: string): GoalWithProgress {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, todayDate);
    const goal = readProductivityGoals().find((g) => g.id === goalId && g.deletedAt === null);
    if (!goal) {
      throw new Error('Goal not found.');
    }
    const hydrated = hydrateGoalProjectMeta(goal);
    const tasks = loadAnalyticsTasks(settings);
    const historyEntries = readGoalProgressHistory();
    const result = evaluateGoalWithProgress(hydrated, tasks, settings, today, historyEntries, true);
    writeGoalProgressHistory(historyEntries);
    return result;
  },

  getGoalHistory(goalId: string, limit = 30): GoalProgressHistoryEntry[] {
    const goal = readProductivityGoals().find((g) => g.id === goalId && g.deletedAt === null);
    if (!goal) {
      throw new Error('Goal not found.');
    }
    return readGoalProgressHistory()
      .filter((h) => h.goalId === goalId)
      .sort(
        (a, b) =>
          b.periodStart.localeCompare(a.periodStart) || b.periodEnd.localeCompare(a.periodEnd),
      )
      .slice(0, Math.min(365, Math.max(1, limit)));
  },

  createGoal(input: CreateGoalInput): GoalWithProgress {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, input.todayDate);
    const name = input.name.trim();
    if (!name) throw new Error('Goal name cannot be empty.');
    if (name.length > 120) throw new Error('Goal name cannot exceed 120 characters.');
    if (!Number.isFinite(input.targetValue) || input.targetValue <= 0) {
      throw new Error('Goal target must be greater than zero.');
    }
    if (
      (input.goalType === 'completion_rate' ||
        input.metricType === 'completion_rate' ||
        input.metricType === 'project_completion') &&
      input.targetValue > 100
    ) {
      throw new Error('Percentage-based goal targets cannot exceed 100%.');
    }

    const projectId = input.projectId?.trim() || null;
    if ((input.goalType === 'project' || input.metricType === 'project_completion') && !projectId) {
      throw new Error('Project goals require a target project.');
    }
    if (projectId) {
      const proj = readProjects().find((p) => p.id === projectId && p.deletedAt === null);
      if (!proj) throw new Error('Selected project not found.');
    }

    const startDate = input.startDate?.trim() || today;
    const endDate = input.endDate?.trim() || null;
    if (!isValidYmdDate(startDate))
      throw new Error('Goal start date must be a valid YYYY-MM-DD date.');
    if (endDate && !isValidYmdDate(endDate)) {
      throw new Error('Goal end date must be a valid YYYY-MM-DD date.');
    }
    if (endDate && endDate < startDate) {
      throw new Error('Goal end date must be on or after start date.');
    }

    const goals = readProductivityGoals();
    const maxPos = goals.reduce((m, g) => Math.max(m, g.position), -1);
    const now = new Date().toISOString();
    const created: ProductivityGoal = hydrateGoalProjectMeta({
      id: crypto.randomUUID(),
      name,
      description: input.description?.trim() || null,
      goalType: input.goalType,
      metricType: input.metricType,
      targetValue: input.targetValue,
      projectId,
      projectName: null,
      projectColor: null,
      startDate,
      endDate,
      isActive: true,
      isPaused: false,
      position: maxPos + 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    goals.push(created);
    writeProductivityGoals(goals);
    return this.getGoalProgress(created.id, today);
  },

  updateGoal(input: UpdateGoalInput): GoalWithProgress {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, input.todayDate);
    const goals = readProductivityGoals();
    const idx = goals.findIndex((g) => g.id === input.id && g.deletedAt === null);
    if (idx < 0) throw new Error('Goal not found.');

    const goal = {...goals[idx]};
    if (input.name !== undefined) goal.name = input.name.trim();
    if (input.description !== undefined) goal.description = input.description?.trim() || null;
    if (input.goalType !== undefined) goal.goalType = input.goalType;
    if (input.metricType !== undefined) goal.metricType = input.metricType;
    if (input.targetValue !== undefined) goal.targetValue = input.targetValue;
    if (input.projectId !== undefined) goal.projectId = input.projectId?.trim() || null;
    if (input.startDate !== undefined) goal.startDate = input.startDate.trim();
    if (input.endDate !== undefined) goal.endDate = input.endDate?.trim() || null;
    if (input.isActive !== undefined) goal.isActive = input.isActive;
    if (input.isPaused !== undefined) goal.isPaused = input.isPaused;

    if (!goal.name) throw new Error('Goal name cannot be empty.');
    if (goal.name.length > 120) throw new Error('Goal name cannot exceed 120 characters.');
    if (!Number.isFinite(goal.targetValue) || goal.targetValue <= 0) {
      throw new Error('Goal target must be greater than zero.');
    }
    if (
      (goal.goalType === 'completion_rate' ||
        goal.metricType === 'completion_rate' ||
        goal.metricType === 'project_completion') &&
      goal.targetValue > 100
    ) {
      throw new Error('Percentage-based goal targets cannot exceed 100%.');
    }
    if (
      (goal.goalType === 'project' || goal.metricType === 'project_completion') &&
      !goal.projectId
    ) {
      throw new Error('Project goals require a target project.');
    }
    if (goal.projectId) {
      const proj = readProjects().find((p) => p.id === goal.projectId && p.deletedAt === null);
      if (!proj) throw new Error('Selected project not found.');
    }
    if (!isValidYmdDate(goal.startDate)) {
      throw new Error('Goal start date must be a valid YYYY-MM-DD date.');
    }
    if (goal.endDate && !isValidYmdDate(goal.endDate)) {
      throw new Error('Goal end date must be a valid YYYY-MM-DD date.');
    }
    if (goal.endDate && goal.endDate < goal.startDate) {
      throw new Error('Goal end date must be on or after start date.');
    }

    goal.updatedAt = new Date().toISOString();
    goals[idx] = hydrateGoalProjectMeta(goal);
    writeProductivityGoals(goals);
    return this.getGoalProgress(goal.id, today);
  },

  deleteGoal(goalId: string): void {
    const goals = readProductivityGoals();
    const idx = goals.findIndex((g) => g.id === goalId && g.deletedAt === null);
    if (idx < 0) throw new Error('Goal not found.');
    const now = new Date().toISOString();
    goals[idx] = {...goals[idx], deletedAt: now, isActive: false, updatedAt: now};
    writeProductivityGoals(goals);
  },

  duplicateGoal(goalId: string, todayDate?: string): GoalWithProgress {
    const goal = readProductivityGoals().find((g) => g.id === goalId && g.deletedAt === null);
    if (!goal) throw new Error('Goal not found.');
    return this.createGoal({
      name: `${goal.name} (Copy)`,
      description: goal.description,
      goalType: goal.goalType,
      metricType: goal.metricType,
      targetValue: goal.targetValue,
      projectId: goal.projectId,
      startDate: goal.startDate,
      endDate: goal.endDate,
      todayDate,
    });
  },

  pauseGoal(goalId: string, todayDate?: string): GoalWithProgress {
    return this.updateGoal({id: goalId, isPaused: true, todayDate});
  },

  resumeGoal(goalId: string, todayDate?: string): GoalWithProgress {
    return this.updateGoal({id: goalId, isPaused: false, isActive: true, todayDate});
  },

  resetGoalPeriod(goalId: string, todayDate?: string): GoalWithProgress {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, todayDate);
    return this.updateGoal({
      id: goalId,
      startDate: today,
      endDate: null,
      isActive: true,
      isPaused: false,
      todayDate: today,
    });
  },

  getCurrentStreak(todayDate?: string): StreakPeriodSummary {
    return this.getStreakHistory(30, todayDate).summary;
  },

  getLongestStreak(todayDate?: string): StreakPeriodSummary {
    return this.getStreakHistory(30, todayDate).summary;
  },

  getStreakHistory(days = 60, todayDate?: string): StreakHistoryResponse {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, todayDate);
    const tasks = loadAnalyticsTasks(settings);
    return computeStreakHistoryFromTasks(tasks, settings, today, days);
  },

  getProductivityInsights(todayDate?: string): ProductivityInsight[] {
    const settings = this.getProductivitySettings();
    const today = getEffectiveLocalToday(settings.dailyResetTime, todayDate);
    const now = new Date().toISOString();

    const scheduling = this.getSchedulingInsights(today);
    const priorities = this.getPriorityDistribution(undefined, today);
    const streak = this.getCurrentStreak(today);
    const balance14d = this.getTaskCreationCompletionStats({
      preset: 'custom',
      startDate: addDaysToYmdString(today, -13),
      endDate: today,
      granularity: 'daily',
      todayDate: today,
    });
    const trends7d = this.getCompletionTrends({
      preset: '7d',
      granularity: 'daily',
      todayDate: today,
    });

    const insights: ProductivityInsight[] = [];
    const totalCompleted = scheduling.weekdayBreakdown.reduce((s, w) => s + w.completedCount, 0);
    const activeWeekdays = scheduling.weekdayBreakdown.filter((w) => w.completedCount > 0).length;

    if (totalCompleted >= 5 && activeWeekdays >= 2 && scheduling.mostProductiveWeekday) {
      const pct = Math.round((scheduling.mostProductiveWeekdayCount / totalCompleted) * 100);
      insights.push({
        key: 'most_productive_weekday',
        category: 'Cadence',
        title: `${scheduling.mostProductiveWeekday} is your peak completion day`,
        summary: `You completed ${scheduling.mostProductiveWeekdayCount} tasks on ${scheduling.mostProductiveWeekday}s, accounting for ${pct}% of all recorded completions.`,
        supportingMetric: `${scheduling.mostProductiveWeekdayCount} of ${totalCompleted} completions (${pct}%)`,
        severity: 'positive',
        metricFingerprint: `${scheduling.mostProductiveWeekday}:${scheduling.mostProductiveWeekdayCount}`,
        generatedAt: now,
      });
    }

    if (scheduling.overdueTasksCount >= 3) {
      const share =
        scheduling.totalActiveTasks > 0
          ? Math.round((scheduling.overdueTasksCount / scheduling.totalActiveTasks) * 100)
          : 100;
      insights.push({
        key: 'overdue_backlog_alert',
        category: 'Scheduling',
        title: `${scheduling.overdueTasksCount} overdue tasks need triage`,
        summary: `${share}% of your open tasks have due dates before today. Rescheduling or completing top priorities will clear backlog pressure.`,
        supportingMetric: `${scheduling.overdueTasksCount} overdue of ${scheduling.totalActiveTasks} open tasks`,
        severity: 'warning',
        metricFingerprint: `overdue:${scheduling.overdueTasksCount}`,
        generatedAt: now,
      });
    }

    if (trends7d.hasSufficientPriorData && trends7d.previousPeriodCompleted !== null) {
      const curr = trends7d.totalCompleted;
      const prev = trends7d.previousPeriodCompleted;
      if (curr + prev >= 4 && curr !== prev) {
        const diff = curr - prev;
        insights.push({
          key: 'weekly_pace_comparison',
          category: 'Momentum',
          title:
            diff > 0
              ? `Completion pace rose by ${diff} tasks this week`
              : `Completion pace dipped by ${Math.abs(diff)} tasks this week`,
          summary: `You completed ${curr} tasks over the last 7 days compared to ${prev} in the preceding 7-day window.`,
          supportingMetric: `${curr} vs ${prev} tasks (7d)`,
          severity: diff > 0 ? 'positive' : 'info',
          metricFingerprint: `7d:${curr}:${prev}`,
          generatedAt: now,
        });
      }
    }

    if (balance14d.totalCreated >= 5) {
      if (balance14d.netBacklogChange >= 5) {
        insights.push({
          key: 'backlog_growth_warning',
          category: 'Workload',
          title: `Open backlog grew by ${balance14d.netBacklogChange} tasks in 14 days`,
          summary: `You created ${balance14d.totalCreated} tasks while completing ${balance14d.totalCompleted} over the past two weeks.`,
          supportingMetric: `${balance14d.totalCreated} created vs ${balance14d.totalCompleted} completed`,
          severity: 'warning',
          metricFingerprint: `net:${balance14d.totalCreated}:${balance14d.totalCompleted}`,
          generatedAt: now,
        });
      } else if (balance14d.netBacklogChange <= -3) {
        insights.push({
          key: 'backlog_shrink_positive',
          category: 'Workload',
          title: `Backlog reduced by ${Math.abs(balance14d.netBacklogChange)} tasks over 14 days`,
          summary: `Completions (${balance14d.totalCompleted}) outpaced newly added tasks (${balance14d.totalCreated}) across the last 14 days.`,
          supportingMetric: `${balance14d.totalCompleted} completed vs ${balance14d.totalCreated} created`,
          severity: 'positive',
          metricFingerprint: `shrink:${balance14d.totalCompleted}:${balance14d.totalCreated}`,
          generatedAt: now,
        });
      }
    }

    const highTotal = priorities.highPriorityActiveCount + priorities.highPriorityCompletedCount;
    if (highTotal >= 4) {
      const highRate = Math.round((priorities.highPriorityCompletedCount / highTotal) * 100);
      insights.push({
        key: 'high_priority_focus',
        category: 'Priorities',
        title: `${highRate}% of P1/P2 tasks completed`,
        summary: `${priorities.highPriorityCompletedCount} urgent and high-priority tasks are completed with ${priorities.highPriorityActiveCount} still open.`,
        supportingMetric: `${priorities.highPriorityCompletedCount} / ${highTotal} P1+P2 completed`,
        severity: highRate >= 60 ? 'positive' : 'info',
        metricFingerprint: `p12:${priorities.highPriorityCompletedCount}:${priorities.highPriorityActiveCount}`,
        generatedAt: now,
      });
    }

    if (streak.currentStreak >= 3) {
      insights.push({
        key: 'streak_momentum',
        category: 'Consistency',
        title: `${streak.currentStreak}-day completion streak active`,
        summary: streak.todayMet
          ? `Today's target of ${streak.todayTarget} task(s) is met, keeping your ${streak.currentStreak}-day streak intact.`
          : `Complete ${Math.max(1, streak.todayTarget - streak.todayCompleted)} task(s) today to extend your active ${streak.currentStreak}-day streak.`,
        supportingMetric: `Current ${streak.currentStreak}d · Best ${streak.longestStreak}d`,
        severity: 'positive',
        metricFingerprint: `streak:${streak.currentStreak}:${streak.todayMet}`,
        generatedAt: now,
      });
    }

    if (scheduling.totalActiveTasks >= 6) {
      const unscheduledPct = Math.round(
        (scheduling.tasksWithoutDueDate / scheduling.totalActiveTasks) * 100,
      );
      if (unscheduledPct >= 65) {
        insights.push({
          key: 'unscheduled_backlog_ratio',
          category: 'Planning',
          title: `${unscheduledPct}% of open tasks have no due date`,
          summary: `${scheduling.tasksWithoutDueDate} out of ${scheduling.totalActiveTasks} open tasks are unscheduled. Assigning target dates improves weekly workload visibility.`,
          supportingMetric: `${scheduling.tasksWithoutDueDate} unscheduled of ${scheduling.totalActiveTasks} open`,
          severity: 'info',
          metricFingerprint: `unsched:${scheduling.tasksWithoutDueDate}`,
          generatedAt: now,
        });
      }
    }

    const dismissedKeys = new Set(readInsightDismissals().map((d) => d.insightKey));
    return insights.filter((insight) => !dismissedKeys.has(insight.key));
  },

  dismissProductivityInsight(insightKey: string, metricFingerprint?: string): void {
    const key = insightKey.trim();
    if (!key) throw new Error('Insight key cannot be empty.');
    const records = readInsightDismissals();
    const now = new Date().toISOString();
    const idx = records.findIndex((r) => r.insightKey === key);
    const next = {
      id: idx >= 0 ? records[idx].id : crypto.randomUUID(),
      insightKey: key,
      metricFingerprint: metricFingerprint?.trim() || 'dismissed',
      dismissedAt: now,
    };
    if (idx >= 0) records[idx] = next;
    else records.push(next);
    writeInsightDismissals(records);
  },

  resetDismissedInsights(): void {
    writeInsightDismissals([]);
  },
};

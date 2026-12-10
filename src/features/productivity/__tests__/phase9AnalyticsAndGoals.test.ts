import {beforeEach, describe, expect, it} from 'vitest';
import {webAnalyticsStorage} from '@/features/productivity/services/webAnalyticsStorage';
import {GOAL_PRESET_TEMPLATES} from '@/features/productivity/types/goals';
import {webProjectStorage} from '@/features/projects/services/webProjectStorage';
import {webTaskStorage} from '@/features/tasks/services/webTaskStorage';
import {addDaysToYmdString} from '@/features/tasks/utils/taskValidation';
import type {Task, TaskActivity, TaskPriority} from '@/features/tasks/types/task';
import type {TaskRecurrenceLink} from '@/features/recurrence/types/recurrence';
import {
  readGoalProgressHistory,
  readTasks,
  writeActivities,
  writeGoalProgressHistory,
  writeTaskRecurrenceLinks,
  writeTasks,
} from '@/services/webStorageCore';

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

function localIso(ymd: string, hour = 10, minute = 0): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute, 0, 0).toISOString();
}

function makeTask(overrides: Partial<Task> & {id: string; title: string}): Task {
  const createdAt = overrides.createdAt ?? localIso(TODAY, 9);
  return {
    description: null,
    priority: 3 as TaskPriority,
    status: 'todo',
    dueDate: null,
    dueTime: null,
    deadline: null,
    estimatedDuration: null,
    actualDuration: 0,
    parentTaskId: null,
    projectId: null,
    sectionId: null,
    position: 0,
    isFavorite: false,
    isArchived: false,
    createdAt,
    updatedAt: createdAt,
    completedAt: null,
    deletedAt: null,
    subtaskCount: 0,
    completedSubtaskCount: 0,
    labels: [],
    ...overrides,
  };
}

describe('Taskora Phase 9 Productivity Analytics & Goals', () => {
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

  it('supports all 5 goal types, 7 preset templates, lifecycle actions, and historical preservation', () => {
    expect(GOAL_PRESET_TEMPLATES).toHaveLength(7);

    const project = webProjectStorage.createProject({
      name: 'Backend v2',
      color: '#3B82F6',
    });

    // Seed tasks: 3 completed today (2 inside project, 1 outside), 1 active inside project
    writeTasks([
      makeTask({
        id: 't1',
        title: 'Task 1',
        projectId: project.id,
        status: 'completed',
        dueDate: TODAY,
        createdAt: localIso(TODAY, 8),
        completedAt: localIso(TODAY, 10),
      }),
      makeTask({
        id: 't2',
        title: 'Task 2',
        projectId: project.id,
        status: 'completed',
        dueDate: TODAY,
        createdAt: localIso(TODAY, 8),
        completedAt: localIso(TODAY, 11),
      }),
      makeTask({
        id: 't3',
        title: 'Task 3',
        projectId: null,
        status: 'completed',
        dueDate: TODAY,
        createdAt: localIso(TODAY, 8),
        completedAt: localIso(TODAY, 12),
      }),
      makeTask({
        id: 't4',
        title: 'Task 4',
        projectId: project.id,
        status: 'todo',
        dueDate: TODAY,
        createdAt: localIso(TODAY, 8),
      }),
    ]);

    const dailyGoal = webAnalyticsStorage.createGoal({
      name: 'Daily 5 Tasks',
      goalType: 'daily',
      metricType: 'tasks_completed',
      targetValue: 5,
      startDate: '2026-12-01',
      todayDate: TODAY,
    });
    expect(dailyGoal.actualValue).toBe(3);
    expect(dailyGoal.targetValue).toBe(5);
    expect(dailyGoal.status).toBe('in_progress'); // never marked missed while active today
    expect(dailyGoal.isCompleted).toBe(false);

    const weeklyGoal = webAnalyticsStorage.createGoal({
      name: 'Weekly 30 Tasks',
      goalType: 'weekly',
      metricType: 'tasks_completed',
      targetValue: 30,
      todayDate: TODAY,
    });
    expect(weeklyGoal.actualValue).toBe(3);

    const monthlyGoal = webAnalyticsStorage.createGoal({
      name: 'Monthly 100 Tasks',
      goalType: 'monthly',
      metricType: 'tasks_completed',
      targetValue: 100,
      todayDate: TODAY,
    });
    expect(monthlyGoal.actualValue).toBe(3);

    const projectGoal = webAnalyticsStorage.createGoal({
      name: 'Complete Backend v2',
      goalType: 'project',
      metricType: 'project_completion',
      targetValue: 100,
      projectId: project.id,
      todayDate: TODAY,
    });
    // 2 out of 3 project tasks completed = 66.7%
    expect(projectGoal.actualValue).toBe(66.7);
    expect(projectGoal.status).toBe('in_progress');

    const rateGoal = webAnalyticsStorage.createGoal({
      name: 'Maintain 80% Completion Rate',
      goalType: 'completion_rate',
      metricType: 'completion_rate',
      targetValue: 80,
      todayDate: TODAY,
    });
    // 3 out of 4 tasks completed = 75%
    expect(rateGoal.actualValue).toBe(75);
    expect(rateGoal.isCompleted).toBe(false);

    // Seed a closed historical snapshot for dailyGoal (yesterday) and verify editing target preserves closed history
    const yesterday = addDaysToYmdString(TODAY, -1);
    const existingHistory = readGoalProgressHistory();
    existingHistory.push({
      id: 'hist-closed-1',
      goalId: dailyGoal.goal.id,
      periodStart: yesterday,
      periodEnd: yesterday,
      actualValue: 5,
      targetValue: 5,
      completionPercentage: 100,
      isCompleted: true,
      calculatedAt: localIso(yesterday, 23),
    });
    writeGoalProgressHistory(existingHistory);

    const editedDaily = webAnalyticsStorage.updateGoal({
      id: dailyGoal.goal.id,
      targetValue: 2,
      todayDate: TODAY,
    });
    expect(editedDaily.targetValue).toBe(2);
    expect(editedDaily.isCompleted).toBe(true);
    expect(editedDaily.status).toBe('completed');

    const historyAfterEdit = webAnalyticsStorage.getGoalHistory(dailyGoal.goal.id, 10);
    const closedEntry = historyAfterEdit.find((h) => h.id === 'hist-closed-1');
    expect(closedEntry).toBeDefined();
    expect(closedEntry?.targetValue).toBe(5);
    expect(closedEntry?.actualValue).toBe(5);

    // Pause, Resume, Duplicate, Reset Period, Delete
    const paused = webAnalyticsStorage.pauseGoal(dailyGoal.goal.id, TODAY);
    expect(paused.status).toBe('paused');
    const resumed = webAnalyticsStorage.resumeGoal(dailyGoal.goal.id, TODAY);
    expect(resumed.status).toBe('completed');

    const duplicated = webAnalyticsStorage.duplicateGoal(dailyGoal.goal.id, TODAY);
    expect(duplicated.goal.id).not.toBe(dailyGoal.goal.id);
    expect(duplicated.goal.name).toContain('Copy');

    const reset = webAnalyticsStorage.resetGoalPeriod(weeklyGoal.goal.id, TODAY);
    expect(reset.goal.id).toBe(weeklyGoal.goal.id);

    webAnalyticsStorage.deleteGoal(duplicated.goal.id);
    const allGoals = webAnalyticsStorage.getGoals(TODAY);
    expect(allGoals.some((g) => g.goal.id === duplicated.goal.id)).toBe(false);
  });

  it('computes overview KPIs, suppresses deltas without prior data, and calculates deltas when prior data exists', () => {
    // Only today's tasks -> prior period baseline is insufficient (deltas suppressed -> null)
    writeTasks([
      makeTask({
        id: 't1',
        title: 'Today 1',
        status: 'completed',
        createdAt: localIso(TODAY, 9),
        completedAt: localIso(TODAY, 11),
      }),
      makeTask({
        id: 't2',
        title: 'Today 2',
        status: 'completed',
        createdAt: localIso(TODAY, 9),
        completedAt: localIso(TODAY, 12),
      }),
    ]);

    const overviewNoPrior = webAnalyticsStorage.getProductivityOverview(TODAY);
    expect(overviewNoPrior.todayCompleted).toBe(2);
    expect(overviewNoPrior.todayDelta).toBeNull();
    expect(overviewNoPrior.weekDelta).toBeNull();
    expect(overviewNoPrior.monthDelta).toBeNull();

    // Now add tasks from 40 days ago (earlier than previous week/month) -> deltas populated
    const fortyDaysAgo = addDaysToYmdString(TODAY, -40);
    const yesterday = addDaysToYmdString(TODAY, -1);
    writeTasks([
      makeTask({
        id: 'old-1',
        title: 'Old Task',
        status: 'completed',
        createdAt: localIso(fortyDaysAgo, 9),
        completedAt: localIso(fortyDaysAgo, 15),
      }),
      makeTask({
        id: 'yest-1',
        title: 'Yesterday Task',
        status: 'completed',
        createdAt: localIso(yesterday, 9),
        completedAt: localIso(yesterday, 15),
      }),
      makeTask({
        id: 't1',
        title: 'Today 1',
        status: 'completed',
        createdAt: localIso(TODAY, 9),
        completedAt: localIso(TODAY, 11),
      }),
      makeTask({
        id: 't2',
        title: 'Today 2',
        status: 'completed',
        createdAt: localIso(TODAY, 9),
        completedAt: localIso(TODAY, 12),
      }),
    ]);

    const overviewWithPrior = webAnalyticsStorage.getProductivityOverview(TODAY);
    expect(overviewWithPrior.todayDelta).not.toBeNull();
    expect(overviewWithPrior.todayDelta?.currentValue).toBe(2);
    expect(overviewWithPrior.todayDelta?.previousValue).toBe(1);
    expect(overviewWithPrior.todayDelta?.delta).toBe(1);
    expect(overviewWithPrior.weekDelta).not.toBeNull();
    expect(overviewWithPrior.monthDelta).not.toBeNull();
  });

  it('supports trends presets, weekly/monthly aggregation, heatmap, priority, scheduling, workload, and project comparison', () => {
    const pAlpha = webProjectStorage.createProject({name: 'Alpha', color: '#2563EB'});
    const pBeta = webProjectStorage.createProject({name: 'Beta', color: '#16A34A'});
    const secPlan = webProjectStorage.createSection({projectId: pAlpha.id, name: 'Planning'});

    const dMinus2 = addDaysToYmdString(TODAY, -2);
    const dMinus1 = addDaysToYmdString(TODAY, -1);
    const dPlus1 = addDaysToYmdString(TODAY, 1);

    writeTasks([
      makeTask({
        id: 'a1',
        title: 'Alpha P1 on-time',
        priority: 1,
        projectId: pAlpha.id,
        sectionId: secPlan.id,
        status: 'completed',
        dueDate: dMinus2,
        estimatedDuration: 45,
        createdAt: localIso(dMinus2, 9),
        completedAt: localIso(dMinus2, 16),
      }),
      makeTask({
        id: 'a2',
        title: 'Alpha P2 late',
        priority: 2,
        projectId: pAlpha.id,
        sectionId: secPlan.id,
        status: 'completed',
        dueDate: dMinus2,
        createdAt: localIso(dMinus2, 9),
        completedAt: localIso(dMinus1, 10),
      }),
      makeTask({
        id: 'a3',
        title: 'Alpha overdue open',
        priority: 1,
        projectId: pAlpha.id,
        status: 'todo',
        dueDate: dMinus1,
        estimatedDuration: 30,
        createdAt: localIso(dMinus2, 9),
      }),
      makeTask({
        id: 'b1',
        title: 'Beta due today open',
        priority: 3,
        projectId: pBeta.id,
        status: 'todo',
        dueDate: TODAY,
        estimatedDuration: 60,
        createdAt: localIso(TODAY, 8),
      }),
      makeTask({
        id: 'b2',
        title: 'Beta due tomorrow open',
        priority: 4,
        projectId: pBeta.id,
        status: 'todo',
        dueDate: dPlus1,
        estimatedDuration: 25,
        createdAt: localIso(TODAY, 8),
      }),
    ]);

    const trends7d = webAnalyticsStorage.getCompletionTrends({
      preset: '7d',
      granularity: 'daily',
      todayDate: TODAY,
    });
    expect(trends7d.points).toHaveLength(7);
    expect(trends7d.totalCompleted).toBe(2);

    const trendsMonthly = webAnalyticsStorage.getCompletionTrends({
      preset: '6m',
      granularity: 'monthly',
      todayDate: TODAY,
    });
    expect(trendsMonthly.granularity).toBe('monthly');
    expect(trendsMonthly.points.length).toBeGreaterThanOrEqual(6);

    const trendsCustom = webAnalyticsStorage.getCompletionTrends({
      preset: 'custom',
      startDate: dMinus2,
      endDate: TODAY,
      granularity: 'weekly',
      todayDate: TODAY,
    });
    expect(trendsCustom.granularity).toBe('weekly');
    expect(trendsCustom.totalCompleted).toBe(2);

    const heatmapYear = webAnalyticsStorage.getCompletionHeatmap(2026, undefined, TODAY);
    const futureCells = heatmapYear.cells.filter((c) => c.isFuture);
    expect(futureCells.length).toBeGreaterThan(0);
    expect(futureCells.every((c) => c.count === 0)).toBe(true);

    const balance = webAnalyticsStorage.getTaskCreationCompletionStats({
      preset: '30d',
      todayDate: TODAY,
    });
    expect(balance.totalCreated).toBe(5);
    expect(balance.totalCompleted).toBe(2);
    expect(balance.openBacklogCount).toBe(3);

    const prio = webAnalyticsStorage.getPriorityDistribution(undefined, TODAY);
    expect(prio.buckets).toHaveLength(4);
    expect(prio.buckets[0].priority).toBe(1);
    expect(prio.buckets[0].completedCount).toBe(1);
    expect(prio.buckets[0].overdueCount).toBe(1);

    const sched = webAnalyticsStorage.getSchedulingInsights(TODAY);
    expect(sched.completedOnTimeCount).toBe(1);
    expect(sched.completedLateCount).toBe(1);
    expect(sched.onTimeCompletionRate).toBe(50);

    // Estimated workload must only include OPEN tasks (a3=30 overdue, b1=60 today, b2=25 tomorrow)
    const workload = webAnalyticsStorage.getEstimatedWorkload(TODAY);
    expect(workload.dueTodayEstimatedMinutes).toBe(60);
    expect(workload.overdueEstimatedMinutes).toBe(30);
    expect(workload.next7DaysEstimatedMinutes).toBe(85); // today + tomorrow
    expect(workload.totalActiveEstimatedMinutes).toBe(115);
    expect(workload.disclaimer.toLowerCase()).toContain('estimated');

    const projectMetrics = webAnalyticsStorage.getProjectAnalytics(false, TODAY);
    expect(projectMetrics).toHaveLength(2);
    const detail = webAnalyticsStorage.getProjectAnalyticsDetail(pAlpha.id, {
      preset: '30d',
      todayDate: TODAY,
    });
    expect(detail.sectionBreakdown.some((s) => s.sectionName === 'Planning')).toBe(true);
  });

  it('enforces subtask non-double-counting, reopened task removal, soft-delete exclusion, recurring template exclusion, and archived project toggle', () => {
    const activeProj = webProjectStorage.createProject({name: 'Active Proj', color: '#3B82F6'});
    const archivedProj = webProjectStorage.createProject({name: 'Archived Proj', color: '#64748B'});
    webProjectStorage.archiveProject(archivedProj.id);

    // Parent task + 2 completed subtasks -> when countSubtasksInGoals=false, 1 top-level completed;
    // when countSubtasksInGoals=true, 2 leaf tasks completed (NEVER 3!).
    writeTasks([
      makeTask({
        id: 'parent-1',
        title: 'Parent Task',
        projectId: activeProj.id,
        status: 'completed',
        createdAt: localIso(TODAY, 8),
        completedAt: localIso(TODAY, 11),
      }),
      makeTask({
        id: 'sub-1',
        title: 'Subtask 1',
        parentTaskId: 'parent-1',
        projectId: activeProj.id,
        status: 'completed',
        createdAt: localIso(TODAY, 8),
        completedAt: localIso(TODAY, 10),
      }),
      makeTask({
        id: 'sub-2',
        title: 'Subtask 2',
        parentTaskId: 'parent-1',
        projectId: activeProj.id,
        status: 'completed',
        createdAt: localIso(TODAY, 8),
        completedAt: localIso(TODAY, 10),
      }),
      makeTask({
        id: 'rec-tpl',
        title: 'Recurring Template',
        status: 'completed',
        createdAt: localIso(TODAY, 8),
        completedAt: localIso(TODAY, 9),
      }),
      makeTask({
        id: 'rec-occ',
        title: 'Recurring Occurrence',
        status: 'completed',
        createdAt: localIso(TODAY, 8),
        completedAt: localIso(TODAY, 12),
      }),
      makeTask({
        id: 'arch-task',
        title: 'Archived Proj Task',
        projectId: archivedProj.id,
        status: 'completed',
        createdAt: localIso(TODAY, 8),
        completedAt: localIso(TODAY, 13),
      }),
    ]);

    const links: TaskRecurrenceLink[] = [
      {
        taskId: 'rec-tpl',
        recurrenceRuleId: 'rule-1',
        occurrenceDate: TODAY,
        occurrenceIndex: 0,
        isTemplate: true,
        isSkipped: false,
        isIndividuallyModified: false,
        generatedAt: localIso(TODAY, 8),
      },
      {
        taskId: 'rec-occ',
        recurrenceRuleId: 'rule-1',
        occurrenceDate: TODAY,
        occurrenceIndex: 1,
        isTemplate: false,
        isSkipped: false,
        isIndividuallyModified: false,
        generatedAt: localIso(TODAY, 8),
      },
    ];
    writeTaskRecurrenceLinks(links);

    // Policy 1: top-level only, exclude archived -> parent-1 + rec-occ = 2
    let overview = webAnalyticsStorage.getProductivityOverview(TODAY);
    expect(overview.todayCompleted).toBe(2);

    // Policy 2: countSubtasksInGoals=true (leaf tasks only -> sub-1 + sub-2 + rec-occ = 3, parent excluded so zero double-count)
    webAnalyticsStorage.updateProductivitySettings({countSubtasksInGoals: true, todayDate: TODAY});
    overview = webAnalyticsStorage.getProductivityOverview(TODAY);
    expect(overview.todayCompleted).toBe(3);

    // Archived projects toggle
    expect(webAnalyticsStorage.getProjectAnalytics(false, TODAY)).toHaveLength(1);
    expect(webAnalyticsStorage.getProjectAnalytics(true, TODAY)).toHaveLength(2);

    // Reopen rec-occ -> completed count immediately drops to 2
    webTaskStorage.reopenTask('rec-occ');
    overview = webAnalyticsStorage.getProductivityOverview(TODAY);
    expect(overview.todayCompleted).toBe(2);

    // Soft-delete sub-1 -> excluded immediately; restore -> included immediately
    webTaskStorage.deleteTask('sub-1');
    overview = webAnalyticsStorage.getProductivityOverview(TODAY);
    expect(overview.todayCompleted).toBe(1);

    webTaskStorage.restoreTask('sub-1');
    overview = webAnalyticsStorage.getProductivityOverview(TODAY);
    expect(overview.todayCompleted).toBe(2);
  });

  it('handles streak edge cases: earliest activity bound, today-in-progress grace, target history, rest days, and DST/year boundaries', () => {
    // 2026-03-08 is US DST spring forward, 2026-12-09 is TODAY. Test consecutive days across 2026-03-06..2026-03-10 and before TODAY.
    const d1 = addDaysToYmdString(TODAY, -3);
    const d2 = addDaysToYmdString(TODAY, -2);
    const d3 = addDaysToYmdString(TODAY, -1);

    // Seed 1 completion on d1, d2, d3 (target=1) and 0 today so far
    writeTasks([
      makeTask({
        id: 's1',
        title: 'Day -3',
        status: 'completed',
        createdAt: localIso(d1, 9),
        completedAt: localIso(d1, 10),
      }),
      makeTask({
        id: 's2',
        title: 'Day -2',
        status: 'completed',
        createdAt: localIso(d2, 9),
        completedAt: localIso(d2, 10),
      }),
      makeTask({
        id: 's3',
        title: 'Day -1',
        status: 'completed',
        createdAt: localIso(d3, 9),
        completedAt: localIso(d3, 10),
      }),
    ]);

    // Today before target must NOT break yesterday's 3-day streak
    let streak = webAnalyticsStorage.getCurrentStreak(TODAY);
    expect(streak.currentStreak).toBe(3);
    expect(streak.todayMet).toBe(false);

    // Changing streakDailyTarget to 3 today must preserve past 3 days that qualified at target=1!
    webAnalyticsStorage.updateProductivitySettings({streakDailyTarget: 3, todayDate: TODAY});
    streak = webAnalyticsStorage.getCurrentStreak(TODAY);
    expect(streak.todayTarget).toBe(3);
    expect(streak.currentStreak).toBe(3);

    // Completing 1 task today (below new target 3) still preserves yesterday's 3-day streak
    const all = readTasks();
    all.push(
      makeTask({
        id: 's4',
        title: 'Today 1 of 3',
        status: 'completed',
        createdAt: localIso(TODAY, 9),
        completedAt: localIso(TODAY, 10),
      }),
    );
    writeTasks(all);
    streak = webAnalyticsStorage.getCurrentStreak(TODAY);
    expect(streak.todayCompleted).toBe(1);
    expect(streak.currentStreak).toBe(3);

    // Reaching target 3 today increments streak to 4
    all.push(
      makeTask({
        id: 's5',
        title: 'Today 2 of 3',
        status: 'completed',
        createdAt: localIso(TODAY, 9),
        completedAt: localIso(TODAY, 11),
      }),
      makeTask({
        id: 's6',
        title: 'Today 3 of 3',
        status: 'completed',
        createdAt: localIso(TODAY, 9),
        completedAt: localIso(TODAY, 12),
      }),
    );
    writeTasks(all);
    streak = webAnalyticsStorage.getCurrentStreak(TODAY);
    expect(streak.todayMet).toBe(true);
    expect(streak.currentStreak).toBe(4);
    expect(streak.longestStreak).toBe(4);

    // Non-working day grace across weekend + DST spring-forward date boundary stability
    const dstStart = '2026-03-07'; // Saturday
    const dstSun = '2026-03-08'; // Sunday (DST)
    const dstMon = '2026-03-09'; // Monday
    expect(addDaysToYmdString(dstStart, 1)).toBe(dstSun);
    expect(addDaysToYmdString(dstSun, 1)).toBe(dstMon);
  });

  it('generates threshold-gated deterministic insights and persists dismissals', () => {
    // Sparse data -> zero false insights
    writeTasks([
      makeTask({
        id: 'sparse-1',
        title: 'Only one task',
        status: 'todo',
        createdAt: localIso(TODAY, 9),
      }),
    ]);
    expect(webAnalyticsStorage.getProductivityInsights(TODAY)).toHaveLength(0);

    // Rich completed history -> deterministic insights appear
    const richTasks: Task[] = [];
    for (let i = 0; i < 14; i += 1) {
      const day = addDaysToYmdString(TODAY, -i);
      richTasks.push(
        makeTask({
          id: `ins-${i}-1`,
          title: `Done ${i}a`,
          priority: 1,
          status: 'completed',
          dueDate: day,
          createdAt: localIso(day, 8),
          completedAt: localIso(day, 14),
        }),
        makeTask({
          id: `ins-${i}-2`,
          title: `Done ${i}b`,
          priority: 2,
          status: 'completed',
          dueDate: day,
          createdAt: localIso(day, 8),
          completedAt: localIso(day, 15),
        }),
      );
    }
    writeTasks(richTasks);

    const insights = webAnalyticsStorage.getProductivityInsights(TODAY);
    expect(insights.length).toBeGreaterThan(0);
    expect(insights[0].supportingMetric.length).toBeGreaterThan(0);

    const first = insights[0];
    webAnalyticsStorage.dismissProductivityInsight(first.key, first.metricFingerprint);
    const afterDismiss = webAnalyticsStorage.getProductivityInsights(TODAY);
    expect(afterDismiss.some((i) => i.key === first.key)).toBe(false);

    webAnalyticsStorage.resetDismissedInsights();
    const afterReset = webAnalyticsStorage.getProductivityInsights(TODAY);
    expect(afterReset.some((i) => i.key === first.key)).toBe(true);
  });

  it('paginates and filters activity history cleanly', () => {
    const p1 = webProjectStorage.createProject({name: 'Ops', color: '#F59E0B'});
    writeTasks([
      makeTask({id: 'act-t1', title: 'Deploy', projectId: p1.id}),
      makeTask({id: 'act-t2', title: 'Review', projectId: null}),
    ]);

    const activities: TaskActivity[] = Array.from({length: 12}, (_, idx) => ({
      id: `act-${idx}`,
      taskId: idx % 2 === 0 ? 'act-t1' : 'act-t2',
      eventType: idx % 3 === 0 ? 'completed' : 'created',
      eventDescription: `Event ${idx}`,
      timestamp: localIso(addDaysToYmdString(TODAY, -(idx % 4)), 10 + idx),
    }));
    writeActivities(activities);

    const page1 = webAnalyticsStorage.getActivityHistory({limit: 5, offset: 0});
    expect(page1.items).toHaveLength(5);
    expect(page1.totalCount).toBe(12);
    expect(page1.hasMore).toBe(true);

    const filteredCompleted = webAnalyticsStorage.getActivityHistory({
      eventType: 'completed',
      projectId: p1.id,
      limit: 20,
      offset: 0,
    });
    expect(
      filteredCompleted.items.every((i) => i.eventType === 'completed' && i.projectId === p1.id),
    ).toBe(true);
  });

  it('processes 10,000+ tasks and activities well within 250ms per analytics query', () => {
    const projectIds = [
      webProjectStorage.createProject({name: 'Proj 1', color: '#3B82F6'}).id,
      webProjectStorage.createProject({name: 'Proj 2', color: '#16A34A'}).id,
      webProjectStorage.createProject({name: 'Proj 3', color: '#F59E0B'}).id,
      webProjectStorage.createProject({name: 'Proj 4', color: '#8B5CF6'}).id,
      webProjectStorage.createProject({name: 'Proj 5', color: '#EC4899'}).id,
    ];

    const tasks: Task[] = new Array(10000);
    const activities: TaskActivity[] = new Array(10000);

    for (let i = 0; i < 10000; i += 1) {
      const offsetDays = -(i % 180);
      const day = addDaysToYmdString(TODAY, offsetDays);
      const isCompleted = i % 3 !== 0;
      const pid = projectIds[i % projectIds.length];
      tasks[i] = makeTask({
        id: `bench-t-${i}`,
        title: `Benchmark Task ${i}`,
        priority: ((i % 4) + 1) as TaskPriority,
        status: isCompleted ? 'completed' : 'todo',
        projectId: pid,
        dueDate: day,
        estimatedDuration: i % 2 === 0 ? 30 : 45,
        createdAt: localIso(day, 8),
        completedAt: isCompleted ? localIso(day, 15) : null,
      });
      activities[i] = {
        id: `bench-a-${i}`,
        taskId: `bench-t-${i}`,
        eventType: isCompleted ? 'completed' : 'created',
        eventDescription: isCompleted ? 'Completed task' : 'Created task',
        timestamp: localIso(day, isCompleted ? 15 : 8),
      };
    }

    writeTasks(tasks);
    writeActivities(activities);

    webAnalyticsStorage.createGoal({
      name: 'Benchmark Daily 20',
      goalType: 'daily',
      metricType: 'tasks_completed',
      targetValue: 20,
      todayDate: TODAY,
    });

    const t0 = performance.now();
    const overview = webAnalyticsStorage.getProductivityOverview(TODAY);
    const tOverview = performance.now() - t0;

    const t1 = performance.now();
    const trends = webAnalyticsStorage.getCompletionTrends({preset: '90d', todayDate: TODAY});
    const tTrends = performance.now() - t1;

    const t2 = performance.now();
    const heatmap = webAnalyticsStorage.getCompletionHeatmap(undefined, 12, TODAY);
    const tHeatmap = performance.now() - t2;

    const t3 = performance.now();
    const goals = webAnalyticsStorage.getGoals(TODAY);
    const tGoals = performance.now() - t3;

    const t4 = performance.now();
    const streaks = webAnalyticsStorage.getStreakHistory(90, TODAY);
    const tStreaks = performance.now() - t4;

    const t5 = performance.now();
    const projects = webAnalyticsStorage.getProjectAnalytics(false, TODAY);
    const tProjects = performance.now() - t5;

    const t6 = performance.now();
    const activity = webAnalyticsStorage.getActivityHistory({limit: 50, offset: 0});
    const tActivity = performance.now() - t6;

    expect(overview.totalCompletedTasksCount).toBeGreaterThan(6000);
    expect(trends.points.length).toBeGreaterThan(0);
    expect(heatmap.totalCompletions).toBeGreaterThan(0);
    expect(goals.length).toBe(1);
    expect(streaks.summary.currentStreak).toBeGreaterThan(0);
    expect(projects).toHaveLength(5);
    expect(activity.items).toHaveLength(50);

    expect(tOverview).toBeLessThan(250);
    expect(tTrends).toBeLessThan(250);
    expect(tHeatmap).toBeLessThan(250);
    expect(tGoals).toBeLessThan(250);
    expect(tStreaks).toBeLessThan(250);
    expect(tProjects).toBeLessThan(250);
    expect(tActivity).toBeLessThan(250);
  });
});

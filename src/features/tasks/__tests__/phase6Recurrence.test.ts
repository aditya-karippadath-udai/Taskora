import {beforeEach, describe, expect, it} from 'vitest';
import {webProjectStorage} from '@/features/projects/services/webProjectStorage';
import {previewRecurrenceInWeb} from '@/features/recurrence/services/recurrenceDateCalculator';
import {webRecurrenceStorage} from '@/features/recurrence/services/webRecurrenceStorage';
import {naturalLanguageService} from '@/features/tasks/services/naturalLanguageService';
import {webTaskStorage} from '@/features/tasks/services/webTaskStorage';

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

describe('Taskora Phase 6 Recurring Tasks & Advanced Scheduling', () => {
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

  it('calculates daily, weekly, weekday, Nth-weekday, short-month clamp/skip, and Feb 29 leap policies accurately', () => {
    const everyTenDays = previewRecurrenceInWeb({
      frequency: 'daily',
      interval: 10,
      startDate: '2026-12-01',
      endCondition: 'after_count',
      maxOccurrences: 4,
      count: 10,
    });
    expect(everyTenDays.valid).toBe(true);
    expect(everyTenDays.dates).toEqual(['2026-12-01', '2026-12-11', '2026-12-21', '2026-12-31']);

    const biWeekly = previewRecurrenceInWeb({
      frequency: 'weekly',
      interval: 2,
      startDate: '2026-12-07',
      daysOfWeek: [1, 3, 5],
      endCondition: 'on_date',
      endDate: '2026-12-26',
      count: 10,
    });
    expect(biWeekly.dates).toEqual([
      '2026-12-07',
      '2026-12-09',
      '2026-12-11',
      '2026-12-21',
      '2026-12-23',
      '2026-12-25',
    ]);

    const monthlyClamp = previewRecurrenceInWeb({
      frequency: 'monthly',
      interval: 1,
      startDate: '2026-01-31',
      dayOfMonth: 31,
      monthlyPolicy: 'clamp',
      count: 5,
    });
    expect(monthlyClamp.dates).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
    ]);
    expect(monthlyClamp.policyNote).toContain('clamp');

    const monthlySkip = previewRecurrenceInWeb({
      frequency: 'monthly',
      interval: 1,
      startDate: '2026-01-31',
      dayOfMonth: 31,
      monthlyPolicy: 'skip',
      count: 4,
    });
    expect(monthlySkip.dates).toEqual(['2026-01-31', '2026-03-31', '2026-05-31', '2026-07-31']);
    expect(monthlySkip.policyNote).toContain('skipped');

    const leapClamp = previewRecurrenceInWeb({
      frequency: 'yearly',
      interval: 1,
      startDate: '2024-02-29',
      monthOfYear: 2,
      dayOfMonth: 29,
      monthlyPolicy: 'clamp',
      count: 3,
    });
    expect(leapClamp.dates).toEqual(['2024-02-29', '2025-02-28', '2026-02-28']);

    const leapSkip = previewRecurrenceInWeb({
      frequency: 'yearly',
      interval: 1,
      startDate: '2024-02-29',
      monthOfYear: 2,
      dayOfMonth: 29,
      monthlyPolicy: 'skip',
      count: 2,
    });
    expect(leapSkip.dates).toEqual(['2024-02-29', '2028-02-29']);

    const firstMonday = previewRecurrenceInWeb({
      frequency: 'monthly',
      interval: 1,
      startDate: '2026-12-01',
      weekOfMonth: 1,
      weekdayOfMonth: 1,
      count: 3,
    });
    expect(firstMonday.dates).toEqual(['2026-12-07', '2027-01-04', '2027-02-01']);

    const lastFriday = previewRecurrenceInWeb({
      frequency: 'monthly',
      interval: 1,
      startDate: '2026-12-01',
      weekOfMonth: -1,
      weekdayOfMonth: 5,
      count: 2,
    });
    expect(lastFriday.dates).toEqual(['2026-12-25', '2027-01-29']);
  });

  it('generates rolling occurrences idempotently, advances on completion, and integrates with Inbox/Today/Upcoming/Project views', () => {
    const project = webProjectStorage.createProject({name: 'Engineering', color: '#2563EB'});

    const daily = webRecurrenceStorage.createRecurrenceRule({
      titleTemplate: 'Study Java',
      priority: 2,
      frequency: 'daily',
      interval: 1,
      startDate: '2026-12-06',
      todayDate: '2026-12-06',
      windowDays: 30,
    });
    expect(daily.createdTasks).toHaveLength(31);
    expect(daily.rule.ruleSummary).toBe('Every day');

    // Re-running generation creates 0 duplicates
    const dupCheck = webRecurrenceStorage.generateOccurrences('2026-12-06', 30);
    expect(dupCheck.occurrencesCreated).toBe(0);

    // Project recurring series visibility across Inbox, Today, Upcoming, and Project views
    const weeklyProj = webRecurrenceStorage.createRecurrenceRule({
      titleTemplate: 'Review project progress',
      projectId: project.id,
      priority: 2,
      frequency: 'weekly',
      interval: 2,
      daysOfWeek: [1],
      startDate: '2026-12-07',
      todayDate: '2026-12-06',
      windowDays: 30,
    });
    expect(weeklyProj.createdTasks.map((t) => t.dueDate)).toEqual([
      '2026-12-07',
      '2026-12-21',
      '2027-01-04',
    ]);

    const inboxTasks = webTaskStorage.getInboxTasks();
    expect(inboxTasks.some((t) => t.recurrenceRuleId === daily.rule.id)).toBe(true);
    expect(inboxTasks.some((t) => t.recurrenceRuleId === weeklyProj.rule.id)).toBe(false);

    const todayView = webTaskStorage.getTodayTasks('2026-12-06');
    expect(todayView.dueToday.map((t) => t.title)).toContain('Study Java');

    const upcomingView = webTaskStorage.getUpcomingTasks('2026-12-06');
    expect(upcomingView.some((t) => t.title === 'Review project progress')).toBe(true);

    const projectTasks = webTaskStorage.getProjectTasks(project.id);
    expect(projectTasks).toHaveLength(3);

    // Completing today's occurrence leaves history in Completed view and rolls forward (Dec 7 + 30d = Jan 6)
    const firstDailyId = daily.createdTasks[0].id;
    const completed = webRecurrenceStorage.completeOccurrence(firstDailyId, '2026-12-07');
    expect(completed.status).toBe('completed');
    expect(webTaskStorage.getCompletedTasks().some((t) => t.id === firstDailyId)).toBe(true);
    expect(
      webRecurrenceStorage
        .getSeriesOccurrences(daily.rule.id, '2026-12-07')
        .occurrences.some((o) => o.scheduledOccurrenceDate === '2027-01-06'),
    ).toBe(true);

    // Advancing 3 more days creates Jan 7..Jan 9 (3 daily occurrences)
    const rolled = webRecurrenceStorage.generateOccurrences('2026-12-10', 30);
    expect(rolled.occurrencesCreated).toBe(3);
  });

  it('handles this_occurrence, this_and_future split, entire_series, overwriteModified, reschedule, and skip cleanly', () => {
    const created = webRecurrenceStorage.createRecurrenceRule({
      titleTemplate: 'Practice coding',
      frequency: 'daily',
      interval: 1,
      startDate: '2026-12-06',
      todayDate: '2026-12-06',
      windowDays: 10,
    });

    const occ1 = created.createdTasks[0]; // Dec 6
    const occ2 = created.createdTasks[1]; // Dec 7
    const occ3 = created.createdTasks[2]; // Dec 8
    const occ4 = created.createdTasks[3]; // Dec 9
    const occ6 = created.createdTasks[5]; // Dec 11

    webRecurrenceStorage.completeOccurrence(occ1.id, '2026-12-06');

    // Edit single occurrence -> marked isRecurrenceModified
    const modOcc2 = webRecurrenceStorage.editOccurrence({
      taskId: occ2.id,
      scope: 'this_occurrence',
      title: 'Practice coding — Trees',
      priority: 1,
      todayDate: '2026-12-06',
    });
    expect(modOcc2.title).toBe('Practice coding — Trees');
    expect(modOcc2.isRecurrenceModified).toBe(true);

    // Entire series edit without overwriteModified preserves completed occ1 & modified occ2
    webRecurrenceStorage.editOccurrence({
      taskId: occ3.id,
      scope: 'entire_series',
      title: 'Practice algorithms',
      overwriteModified: false,
      todayDate: '2026-12-06',
    });
    expect(webTaskStorage.getTask(occ1.id).title).toBe('Practice coding');
    expect(webTaskStorage.getTask(occ2.id).title).toBe('Practice coding — Trees');
    expect(webTaskStorage.getTask(occ3.id).title).toBe('Practice algorithms');

    // Skip occ3 -> excluded from Trash and never regenerated
    webRecurrenceStorage.skipOccurrence(occ3.id, '2026-12-06');
    expect(webTaskStorage.getDeletedTasks().some((t) => t.id === occ3.id)).toBe(false);
    const regenAfterSkip = webRecurrenceStorage.generateOccurrences('2026-12-08', 30);
    expect(regenAfterSkip.createdTaskIds).not.toContain(occ3.id);
    const seriesAfterSkip = webRecurrenceStorage.getSeriesOccurrences(
      created.rule.id,
      '2026-12-06',
    );
    expect(seriesAfterSkip.occurrences.find((o) => o.taskId === occ3.id)?.isSkipped).toBe(true);
    expect(
      seriesAfterSkip.occurrences.filter((o) => o.scheduledOccurrenceDate === '2026-12-08'),
    ).toHaveLength(1);

    // Reschedule occ4 -> keeps occurrenceDate for idempotency while changing dueDate
    const rescheduled = webRecurrenceStorage.rescheduleOccurrence({
      taskId: occ4.id,
      dueDate: '2026-12-20',
      dueTime: '18:00',
    });
    expect(rescheduled.dueDate).toBe('2026-12-20');
    expect(rescheduled.dueTime).toBe('18:00');
    expect(rescheduled.occurrenceDate).toBe('2026-12-09');
    expect(rescheduled.isRecurrenceModified).toBe(true);
    expect(webRecurrenceStorage.generateOccurrences('2026-12-09', 10).occurrencesCreated).toBe(0);
    expect(
      webRecurrenceStorage
        .getSeriesOccurrences(created.rule.id, '2026-12-06')
        .occurrences.filter((o) => o.scheduledOccurrenceDate === '2026-12-09'),
    ).toHaveLength(1);

    // ThisAndFuture split at occ6 (Dec 11)
    const split = webRecurrenceStorage.editOccurrence({
      taskId: occ6.id,
      scope: 'this_and_future',
      title: 'System design study',
      overwriteModified: true,
      todayDate: '2026-12-06',
    });
    expect(split.recurrenceRuleId).toBeTruthy();
    expect(split.recurrenceRuleId).not.toBe(created.rule.id);

    const oldRule = webRecurrenceStorage.getRecurrenceRule(created.rule.id);
    expect(oldRule.endDate).toBe('2026-12-10');
    expect(oldRule.isActive).toBe(false);
    expect(webTaskStorage.getTask(occ4.id).recurrenceRuleId).toBe(created.rule.id);
    expect(webTaskStorage.getTask(occ6.id).title).toBe('System design study');
  });

  it('supports pause, resume, stop, and scoped deletion while preserving completed history', () => {
    const created = webRecurrenceStorage.createRecurrenceRule({
      titleTemplate: 'Submit timesheets',
      frequency: 'weekly',
      interval: 1,
      daysOfWeek: [5],
      startDate: '2026-12-11',
      todayDate: '2026-12-06',
      windowDays: 30,
    });
    const first = created.createdTasks[0];
    const second = created.createdTasks[1];

    webRecurrenceStorage.completeOccurrence(first.id, '2026-12-11');

    const paused = webRecurrenceStorage.pauseSeries(created.rule.id);
    expect(paused.status).toBe('paused');
    expect(paused.isActive).toBe(false);
    expect(webRecurrenceStorage.generateOccurrences('2027-02-01', 30).occurrencesCreated).toBe(0);

    const resumed = webRecurrenceStorage.resumeSeries(created.rule.id, '2027-01-10');
    expect(resumed.status).toBe('active');
    expect(resumed.isActive).toBe(true);

    const stopped = webRecurrenceStorage.stopSeries(created.rule.id, true, '2026-12-15');
    expect(stopped.status).toBe('stopped');
    expect(stopped.isActive).toBe(false);
    expect(webTaskStorage.getTask(second.id).deletedAt).not.toBeNull();
    // Completed history stays intact after stopping or deleting series
    expect(webTaskStorage.getCompletedTasks().some((t) => t.id === first.id)).toBe(true);

    webRecurrenceStorage.deleteOccurrence({
      taskId: first.id,
      scope: 'entire_series',
    });
    expect(webTaskStorage.getCompletedTasks().some((t) => t.id === first.id)).toBe(true);
  });

  it('parses natural-language recurrence expressions accurately in offline web parser', async () => {
    const ctx = {referenceDate: '2026-12-06', referenceTime: '09:00', dateOrder: 'auto' as const};

    const daily = await naturalLanguageService.parseTask('Study Java every day', ctx);
    expect(daily.title).toBe('Study Java');
    expect(daily.recurrence?.frequency).toBe('daily');
    expect(daily.recurrence?.interval).toBe(1);

    const mwf = await naturalLanguageService.parseTask(
      'Exercise every Monday, Wednesday, and Friday',
      ctx,
    );
    expect(mwf.title).toBe('Exercise');
    expect(mwf.recurrence?.frequency).toBe('weekly');
    expect(mwf.recurrence?.daysOfWeek).toEqual([1, 3, 5]);

    const monthlyFirst = await naturalLanguageService.parseTask(
      'Pay rent on the first day of every month',
      ctx,
    );
    expect(monthlyFirst.title).toBe('Pay rent');
    expect(monthlyFirst.recurrence?.frequency).toBe('monthly');
    expect(monthlyFirst.recurrence?.dayOfMonth).toBe(1);

    const weekdays = await naturalLanguageService.parseTask('Practice coding every weekday', ctx);
    expect(weekdays.title).toBe('Practice coding');
    expect(weekdays.recurrence?.daysOfWeek).toEqual([1, 2, 3, 4, 5]);

    const yearly = await naturalLanguageService.parseTask(
      'Renew a subscription every year on December 15',
      ctx,
    );
    expect(yearly.recurrence?.frequency).toBe('yearly');
    expect(yearly.recurrence?.monthOfYear).toBe(12);
    expect(yearly.recurrence?.dayOfMonth).toBe(15);

    const everyTenDays = await naturalLanguageService.parseTask(
      'Complete a task every 10 days',
      ctx,
    );
    expect(everyTenDays.recurrence?.frequency).toBe('daily');
    expect(everyTenDays.recurrence?.interval).toBe(10);
  });
});

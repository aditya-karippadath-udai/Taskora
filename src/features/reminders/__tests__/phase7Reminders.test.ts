import {beforeEach, describe, expect, it} from 'vitest';
import {webRecurrenceStorage} from '@/features/recurrence/services/webRecurrenceStorage';
import {
  formatUtcIso,
  localWallToUtcDate,
  webReminderStorage,
} from '@/features/reminders/services/webReminderStorage';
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

describe('Taskora Phase 7 Reminders & Desktop Integration', () => {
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

  it('extracts explicit natural-language reminders, rejects ambiguous phrases, and leaves plain reminder titles intact', async () => {
    const parsedAbsolute = await naturalLanguageService.parseTask(
      'Remind me at 9 AM tomorrow to submit the assignment',
      {referenceDate: '2026-12-08', referenceTime: '10:00'},
    );
    expect(parsedAbsolute.title.toLowerCase()).toContain('submit the assignment');
    expect(parsedAbsolute.reminders?.length).toBe(1);
    expect(parsedAbsolute.reminders?.[0].reminderType).toBe('absolute');
    expect(parsedAbsolute.reminders?.[0].triggerAt).toBe(
      formatUtcIso(localWallToUtcDate('2026-12-09', '09:00')),
    );

    const parsedBeforeDue = await naturalLanguageService.parseTask(
      'Finish DBMS assignment tomorrow at 5 PM, remind me 10 minutes before',
      {referenceDate: '2026-12-08', referenceTime: '10:00'},
    );
    expect(parsedBeforeDue.dueDate).toBe('2026-12-09');
    expect(parsedBeforeDue.dueTime).toBe('17:00');
    expect(parsedBeforeDue.reminders?.[0]).toMatchObject({
      reminderType: 'before_due',
      relativeOffsetMinutes: 10,
    });

    const parsedRecurringReminder = await naturalLanguageService.parseTask(
      'Pay rent on the first of every month and remind me one day before',
      {referenceDate: '2026-12-08', referenceTime: '10:00'},
    );
    expect(parsedRecurringReminder.recurrence?.frequency).toBe('monthly');
    expect(parsedRecurringReminder.reminders?.[0]).toMatchObject({
      reminderType: 'before_due',
      relativeOffsetMinutes: 1440,
    });

    const parsedSnoozePhrase = await naturalLanguageService.parseTask(
      'Review deployment checklist, remind me again in 15 minutes',
      {referenceDate: '2026-12-08', referenceTime: '10:00'},
    );
    expect(parsedSnoozePhrase.reminders?.length).toBe(1);
    expect(parsedSnoozePhrase.reminders?.[0].triggerAt).toBe(
      formatUtcIso(localWallToUtcDate('2026-12-08', '10:15')),
    );

    const ambiguous = await naturalLanguageService.parseTask(
      'Finish report tomorrow, remind me earlier',
      {referenceDate: '2026-12-08', referenceTime: '10:00'},
    );
    expect(ambiguous.reminders ?? []).toHaveLength(0);
    expect(ambiguous.warnings.some((w) => w.toLowerCase().includes('earlier'))).toBe(true);

    const plainTitle = await naturalLanguageService.parseTask('Remind me to buy groceries', {
      referenceDate: '2026-12-08',
      referenceTime: '10:00',
    });
    expect(plainTitle.reminders ?? []).toHaveLength(0);
    expect(plainTitle.title.toLowerCase()).toContain('buy groceries');
  });

  it('anchors date-only relative reminders to defaultReminderTime, prevents duplicates, and snoozes single-row in place', () => {
    webReminderStorage.updateNotificationSettings({defaultReminderTime: '09:00'});

    const task = webTaskStorage.createTask({
      title: 'Prepare design spec',
      dueDate: '2026-12-10',
      dueTime: null,
    });

    const reminder = webReminderStorage.createReminder({
      taskId: task.id,
      reminderType: 'before_due',
      relativeOffsetMinutes: 30,
    });

    expect(reminder.triggerAt).toBe(formatUtcIso(localWallToUtcDate('2026-12-10', '08:30')));
    expect(() =>
      webReminderStorage.createReminder({
        taskId: task.id,
        reminderType: 'before_due',
        relativeOffsetMinutes: 30,
      }),
    ).toThrow(/identical active reminder/i);

    const snoozed = webReminderStorage.snoozeReminder({
      id: reminder.id,
      durationMinutes: 15,
    });
    expect(snoozed.id).toBe(reminder.id);
    expect(snoozed.status).toBe('snoozed');
    expect(webReminderStorage.listTaskReminders(task.id)).toHaveLength(1);
  });

  it('recalculates relative reminders on task schedule edits, cancels on completion, and soft-deletes/purges cleanly', () => {
    const task = webTaskStorage.createTask({
      title: 'Submit tax filing',
      dueDate: '2026-12-12',
      dueTime: '14:00',
      reminders: [
        {
          reminderType: 'before_due',
          relativeOffsetMinutes: 15,
          triggerAt: null,
          isEnabled: true,
        },
        {
          reminderType: 'absolute',
          relativeOffsetMinutes: null,
          triggerAt: formatUtcIso(localWallToUtcDate('2026-12-11', '18:00')),
          isEnabled: true,
        },
      ],
    });

    const initial = webReminderStorage.listTaskReminders(task.id);
    expect(initial).toHaveLength(2);

    webTaskStorage.updateTask({
      id: task.id,
      dueDate: '2026-12-15',
      dueTime: '16:00',
    });

    const recalculated = webReminderStorage.listTaskReminders(task.id);
    const relative = recalculated.find((r) => r.reminderType === 'before_due');
    const absolute = recalculated.find((r) => r.reminderType === 'absolute');
    expect(relative?.triggerAt).toBe(formatUtcIso(localWallToUtcDate('2026-12-15', '15:45')));
    expect(absolute?.triggerAt).toBe(formatUtcIso(localWallToUtcDate('2026-12-11', '18:00')));

    webTaskStorage.completeTask(task.id);
    expect(webReminderStorage.listTaskReminders(task.id)).toHaveLength(0);
    const allIncludingCancelled = webReminderStorage.listTaskReminders(task.id, true);
    expect(allIncludingCancelled.every((r) => r.status === 'cancelled')).toBe(true);

    const task2 = webTaskStorage.createTask({
      title: 'Clean inbox',
      dueDate: '2026-12-16',
      dueTime: '10:00',
      reminders: [
        {reminderType: 'at_due', relativeOffsetMinutes: 0, triggerAt: null, isEnabled: true},
      ],
    });
    webTaskStorage.deleteTask(task2.id);
    expect(webReminderStorage.listTaskReminders(task2.id, true)).toHaveLength(0);
    webTaskStorage.permanentlyDeleteTask(task2.id);
    expect(webReminderStorage.listUpcomingReminders({limit: 50})).toHaveLength(0);
  });

  it('propagates recurrence defaultReminders, cancels completed occurrence reminders, and updates future occurrences only', () => {
    const {rule, createdTasks} = webRecurrenceStorage.createRecurrenceRule({
      titleTemplate: 'Daily standup notes',
      frequency: 'daily',
      interval: 1,
      startDate: '2026-12-08',
      dueTime: '09:30',
      endCondition: 'after_count',
      maxOccurrences: 3,
      defaultReminders: [
        {
          reminderType: 'before_due',
          relativeOffsetMinutes: 10,
          triggerAt: null,
          isEnabled: true,
        },
      ],
    });

    expect(createdTasks).toHaveLength(3);
    for (const occ of createdTasks) {
      const rem = webReminderStorage.listTaskReminders(occ.id);
      expect(rem).toHaveLength(1);
      expect(rem[0].triggerAt).toBe(
        formatUtcIso(localWallToUtcDate(occ.dueDate as string, '09:20')),
      );
    }

    const first = createdTasks[0];
    const second = createdTasks[1];
    webRecurrenceStorage.completeOccurrence(first.id);
    expect(webReminderStorage.listTaskReminders(first.id)).toHaveLength(0);

    webRecurrenceStorage.rescheduleOccurrence({
      taskId: second.id,
      dueDate: '2026-12-09',
      dueTime: '11:00',
    });
    const secondReminders = webReminderStorage.listTaskReminders(second.id);
    expect(secondReminders[0].triggerAt).toBe(
      formatUtcIso(localWallToUtcDate('2026-12-09', '10:50')),
    );

    webRecurrenceStorage.updateRecurrenceRule({
      id: rule.id,
      defaultReminders: [
        {
          reminderType: 'before_due',
          relativeOffsetMinutes: 30,
          triggerAt: null,
          isEnabled: true,
        },
      ],
    });

    // Completed first occurrence stays untouched/cancelled
    expect(webReminderStorage.listTaskReminders(first.id)).toHaveLength(0);
    // Non-modified third occurrence gets updated reminder offset (30m before 09:30 -> 09:00)
    const third = createdTasks[2];
    const thirdReminders = webReminderStorage.listTaskReminders(third.id);
    expect(thirdReminders).toHaveLength(1);
    expect(thirdReminders[0].triggerAt).toBe(
      formatUtcIso(localWallToUtcDate(third.dueDate as string, '09:00')),
    );
  });

  it('handles dispatch, pause auto-expiry, midnight quiet hours deferral, skip_stale policy, overdue repeat cap, privacy redaction, and actions', () => {
    // 1. Quiet hours midnight wrap (22:00 -> 08:00) defers 23:00 reminder to next morning 08:00
    webReminderStorage.updateNotificationSettings({
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '08:00',
      quietHoursDays: [1, 2, 3, 4, 5, 6, 7],
      quietHoursDeferUntilEnd: true,
    });

    const quietTask = webTaskStorage.createTask({
      title: 'Night check-in',
      dueDate: '2026-12-08',
      dueTime: '23:00',
      reminders: [
        {reminderType: 'at_due', relativeOffsetMinutes: 0, triggerAt: null, isEnabled: true},
      ],
    });

    const deferredResult = webReminderStorage.checkAndDispatchReminders(
      formatUtcIso(localWallToUtcDate('2026-12-08', '23:05')),
    );
    expect(deferredResult.deferredCount).toBe(1);
    expect(deferredResult.deliveredCount).toBe(0);
    const deferredReminder = webReminderStorage.listTaskReminders(quietTask.id)[0];
    expect(deferredReminder.triggerAt).toBe(
      formatUtcIso(localWallToUtcDate('2026-12-09', '08:00')),
    );

    // Disable quiet hours and complete quietTask so subsequent assertions focus cleanly on next tasks
    webReminderStorage.updateNotificationSettings({quietHoursEnabled: false});
    webTaskStorage.completeTask(quietTask.id);

    // 2. Skip stale policy cancels overly late reminder
    webReminderStorage.updateNotificationSettings({
      missedReminderPolicy: 'skip_stale',
      maxAcceptableLatenessMinutes: 30,
    });
    const staleTask = webTaskStorage.createTask({
      title: 'Stale standup',
      dueDate: '2026-12-08',
      dueTime: '08:00',
      reminders: [
        {reminderType: 'at_due', relativeOffsetMinutes: 0, triggerAt: null, isEnabled: true},
      ],
    });
    const staleDispatch = webReminderStorage.checkAndDispatchReminders(
      formatUtcIso(localWallToUtcDate('2026-12-08', '10:00')),
    );
    expect(staleDispatch.skippedStaleCount).toBe(1);
    expect(webReminderStorage.listTaskReminders(staleTask.id)).toHaveLength(0);

    // Restore deliver_immediately + privacy redaction + overdue cap
    webReminderStorage.updateNotificationSettings({
      missedReminderPolicy: 'deliver_immediately',
      showTaskDetailsInNotifications: false,
      overdueRemindersEnabled: true,
      overdueRepeatIntervalMinutes: 60,
      overdueMaxRepeats: 1,
    });

    const overdueTask = webTaskStorage.createTask({
      title: 'Confidential security review',
      dueDate: '2026-12-09',
      dueTime: '12:00',
      reminders: [
        {reminderType: 'overdue', relativeOffsetMinutes: 0, triggerAt: null, isEnabled: true},
      ],
    });

    // 3. Pause with short expiry suppresses at 12:05 and auto-resumes by 12:20
    const pausedUntil = formatUtcIso(localWallToUtcDate('2026-12-09', '12:15'));
    webReminderStorage.updateNotificationSettings({
      notificationsPaused: true,
      notificationsPausedUntil: pausedUntil,
    });
    const duringPause = webReminderStorage.checkAndDispatchReminders(
      formatUtcIso(localWallToUtcDate('2026-12-09', '12:05')),
    );
    expect(duringPause.deliveredCount).toBe(0);

    const afterPause = webReminderStorage.checkAndDispatchReminders(
      formatUtcIso(localWallToUtcDate('2026-12-09', '12:20')),
    );
    expect(afterPause.deliveredCount).toBe(1);
    expect(afterPause.events[0].notificationTitle).toBe('Taskora Overdue Reminder');
    expect(afterPause.events[0].notificationBody).not.toContain('Confidential');

    // Overdue repeat #1 should be scheduled for 13:20; after delivering #1, no #2 should be created because overdueMaxRepeats === 1
    const repeat1 = webReminderStorage.checkAndDispatchReminders(
      formatUtcIso(localWallToUtcDate('2026-12-09', '13:25')),
    );
    expect(repeat1.deliveredCount).toBe(1);
    const remainingForOverdue = webReminderStorage.listTaskReminders(overdueTask.id);
    expect(remainingForOverdue.filter((r) => r.status === 'scheduled')).toHaveLength(0);

    // 4. Notification action handling & paginated history
    const deliveredId = repeat1.events[0].reminder.id;
    webReminderStorage.handleNotificationAction({
      reminderId: deliveredId,
      taskId: overdueTask.id,
      action: 'complete_task',
    });
    expect(webTaskStorage.getTask(overdueTask.id).status).toBe('completed');

    const historyPage = webReminderStorage.listNotificationHistory({limit: 10, offset: 0});
    expect(historyPage.totalCount).toBeGreaterThanOrEqual(2);
    expect(historyPage.items[0].actionTaken).toBe('completed');
  });
});

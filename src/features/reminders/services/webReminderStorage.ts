import {
  readNotificationHistory,
  readReminders,
  readTasks,
  writeNotificationHistory,
  writeReminders,
  writeStoredNotificationSettings,
} from '@/services/webStorageCore';
import {
  buildDefaultNotificationSettings,
  cancelPendingRemindersForTaskWeb,
  computeTriggerAt,
  createRemindersForTaskWeb,
  evaluateMissedReminderWeb,
  findDuplicateActiveReminder,
  formatUtcIso,
  getEffectiveNotificationSettings,
  isInQuietHoursWeb,
  localWallToUtcDate,
  nextQuietHoursEndUtcWeb,
  normalizeAbsoluteTriggerAt,
  parseHhmm,
  purgeRemindersForTasksWeb,
  recalculateRelativeRemindersForTaskWeb,
  sanitizeReminderTemplatesWeb,
  softDeleteRemindersForTaskWeb,
  syncOccurrenceRemindersForTaskWeb,
  updateLatestHistoryActionWeb,
  utcNowIso,
  validateSettingsValues,
} from '@/features/reminders/services/webReminderHelpers';
import type {
  CreateReminderInput,
  Reminder,
  ReminderStatus,
  SnoozeReminderInput,
  UpcomingReminderItem,
  UpcomingRemindersQuery,
  UpdateReminderInput,
} from '@/features/reminders/types/reminder';
import type {
  DispatchResult,
  NotificationActionInput,
  NotificationHistoryItem,
  NotificationHistoryPage,
  NotificationHistoryQuery,
  NotificationSettings,
  TriggeredReminderEvent,
  UpdateNotificationSettingsInput,
} from '@/features/reminders/types/notification';
import type {Task} from '@/features/tasks/types/task';
import {webTaskStorage} from '@/features/tasks/services/webTaskStorage';
import {webRecurrenceStorage} from '@/features/recurrence/services/webRecurrenceStorage';

export {
  buildDefaultNotificationSettings,
  cancelPendingRemindersForTaskWeb,
  computeTriggerAt,
  createRemindersForTaskWeb,
  evaluateMissedReminderWeb,
  formatUtcIso,
  isInQuietHoursWeb,
  localWallToUtcDate,
  nextQuietHoursEndUtcWeb,
  normalizeAbsoluteTriggerAt,
  parseHhmm,
  purgeRemindersForTasksWeb,
  recalculateRelativeRemindersForTaskWeb,
  sanitizeReminderTemplatesWeb,
  softDeleteRemindersForTaskWeb,
  syncOccurrenceRemindersForTaskWeb,
  utcNowIso,
};

function buildNotificationCopy(
  task: Task,
  reminder: Reminder,
  settings: NotificationSettings,
): {title: string; body: string} {
  if (!settings.showTaskDetailsInNotifications) {
    return {
      title: reminder.reminderType === 'overdue' ? 'Taskora Overdue Reminder' : 'Taskora Reminder',
      body: 'You have a task reminder waiting in Taskora.',
    };
  }

  const title = reminder.reminderType === 'overdue' ? `Overdue: ${task.title}` : task.title;
  const details: string[] = [];

  if (reminder.reminderType === 'before_due') {
    const mins = reminder.relativeOffsetMinutes;
    if (mins !== null) {
      if (mins >= 1440 && mins % 1440 === 0) {
        const days = mins / 1440;
        details.push(`Due in ${days} day${days === 1 ? '' : 's'}`);
      } else if (mins >= 60 && mins % 60 === 0) {
        const hrs = mins / 60;
        details.push(`Due in ${hrs} hour${hrs === 1 ? '' : 's'}`);
      } else {
        details.push(`Due in ${mins}m`);
      }
    } else {
      details.push('Upcoming task');
    }
  } else if (reminder.reminderType === 'at_due') {
    details.push('Task is due now');
  } else if (reminder.reminderType === 'after_due') {
    details.push('Follow-up after due time');
  } else if (reminder.reminderType === 'overdue') {
    details.push('Task is overdue');
  } else {
    details.push('Scheduled reminder');
  }

  if (task.dueDate) {
    details.push(task.dueTime ? `${task.dueDate} at ${task.dueTime}` : `Due ${task.dueDate}`);
  }
  if (task.priority <= 2) {
    details.push(`P${task.priority}`);
  }

  return {title, body: details.join(' • ')};
}

export const webReminderStorage = {
  createReminder(input: CreateReminderInput): Reminder {
    const task = readTasks().find((t) => t.id === input.taskId);
    if (!task) {
      throw new Error('Task not found.');
    }
    if (task.deletedAt !== null) {
      throw new Error('Cannot attach a reminder to a deleted task.');
    }
    const settings = getEffectiveNotificationSettings();
    const {triggerAt, normalizedOffset} = computeTriggerAt(
      input.reminderType,
      input.relativeOffsetMinutes,
      input.triggerAt,
      task.dueDate,
      task.dueTime,
      settings.defaultReminderTime,
    );

    const reminders = readReminders();
    if (
      findDuplicateActiveReminder(
        reminders,
        task.id,
        input.reminderType,
        normalizedOffset,
        triggerAt,
      )
    ) {
      throw new Error('An identical active reminder already exists for this task.');
    }

    const nowIso = utcNowIso();
    const reminder: Reminder = {
      id: crypto.randomUUID(),
      taskId: task.id,
      recurrenceRuleId: task.recurrenceRuleId ?? null,
      occurrenceDate: task.occurrenceDate ?? null,
      reminderType: input.reminderType,
      triggerAt,
      relativeOffsetMinutes: normalizedOffset,
      status: 'scheduled',
      isEnabled: input.isEnabled ?? true,
      repeatCount: 0,
      lastError: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      dismissedAt: null,
      deliveredAt: null,
      deletedAt: null,
    };

    writeReminders([...reminders, reminder]);
    return reminder;
  },

  updateReminder(input: UpdateReminderInput): Reminder {
    const reminders = readReminders();
    const idx = reminders.findIndex((r) => r.id === input.id && r.deletedAt === null);
    if (idx === -1) {
      throw new Error('Reminder not found.');
    }
    const existing = {...reminders[idx]};
    const task = readTasks().find((t) => t.id === existing.taskId);
    if (!task) {
      throw new Error('Parent task not found.');
    }
    const settings = getEffectiveNotificationSettings();

    const nextType = input.reminderType ?? existing.reminderType;
    const nextOffset =
      input.relativeOffsetMinutes !== undefined
        ? input.relativeOffsetMinutes
        : existing.relativeOffsetMinutes;
    const nextExplicitTrigger =
      input.triggerAt !== undefined ? input.triggerAt : existing.triggerAt;

    const scheduleChanged =
      input.reminderType !== undefined ||
      input.relativeOffsetMinutes !== undefined ||
      input.triggerAt !== undefined;

    if (scheduleChanged) {
      const {triggerAt, normalizedOffset} = computeTriggerAt(
        nextType,
        nextOffset,
        nextExplicitTrigger,
        task.dueDate,
        task.dueTime,
        settings.defaultReminderTime,
      );
      if (
        findDuplicateActiveReminder(
          reminders,
          task.id,
          nextType,
          normalizedOffset,
          triggerAt,
          existing.id,
        )
      ) {
        throw new Error('An identical active reminder already exists for this task.');
      }
      existing.reminderType = nextType;
      existing.relativeOffsetMinutes = normalizedOffset;
      existing.triggerAt = triggerAt;
      if (
        existing.status === 'failed' ||
        existing.status === 'dismissed' ||
        existing.status === 'cancelled'
      ) {
        existing.status = 'scheduled';
        existing.lastError = null;
      }
    }

    if (input.isEnabled !== undefined) {
      existing.isEnabled = input.isEnabled;
    }
    existing.updatedAt = utcNowIso();

    const nextReminders = [...reminders];
    nextReminders[idx] = existing;
    writeReminders(nextReminders);
    return existing;
  },

  deleteReminder(id: string): void {
    const nowIso = utcNowIso();
    const reminders = readReminders();
    const idx = reminders.findIndex((r) => r.id === id && r.deletedAt === null);
    if (idx === -1) {
      throw new Error('Reminder not found.');
    }
    const target = reminders[idx];
    const next = [...reminders];
    next[idx] = {
      ...target,
      status:
        target.status === 'scheduled' || target.status === 'snoozed'
          ? ('cancelled' as const)
          : target.status,
      deletedAt: nowIso,
      updatedAt: nowIso,
    };
    writeReminders(next);
  },

  listTaskReminders(taskId: string, includeCancelled: boolean = false): Reminder[] {
    return readReminders()
      .filter(
        (r) =>
          r.taskId === taskId &&
          r.deletedAt === null &&
          (includeCancelled || r.status !== 'cancelled'),
      )
      .sort(
        (a, b) => a.triggerAt.localeCompare(b.triggerAt) || a.createdAt.localeCompare(b.createdAt),
      );
  },

  listUpcomingReminders(query: UpcomingRemindersQuery = {}): UpcomingReminderItem[] {
    const limit = Math.min(Math.max(query.limit ?? 200, 1), 500);
    const search = query.search?.trim().toLowerCase() ?? '';
    const tasksById = new Map(readTasks().map((t) => [t.id, t]));
    const allowedDefaultStatuses = new Set<ReminderStatus>([
      'scheduled',
      'snoozed',
      'delivered',
      'failed',
    ]);

    return readReminders()
      .filter((r) => {
        if (r.deletedAt !== null) return false;
        const task = tasksById.get(r.taskId);
        if (!task || task.deletedAt !== null) return false;
        if (query.status) {
          if (r.status !== query.status) return false;
        } else if (!allowedDefaultStatuses.has(r.status)) {
          return false;
        }
        if (search && !task.title.toLowerCase().includes(search)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.triggerAt.localeCompare(b.triggerAt))
      .slice(0, limit)
      .map((reminder) => {
        const task = tasksById.get(reminder.taskId)!;
        return {
          reminder,
          taskTitle: task.title,
          taskPriority: task.priority,
          taskDueDate: task.dueDate,
          taskDueTime: task.dueTime,
          taskProjectId: task.projectId,
          isRecurring: Boolean(task.isRecurring || task.recurrenceRuleId),
        };
      });
  },

  snoozeReminder(input: SnoozeReminderInput, nowOverride?: string): Reminder {
    if (input.durationMinutes < 1 || input.durationMinutes > 43_200) {
      throw new Error('Snooze duration must be between 1 minute and 30 days.');
    }
    const nowDt = nowOverride ? new Date(nowOverride) : new Date();
    const nowIso = formatUtcIso(nowDt);
    const snoozeIso = formatUtcIso(new Date(nowDt.getTime() + input.durationMinutes * 60_000));

    const reminders = readReminders();
    const idx = reminders.findIndex((r) => r.id === input.id && r.deletedAt === null);
    if (idx === -1) {
      throw new Error('Reminder not found.');
    }
    const existing = reminders[idx];
    const task = readTasks().find((t) => t.id === existing.taskId);
    if (!task) {
      throw new Error('Parent task not found.');
    }
    if (task.deletedAt !== null || task.status === 'completed') {
      throw new Error('Cannot snooze a reminder for a completed or deleted task.');
    }

    const updated: Reminder = {
      ...existing,
      triggerAt: snoozeIso,
      status: 'snoozed',
      isEnabled: true,
      lastError: null,
      dismissedAt: null,
      updatedAt: nowIso,
    };
    const next = [...reminders];
    next[idx] = updated;
    writeReminders(next);
    updateLatestHistoryActionWeb(existing.id, `snoozed_${input.durationMinutes}m`);
    return updated;
  },

  dismissReminder(id: string): Reminder {
    const nowIso = utcNowIso();
    const reminders = readReminders();
    const idx = reminders.findIndex((r) => r.id === id && r.deletedAt === null);
    if (idx === -1) {
      throw new Error('Reminder not found.');
    }
    const updated: Reminder = {
      ...reminders[idx],
      status: 'dismissed',
      dismissedAt: nowIso,
      updatedAt: nowIso,
    };
    const next = [...reminders];
    next[idx] = updated;
    writeReminders(next);
    updateLatestHistoryActionWeb(id, 'dismissed');
    return updated;
  },

  listNotificationHistory(query: NotificationHistoryQuery = {}): NotificationHistoryPage {
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);
    const offset = Math.max(query.offset ?? 0, 0);
    const typeFilter =
      query.notificationType?.trim() && query.notificationType.trim() !== 'all'
        ? query.notificationType.trim()
        : null;
    const search = query.search?.trim().toLowerCase() ?? '';

    const filtered = readNotificationHistory()
      .filter((item) => {
        if (typeFilter && item.notificationType !== typeFilter) return false;
        if (
          search &&
          !item.title.toLowerCase().includes(search) &&
          !item.body.toLowerCase().includes(search)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt));

    const items = filtered.slice(offset, offset + limit);
    return {
      items,
      totalCount: filtered.length,
      hasMore: offset + items.length < filtered.length,
    };
  },

  getNotificationSettings(nowOverride?: string): NotificationSettings {
    const nowDate = nowOverride ? new Date(nowOverride) : new Date();
    return getEffectiveNotificationSettings(nowDate);
  },

  updateNotificationSettings(input: UpdateNotificationSettingsInput): NotificationSettings {
    const nowIso = utcNowIso();
    const current = getEffectiveNotificationSettings();
    const next: NotificationSettings = {
      ...current,
      enabled: input.enabled ?? current.enabled,
      taskRemindersEnabled: input.taskRemindersEnabled ?? current.taskRemindersEnabled,
      overdueRemindersEnabled: input.overdueRemindersEnabled ?? current.overdueRemindersEnabled,
      overdueRepeatIntervalMinutes:
        input.overdueRepeatIntervalMinutes ?? current.overdueRepeatIntervalMinutes,
      overdueMaxRepeats: input.overdueMaxRepeats ?? current.overdueMaxRepeats,
      recurringRemindersEnabled:
        input.recurringRemindersEnabled ?? current.recurringRemindersEnabled,
      soundEnabled: input.soundEnabled ?? current.soundEnabled,
      defaultReminderTime: input.defaultReminderTime ?? current.defaultReminderTime,
      defaultLeadMinutes: input.defaultLeadMinutes ?? current.defaultLeadMinutes,
      showTaskDetailsInNotifications:
        input.showTaskDetailsInNotifications ?? current.showTaskDetailsInNotifications,
      missedReminderPolicy: input.missedReminderPolicy ?? current.missedReminderPolicy,
      maxAcceptableLatenessMinutes:
        input.maxAcceptableLatenessMinutes ?? current.maxAcceptableLatenessMinutes,
      quietHoursEnabled: input.quietHoursEnabled ?? current.quietHoursEnabled,
      quietHoursStart: input.quietHoursStart ?? current.quietHoursStart,
      quietHoursEnd: input.quietHoursEnd ?? current.quietHoursEnd,
      quietHoursDays: input.quietHoursDays ?? current.quietHoursDays,
      quietHoursDeferUntilEnd: input.quietHoursDeferUntilEnd ?? current.quietHoursDeferUntilEnd,
      notificationsPaused: input.notificationsPaused ?? current.notificationsPaused,
      notificationsPausedUntil:
        input.notificationsPausedUntil !== undefined
          ? input.notificationsPausedUntil
          : current.notificationsPausedUntil,
      closeBehavior: input.closeBehavior ?? current.closeBehavior,
      launchOnStartup: input.launchOnStartup ?? current.launchOnStartup,
      updatedAt: nowIso,
    };
    validateSettingsValues(next);
    writeStoredNotificationSettings(next);
    return next;
  },

  pauseAllNotifications(durationMinutes?: number | null): NotificationSettings {
    let pausedUntil: string | null = null;
    if (durationMinutes !== undefined && durationMinutes !== null) {
      if (durationMinutes < 1 || durationMinutes > 43_200) {
        throw new Error('Pause duration must be between 1 minute and 30 days.');
      }
      pausedUntil = formatUtcIso(new Date(Date.now() + durationMinutes * 60_000));
    }
    return this.updateNotificationSettings({
      notificationsPaused: true,
      notificationsPausedUntil: pausedUntil,
    });
  },

  resumeAllNotifications(): NotificationSettings {
    return this.updateNotificationSettings({
      notificationsPaused: false,
      notificationsPausedUntil: null,
    });
  },

  checkAndDispatchReminders(nowOverride?: string): DispatchResult {
    const nowDt = nowOverride ? new Date(nowOverride) : new Date();
    const nowIso = formatUtcIso(nowDt);
    const result: DispatchResult = {
      deliveredCount: 0,
      deferredCount: 0,
      skippedStaleCount: 0,
      failedCount: 0,
      events: [],
    };

    const settings = getEffectiveNotificationSettings(nowDt);
    if (!settings.enabled || settings.notificationsPaused) {
      return result;
    }

    const tasksById = new Map(readTasks().map((t) => [t.id, t]));
    const reminders = readReminders();
    const history = readNotificationHistory();

    const dueIds = reminders
      .filter((r) => {
        if (r.deletedAt !== null || !r.isEnabled) return false;
        if (r.status !== 'scheduled' && r.status !== 'snoozed') return false;
        if (r.triggerAt > nowIso) return false;
        const task = tasksById.get(r.taskId);
        return Boolean(task && task.deletedAt === null && task.status === 'todo');
      })
      .sort((a, b) => a.triggerAt.localeCompare(b.triggerAt))
      .map((r) => r.id);

    if (dueIds.length === 0) {
      return result;
    }

    const events: TriggeredReminderEvent[] = [];

    for (const id of dueIds) {
      const idx = reminders.findIndex((r) => r.id === id);
      if (idx === -1) continue;
      const reminder = reminders[idx];
      const task = tasksById.get(reminder.taskId);
      if (!task || task.deletedAt !== null || task.status === 'completed') {
        reminders[idx] = {...reminder, status: 'cancelled', updatedAt: nowIso};
        continue;
      }

      const isRecurring = Boolean(task.isRecurring || task.recurrenceRuleId);
      if (reminder.reminderType === 'overdue' && !settings.overdueRemindersEnabled) {
        continue;
      }
      if (isRecurring && !settings.recurringRemindersEnabled) {
        continue;
      }
      if (!isRecurring && reminder.reminderType !== 'overdue' && !settings.taskRemindersEnabled) {
        continue;
      }

      if (
        reminder.reminderType === 'overdue' &&
        reminder.repeatCount > settings.overdueMaxRepeats
      ) {
        reminders[idx] = {...reminder, status: 'cancelled', updatedAt: nowIso};
        continue;
      }

      const triggerDt = new Date(reminder.triggerAt);
      if (!Number.isNaN(triggerDt.getTime())) {
        if (
          evaluateMissedReminderWeb(
            triggerDt,
            nowDt,
            settings.missedReminderPolicy,
            settings.maxAcceptableLatenessMinutes,
          ) === 'skip_stale'
        ) {
          reminders[idx] = {
            ...reminder,
            status: 'cancelled',
            lastError: 'Skipped stale missed reminder.',
            updatedAt: nowIso,
          };
          result.skippedStaleCount += 1;
          continue;
        }
      }

      if (isInQuietHoursWeb(nowDt, settings)) {
        if (settings.quietHoursDeferUntilEnd) {
          const deferredIso = formatUtcIso(nextQuietHoursEndUtcWeb(nowDt, settings));
          reminders[idx] = {
            ...reminder,
            triggerAt: deferredIso,
            updatedAt: nowIso,
          };
          result.deferredCount += 1;
        }
        continue;
      }

      const copy = buildNotificationCopy(task, reminder, settings);
      const delivered: Reminder = {
        ...reminder,
        status: 'delivered',
        deliveredAt: nowIso,
        lastError: null,
        updatedAt: nowIso,
      };
      reminders[idx] = delivered;

      const historyItem: NotificationHistoryItem = {
        id: crypto.randomUUID(),
        reminderId: delivered.id,
        taskId: task.id,
        notificationType: delivered.reminderType,
        title: copy.title,
        body: copy.body,
        deliveredAt: nowIso,
        actionTaken: null,
        createdAt: nowIso,
      };
      history.push(historyItem);

      if (
        delivered.reminderType === 'overdue' &&
        delivered.repeatCount < settings.overdueMaxRepeats &&
        settings.overdueRemindersEnabled
      ) {
        const nextTrigger = formatUtcIso(
          new Date(nowDt.getTime() + settings.overdueRepeatIntervalMinutes * 60_000),
        );
        if (
          !findDuplicateActiveReminder(
            reminders,
            task.id,
            'overdue',
            delivered.relativeOffsetMinutes,
            nextTrigger,
          )
        ) {
          reminders.push({
            id: crypto.randomUUID(),
            taskId: task.id,
            recurrenceRuleId: delivered.recurrenceRuleId,
            occurrenceDate: delivered.occurrenceDate,
            reminderType: 'overdue',
            triggerAt: nextTrigger,
            relativeOffsetMinutes: delivered.relativeOffsetMinutes,
            status: 'scheduled',
            isEnabled: true,
            repeatCount: delivered.repeatCount + 1,
            lastError: null,
            createdAt: nowIso,
            updatedAt: nowIso,
            dismissedAt: null,
            deliveredAt: null,
            deletedAt: null,
          });
        }
      }

      events.push({
        reminder: delivered,
        taskId: task.id,
        taskTitle: task.title,
        notificationTitle: copy.title,
        notificationBody: copy.body,
        notificationType: delivered.reminderType,
        deliveredAt: nowIso,
      });
      result.deliveredCount += 1;
    }

    writeReminders(reminders);
    writeNotificationHistory(history);
    result.events = events;
    return result;
  },

  handleNotificationAction(input: NotificationActionInput): Task | null {
    const reminder = readReminders().find((r) => r.id === input.reminderId && r.deletedAt === null);
    if (!reminder) {
      throw new Error('Reminder not found.');
    }
    if (reminder.taskId !== input.taskId) {
      throw new Error('Notification action task ID does not match reminder.');
    }
    const task = readTasks().find((t) => t.id === input.taskId && t.deletedAt === null);
    if (!task) {
      throw new Error('Task not found.');
    }

    if (input.action === 'open_task') {
      updateLatestHistoryActionWeb(input.reminderId, 'opened');
      return webTaskStorage.getTask(task.id);
    }

    if (input.action === 'complete_task') {
      const completed =
        task.isRecurring || task.recurrenceRuleId
          ? webRecurrenceStorage.completeOccurrence(task.id)
          : webTaskStorage.completeTask(task.id);
      updateLatestHistoryActionWeb(input.reminderId, 'completed');
      return completed;
    }

    if (input.action === 'snooze_5m') {
      this.snoozeReminder({id: input.reminderId, durationMinutes: 5});
      return webTaskStorage.getTask(task.id);
    }
    if (input.action === 'snooze_15m') {
      this.snoozeReminder({id: input.reminderId, durationMinutes: 15});
      return webTaskStorage.getTask(task.id);
    }
    if (input.action === 'snooze_1h') {
      this.snoozeReminder({id: input.reminderId, durationMinutes: 60});
      return webTaskStorage.getTask(task.id);
    }

    this.dismissReminder(input.reminderId);
    return webTaskStorage.getTask(task.id);
  },
};

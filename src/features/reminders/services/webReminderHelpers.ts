import {
  readNotificationHistory,
  readReminders,
  readStoredNotificationSettings,
  writeNotificationHistory,
  writeReminders,
  writeStoredNotificationSettings,
} from '@/services/webStorageCore';
import type {Reminder, ReminderTemplate, ReminderType} from '@/features/reminders/types/reminder';
import type {
  MissedReminderPolicy,
  NotificationSettings,
} from '@/features/reminders/types/notification';
import type {Task} from '@/features/tasks/types/task';

export function formatUtcIso(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function utcNowIso(): string {
  return formatUtcIso(new Date());
}

export function parseHhmm(raw: string, fieldName: string): {hours: number; minutes: number} {
  const trimmed = raw.trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(trimmed);
  if (!match) {
    throw new Error(`${fieldName} must be a valid 24-hour HH:MM time (received "${trimmed}").`);
  }
  return {
    hours: Number.parseInt(match[1], 10),
    minutes: Number.parseInt(match[2], 10),
  };
}

export function localWallToUtcDate(ymd: string, hhmm: string): Date {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!dateMatch) {
    throw new Error('Task due date must be a valid YYYY-MM-DD calendar date.');
  }
  const year = Number.parseInt(dateMatch[1], 10);
  const month = Number.parseInt(dateMatch[2], 10);
  const day = Number.parseInt(dateMatch[3], 10);
  const {hours, minutes} = parseHhmm(hhmm, 'Time');
  const d = new Date(year, month - 1, day, hours, minutes, 0, 0);
  if (
    Number.isNaN(d.getTime()) ||
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    throw new Error('Task due date must be a valid YYYY-MM-DD calendar date.');
  }
  return d;
}

export function normalizeAbsoluteTriggerAt(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Absolute reminder timestamp is required.');
  }
  if (/(Z|[+-]\d{2}:\d{2})$/i.test(trimmed)) {
    const dt = new Date(trimmed);
    if (!Number.isNaN(dt.getTime())) {
      return formatUtcIso(dt);
    }
  }
  const localMatch = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (localMatch) {
    const year = Number.parseInt(localMatch[1], 10);
    const month = Number.parseInt(localMatch[2], 10);
    const day = Number.parseInt(localMatch[3], 10);
    const hour = Number.parseInt(localMatch[4], 10);
    const minute = Number.parseInt(localMatch[5], 10);
    const second = localMatch[6] ? Number.parseInt(localMatch[6], 10) : 0;
    const dt = new Date(year, month - 1, day, hour, minute, second, 0);
    if (!Number.isNaN(dt.getTime())) {
      return formatUtcIso(dt);
    }
  }
  throw new Error('Reminder date/time must be a valid ISO timestamp or YYYY-MM-DD HH:MM.');
}

export function computeTriggerAt(
  reminderType: ReminderType,
  relativeOffsetMinutes: number | null | undefined,
  explicitTriggerAt: string | null | undefined,
  dueDate: string | null | undefined,
  dueTime: string | null | undefined,
  defaultReminderTime: string,
): {triggerAt: string; normalizedOffset: number | null} {
  if (reminderType === 'absolute') {
    const raw = explicitTriggerAt?.trim() ?? '';
    if (!raw) {
      throw new Error('Custom reminder date and time are required.');
    }
    return {
      triggerAt: normalizeAbsoluteTriggerAt(raw),
      normalizedOffset: null,
    };
  }

  const dateStr = dueDate?.trim() ?? '';
  if (!dateStr) {
    throw new Error('Relative reminders require the task to have a due date.');
  }
  const timeStr = dueTime?.trim() || defaultReminderTime || '09:00';
  const anchor = localWallToUtcDate(dateStr, timeStr);

  if (reminderType === 'at_due') {
    return {triggerAt: formatUtcIso(anchor), normalizedOffset: 0};
  }
  if (reminderType === 'before_due') {
    if (relativeOffsetMinutes === null || relativeOffsetMinutes === undefined) {
      throw new Error('Offset in minutes is required for a before-due reminder.');
    }
    if (relativeOffsetMinutes < 1 || relativeOffsetMinutes > 525_600) {
      throw new Error('Reminder offset must be between 1 minute and 1 year.');
    }
    return {
      triggerAt: formatUtcIso(new Date(anchor.getTime() - relativeOffsetMinutes * 60_000)),
      normalizedOffset: relativeOffsetMinutes,
    };
  }
  if (reminderType === 'after_due') {
    if (relativeOffsetMinutes === null || relativeOffsetMinutes === undefined) {
      throw new Error('Offset in minutes is required for an after-due reminder.');
    }
    if (relativeOffsetMinutes < 1 || relativeOffsetMinutes > 525_600) {
      throw new Error('Reminder offset must be between 1 minute and 1 year.');
    }
    return {
      triggerAt: formatUtcIso(new Date(anchor.getTime() + relativeOffsetMinutes * 60_000)),
      normalizedOffset: relativeOffsetMinutes,
    };
  }

  const offset = relativeOffsetMinutes ?? 15;
  if (offset < 0 || offset > 525_600) {
    throw new Error('Overdue offset must be between 0 minutes and 1 year.');
  }
  return {
    triggerAt: formatUtcIso(new Date(anchor.getTime() + offset * 60_000)),
    normalizedOffset: offset,
  };
}

export function buildDefaultNotificationSettings(
  nowIso: string = utcNowIso(),
): NotificationSettings {
  return {
    id: 'default',
    enabled: true,
    taskRemindersEnabled: true,
    overdueRemindersEnabled: true,
    overdueRepeatIntervalMinutes: 60,
    overdueMaxRepeats: 3,
    recurringRemindersEnabled: true,
    soundEnabled: true,
    defaultReminderTime: '09:00',
    defaultLeadMinutes: 15,
    showTaskDetailsInNotifications: true,
    missedReminderPolicy: 'deliver_immediately',
    maxAcceptableLatenessMinutes: 720,
    quietHoursEnabled: false,
    quietHoursStart: '22:00',
    quietHoursEnd: '08:00',
    quietHoursDays: [1, 2, 3, 4, 5, 6, 7],
    quietHoursDeferUntilEnd: true,
    notificationsPaused: false,
    notificationsPausedUntil: null,
    closeBehavior: 'exit',
    launchOnStartup: false,
    updatedAt: nowIso,
  };
}

export function getEffectiveNotificationSettings(nowDate: Date = new Date()): NotificationSettings {
  const stored = readStoredNotificationSettings();
  const defaults = buildDefaultNotificationSettings(formatUtcIso(nowDate));
  const merged: NotificationSettings = {
    ...defaults,
    ...(stored ?? {}),
    id: 'default',
    quietHoursDays: Array.isArray(stored?.quietHoursDays)
      ? stored.quietHoursDays
      : defaults.quietHoursDays,
  };

  if (merged.notificationsPaused && merged.notificationsPausedUntil) {
    const until = new Date(merged.notificationsPausedUntil);
    if (!Number.isNaN(until.getTime()) && until.getTime() <= nowDate.getTime()) {
      merged.notificationsPaused = false;
      merged.notificationsPausedUntil = null;
      merged.updatedAt = formatUtcIso(nowDate);
      writeStoredNotificationSettings(merged);
    }
  } else if (!stored) {
    writeStoredNotificationSettings(merged);
  }

  return merged;
}

export function validateSettingsValues(settings: NotificationSettings): void {
  parseHhmm(settings.defaultReminderTime, 'Default reminder time');
  parseHhmm(settings.quietHoursStart, 'Quiet hours start');
  parseHhmm(settings.quietHoursEnd, 'Quiet hours end');

  if (settings.defaultLeadMinutes < 0 || settings.defaultLeadMinutes > 10_080) {
    throw new Error('Default lead minutes must be between 0 and 10,080.');
  }
  if (settings.overdueRepeatIntervalMinutes < 5 || settings.overdueRepeatIntervalMinutes > 10_080) {
    throw new Error('Overdue repeat interval must be between 5 and 10,080 minutes.');
  }
  if (settings.overdueMaxRepeats < 0 || settings.overdueMaxRepeats > 50) {
    throw new Error('Overdue maximum repeats must be between 0 and 50.');
  }
  if (settings.maxAcceptableLatenessMinutes < 1 || settings.maxAcceptableLatenessMinutes > 43_200) {
    throw new Error('Maximum acceptable lateness must be between 1 and 43,200 minutes.');
  }
  for (const d of settings.quietHoursDays) {
    if (d < 1 || d > 7) {
      throw new Error('Quiet hours days must use ISO weekday numbers 1..7.');
    }
  }
}

export function sanitizeReminderTemplatesWeb(
  templates?: ReminderTemplate[] | null,
): ReminderTemplate[] {
  const cleaned: ReminderTemplate[] = [];
  for (const tpl of templates ?? []) {
    if (tpl.reminderType === 'absolute') {
      const raw = tpl.triggerAt?.trim() ?? '';
      if (!raw) {
        throw new Error('Absolute reminder template requires a date and time.');
      }
      const normalized = normalizeAbsoluteTriggerAt(raw);
      if (!cleaned.some((e) => e.reminderType === 'absolute' && e.triggerAt === normalized)) {
        cleaned.push({
          reminderType: 'absolute',
          relativeOffsetMinutes: null,
          triggerAt: normalized,
          isEnabled: tpl.isEnabled,
        });
      }
    } else if (tpl.reminderType === 'at_due') {
      if (!cleaned.some((e) => e.reminderType === 'at_due')) {
        cleaned.push({
          reminderType: 'at_due',
          relativeOffsetMinutes: 0,
          triggerAt: null,
          isEnabled: tpl.isEnabled,
        });
      }
    } else {
      const offset =
        tpl.reminderType === 'overdue'
          ? (tpl.relativeOffsetMinutes ?? 15)
          : tpl.relativeOffsetMinutes;
      if (offset === null || offset === undefined) {
        throw new Error('Relative reminder requires an offset in minutes.');
      }
      const min = tpl.reminderType === 'overdue' ? 0 : 1;
      if (offset < min || offset > 525_600) {
        throw new Error('Reminder offset must be between 1 minute and 1 year.');
      }
      if (
        !cleaned.some(
          (e) => e.reminderType === tpl.reminderType && e.relativeOffsetMinutes === offset,
        )
      ) {
        cleaned.push({
          reminderType: tpl.reminderType,
          relativeOffsetMinutes: offset,
          triggerAt: null,
          isEnabled: tpl.isEnabled,
        });
      }
    }
  }
  return cleaned;
}

function getIsoWeekdayLocal(date: Date): number {
  const day = date.getDay();
  return day === 0 ? 7 : day;
}

export function isInQuietHoursWeb(nowUtc: Date, settings: NotificationSettings): boolean {
  if (!settings.quietHoursEnabled || settings.quietHoursDays.length === 0) {
    return false;
  }
  let start: {hours: number; minutes: number};
  let end: {hours: number; minutes: number};
  try {
    start = parseHhmm(settings.quietHoursStart, 'Quiet hours start');
    end = parseHhmm(settings.quietHoursEnd, 'Quiet hours end');
  } catch {
    return false;
  }
  const startMinutes = start.hours * 60 + start.minutes;
  const endMinutes = end.hours * 60 + end.minutes;
  if (startMinutes === endMinutes) {
    return false;
  }

  const nowMinutes = nowUtc.getHours() * 60 + nowUtc.getMinutes();
  const todayIso = getIsoWeekdayLocal(nowUtc);

  if (startMinutes < endMinutes) {
    return (
      settings.quietHoursDays.includes(todayIso) &&
      nowMinutes >= startMinutes &&
      nowMinutes < endMinutes
    );
  }

  if (nowMinutes >= startMinutes) {
    return settings.quietHoursDays.includes(todayIso);
  }
  if (nowMinutes < endMinutes) {
    const yesterday = new Date(nowUtc.getTime());
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayIso = getIsoWeekdayLocal(yesterday);
    return settings.quietHoursDays.includes(yesterdayIso);
  }
  return false;
}

export function nextQuietHoursEndUtcWeb(nowUtc: Date, settings: NotificationSettings): Date {
  if (!isInQuietHoursWeb(nowUtc, settings)) {
    return nowUtc;
  }
  let end: {hours: number; minutes: number};
  try {
    end = parseHhmm(settings.quietHoursEnd, 'Quiet hours end');
  } catch {
    return nowUtc;
  }
  const candidate = new Date(
    nowUtc.getFullYear(),
    nowUtc.getMonth(),
    nowUtc.getDate(),
    end.hours,
    end.minutes,
    0,
    0,
  );
  const nowMinutes = nowUtc.getHours() * 60 + nowUtc.getMinutes();
  const endMinutes = end.hours * 60 + end.minutes;
  if (nowMinutes >= endMinutes) {
    candidate.setDate(candidate.getDate() + 1);
  }

  for (let i = 0; i < 8; i += 1) {
    if (candidate.getTime() > nowUtc.getTime() && !isInQuietHoursWeb(candidate, settings)) {
      return candidate;
    }
    candidate.setDate(candidate.getDate() + 1);
  }

  return new Date(nowUtc.getTime() + 60_000);
}

export function evaluateMissedReminderWeb(
  triggerAtUtc: Date,
  nowUtc: Date,
  policy: MissedReminderPolicy,
  maxAcceptableLatenessMinutes: number,
): 'deliver_now' | 'skip_stale' {
  const latenessMinutes = Math.floor((nowUtc.getTime() - triggerAtUtc.getTime()) / 60_000);
  if (latenessMinutes <= Math.max(maxAcceptableLatenessMinutes, 1)) {
    return 'deliver_now';
  }
  return policy === 'skip_stale' ? 'skip_stale' : 'deliver_now';
}

export function findDuplicateActiveReminder(
  reminders: Reminder[],
  taskId: string,
  reminderType: ReminderType,
  normalizedOffset: number | null,
  triggerAt: string,
  excludeId?: string,
): Reminder | undefined {
  return reminders.find((r) => {
    if (
      r.deletedAt !== null ||
      r.taskId !== taskId ||
      (r.status !== 'scheduled' && r.status !== 'snoozed') ||
      (excludeId && r.id === excludeId)
    ) {
      return false;
    }
    if (reminderType === 'absolute') {
      return r.reminderType === 'absolute' && r.triggerAt === triggerAt;
    }
    return (
      r.reminderType === reminderType &&
      (r.relativeOffsetMinutes ?? null) === (normalizedOffset ?? null)
    );
  });
}

export function updateLatestHistoryActionWeb(reminderId: string, actionTaken: string): void {
  const history = readNotificationHistory();
  let latestIdx = -1;
  let latestTime = '';
  for (let i = 0; i < history.length; i += 1) {
    const item = history[i];
    if (item.reminderId === reminderId && (!latestTime || item.deliveredAt >= latestTime)) {
      latestTime = item.deliveredAt;
      latestIdx = i;
    }
  }
  if (latestIdx !== -1) {
    const updated = [...history];
    updated[latestIdx] = {...updated[latestIdx], actionTaken};
    writeNotificationHistory(updated);
  }
}

export function createRemindersForTaskWeb(
  task: Task,
  templates: ReminderTemplate[],
  nowIso: string = utcNowIso(),
): Reminder[] {
  if (task.deletedAt !== null || templates.length === 0) {
    return [];
  }
  const settings = getEffectiveNotificationSettings();
  const reminders = readReminders();
  const created: Reminder[] = [];

  for (const tpl of templates) {
    let computed: {triggerAt: string; normalizedOffset: number | null};
    try {
      computed = computeTriggerAt(
        tpl.reminderType,
        tpl.relativeOffsetMinutes,
        tpl.triggerAt,
        task.dueDate,
        task.dueTime,
        settings.defaultReminderTime,
      );
    } catch {
      continue;
    }

    if (
      findDuplicateActiveReminder(
        reminders,
        task.id,
        tpl.reminderType,
        computed.normalizedOffset,
        computed.triggerAt,
      )
    ) {
      continue;
    }

    const rec: Reminder = {
      id: crypto.randomUUID(),
      taskId: task.id,
      recurrenceRuleId: task.recurrenceRuleId ?? null,
      occurrenceDate: task.occurrenceDate ?? null,
      reminderType: tpl.reminderType,
      triggerAt: computed.triggerAt,
      relativeOffsetMinutes: computed.normalizedOffset,
      status: 'scheduled',
      isEnabled: tpl.isEnabled,
      repeatCount: 0,
      lastError: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      dismissedAt: null,
      deliveredAt: null,
      deletedAt: null,
    };
    reminders.push(rec);
    created.push(rec);
  }

  writeReminders(reminders);
  return created;
}

export function cancelPendingRemindersForTaskWeb(
  taskId: string,
  nowIso: string = utcNowIso(),
): void {
  const reminders = readReminders();
  let changed = false;
  const next = reminders.map((r) => {
    if (
      r.taskId === taskId &&
      r.deletedAt === null &&
      (r.status === 'scheduled' || r.status === 'snoozed')
    ) {
      changed = true;
      return {...r, status: 'cancelled' as const, updatedAt: nowIso};
    }
    return r;
  });
  if (changed) {
    writeReminders(next);
  }
}

export function softDeleteRemindersForTaskWeb(taskId: string, nowIso: string = utcNowIso()): void {
  const reminders = readReminders();
  let changed = false;
  const next = reminders.map((r) => {
    if (r.taskId === taskId && r.deletedAt === null) {
      changed = true;
      return {
        ...r,
        status:
          r.status === 'scheduled' || r.status === 'snoozed' ? ('cancelled' as const) : r.status,
        deletedAt: nowIso,
        updatedAt: nowIso,
      };
    }
    return r;
  });
  if (changed) {
    writeReminders(next);
  }
}

export function purgeRemindersForTasksWeb(taskIds: Set<string>): void {
  if (taskIds.size === 0) return;
  writeReminders(readReminders().filter((r) => !taskIds.has(r.taskId)));
  writeNotificationHistory(readNotificationHistory().filter((h) => !taskIds.has(h.taskId)));
}

export function recalculateRelativeRemindersForTaskWeb(
  task: Task,
  nowIso: string = utcNowIso(),
): void {
  const settings = getEffectiveNotificationSettings();
  const reminders = readReminders();
  let changed = false;

  const next = reminders.map((rem) => {
    if (
      rem.taskId !== task.id ||
      rem.deletedAt !== null ||
      rem.status !== 'scheduled' ||
      rem.reminderType === 'absolute'
    ) {
      return rem;
    }

    if (!task.dueDate || task.deletedAt !== null || task.status === 'completed') {
      changed = true;
      return {...rem, status: 'cancelled' as const, updatedAt: nowIso};
    }

    try {
      const {triggerAt, normalizedOffset} = computeTriggerAt(
        rem.reminderType,
        rem.relativeOffsetMinutes,
        null,
        task.dueDate,
        task.dueTime,
        settings.defaultReminderTime,
      );
      if (
        findDuplicateActiveReminder(
          reminders,
          task.id,
          rem.reminderType,
          normalizedOffset,
          triggerAt,
          rem.id,
        )
      ) {
        changed = true;
        return {...rem, status: 'cancelled' as const, updatedAt: nowIso};
      }
      changed = true;
      return {
        ...rem,
        triggerAt,
        relativeOffsetMinutes: normalizedOffset,
        updatedAt: nowIso,
      };
    } catch {
      return rem;
    }
  });

  if (changed) {
    writeReminders(next);
  }
}

export function syncOccurrenceRemindersForTaskWeb(
  task: Task,
  templates: ReminderTemplate[],
  nowIso: string = utcNowIso(),
): void {
  if (task.status !== 'todo' || task.deletedAt !== null) {
    return;
  }
  cancelPendingRemindersForTaskWeb(task.id, nowIso);
  createRemindersForTaskWeb(task, templates, nowIso);
}

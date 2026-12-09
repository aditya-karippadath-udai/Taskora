export type ReminderType = 'absolute' | 'before_due' | 'at_due' | 'after_due' | 'overdue';

export type ReminderStatus =
  'scheduled' | 'delivered' | 'dismissed' | 'snoozed' | 'cancelled' | 'failed';

export interface ReminderTemplate {
  reminderType: ReminderType;
  relativeOffsetMinutes: number | null;
  triggerAt: string | null;
  isEnabled: boolean;
}

export interface Reminder {
  id: string;
  taskId: string;
  recurrenceRuleId: string | null;
  occurrenceDate: string | null;
  reminderType: ReminderType;
  triggerAt: string;
  relativeOffsetMinutes: number | null;
  status: ReminderStatus;
  isEnabled: boolean;
  repeatCount: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  dismissedAt: string | null;
  deliveredAt: string | null;
  deletedAt: string | null;
}

export interface UpcomingReminderItem {
  reminder: Reminder;
  taskTitle: string;
  taskPriority: number;
  taskDueDate: string | null;
  taskDueTime: string | null;
  taskProjectId: string | null;
  isRecurring: boolean;
}

export interface CreateReminderInput {
  taskId: string;
  reminderType: ReminderType;
  triggerAt?: string | null;
  relativeOffsetMinutes?: number | null;
  isEnabled?: boolean;
}

export interface UpdateReminderInput {
  id: string;
  reminderType?: ReminderType;
  triggerAt?: string | null;
  relativeOffsetMinutes?: number | null;
  isEnabled?: boolean;
}

export interface SnoozeReminderInput {
  id: string;
  durationMinutes: number;
}

export interface UpcomingRemindersQuery {
  status?: ReminderStatus;
  search?: string;
  limit?: number;
}

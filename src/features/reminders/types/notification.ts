import type {Reminder, ReminderType} from '@/features/reminders/types/reminder';

export type MissedReminderPolicy = 'deliver_immediately' | 'skip_stale' | 'digest';

export type NotificationCloseBehavior = 'exit' | 'minimize_to_tray';

export interface NotificationSettings {
  id: string;
  enabled: boolean;
  taskRemindersEnabled: boolean;
  overdueRemindersEnabled: boolean;
  overdueRepeatIntervalMinutes: number;
  overdueMaxRepeats: number;
  recurringRemindersEnabled: boolean;
  soundEnabled: boolean;
  defaultReminderTime: string;
  defaultLeadMinutes: number;
  showTaskDetailsInNotifications: boolean;
  missedReminderPolicy: MissedReminderPolicy;
  maxAcceptableLatenessMinutes: number;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  quietHoursDays: number[];
  quietHoursDeferUntilEnd: boolean;
  notificationsPaused: boolean;
  notificationsPausedUntil: string | null;
  closeBehavior: NotificationCloseBehavior;
  launchOnStartup: boolean;
  updatedAt: string;
}

export interface UpdateNotificationSettingsInput {
  enabled?: boolean;
  taskRemindersEnabled?: boolean;
  overdueRemindersEnabled?: boolean;
  overdueRepeatIntervalMinutes?: number;
  overdueMaxRepeats?: number;
  recurringRemindersEnabled?: boolean;
  soundEnabled?: boolean;
  defaultReminderTime?: string;
  defaultLeadMinutes?: number;
  showTaskDetailsInNotifications?: boolean;
  missedReminderPolicy?: MissedReminderPolicy;
  maxAcceptableLatenessMinutes?: number;
  quietHoursEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  quietHoursDays?: number[];
  quietHoursDeferUntilEnd?: boolean;
  notificationsPaused?: boolean;
  notificationsPausedUntil?: string | null;
  closeBehavior?: NotificationCloseBehavior;
  launchOnStartup?: boolean;
}

export interface NotificationHistoryItem {
  id: string;
  reminderId: string | null;
  taskId: string;
  notificationType: string;
  title: string;
  body: string;
  deliveredAt: string;
  actionTaken: string | null;
  createdAt: string;
}

export interface NotificationHistoryPage {
  items: NotificationHistoryItem[];
  totalCount: number;
  hasMore: boolean;
}

export interface NotificationHistoryQuery {
  limit?: number;
  offset?: number;
  notificationType?: string;
  search?: string;
}

export type NotificationActionType =
  'open_task' | 'complete_task' | 'snooze_5m' | 'snooze_15m' | 'snooze_1h' | 'dismiss';

export interface NotificationActionInput {
  reminderId: string;
  taskId: string;
  action: NotificationActionType;
}

export interface TriggeredReminderEvent {
  reminder: Reminder;
  taskId: string;
  taskTitle: string;
  notificationTitle: string;
  notificationBody: string;
  notificationType: ReminderType;
  deliveredAt: string;
}

export interface DispatchResult {
  deliveredCount: number;
  deferredCount: number;
  skippedStaleCount: number;
  failedCount: number;
  events: TriggeredReminderEvent[];
}

export interface NotificationPermissionStatus {
  granted: boolean;
  state: string;
  platform: string;
  supportsActionButtons: boolean;
  note: string;
}

export interface AutostartStatus {
  supported: boolean;
  enabled: boolean;
  platform: string;
  mechanism: string;
  note: string | null;
}

export interface DesktopCapabilities {
  platform: string;
  traySupported: boolean;
  closeToTraySupported: boolean;
  autostartSupported: boolean;
  nativeNotificationActionsSupported: boolean;
  singleInstanceSupported: boolean;
  notes: string[];
}

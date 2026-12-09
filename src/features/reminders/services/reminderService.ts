import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {webReminderStorage} from '@/features/reminders/services/webReminderStorage';
import type {
  CreateReminderInput,
  Reminder,
  SnoozeReminderInput,
  UpcomingReminderItem,
  UpcomingRemindersQuery,
  UpdateReminderInput,
} from '@/features/reminders/types/reminder';
import type {
  DispatchResult,
  NotificationActionInput,
  NotificationHistoryPage,
  NotificationHistoryQuery,
  NotificationPermissionStatus,
  NotificationSettings,
  UpdateNotificationSettingsInput,
} from '@/features/reminders/types/notification';
import type {Task} from '@/features/tasks/types/task';

async function getWebPermissionStatus(
  requestIfPrompt: boolean,
): Promise<NotificationPermissionStatus> {
  const hasBrowserNotifications = typeof window !== 'undefined' && 'Notification' in window;
  if (!hasBrowserNotifications) {
    return {
      granted: true,
      state: 'granted',
      platform: 'web',
      supportsActionButtons: true,
      note: 'In-app Taskora reminder banners are active in browser preview.',
    };
  }

  let permission = window.Notification.permission;
  if (requestIfPrompt && permission === 'default') {
    try {
      permission = await window.Notification.requestPermission();
    } catch {
      permission = window.Notification.permission;
    }
  }

  return {
    granted: permission === 'granted',
    state: permission === 'default' ? 'prompt' : permission,
    platform: 'web',
    supportsActionButtons: true,
    note:
      permission === 'granted'
        ? 'Browser notifications and in-app Taskora reminder controls are active.'
        : 'In-app Taskora reminder alerts remain active even if browser notifications are not enabled.',
  };
}

export const reminderService = {
  async createReminder(input: CreateReminderInput): Promise<Reminder> {
    if (!isTauriRuntime()) {
      return webReminderStorage.createReminder(input);
    }
    return invoke<Reminder>('create_reminder', {input});
  },

  async updateReminder(input: UpdateReminderInput): Promise<Reminder> {
    if (!isTauriRuntime()) {
      return webReminderStorage.updateReminder(input);
    }
    return invoke<Reminder>('update_reminder', {input});
  },

  async deleteReminder(id: string): Promise<void> {
    if (!isTauriRuntime()) {
      webReminderStorage.deleteReminder(id);
      return;
    }
    return invoke<void>('delete_reminder', {id});
  },

  async listTaskReminders(taskId: string, includeCancelled: boolean = false): Promise<Reminder[]> {
    if (!isTauriRuntime()) {
      return webReminderStorage.listTaskReminders(taskId, includeCancelled);
    }
    return invoke<Reminder[]>('list_task_reminders', {taskId, includeCancelled});
  },

  async listUpcomingReminders(query: UpcomingRemindersQuery = {}): Promise<UpcomingReminderItem[]> {
    if (!isTauriRuntime()) {
      return webReminderStorage.listUpcomingReminders(query);
    }
    return invoke<UpcomingReminderItem[]>('list_upcoming_reminders', {query});
  },

  async snoozeReminder(input: SnoozeReminderInput): Promise<Reminder> {
    if (!isTauriRuntime()) {
      return webReminderStorage.snoozeReminder(input);
    }
    return invoke<Reminder>('snooze_reminder', {input});
  },

  async dismissReminder(id: string): Promise<Reminder> {
    if (!isTauriRuntime()) {
      return webReminderStorage.dismissReminder(id);
    }
    return invoke<Reminder>('dismiss_reminder', {id});
  },

  async listNotificationHistory(
    query: NotificationHistoryQuery = {},
  ): Promise<NotificationHistoryPage> {
    if (!isTauriRuntime()) {
      return webReminderStorage.listNotificationHistory(query);
    }
    return invoke<NotificationHistoryPage>('list_notification_history', {query});
  },

  async dispatchDueReminders(): Promise<DispatchResult> {
    if (!isTauriRuntime()) {
      const result = webReminderStorage.checkAndDispatchReminders();
      if (
        result.events.length > 0 &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        for (const ev of result.events) {
          try {
            new window.Notification(ev.notificationTitle, {
              body: ev.notificationBody,
              tag: ev.reminder.id,
            });
          } catch {
            // Browser preview notification delivery is best-effort alongside in-app host
          }
        }
      }
      return result;
    }
    return invoke<DispatchResult>('dispatch_due_reminders');
  },

  async handleNotificationAction(input: NotificationActionInput): Promise<Task | null> {
    if (!isTauriRuntime()) {
      return webReminderStorage.handleNotificationAction(input);
    }
    return invoke<Task | null>('handle_notification_action', {input});
  },

  async pauseAllNotifications(durationMinutes?: number | null): Promise<NotificationSettings> {
    if (!isTauriRuntime()) {
      return webReminderStorage.pauseAllNotifications(durationMinutes);
    }
    return invoke<NotificationSettings>('pause_all_notifications', {durationMinutes});
  },

  async resumeAllNotifications(): Promise<NotificationSettings> {
    if (!isTauriRuntime()) {
      return webReminderStorage.resumeAllNotifications();
    }
    return invoke<NotificationSettings>('resume_all_notifications');
  },

  async getNotificationSettings(): Promise<NotificationSettings> {
    if (!isTauriRuntime()) {
      return webReminderStorage.getNotificationSettings();
    }
    return invoke<NotificationSettings>('get_notification_settings');
  },

  async updateNotificationSettings(
    input: UpdateNotificationSettingsInput,
  ): Promise<NotificationSettings> {
    if (!isTauriRuntime()) {
      return webReminderStorage.updateNotificationSettings(input);
    }
    return invoke<NotificationSettings>('update_notification_settings', {input});
  },

  async requestNotificationPermission(): Promise<NotificationPermissionStatus> {
    if (!isTauriRuntime()) {
      return getWebPermissionStatus(true);
    }
    return invoke<NotificationPermissionStatus>('request_notification_permission');
  },

  async testNotification(): Promise<NotificationPermissionStatus> {
    if (!isTauriRuntime()) {
      const status = await getWebPermissionStatus(true);
      const settings = webReminderStorage.getNotificationSettings();
      if (typeof window !== 'undefined' && 'Notification' in window && status.granted) {
        try {
          new window.Notification('Taskora', {
            body: settings.showTaskDetailsInNotifications
              ? 'Taskora reminders are active and ready.'
              : 'Test notification (task detail previews are disabled).',
          });
        } catch {
          // Ignore browser Notification constructor errors in restricted iframes
        }
      }
      return status;
    }
    return invoke<NotificationPermissionStatus>('test_notification');
  },
};

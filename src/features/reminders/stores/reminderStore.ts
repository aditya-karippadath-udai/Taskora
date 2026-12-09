import {create} from 'zustand';
import {reminderService} from '@/features/reminders/services/reminderService';
import {desktopService} from '@/features/reminders/services/desktopService';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import type {
  CreateReminderInput,
  Reminder,
  UpcomingReminderItem,
  UpcomingRemindersQuery,
  UpdateReminderInput,
} from '@/features/reminders/types/reminder';
import type {
  AutostartStatus,
  DesktopCapabilities,
  NotificationActionInput,
  NotificationHistoryItem,
  NotificationHistoryQuery,
  NotificationPermissionStatus,
  NotificationSettings,
  TriggeredReminderEvent,
  UpdateNotificationSettingsInput,
} from '@/features/reminders/types/notification';
import type {Task} from '@/features/tasks/types/task';

interface ReminderStoreState {
  settings: NotificationSettings | null;
  settingsLoading: boolean;
  upcoming: UpcomingReminderItem[];
  upcomingLoading: boolean;
  history: NotificationHistoryItem[];
  historyTotalCount: number;
  historyHasMore: boolean;
  historyLoading: boolean;
  taskRemindersByTaskId: Record<string, Reminder[]>;
  activeAlerts: TriggeredReminderEvent[];
  permissionStatus: NotificationPermissionStatus | null;
  desktopCapabilities: DesktopCapabilities | null;
  autostartStatus: AutostartStatus | null;

  loadSettings: () => Promise<NotificationSettings>;
  updateSettings: (input: UpdateNotificationSettingsInput) => Promise<NotificationSettings>;
  pauseNotifications: (durationMinutes?: number | null) => Promise<NotificationSettings>;
  resumeNotifications: () => Promise<NotificationSettings>;

  loadTaskReminders: (taskId: string, includeCancelled?: boolean) => Promise<Reminder[]>;
  createReminder: (input: CreateReminderInput) => Promise<Reminder>;
  updateReminder: (input: UpdateReminderInput) => Promise<Reminder>;
  deleteReminder: (id: string, taskId?: string) => Promise<void>;
  snoozeReminder: (id: string, durationMinutes: number, taskId?: string) => Promise<Reminder>;
  dismissReminder: (id: string, taskId?: string) => Promise<Reminder>;

  loadUpcoming: (query?: UpcomingRemindersQuery) => Promise<UpcomingReminderItem[]>;
  loadHistory: (query?: NotificationHistoryQuery, append?: boolean) => Promise<void>;

  loadDesktopStatus: () => Promise<void>;
  setAutostart: (enabled: boolean) => Promise<AutostartStatus>;
  requestPermission: () => Promise<NotificationPermissionStatus>;
  testNotification: () => Promise<NotificationPermissionStatus>;

  pushTriggeredAlerts: (events: TriggeredReminderEvent[]) => void;
  removeTriggeredAlert: (reminderId: string) => void;
  dispatchDueReminders: () => Promise<TriggeredReminderEvent[]>;
  performAlertAction: (input: NotificationActionInput) => Promise<Task | null>;
}

export const useReminderStore = create<ReminderStoreState>((set, get) => ({
  settings: null,
  settingsLoading: false,
  upcoming: [],
  upcomingLoading: false,
  history: [],
  historyTotalCount: 0,
  historyHasMore: false,
  historyLoading: false,
  taskRemindersByTaskId: {},
  activeAlerts: [],
  permissionStatus: null,
  desktopCapabilities: null,
  autostartStatus: null,

  loadSettings: async () => {
    set({settingsLoading: true});
    try {
      const settings = await reminderService.getNotificationSettings();
      set({settings, settingsLoading: false});
      return settings;
    } catch (err) {
      set({settingsLoading: false});
      throw err;
    }
  },

  updateSettings: async (input) => {
    const updated = await reminderService.updateNotificationSettings(input);
    set({settings: updated});
    return updated;
  },

  pauseNotifications: async (durationMinutes = null) => {
    const updated = await reminderService.pauseAllNotifications(durationMinutes);
    set({settings: updated});
    return updated;
  },

  resumeNotifications: async () => {
    const updated = await reminderService.resumeAllNotifications();
    set({settings: updated});
    return updated;
  },

  loadTaskReminders: async (taskId, includeCancelled = false) => {
    const items = await reminderService.listTaskReminders(taskId, includeCancelled);
    set((state) => ({
      taskRemindersByTaskId: {
        ...state.taskRemindersByTaskId,
        [taskId]: items,
      },
    }));
    return items;
  },

  createReminder: async (input) => {
    const created = await reminderService.createReminder(input);
    await get().loadTaskReminders(created.taskId);
    void get().loadUpcoming();
    return created;
  },

  updateReminder: async (input) => {
    const updated = await reminderService.updateReminder(input);
    await get().loadTaskReminders(updated.taskId);
    void get().loadUpcoming();
    return updated;
  },

  deleteReminder: async (id, taskId) => {
    await reminderService.deleteReminder(id);
    if (taskId) {
      await get().loadTaskReminders(taskId);
    }
    set((state) => ({
      activeAlerts: state.activeAlerts.filter((a) => a.reminder.id !== id),
    }));
    void get().loadUpcoming();
  },

  snoozeReminder: async (id, durationMinutes, taskId) => {
    const updated = await reminderService.snoozeReminder({id, durationMinutes});
    await get().loadTaskReminders(taskId ?? updated.taskId);
    set((state) => ({
      activeAlerts: state.activeAlerts.filter((a) => a.reminder.id !== id),
    }));
    void get().loadUpcoming();
    return updated;
  },

  dismissReminder: async (id, taskId) => {
    const updated = await reminderService.dismissReminder(id);
    await get().loadTaskReminders(taskId ?? updated.taskId);
    set((state) => ({
      activeAlerts: state.activeAlerts.filter((a) => a.reminder.id !== id),
    }));
    void get().loadUpcoming();
    return updated;
  },

  loadUpcoming: async (query = {}) => {
    set({upcomingLoading: true});
    try {
      const upcoming = await reminderService.listUpcomingReminders(query);
      set({upcoming, upcomingLoading: false});
      return upcoming;
    } catch (err) {
      set({upcomingLoading: false});
      throw err;
    }
  },

  loadHistory: async (query = {}, append = false) => {
    set({historyLoading: true});
    try {
      const page = await reminderService.listNotificationHistory(query);
      set((state) => ({
        history: append ? [...state.history, ...page.items] : page.items,
        historyTotalCount: page.totalCount,
        historyHasMore: page.hasMore,
        historyLoading: false,
      }));
    } catch (err) {
      set({historyLoading: false});
      throw err;
    }
  },

  loadDesktopStatus: async () => {
    const [desktopCapabilities, autostartStatus] = await Promise.all([
      desktopService.getDesktopCapabilities(),
      desktopService.getAutostartStatus(),
    ]);
    set({desktopCapabilities, autostartStatus});
  },

  setAutostart: async (enabled) => {
    const status = await desktopService.setAutostart(enabled);
    set((state) => ({
      autostartStatus: status,
      settings: state.settings ? {...state.settings, launchOnStartup: status.enabled} : null,
    }));
    return status;
  },

  requestPermission: async () => {
    const permissionStatus = await reminderService.requestNotificationPermission();
    set({permissionStatus});
    return permissionStatus;
  },

  testNotification: async () => {
    const permissionStatus = await reminderService.testNotification();
    set({permissionStatus});
    return permissionStatus;
  },

  pushTriggeredAlerts: (events) => {
    if (events.length === 0) return;
    set((state) => {
      const existingKeys = new Set(
        state.activeAlerts.map((a) => `${a.reminder.id}:${a.deliveredAt}`),
      );
      const additions = events.filter(
        (ev) => !existingKeys.has(`${ev.reminder.id}:${ev.deliveredAt}`),
      );
      if (additions.length === 0) return state;
      return {
        activeAlerts: [...additions, ...state.activeAlerts].slice(0, 5),
      };
    });
  },

  removeTriggeredAlert: (reminderId) => {
    set((state) => ({
      activeAlerts: state.activeAlerts.filter((a) => a.reminder.id !== reminderId),
    }));
  },

  dispatchDueReminders: async () => {
    const result = await reminderService.dispatchDueReminders();
    if (result.events.length > 0) {
      get().pushTriggeredAlerts(result.events);
      const taskIds = Array.from(new Set(result.events.map((e) => e.taskId)));
      for (const tid of taskIds) {
        void get().loadTaskReminders(tid);
      }
      void get().loadUpcoming();
      void get().loadHistory();
    }
    return result.events;
  },

  performAlertAction: async (input) => {
    const task = await reminderService.handleNotificationAction(input);
    get().removeTriggeredAlert(input.reminderId);
    void get().loadTaskReminders(input.taskId);
    void get().loadUpcoming();
    void get().loadHistory();
    if (input.action === 'complete_task') {
      void useTaskStore.getState().refreshAllViews();
    }
    return task;
  },
}));

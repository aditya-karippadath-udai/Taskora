import {invoke} from '@tauri-apps/api/core';
import {isTauriRuntime} from '@/services/tauri';
import {webReminderStorage} from '@/features/reminders/services/webReminderStorage';
import type {AutostartStatus, DesktopCapabilities} from '@/features/reminders/types/notification';

export const desktopService = {
  async minimizeToTray(): Promise<void> {
    if (!isTauriRuntime()) {
      return;
    }
    return invoke<void>('minimize_to_tray');
  },

  async restoreMainWindow(): Promise<void> {
    if (!isTauriRuntime()) {
      if (typeof window !== 'undefined') {
        window.focus();
      }
      return;
    }
    return invoke<void>('restore_main_window');
  },

  async setAutostart(enabled: boolean): Promise<AutostartStatus> {
    if (!isTauriRuntime()) {
      const updated = webReminderStorage.updateNotificationSettings({launchOnStartup: enabled});
      return {
        supported: false,
        enabled: updated.launchOnStartup,
        platform: 'web',
        mechanism: 'Browser Preview',
        note: 'Preference saved locally. Autostart registration activates when running the Taskora desktop app on Linux or Windows.',
      };
    }
    return invoke<AutostartStatus>('set_autostart', {enabled});
  },

  async getAutostartStatus(): Promise<AutostartStatus> {
    if (!isTauriRuntime()) {
      const settings = webReminderStorage.getNotificationSettings();
      return {
        supported: false,
        enabled: settings.launchOnStartup,
        platform: 'web',
        mechanism: 'Browser Preview',
        note: 'Autostart requires the Taskora desktop runtime on Ubuntu Linux or Windows.',
      };
    }
    return invoke<AutostartStatus>('get_autostart_status');
  },

  async getDesktopCapabilities(): Promise<DesktopCapabilities> {
    if (!isTauriRuntime()) {
      return {
        platform: 'web',
        traySupported: false,
        closeToTraySupported: false,
        autostartSupported: false,
        nativeNotificationActionsSupported: false,
        singleInstanceSupported: false,
        notes: [
          'Running in browser preview mode. Reminders fire via the in-app Taskora host and Web Notifications where granted.',
          'System tray, close-to-tray background execution, single-instance focus, and OS startup launch require the Tauri v2 desktop app on Ubuntu Linux 24.04 or Windows 10/11.',
        ],
      };
    }
    return invoke<DesktopCapabilities>('get_desktop_capabilities');
  },
};

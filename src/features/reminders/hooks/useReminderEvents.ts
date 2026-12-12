import {useEffect} from 'react';
import {useNavigate} from 'react-router-dom';
import {listen, type UnlistenFn} from '@tauri-apps/api/event';
import {isTauriRuntime} from '@/services/tauri';
import {useReminderStore} from '@/features/reminders/stores/reminderStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {useUIStore} from '@/stores/uiStore';
import {resolveQuickAddContextFromLocation} from '@/utils/quickAddContext';
import type {TriggeredReminderEvent} from '@/features/reminders/types/notification';

const WEB_POLL_INTERVAL_MS = 15_000;

export function useReminderEvents(): void {
  const navigate = useNavigate();

  useEffect(() => {
    void useReminderStore.getState().loadSettings();
    void useReminderStore.getState().loadUpcoming();

    if (!isTauriRuntime()) {
      const runCheck = () => {
        void useReminderStore.getState().dispatchDueReminders();
      };
      runCheck();
      const timer = window.setInterval(runCheck, WEB_POLL_INTERVAL_MS);
      const handleVisibility = () => {
        if (document.visibilityState === 'visible') {
          runCheck();
        }
      };
      window.addEventListener('focus', runCheck);
      document.addEventListener('visibilitychange', handleVisibility);
      return () => {
        window.clearInterval(timer);
        window.removeEventListener('focus', runCheck);
        document.removeEventListener('visibilitychange', handleVisibility);
      };
    }

    let disposed = false;
    const unlisteners: UnlistenFn[] = [];

    const setupListeners = async () => {
      try {
        const unlistenNav = await listen<string>('tray://navigate', (event) => {
          if (event.payload) {
            navigate(event.payload);
          }
        });
        if (disposed) {
          unlistenNav();
        } else {
          unlisteners.push(unlistenNav);
        }

        const unlistenQuickAdd = await listen('tray://quick-add', () => {
          const ctx = resolveQuickAddContextFromLocation(
            window.location.pathname,
            window.location.search,
            useProjectStore.getState().projects,
            useLabelStore.getState().labels,
          );
          useUIStore
            .getState()
            .openQuickAdd(
              ctx.defaultDueDate,
              ctx.defaultProjectId,
              ctx.defaultSectionId,
              null,
              ctx.defaultLabelIds,
              ctx.contextLabel,
            );
        });
        if (disposed) {
          unlistenQuickAdd();
        } else {
          unlisteners.push(unlistenQuickAdd);
        }

        const unlistenTriggered = await listen<TriggeredReminderEvent>(
          'reminder://triggered',
          (event) => {
            if (!event.payload) return;
            const store = useReminderStore.getState();
            store.pushTriggeredAlerts([event.payload]);
            void store.loadTaskReminders(event.payload.taskId);
            void store.loadUpcoming();
            void store.loadHistory();
          },
        );
        if (disposed) {
          unlistenTriggered();
        } else {
          unlisteners.push(unlistenTriggered);
        }

        const unlistenUpdated = await listen<string>('reminder://updated', (event) => {
          const store = useReminderStore.getState();
          void store.loadSettings();
          void store.loadUpcoming();
          if (event.payload && event.payload !== 'settings') {
            void store.loadTaskReminders(event.payload);
          }
          void useTaskStore.getState().refreshAllViews();
        });
        if (disposed) {
          unlistenUpdated();
        } else {
          unlisteners.push(unlistenUpdated);
        }
      } catch {
        // Ignore Tauri event binding failures outside desktop runtime
      }
    };

    void setupListeners();

    return () => {
      disposed = true;
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, [navigate]);
}

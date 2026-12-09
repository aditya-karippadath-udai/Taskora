import {useState} from 'react';
import {AlertTriangle, BellRing, Check, Clock, ExternalLink, X} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {useReminderEvents} from '@/features/reminders/hooks/useReminderEvents';
import {useReminderStore} from '@/features/reminders/stores/reminderStore';
import {taskService} from '@/features/tasks/services/taskService';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import type {NotificationActionType} from '@/features/reminders/types/notification';
import {cn} from '@/utils/cn';

export function NotificationActionHost() {
  useReminderEvents();

  const activeAlerts = useReminderStore((state) => state.activeAlerts);
  const performAlertAction = useReminderStore((state) => state.performAlertAction);
  const removeTriggeredAlert = useReminderStore((state) => state.removeTriggeredAlert);
  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);

  const [busyKey, setBusyKey] = useState<string | null>(null);

  const runAction = async (reminderId: string, taskId: string, action: NotificationActionType) => {
    const key = `${reminderId}:${action}`;
    setBusyKey(key);
    try {
      const task = await performAlertAction({reminderId, taskId, action});
      if (action === 'open_task') {
        const targetTask = task ?? (await taskService.getTask(taskId));
        openTaskPanel(targetTask);
      } else if (action === 'complete_task') {
        toast.success('Task completed');
      } else if (action === 'snooze_5m') {
        toast.success('Reminder snoozed for 5 minutes');
      } else if (action === 'snooze_15m') {
        toast.success('Reminder snoozed for 15 minutes');
      } else if (action === 'snooze_1h') {
        toast.success('Reminder snoozed for 1 hour');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to handle reminder action.');
      removeTriggeredAlert(reminderId);
    } finally {
      setBusyKey(null);
    }
  };

  if (activeAlerts.length === 0) {
    return null;
  }

  return (
    <aside
      aria-label="Triggered task reminders"
      className="fixed bottom-4 right-4 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      {activeAlerts.map((alert) => {
        const isOverdue = alert.notificationType === 'overdue';
        const isBusy = busyKey?.startsWith(`${alert.reminder.id}:`) ?? false;

        return (
          <div
            key={`${alert.reminder.id}-${alert.deliveredAt}`}
            role="status"
            className={cn(
              'rounded-xl border bg-surface-card p-3.5 shadow-(--shadow-modal)',
              isOverdue ? 'border-status-warning/40' : 'border-border-default',
            )}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div
                  className={cn(
                    'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border',
                    isOverdue
                      ? 'border-status-warning/30 bg-status-warning-subtle text-status-warning'
                      : 'border-accent-primary/30 bg-accent-primary-subtle text-accent-primary',
                  )}
                >
                  {isOverdue ? (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  ) : (
                    <BellRing className="h-3.5 w-3.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-content-main leading-snug wrap-break-word">
                    {alert.notificationTitle}
                  </p>
                  <p className="mt-0.5 text-xs text-content-secondary leading-relaxed">
                    {alert.notificationBody}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void runAction(alert.reminder.id, alert.taskId, 'dismiss')}
                className="rounded p-1 text-content-muted hover:text-content-main hover:bg-surface-hover cursor-pointer shrink-0"
                aria-label="Dismiss reminder"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-2 border-t border-border-subtle">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={() => void runAction(alert.reminder.id, alert.taskId, 'open_task')}
                className="h-7 px-2.5 text-xs"
              >
                <ExternalLink className="h-3 w-3 mr-1" />
                Open
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isBusy}
                onClick={() => void runAction(alert.reminder.id, alert.taskId, 'complete_task')}
                className="h-7 px-2.5 text-xs"
              >
                <Check className="h-3 w-3 mr-1" />
                Complete
              </Button>

              <div className="ml-auto flex items-center gap-1">
                <Clock className="h-3 w-3 text-content-muted mr-0.5" />
                {(
                  [
                    ['snooze_5m', '5m'],
                    ['snooze_15m', '15m'],
                    ['snooze_1h', '1h'],
                  ] as const
                ).map(([action, label]) => (
                  <button
                    key={action}
                    type="button"
                    disabled={isBusy}
                    onClick={() => void runAction(alert.reminder.id, alert.taskId, action)}
                    className="rounded border border-border-default bg-surface-secondary px-1.5 py-0.5 text-[11px] font-medium text-content-secondary hover:text-content-main hover:border-border-hover cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </aside>
  );
}

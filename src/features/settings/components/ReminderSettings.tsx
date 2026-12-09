import {useEffect, useState} from 'react';
import {
  AlarmClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {LoadingIndicator} from '@/components/ui/loading-indicator';
import {SearchInput} from '@/components/ui/search-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  formatReminderLabel,
  formatTriggerTimestamp,
} from '@/features/reminders/components/ReminderConfigSection';
import {useReminderStore} from '@/features/reminders/stores/reminderStore';
import type {ReminderStatus} from '@/features/reminders/types/reminder';
import {taskService} from '@/features/tasks/services/taskService';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {cn} from '@/utils/cn';

function statusDotClass(status: ReminderStatus): string {
  switch (status) {
    case 'scheduled':
      return 'bg-accent-primary';
    case 'snoozed':
      return 'bg-status-warning';
    case 'delivered':
      return 'bg-status-success';
    case 'failed':
      return 'bg-status-danger';
    default:
      return 'bg-content-muted';
  }
}

export function ReminderSettings() {
  const settings = useReminderStore((state) => state.settings);
  const upcoming = useReminderStore((state) => state.upcoming);
  const upcomingLoading = useReminderStore((state) => state.upcomingLoading);
  const history = useReminderStore((state) => state.history);
  const historyTotalCount = useReminderStore((state) => state.historyTotalCount);
  const historyHasMore = useReminderStore((state) => state.historyHasMore);
  const historyLoading = useReminderStore((state) => state.historyLoading);

  const loadSettings = useReminderStore((state) => state.loadSettings);
  const updateSettings = useReminderStore((state) => state.updateSettings);
  const loadUpcoming = useReminderStore((state) => state.loadUpcoming);
  const loadHistory = useReminderStore((state) => state.loadHistory);
  const snoozeReminder = useReminderStore((state) => state.snoozeReminder);
  const dismissReminder = useReminderStore((state) => state.dismissReminder);
  const deleteReminder = useReminderStore((state) => state.deleteReminder);
  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);

  const [upcomingSearch, setUpcomingSearch] = useState('');
  const [upcomingStatus, setUpcomingStatus] = useState<'all' | ReminderStatus>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [historyType, setHistoryType] = useState<string>('all');
  const [busyReminderId, setBusyReminderId] = useState<string | null>(null);

  useEffect(() => {
    if (!settings) {
      void loadSettings();
    }
  }, [settings, loadSettings]);

  useEffect(() => {
    void loadUpcoming({
      status: upcomingStatus === 'all' ? undefined : upcomingStatus,
      search: upcomingSearch.trim() || undefined,
      limit: 100,
    });
  }, [upcomingStatus, upcomingSearch, loadUpcoming]);

  useEffect(() => {
    void loadHistory(
      {
        limit: 20,
        offset: 0,
        notificationType: historyType === 'all' ? undefined : historyType,
        search: historySearch.trim() || undefined,
      },
      false,
    );
  }, [historyType, historySearch, loadHistory]);

  const handleOpenTask = async (taskId: string) => {
    try {
      const task = await taskService.getTask(taskId);
      openTaskPanel(task);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to open task.');
    }
  };

  const handleSnooze = async (id: string, taskId: string, minutes: number, label: string) => {
    setBusyReminderId(id);
    try {
      await snoozeReminder(id, minutes, taskId);
      toast.success(`Snoozed for ${label}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to snooze reminder.');
    } finally {
      setBusyReminderId(null);
    }
  };

  const handleDismiss = async (id: string, taskId: string) => {
    setBusyReminderId(id);
    try {
      await dismissReminder(id, taskId);
      toast.success('Reminder dismissed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to dismiss reminder.');
    } finally {
      setBusyReminderId(null);
    }
  };

  const handleDelete = async (id: string, taskId: string) => {
    setBusyReminderId(id);
    try {
      await deleteReminder(id, taskId);
      toast.success('Reminder removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove reminder.');
    } finally {
      setBusyReminderId(null);
    }
  };

  const handleLoadMoreHistory = () => {
    void loadHistory(
      {
        limit: 20,
        offset: history.length,
        notificationType: historyType === 'all' ? undefined : historyType,
        search: historySearch.trim() || undefined,
      },
      true,
    );
  };

  return (
    <div className="space-y-6">
      {/* Default Reminder Preferences */}
      {settings && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-accent-primary" />
              Default Reminder Timing
            </CardTitle>
            <CardDescription>
              Configure the default anchor time for date-only tasks and your preferred lead offset
              when adding quick reminders.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border-subtle pt-0">
            <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5 pr-4">
                <p className="text-sm font-medium text-content-main">
                  Default Reminder Anchor Time
                </p>
                <p className="text-xs leading-relaxed text-content-secondary">
                  Used as the reference due time when attaching relative reminders to tasks that
                  only have a due date.
                </p>
              </div>
              <Input
                type="time"
                aria-label="Default Reminder Anchor Time"
                value={settings.defaultReminderTime}
                onChange={(e) =>
                  void updateSettings({defaultReminderTime: e.target.value}).then(() =>
                    toast.success('Default reminder time updated'),
                  )
                }
                className="w-36 tabular-nums shrink-0"
              />
            </div>

            <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5 pr-4">
                <p className="text-sm font-medium text-content-main">Default Reminder Lead Time</p>
                <p className="text-xs leading-relaxed text-content-secondary">
                  Preferred offset used for default reminder shortcuts.
                </p>
              </div>
              <Select
                value={String(settings.defaultLeadMinutes)}
                onValueChange={(value) =>
                  void updateSettings({defaultLeadMinutes: Number(value)}).then(() =>
                    toast.success('Default lead time updated'),
                  )
                }
              >
                <SelectTrigger className="w-48" aria-label="Default Reminder Lead Time">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">At due time</SelectItem>
                  <SelectItem value="5">5 minutes before</SelectItem>
                  <SelectItem value="10">10 minutes before</SelectItem>
                  <SelectItem value="15">15 minutes before</SelectItem>
                  <SelectItem value="30">30 minutes before</SelectItem>
                  <SelectItem value="60">1 hour before</SelectItem>
                  <SelectItem value="1440">1 day before</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Upcoming & Active Reminders */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <AlarmClock className="h-4 w-4 text-accent-primary" />
              Upcoming & Active Reminders
            </CardTitle>
            <CardDescription>
              Inspect, snooze, dismiss, or jump directly to any task with scheduled reminders.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={upcomingLoading}
            onClick={() =>
              void loadUpcoming({
                status: upcomingStatus === 'all' ? undefined : upcomingStatus,
                search: upcomingSearch.trim() || undefined,
                limit: 100,
              })
            }
          >
            <RefreshCw className={cn('h-3.5 w-3.5', upcomingLoading && 'animate-spin')} />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput
              placeholder="Search upcoming reminders by task title..."
              value={upcomingSearch}
              onChange={(e) => setUpcomingSearch(e.target.value)}
              onClear={() => setUpcomingSearch('')}
              containerClassName="flex-1"
            />
            <Select
              value={upcomingStatus}
              onValueChange={(value) => setUpcomingStatus(value as 'all' | ReminderStatus)}
            >
              <SelectTrigger className="w-full sm:w-44" aria-label="Filter upcoming status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All active</SelectItem>
                <SelectItem value="scheduled">Scheduled</SelectItem>
                <SelectItem value="snoozed">Snoozed</SelectItem>
                <SelectItem value="delivered">Delivered</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {upcomingLoading && upcoming.length === 0 ? (
            <LoadingIndicator label="Loading upcoming reminders..." />
          ) : upcoming.length === 0 ? (
            <div className="rounded-lg border border-border-default bg-surface-secondary/40 px-4 py-6 text-center text-xs text-content-muted">
              No reminders match your current filter.
            </div>
          ) : (
            <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-secondary/30">
              {upcoming.map((item) => {
                const isBusy = busyReminderId === item.reminder.id;
                const label = formatReminderLabel(
                  item.reminder.reminderType,
                  item.reminder.relativeOffsetMinutes,
                  item.reminder.triggerAt,
                );
                return (
                  <div
                    key={item.reminder.id}
                    className="flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'h-2 w-2 shrink-0 rounded-full',
                            statusDotClass(item.reminder.status),
                          )}
                          aria-hidden="true"
                        />
                        <p className="truncate text-sm font-medium text-content-main">
                          {item.taskTitle}
                        </p>
                        {item.isRecurring && (
                          <span className="rounded-md border border-border-default bg-surface-card px-1.5 py-0.5 text-[11px] font-medium text-content-secondary">
                            Recurring
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-content-secondary tabular-nums">
                        {label} · Fires {formatTriggerTimestamp(item.reminder.triggerAt)} · Status:{' '}
                        <span className="capitalize">{item.reminder.status}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => void handleOpenTask(item.reminder.taskId)}
                      >
                        <ExternalLink className="h-3 w-3 mr-1" />
                        Open
                      </Button>
                      {(
                        [
                          [5, '5m'],
                          [15, '15m'],
                          [60, '1h'],
                        ] as const
                      ).map(([mins, shortLabel]) => (
                        <button
                          key={shortLabel}
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleSnooze(
                              item.reminder.id,
                              item.reminder.taskId,
                              mins,
                              shortLabel,
                            )
                          }
                          className="rounded-md border border-border-default bg-surface-card px-2 py-1 text-[11px] font-medium text-content-secondary hover:border-border-hover hover:text-content-main cursor-pointer disabled:opacity-50"
                        >
                          +{shortLabel}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDismiss(item.reminder.id, item.reminder.taskId)}
                        className="rounded-md border border-border-default bg-surface-card p-1 text-content-muted hover:text-content-main cursor-pointer disabled:opacity-50"
                        title="Dismiss reminder"
                        aria-label="Dismiss reminder"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(item.reminder.id, item.reminder.taskId)}
                        className="rounded-md border border-border-default bg-surface-card p-1 text-content-muted hover:text-status-danger cursor-pointer disabled:opacity-50"
                        title="Delete reminder"
                        aria-label="Delete reminder"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Notification History */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <History className="h-4 w-4 text-accent-primary" />
              Notification History
            </CardTitle>
            <CardDescription>
              Local log of delivered desktop notifications and quick actions taken.
            </CardDescription>
          </div>
          <span className="text-xs font-medium text-content-muted tabular-nums">
            {historyTotalCount} {historyTotalCount === 1 ? 'entry' : 'entries'}
          </span>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput
              placeholder="Search notification history..."
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              onClear={() => setHistorySearch('')}
              containerClassName="flex-1"
            />
            <Select value={historyType} onValueChange={setHistoryType}>
              <SelectTrigger className="w-full sm:w-44" aria-label="Filter history type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="before_due">Before due</SelectItem>
                <SelectItem value="at_due">At due</SelectItem>
                <SelectItem value="after_due">After due</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
                <SelectItem value="absolute">Custom date & time</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {historyLoading && history.length === 0 ? (
            <LoadingIndicator label="Loading notification history..." />
          ) : history.length === 0 ? (
            <div className="rounded-lg border border-border-default bg-surface-secondary/40 px-4 py-6 text-center text-xs text-content-muted">
              No delivered notifications logged yet.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-secondary/30">
                {history.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-col gap-1.5 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-content-main truncate">
                          {entry.title}
                        </p>
                        <span className="rounded-md border border-border-default bg-surface-card px-1.5 py-0.5 text-[11px] text-content-secondary">
                          {entry.notificationType.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-content-secondary">{entry.body}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs text-content-muted tabular-nums">
                      {entry.actionTaken && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-accent-secondary/25 bg-accent-secondary-subtle px-1.5 py-0.5 text-[11px] font-medium text-accent-secondary">
                          <CheckCircle2 className="h-3 w-3" />
                          {entry.actionTaken}
                        </span>
                      )}
                      <span>{formatTriggerTimestamp(entry.deliveredAt)}</span>
                    </div>
                  </div>
                ))}
              </div>

              {historyHasMore && (
                <div className="flex justify-center">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={historyLoading}
                    onClick={handleLoadMoreHistory}
                  >
                    {historyLoading ? 'Loading...' : 'Load More History'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

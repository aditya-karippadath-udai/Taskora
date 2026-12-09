import {useEffect, useState} from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  MoonStar,
  PauseCircle,
  PlayCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {toast} from 'sonner';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {LoadingIndicator} from '@/components/ui/loading-indicator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Switch} from '@/components/ui/switch';
import {formatTriggerTimestamp} from '@/features/reminders/components/ReminderConfigSection';
import {useReminderStore} from '@/features/reminders/stores/reminderStore';
import type {
  MissedReminderPolicy,
  UpdateNotificationSettingsInput,
} from '@/features/reminders/types/notification';
import {cn} from '@/utils/cn';

const WEEKDAYS: {value: number; label: string}[] = [
  {value: 1, label: 'Mon'},
  {value: 2, label: 'Tue'},
  {value: 3, label: 'Wed'},
  {value: 4, label: 'Thu'},
  {value: 5, label: 'Fri'},
  {value: 6, label: 'Sat'},
  {value: 7, label: 'Sun'},
];

function SettingRow({
  title,
  description,
  control,
}: {
  title: string;
  description: string;
  control: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5 pr-4">
        <p className="text-sm font-medium text-content-main">{title}</p>
        <p className="text-xs leading-relaxed text-content-secondary">{description}</p>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

export function NotificationSettings() {
  const settings = useReminderStore((state) => state.settings);
  const settingsLoading = useReminderStore((state) => state.settingsLoading);
  const permissionStatus = useReminderStore((state) => state.permissionStatus);
  const loadSettings = useReminderStore((state) => state.loadSettings);
  const updateSettings = useReminderStore((state) => state.updateSettings);
  const pauseNotifications = useReminderStore((state) => state.pauseNotifications);
  const resumeNotifications = useReminderStore((state) => state.resumeNotifications);
  const requestPermission = useReminderStore((state) => state.requestPermission);
  const testNotification = useReminderStore((state) => state.testNotification);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [overdueIntervalDraft, setOverdueIntervalDraft] = useState('60');
  const [overdueMaxDraft, setOverdueMaxDraft] = useState('3');
  const [latenessDraft, setLatenessDraft] = useState('120');

  useEffect(() => {
    if (!settings) {
      void loadSettings();
    }
    if (!permissionStatus) {
      void requestPermission().catch(() => {
        // Ignore initial permission check failure
      });
    }
  }, [settings, permissionStatus, loadSettings, requestPermission]);

  useEffect(() => {
    if (!settings) return;
    setOverdueIntervalDraft(String(settings.overdueRepeatIntervalMinutes));
    setOverdueMaxDraft(String(settings.overdueMaxRepeats));
    setLatenessDraft(String(settings.maxAcceptableLatenessMinutes));
  }, [settings]);

  const patchSettings = async (patch: UpdateNotificationSettingsInput, successMessage?: string) => {
    try {
      await updateSettings(patch);
      if (successMessage) {
        toast.success(successMessage);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save notification settings.');
    }
  };

  const handlePause = async (durationMinutes: number | null, label: string) => {
    setBusyAction('pause');
    try {
      await pauseNotifications(durationMinutes);
      toast.success(`Notifications paused (${label})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to pause notifications.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResume = async () => {
    setBusyAction('resume');
    try {
      await resumeNotifications();
      toast.success('Notifications resumed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to resume notifications.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePermissionRequest = async () => {
    setBusyAction('permission');
    try {
      const status = await requestPermission();
      toast.info(status.note);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to check notification permission.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestNotification = async () => {
    setBusyAction('test');
    try {
      const status = await testNotification();
      if (status.granted) {
        toast.success('Test notification dispatched');
      } else {
        toast.info(status.note);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send test notification.');
    } finally {
      setBusyAction(null);
    }
  };

  const toggleQuietDay = async (day: number) => {
    if (!settings) return;
    const exists = settings.quietHoursDays.includes(day);
    const nextDays = exists
      ? settings.quietHoursDays.filter((d) => d !== day)
      : [...settings.quietHoursDays, day].sort((a, b) => a - b);
    await patchSettings({quietHoursDays: nextDays});
  };

  const commitOverdueConfig = async () => {
    if (!settings) return;
    const interval = Number(overdueIntervalDraft);
    const maxRepeats = Number(overdueMaxDraft);
    if (!Number.isFinite(interval) || interval < 5 || interval > 10080) {
      toast.error('Overdue repeat interval must be between 5 and 10080 minutes.');
      setOverdueIntervalDraft(String(settings.overdueRepeatIntervalMinutes));
      return;
    }
    if (!Number.isFinite(maxRepeats) || maxRepeats < 0 || maxRepeats > 50) {
      toast.error('Max overdue repeats must be between 0 and 50.');
      setOverdueMaxDraft(String(settings.overdueMaxRepeats));
      return;
    }
    await patchSettings(
      {
        overdueRepeatIntervalMinutes: Math.trunc(interval),
        overdueMaxRepeats: Math.trunc(maxRepeats),
      },
      'Overdue alert schedule updated',
    );
  };

  const commitLatenessConfig = async () => {
    if (!settings) return;
    const lateness = Number(latenessDraft);
    if (!Number.isFinite(lateness) || lateness < 1 || lateness > 43200) {
      toast.error('Max acceptable lateness must be between 1 and 43200 minutes.');
      setLatenessDraft(String(settings.maxAcceptableLatenessMinutes));
      return;
    }
    await patchSettings(
      {maxAcceptableLatenessMinutes: Math.trunc(lateness)},
      'Missed reminder lateness threshold updated',
    );
  };

  if (!settings && settingsLoading) {
    return (
      <Card>
        <CardContent className="py-8">
          <LoadingIndicator label="Loading notification settings..." />
        </CardContent>
      </Card>
    );
  }

  if (!settings) {
    return null;
  }

  const isPaused = settings.notificationsPaused;

  return (
    <div className="space-y-6">
      {/* Pause / Resume Banner */}
      <Card
        className={cn(
          isPaused ? 'border-status-warning/40 bg-status-warning-subtle/30' : undefined,
        )}
      >
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={cn(
                'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border',
                isPaused
                  ? 'border-status-warning/30 bg-status-warning-subtle text-status-warning'
                  : 'border-accent-primary/30 bg-accent-primary-subtle text-accent-primary',
              )}
            >
              {isPaused ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-content-main">
                  {isPaused ? 'Notifications are paused' : 'Reminder delivery is active'}
                </p>
                <Badge variant={isPaused ? 'warning' : 'success'}>
                  {isPaused ? 'Paused' : 'Active'}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-content-secondary">
                {isPaused
                  ? settings.notificationsPausedUntil
                    ? `Alerts suppressed until ${formatTriggerTimestamp(settings.notificationsPausedUntil)}.`
                    : 'All task and overdue alerts are paused until you resume them.'
                  : 'Temporarily silence all desktop reminder popups without losing scheduled reminders.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isPaused ? (
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={busyAction !== null}
                onClick={() => void handleResume()}
              >
                <PlayCircle className="h-3.5 w-3.5 mr-1" />
                Resume Notifications
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busyAction !== null}
                  onClick={() => void handlePause(30, '30m')}
                >
                  <PauseCircle className="h-3.5 w-3.5 mr-1" />
                  Pause 30m
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busyAction !== null}
                  onClick={() => void handlePause(60, '1h')}
                >
                  1h
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busyAction !== null}
                  onClick={() => void handlePause(240, '4h')}
                >
                  4h
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busyAction !== null}
                  onClick={() => void handlePause(null, 'indefinite')}
                >
                  Indefinite
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Core Notification Controls */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-accent-primary" />
            Desktop Notifications & Privacy
          </CardTitle>
          <CardDescription>
            Choose which reminder categories trigger native desktop notifications and how much task
            detail appears in OS banners.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border-subtle pt-0">
          <SettingRow
            title="Enable Desktop Notifications"
            description="Master switch for delivering scheduled task and recurring reminders."
            control={
              <Switch
                checked={settings.enabled}
                onCheckedChange={(checked) => void patchSettings({enabled: checked})}
                aria-label="Enable Desktop Notifications"
              />
            }
          />
          <SettingRow
            title="Task Reminders"
            description="Deliver reminders attached to individual one-time tasks."
            control={
              <Switch
                checked={settings.taskRemindersEnabled}
                disabled={!settings.enabled}
                onCheckedChange={(checked) => void patchSettings({taskRemindersEnabled: checked})}
                aria-label="Task Reminders"
              />
            }
          />
          <SettingRow
            title="Recurring Task Reminders"
            description="Deliver reminders generated for recurring task occurrences."
            control={
              <Switch
                checked={settings.recurringRemindersEnabled}
                disabled={!settings.enabled}
                onCheckedChange={(checked) =>
                  void patchSettings({recurringRemindersEnabled: checked})
                }
                aria-label="Recurring Task Reminders"
              />
            }
          />
          <SettingRow
            title="Overdue Task Reminders"
            description="Trigger notifications when a scheduled task passes its due time without completion."
            control={
              <Switch
                checked={settings.overdueRemindersEnabled}
                disabled={!settings.enabled}
                onCheckedChange={(checked) =>
                  void patchSettings({overdueRemindersEnabled: checked})
                }
                aria-label="Overdue Task Reminders"
              />
            }
          />
          <SettingRow
            title="Notification Sound"
            description="Request desktop alert sound when supported by your Ubuntu or Windows notification center."
            control={
              <Switch
                checked={settings.soundEnabled}
                disabled={!settings.enabled}
                onCheckedChange={(checked) => void patchSettings({soundEnabled: checked})}
                aria-label="Notification Sound"
              />
            }
          />
          <SettingRow
            title="Show Task Details in Notifications"
            description="Include task titles, due times, and priority in OS banners. Turn off for private lock-screen alerts."
            control={
              <Switch
                checked={settings.showTaskDetailsInNotifications}
                onCheckedChange={(checked) =>
                  void patchSettings({showTaskDetailsInNotifications: checked})
                }
                aria-label="Show Task Details in Notifications"
              />
            }
          />
          <SettingRow
            title="OS Notification Permission & Test"
            description={
              permissionStatus?.note ??
              'Verify operating system notification authorization and send a sample alert.'
            }
            control={
              <div className="flex flex-wrap items-center gap-2">
                {permissionStatus && (
                  <Badge variant={permissionStatus.granted ? 'success' : 'neutral'}>
                    <CheckCircle2 className="h-3 w-3" />
                    {permissionStatus.state}
                  </Badge>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busyAction !== null}
                  onClick={() => void handlePermissionRequest()}
                >
                  <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                  Request Permission
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={busyAction !== null}
                  onClick={() => void handleTestNotification()}
                >
                  <Send className="h-3.5 w-3.5 mr-1" />
                  Send Test
                </Button>
              </div>
            }
          />
        </CardContent>
      </Card>

      {/* Quiet Hours, Overdue & Missed Policy */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MoonStar className="h-4 w-4 text-accent-primary" />
            Quiet Hours & Missed Reminder Handling
          </CardTitle>
          <CardDescription>
            Control off-hours silencing, overdue repeat frequency, and how Taskora catches up when
            the desktop wakes from sleep.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border-subtle pt-0">
          <SettingRow
            title="Enable Quiet Hours"
            description="Suppress non-emergency reminder popups during your configured rest window."
            control={
              <Switch
                checked={settings.quietHoursEnabled}
                onCheckedChange={(checked) => void patchSettings({quietHoursEnabled: checked})}
                aria-label="Enable Quiet Hours"
              />
            }
          />
          <SettingRow
            title="Quiet Hours Window"
            description="Supports overnight spans such as 22:00 to 08:00 in your local timezone."
            control={
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="time"
                  aria-label="Quiet hours start"
                  value={settings.quietHoursStart}
                  disabled={!settings.quietHoursEnabled}
                  onChange={(e) => void patchSettings({quietHoursStart: e.target.value})}
                  className="w-32 tabular-nums"
                />
                <span className="text-xs text-content-muted">to</span>
                <Input
                  type="time"
                  aria-label="Quiet hours end"
                  value={settings.quietHoursEnd}
                  disabled={!settings.quietHoursEnabled}
                  onChange={(e) => void patchSettings({quietHoursEnd: e.target.value})}
                  className="w-32 tabular-nums"
                />
              </div>
            }
          />
          <SettingRow
            title="Quiet Hours Active Days"
            description="Choose which days of the week enforce quiet hours."
            control={
              <div className="flex flex-wrap items-center gap-1">
                {WEEKDAYS.map((day) => {
                  const active = settings.quietHoursDays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      disabled={!settings.quietHoursEnabled}
                      onClick={() => void toggleQuietDay(day.value)}
                      className={cn(
                        'rounded-md border px-2 py-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
                        active
                          ? 'border-accent-primary bg-accent-primary-subtle text-accent-primary'
                          : 'border-border-default bg-surface-secondary text-content-secondary hover:text-content-main',
                      )}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            }
          />
          <SettingRow
            title="Defer Reminders Until Quiet Hours End"
            description="When enabled, reminders triggered during quiet hours automatically reschedule for the end of the quiet window."
            control={
              <Switch
                checked={settings.quietHoursDeferUntilEnd}
                disabled={!settings.quietHoursEnabled}
                onCheckedChange={(checked) =>
                  void patchSettings({quietHoursDeferUntilEnd: checked})
                }
                aria-label="Defer Reminders Until Quiet Hours End"
              />
            }
          />
          <SettingRow
            title="Overdue Repetition Policy"
            description="Interval (minutes) and maximum follow-up repeats for uncompleted overdue reminders."
            control={
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-content-muted">Every</span>
                  <Input
                    type="number"
                    min={5}
                    max={10080}
                    aria-label="Overdue repeat interval minutes"
                    value={overdueIntervalDraft}
                    onChange={(e) => setOverdueIntervalDraft(e.target.value)}
                    className="w-20 tabular-nums"
                  />
                  <span className="text-xs text-content-muted">m</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-content-muted">Max</span>
                  <Input
                    type="number"
                    min={0}
                    max={50}
                    aria-label="Max overdue repeats"
                    value={overdueMaxDraft}
                    onChange={(e) => setOverdueMaxDraft(e.target.value)}
                    className="w-16 tabular-nums"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void commitOverdueConfig()}
                >
                  Save
                </Button>
              </div>
            }
          />
          <SettingRow
            title="Missed Reminder Policy"
            description="Decide how reminders missed while offline or asleep are handled when Taskora starts."
            control={
              <Select
                value={settings.missedReminderPolicy}
                onValueChange={(value) =>
                  void patchSettings(
                    {missedReminderPolicy: value as MissedReminderPolicy},
                    'Missed reminder policy updated',
                  )
                }
              >
                <SelectTrigger className="w-52" aria-label="Missed Reminder Policy">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="deliver_immediately">Deliver immediately</SelectItem>
                  <SelectItem value="skip_stale">Skip stale reminders</SelectItem>
                  <SelectItem value="digest">Deliver in catch-up batch</SelectItem>
                </SelectContent>
              </Select>
            }
          />
          <SettingRow
            title="Stale Lateness Threshold (Minutes)"
            description="When skipping stale reminders, alerts older than this threshold are automatically cancelled."
            control={
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={1}
                  max={43200}
                  aria-label="Max acceptable lateness minutes"
                  value={latenessDraft}
                  onChange={(e) => setLatenessDraft(e.target.value)}
                  className="w-24 tabular-nums"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void commitLatenessConfig()}
                >
                  Save
                </Button>
              </div>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}

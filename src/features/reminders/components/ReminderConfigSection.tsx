import {useEffect, useMemo, useState} from 'react';
import {
  AlarmClock,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Switch} from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {useReminderStore} from '@/features/reminders/stores/reminderStore';
import type {Reminder, ReminderTemplate, ReminderType} from '@/features/reminders/types/reminder';
import {cn} from '@/utils/cn';

const EMPTY_REMINDERS: Reminder[] = [];

type CustomUnit = 'minutes' | 'hours' | 'days';

export function formatOffsetText(minutes: number): string {
  if (minutes >= 1440 && minutes % 1440 === 0) {
    const days = minutes / 1440;
    return `${days} day${days === 1 ? '' : 's'}`;
  }
  if (minutes >= 60 && minutes % 60 === 0) {
    const hrs = minutes / 60;
    return `${hrs} hour${hrs === 1 ? '' : 's'}`;
  }
  return `${minutes} min`;
}

export function formatTriggerTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    return iso;
  }
  return dt.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatReminderLabel(
  reminderType: ReminderType,
  relativeOffsetMinutes: number | null,
  triggerAt?: string | null,
): string {
  if (reminderType === 'at_due') {
    return 'At due time';
  }
  if (reminderType === 'before_due') {
    return `${formatOffsetText(relativeOffsetMinutes ?? 10)} before due`;
  }
  if (reminderType === 'after_due') {
    return `${formatOffsetText(relativeOffsetMinutes ?? 15)} after due`;
  }
  if (reminderType === 'overdue') {
    const offset = relativeOffsetMinutes ?? 15;
    return offset === 0 ? 'When overdue' : `Overdue (+${formatOffsetText(offset)})`;
  }
  return triggerAt ? formatTriggerTimestamp(triggerAt) : 'Custom date & time';
}

function toUtcIsoFromLocalInputs(dateStr: string, timeStr: string): string | null {
  if (!dateStr || !timeStr) return null;
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeStr);
  if (!dateMatch || !timeMatch) return null;
  const local = new Date(
    Number(dateMatch[1]),
    Number(dateMatch[2]) - 1,
    Number(dateMatch[3]),
    Number(timeMatch[1]),
    Number(timeMatch[2]),
    0,
    0,
  );
  if (Number.isNaN(local.getTime())) return null;
  return local.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function statusDotClass(status: Reminder['status']): string {
  switch (status) {
    case 'scheduled':
      return 'bg-accent-primary';
    case 'snoozed':
      return 'bg-status-warning';
    case 'delivered':
      return 'bg-status-success';
    case 'failed':
      return 'bg-status-danger';
    case 'dismissed':
    case 'cancelled':
    default:
      return 'bg-content-muted';
  }
}

function statusLabelText(status: Reminder['status']): string {
  switch (status) {
    case 'scheduled':
      return 'Scheduled';
    case 'snoozed':
      return 'Snoozed';
    case 'delivered':
      return 'Delivered';
    case 'dismissed':
      return 'Dismissed';
    case 'cancelled':
      return 'Cancelled';
    case 'failed':
      return 'Failed';
  }
}

interface DraftReminderSectionProps {
  mode: 'draft';
  templates: ReminderTemplate[];
  onChange: (next: ReminderTemplate[]) => void;
  dueDate?: string | null;
  dueTime?: string | null;
  allowRelativeWithoutDueDate?: boolean;
  compact?: boolean;
  label?: string;
}

interface TaskReminderSectionProps {
  mode: 'task';
  taskId: string;
  dueDate?: string | null;
  dueTime?: string | null;
  taskCompleted?: boolean;
  compact?: boolean;
  label?: string;
}

export type ReminderConfigSectionProps = DraftReminderSectionProps | TaskReminderSectionProps;

export function ReminderConfigSection(props: ReminderConfigSectionProps) {
  const settings = useReminderStore((s) => s.settings);
  const loadSettings = useReminderStore((s) => s.loadSettings);
  const taskId = props.mode === 'task' ? props.taskId : null;
  const persistedReminders = useReminderStore((s) =>
    taskId ? (s.taskRemindersByTaskId[taskId] ?? EMPTY_REMINDERS) : EMPTY_REMINDERS,
  );
  const loadTaskReminders = useReminderStore((s) => s.loadTaskReminders);
  const createReminder = useReminderStore((s) => s.createReminder);
  const updateReminder = useReminderStore((s) => s.updateReminder);
  const deleteReminder = useReminderStore((s) => s.deleteReminder);
  const snoozeReminder = useReminderStore((s) => s.snoozeReminder);
  const dismissReminder = useReminderStore((s) => s.dismissReminder);

  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customKind, setCustomKind] = useState<'relative' | 'absolute'>('relative');
  const [relType, setRelType] = useState<ReminderType>('before_due');
  const [relAmount, setRelAmount] = useState('15');
  const [relUnit, setRelUnit] = useState<CustomUnit>('minutes');
  const [absDate, setAbsDate] = useState('');
  const [absTime, setAbsTime] = useState('09:00');
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!settings) {
      void loadSettings();
    }
  }, [settings, loadSettings]);

  useEffect(() => {
    if (props.mode === 'task' && props.taskId) {
      void loadTaskReminders(props.taskId);
    }
  }, [props.mode, props.mode === 'task' ? props.taskId : null, loadTaskReminders]);

  const allowRelative =
    props.mode === 'draft'
      ? Boolean(props.allowRelativeWithoutDueDate || props.dueDate?.trim())
      : Boolean(props.dueDate?.trim());

  const defaultReminderTime = settings?.defaultReminderTime ?? '09:00';
  const showDefaultTimeHint = Boolean(props.dueDate?.trim() && !props.dueTime?.trim());

  const visiblePersisted = useMemo(
    () =>
      persistedReminders.filter((r) =>
        props.mode === 'task' && props.taskCompleted ? true : r.status !== 'cancelled',
      ),
    [persistedReminders, props.mode, props.mode === 'task' ? props.taskCompleted : false],
  );

  const handleAddTemplateOrReminder = async (tpl: ReminderTemplate) => {
    setError(null);
    if (tpl.reminderType !== 'absolute' && !allowRelative) {
      setError('Set a due date first for relative reminders, or add a specific date & time.');
      return;
    }

    if (props.mode === 'draft') {
      const exists = props.templates.some((existing) => {
        if (tpl.reminderType === 'absolute') {
          return existing.reminderType === 'absolute' && existing.triggerAt === tpl.triggerAt;
        }
        return (
          existing.reminderType === tpl.reminderType &&
          (existing.relativeOffsetMinutes ?? null) === (tpl.relativeOffsetMinutes ?? null)
        );
      });
      if (exists) {
        setError('This reminder is already added.');
        return;
      }
      props.onChange([...props.templates, tpl]);
      return;
    }

    setBusyId('creating');
    try {
      await createReminder({
        taskId: props.taskId,
        reminderType: tpl.reminderType,
        relativeOffsetMinutes: tpl.relativeOffsetMinutes,
        triggerAt: tpl.triggerAt,
        isEnabled: tpl.isEnabled,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add reminder.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitCustom = async () => {
    setError(null);
    if (customKind === 'absolute') {
      const iso = toUtcIsoFromLocalInputs(absDate, absTime);
      if (!iso) {
        setError('Select both a valid date and time for the custom reminder.');
        return;
      }
      await handleAddTemplateOrReminder({
        reminderType: 'absolute',
        relativeOffsetMinutes: null,
        triggerAt: iso,
        isEnabled: true,
      });
      setShowCustomForm(false);
      return;
    }

    if (relType === 'at_due') {
      await handleAddTemplateOrReminder({
        reminderType: 'at_due',
        relativeOffsetMinutes: 0,
        triggerAt: null,
        isEnabled: true,
      });
      setShowCustomForm(false);
      return;
    }

    const parsedNum = Number.parseInt(relAmount, 10);
    if (Number.isNaN(parsedNum) || parsedNum < (relType === 'overdue' ? 0 : 1)) {
      setError('Enter a positive offset value.');
      return;
    }
    const multiplier = relUnit === 'days' ? 1440 : relUnit === 'hours' ? 60 : 1;
    const totalMinutes = parsedNum * multiplier;
    if (totalMinutes > 525_600) {
      setError('Offset cannot exceed 1 year.');
      return;
    }

    await handleAddTemplateOrReminder({
      reminderType: relType,
      relativeOffsetMinutes: totalMinutes,
      triggerAt: null,
      isEnabled: true,
    });
    setShowCustomForm(false);
  };

  const quickPresets: Array<{label: string; tpl: ReminderTemplate}> = [
    {
      label: 'At due time',
      tpl: {reminderType: 'at_due', relativeOffsetMinutes: 0, triggerAt: null, isEnabled: true},
    },
    {
      label: '10m before',
      tpl: {
        reminderType: 'before_due',
        relativeOffsetMinutes: 10,
        triggerAt: null,
        isEnabled: true,
      },
    },
    {
      label: '30m before',
      tpl: {
        reminderType: 'before_due',
        relativeOffsetMinutes: 30,
        triggerAt: null,
        isEnabled: true,
      },
    },
    {
      label: '1h before',
      tpl: {
        reminderType: 'before_due',
        relativeOffsetMinutes: 60,
        triggerAt: null,
        isEnabled: true,
      },
    },
    {
      label: '1d before',
      tpl: {
        reminderType: 'before_due',
        relativeOffsetMinutes: 1440,
        triggerAt: null,
        isEnabled: true,
      },
    },
    {
      label: 'Overdue (+15m)',
      tpl: {
        reminderType: 'overdue',
        relativeOffsetMinutes: 15,
        triggerAt: null,
        isEnabled: true,
      },
    },
  ];

  const isTaskCompleted = props.mode === 'task' && Boolean(props.taskCompleted);

  return (
    <div
      className={cn(
        'rounded-lg border border-border-default bg-surface-card',
        props.compact ? 'p-3 space-y-2.5' : 'p-3.5 space-y-3',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Bell className="h-3.5 w-3.5 text-content-secondary" />
          <span className="text-xs font-medium text-content-main">
            {props.label ?? 'Reminders'}
          </span>
          {showDefaultTimeHint && (
            <span className="text-[11px] text-content-muted tabular-nums">
              · anchor {defaultReminderTime}
            </span>
          )}
        </div>

        {!isTaskCompleted && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => {
              setError(null);
              if (!absDate && props.dueDate) {
                setAbsDate(props.dueDate);
              }
              if (props.dueTime) {
                setAbsTime(props.dueTime);
              }
              setShowCustomForm((v) => !v);
            }}
          >
            {showCustomForm ? (
              <>
                <X className="h-3 w-3 mr-1" />
                Close
              </>
            ) : (
              <>
                <Plus className="h-3 w-3 mr-1" />
                Custom
              </>
            )}
          </Button>
        )}
      </div>

      {!isTaskCompleted && (
        <div className="flex flex-wrap gap-1.5">
          {quickPresets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={busyId === 'creating'}
              onClick={() => void handleAddTemplateOrReminder(preset.tpl)}
              className={cn(
                'rounded-md border border-border-default bg-surface-secondary px-2 py-1 text-[11px] font-medium text-content-secondary transition-colors cursor-pointer',
                'hover:border-border-hover hover:text-content-main disabled:opacity-50',
              )}
            >
              + {preset.label}
            </button>
          ))}
        </div>
      )}

      {showCustomForm && !isTaskCompleted && (
        <div className="rounded-md border border-border-subtle bg-surface-secondary p-2.5 space-y-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomKind('relative')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                customKind === 'relative'
                  ? 'bg-surface-card text-content-main border border-border-default'
                  : 'text-content-secondary hover:text-content-main',
              )}
            >
              Relative to due date
            </button>
            <button
              type="button"
              onClick={() => setCustomKind('absolute')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                customKind === 'absolute'
                  ? 'bg-surface-card text-content-main border border-border-default'
                  : 'text-content-secondary hover:text-content-main',
              )}
            >
              Specific date & time
            </button>
          </div>

          {customKind === 'relative' ? (
            <div className="flex flex-wrap items-center gap-2">
              <Select value={relType} onValueChange={(val) => setRelType(val as ReminderType)}>
                <SelectTrigger className="h-8 w-36 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="before_due">Before due</SelectItem>
                  <SelectItem value="at_due">At due time</SelectItem>
                  <SelectItem value="after_due">After due</SelectItem>
                  <SelectItem value="overdue">When overdue</SelectItem>
                </SelectContent>
              </Select>

              {relType !== 'at_due' && (
                <>
                  <Input
                    type="number"
                    min={relType === 'overdue' ? 0 : 1}
                    max={525600}
                    value={relAmount}
                    onChange={(e) => setRelAmount(e.target.value)}
                    className="h-8 w-20 text-xs font-mono"
                    aria-label="Reminder offset amount"
                  />
                  <Select value={relUnit} onValueChange={(val) => setRelUnit(val as CustomUnit)}>
                    <SelectTrigger className="h-8 w-28 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="minutes">Minutes</SelectItem>
                      <SelectItem value="hours">Hours</SelectItem>
                      <SelectItem value="days">Days</SelectItem>
                    </SelectContent>
                  </Select>
                </>
              )}

              <Button
                type="button"
                variant="primary"
                size="sm"
                className="h-8 text-xs ml-auto"
                onClick={() => void handleSubmitCustom()}
              >
                Add Reminder
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                value={absDate}
                onChange={(e) => setAbsDate(e.target.value)}
                className="h-8 w-36 text-xs font-mono"
                aria-label="Custom reminder date"
              />
              <Input
                type="time"
                value={absTime}
                onChange={(e) => setAbsTime(e.target.value)}
                className="h-8 w-28 text-xs font-mono"
                aria-label="Custom reminder time"
              />
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="h-8 text-xs ml-auto"
                onClick={() => void handleSubmitCustom()}
              >
                Add Reminder
              </Button>
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="rounded-md border border-status-danger/30 bg-status-danger-subtle px-2.5 py-1.5 text-xs text-status-danger">
          {error}
        </p>
      )}

      {props.mode === 'draft' ? (
        props.templates.length === 0 ? (
          <p className="text-[11px] text-content-muted">
            No reminders added yet. Choose a preset above or set a custom time.
          </p>
        ) : (
          <div className="space-y-1.5">
            {props.templates.map((tpl, index) => (
              <div
                key={`${tpl.reminderType}-${tpl.relativeOffsetMinutes ?? ''}-${tpl.triggerAt ?? ''}-${index}`}
                className="flex items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface-secondary px-2.5 py-1.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlarmClock className="h-3.5 w-3.5 text-accent-primary shrink-0" />
                  <span className="text-xs text-content-main truncate">
                    {formatReminderLabel(
                      tpl.reminderType,
                      tpl.relativeOffsetMinutes,
                      tpl.triggerAt,
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Switch
                    checked={tpl.isEnabled}
                    onCheckedChange={(checked) => {
                      const next = props.templates.map((item, idx) =>
                        idx === index ? {...item, isEnabled: checked} : item,
                      );
                      props.onChange(next);
                    }}
                    aria-label="Toggle draft reminder"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      props.onChange(props.templates.filter((_, idx) => idx !== index));
                    }}
                    className="rounded p-1 text-content-muted hover:text-status-danger hover:bg-surface-hover cursor-pointer"
                    aria-label="Remove reminder"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : visiblePersisted.length === 0 ? (
        <p className="text-[11px] text-content-muted">
          No active reminders configured for this task.
        </p>
      ) : (
        <div className="space-y-1.5">
          {visiblePersisted.map((rem) => {
            const canSnoozeOrDismiss =
              !isTaskCompleted &&
              (rem.status === 'scheduled' ||
                rem.status === 'snoozed' ||
                rem.status === 'delivered');
            const isBusy = busyId === rem.id;
            return (
              <div
                key={rem.id}
                className="rounded-md border border-border-subtle bg-surface-secondary px-2.5 py-2 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full shrink-0',
                          statusDotClass(rem.status),
                        )}
                      />
                      <span className="text-xs font-medium text-content-main truncate">
                        {formatReminderLabel(
                          rem.reminderType,
                          rem.relativeOffsetMinutes,
                          rem.triggerAt,
                        )}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-content-muted tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatTriggerTimestamp(rem.triggerAt)}
                      </span>
                      <span>· {statusLabelText(rem.status)}</span>
                      {rem.repeatCount > 0 && <span>· Repeat #{rem.repeatCount}</span>}
                    </div>
                    {rem.lastError && (
                      <p className="mt-0.5 text-[11px] text-status-danger">{rem.lastError}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isTaskCompleted &&
                      (rem.status === 'scheduled' || rem.status === 'snoozed') && (
                        <Switch
                          checked={rem.isEnabled}
                          disabled={isBusy}
                          onCheckedChange={async (checked) => {
                            setBusyId(rem.id);
                            try {
                              await updateReminder({id: rem.id, isEnabled: checked});
                            } catch (err) {
                              setError(
                                err instanceof Error ? err.message : 'Unable to update reminder.',
                              );
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          aria-label="Enable reminder"
                        />
                      )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setBusyId(rem.id);
                        try {
                          await deleteReminder(rem.id, rem.taskId);
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : 'Unable to delete reminder.',
                          );
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="rounded p-1 text-content-muted hover:text-status-danger hover:bg-surface-hover cursor-pointer"
                      aria-label="Delete reminder"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {canSnoozeOrDismiss && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border-subtle/70">
                    <span className="text-[11px] text-content-muted mr-1">Actions:</span>
                    {[5, 15, 60].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyId(rem.id);
                          try {
                            await snoozeReminder(rem.id, mins, rem.taskId);
                          } catch (err) {
                            setError(
                              err instanceof Error ? err.message : 'Unable to snooze reminder.',
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="rounded border border-border-default bg-surface-card px-2 py-0.5 text-[11px] text-content-secondary hover:text-content-main hover:border-border-hover cursor-pointer"
                      >
                        Snooze {mins === 60 ? '1h' : `${mins}m`}
                      </button>
                    ))}
                    {rem.status !== 'dismissed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyId(rem.id);
                          try {
                            await dismissReminder(rem.id, rem.taskId);
                          } catch (err) {
                            setError(
                              err instanceof Error ? err.message : 'Unable to dismiss reminder.',
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="rounded border border-border-default bg-surface-card px-2 py-0.5 text-[11px] text-content-secondary hover:text-content-main hover:border-border-hover cursor-pointer ml-auto"
                      >
                        <span className="inline-flex items-center gap-1">
                          <BellOff className="h-3 w-3" />
                          Dismiss
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {props.mode === 'task' && visiblePersisted.some((r) => r.status === 'delivered') && (
        <div className="flex items-center gap-1.5 text-[11px] text-content-muted">
          <BellRing className="h-3 w-3 text-status-success" />
          <span>Delivered reminders can be snoozed or dismissed directly above.</span>
        </div>
      )}
      {props.mode === 'task' && isTaskCompleted && (
        <div className="flex items-center gap-1.5 text-[11px] text-content-muted">
          <CheckCircle2 className="h-3 w-3 text-status-success" />
          <span>Pending reminders are automatically cancelled for completed tasks.</span>
        </div>
      )}
    </div>
  );
}

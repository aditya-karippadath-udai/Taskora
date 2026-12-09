import {useEffect, useState} from 'react';
import {Repeat} from 'lucide-react';
import {toast} from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import {
  RecurrenceConfigPanel,
  createDefaultRecurrenceDraft,
  recurrenceDraftFromRule,
  type RecurrenceDraft,
} from '@/features/recurrence/components/RecurrenceConfigPanel';
import {
  RecurringActionScopeDialog,
  RescheduleOccurrenceDialog,
} from '@/features/recurrence/components/RecurringActionScopeDialog';
import {previewRecurrenceInWeb} from '@/features/recurrence/services/recurrenceDateCalculator';
import {recurrenceService} from '@/features/recurrence/services/recurrenceService';
import {useRecurrenceStore} from '@/features/recurrence/stores/recurrenceStore';
import {ReminderConfigSection} from '@/features/reminders/components/ReminderConfigSection';
import type {ReminderTemplate} from '@/features/reminders/types/reminder';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import type {TaskPriority} from '@/features/tasks/types/task';
import {useUIStore} from '@/stores/uiStore';

function EditRecurrenceSeriesDialog() {
  const editSeriesRuleId = useUIStore((state) => state.editSeriesRuleId);
  const closeEditRecurrenceSeries = useUIStore((state) => state.closeEditRecurrenceSeries);
  const rulesById = useRecurrenceStore((state) => state.rulesById);
  const updateRecurrenceRule = useTaskStore((state) => state.updateRecurrenceRule);

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [titleTemplate, setTitleTemplate] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(4);
  const [dueTime, setDueTime] = useState('');
  const [draft, setDraft] = useState<RecurrenceDraft>(() =>
    createDefaultRecurrenceDraft(null, true),
  );
  const [defaultReminders, setDefaultReminders] = useState<ReminderTemplate[]>([]);
  const [overwriteModified, setOverwriteModified] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editSeriesRuleId) {
      return;
    }
    let cancelled = false;
    setError(null);
    setOverwriteModified(false);

    const cached = rulesById[editSeriesRuleId];
    if (cached) {
      setTitleTemplate(cached.titleTemplate);
      setPriority(cached.priority);
      setDueTime(cached.dueTime ?? '');
      setDraft(recurrenceDraftFromRule(cached));
      setDefaultReminders(cached.defaultReminders ?? []);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    void recurrenceService
      .getRecurrenceRule(editSeriesRuleId)
      .then((rule) => {
        if (cancelled) return;
        setTitleTemplate(rule.titleTemplate);
        setPriority(rule.priority);
        setDueTime(rule.dueTime ?? '');
        setDraft(recurrenceDraftFromRule(rule));
        setDefaultReminders(rule.defaultReminders ?? []);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load recurrence rule.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [editSeriesRuleId, rulesById]);

  const handleSave = async () => {
    if (!editSeriesRuleId) return;
    const trimmedTitle = titleTemplate.trim();
    if (!trimmedTitle) {
      setError('Series title cannot be empty.');
      return;
    }

    const preview = previewRecurrenceInWeb({
      frequency: draft.frequency,
      interval: draft.interval,
      startDate: draft.startDate,
      endDate: draft.endCondition === 'on_date' ? draft.endDate : null,
      maxOccurrences: draft.endCondition === 'after_count' ? draft.maxOccurrences : null,
      daysOfWeek: draft.daysOfWeek,
      dayOfMonth: draft.dayOfMonth,
      monthOfYear: draft.monthOfYear,
      weekOfMonth: draft.weekOfMonth,
      weekdayOfMonth: draft.weekdayOfMonth,
      monthlyPolicy: draft.monthlyPolicy,
      endCondition: draft.endCondition,
      count: 3,
    });

    if (!preview.valid) {
      setError(preview.validationError ?? 'Please verify your recurrence schedule settings.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const updated = await updateRecurrenceRule({
        id: editSeriesRuleId,
        titleTemplate: trimmedTitle,
        priority,
        dueTime: dueTime.trim() || null,
        frequency: draft.frequency,
        interval: draft.interval,
        startDate: draft.startDate,
        endDate: draft.endCondition === 'on_date' ? draft.endDate : null,
        maxOccurrences: draft.endCondition === 'after_count' ? draft.maxOccurrences : null,
        daysOfWeek: draft.daysOfWeek,
        dayOfMonth: draft.dayOfMonth,
        monthOfYear: draft.monthOfYear,
        weekOfMonth: draft.weekOfMonth,
        weekdayOfMonth: draft.weekdayOfMonth,
        monthlyPolicy: draft.monthlyPolicy,
        endCondition: draft.endCondition,
        defaultReminders,
        overwriteModified,
      });
      toast.success(`Updated series "${updated.titleTemplate}" (${updated.ruleSummary})`);
      closeEditRecurrenceSeries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update recurrence series.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog
      open={Boolean(editSeriesRuleId)}
      onOpenChange={(open) => {
        if (!open) closeEditRecurrenceSeries();
      }}
    >
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 text-accent-primary">
            <Repeat className="h-4 w-4" />
            <DialogTitle>Edit Recurrence Series</DialogTitle>
          </div>
          <DialogDescription>
            Update the recurring schedule and template defaults. Completed occurrences stay intact.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="py-8 text-center text-xs text-content-muted">
            Loading recurrence rule...
          </div>
        ) : (
          <div className="mt-2 space-y-3.5">
            <div className="space-y-1">
              <label
                htmlFor="edit-series-title"
                className="text-xs font-medium text-content-secondary"
              >
                Series Title Template
              </label>
              <Input
                id="edit-series-title"
                value={titleTemplate}
                onChange={(e) => setTitleTemplate(e.target.value)}
                className="h-9 text-sm"
              />
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <span className="text-xs font-medium text-content-secondary">Default Priority</span>
                <Select
                  value={String(priority)}
                  onValueChange={(val) => setPriority(Number(val) as TaskPriority)}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">P1 · Urgent</SelectItem>
                    <SelectItem value="2">P2 · High</SelectItem>
                    <SelectItem value="3">P3 · Medium</SelectItem>
                    <SelectItem value="4">P4 · Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="edit-series-due-time"
                  className="text-xs font-medium text-content-secondary"
                >
                  Default Due Time
                </label>
                <Input
                  id="edit-series-due-time"
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="h-8 font-mono text-xs tabular-nums"
                />
              </div>
            </div>

            <RecurrenceConfigPanel hideToggle value={draft} onChange={setDraft} />

            <ReminderConfigSection
              mode="draft"
              compact
              label="Default Occurrence Reminders"
              dueTime={dueTime || null}
              allowRelativeWithoutDueDate
              templates={defaultReminders}
              onChange={setDefaultReminders}
            />

            <label className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-secondary/40 px-3 py-2 text-xs cursor-pointer">
              <span className="text-content-secondary">
                Overwrite individually modified future occurrences
              </span>
              <Switch checked={overwriteModified} onCheckedChange={setOverwriteModified} />
            </label>

            {error && (
              <p className="rounded-md border border-status-danger/30 bg-status-danger-subtle px-3 py-2 text-xs text-status-danger">
                {error}
              </p>
            )}
          </div>
        )}

        <DialogFooter className="mt-4">
          <Button type="button" variant="secondary" onClick={closeEditRecurrenceSeries}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={isLoading || isSaving || !titleTemplate.trim()}
            onClick={() => void handleSave()}
          >
            {isSaving ? 'Saving...' : 'Save Series'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RecurrenceDialogsHost() {
  const recurringDeleteTarget = useUIStore((state) => state.recurringDeleteTarget);
  const closeRecurringDeleteDialog = useUIStore((state) => state.closeRecurringDeleteDialog);
  const rescheduleTarget = useUIStore((state) => state.rescheduleTarget);
  const closeRescheduleOccurrence = useUIStore((state) => state.closeRescheduleOccurrence);

  const deleteRecurringOccurrence = useTaskStore((state) => state.deleteRecurringOccurrence);
  const rescheduleRecurringOccurrence = useTaskStore(
    (state) => state.rescheduleRecurringOccurrence,
  );

  return (
    <>
      <RecurringActionScopeDialog
        open={Boolean(recurringDeleteTarget)}
        onOpenChange={(open) => {
          if (!open) closeRecurringDeleteDialog();
        }}
        mode="delete"
        taskTitle={recurringDeleteTarget?.title ?? ''}
        recurrenceSummary={recurringDeleteTarget?.recurrenceSummary}
        onConfirm={async (scope) => {
          if (!recurringDeleteTarget) return;
          const target = recurringDeleteTarget;
          try {
            await deleteRecurringOccurrence({
              taskId: target.id,
              scope,
            });
            if (scope === 'this_occurrence') {
              toast.success(`Moved occurrence "${target.title}" to Trash`);
            } else if (scope === 'this_and_future') {
              toast.success(`Removed this and future occurrences of "${target.title}"`);
            } else {
              toast.success(`Stopped series and removed uncompleted "${target.title}" tasks`);
            }
          } catch (error) {
            toast.error(
              error instanceof Error ? error.message : 'Unable to delete recurring task.',
            );
          }
        }}
      />

      <RescheduleOccurrenceDialog
        task={rescheduleTarget}
        open={Boolean(rescheduleTarget)}
        onOpenChange={(open) => {
          if (!open) closeRescheduleOccurrence();
        }}
        onConfirm={async (taskId, dueDate, dueTime) => {
          try {
            await rescheduleRecurringOccurrence({taskId, dueDate, dueTime});
            toast.success(`Rescheduled occurrence to ${dueDate}${dueTime ? ` at ${dueTime}` : ''}`);
          } catch (error) {
            toast.error(
              error instanceof Error ? error.message : 'Unable to reschedule occurrence.',
            );
          }
        }}
      />

      <EditRecurrenceSeriesDialog />
    </>
  );
}

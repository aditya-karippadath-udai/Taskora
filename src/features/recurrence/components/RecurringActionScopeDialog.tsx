import {useEffect, useState} from 'react';
import {AlertTriangle, CalendarClock, Repeat, StopCircle, Trash2} from 'lucide-react';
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
import type {RecurrenceEditScope} from '@/features/recurrence/types/recurrence';
import type {Task} from '@/features/tasks/types/task';
import {cn} from '@/utils/cn';

export interface RecurringActionScopeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'edit' | 'delete';
  taskTitle: string;
  recurrenceSummary?: string | null;
  onConfirm: (scope: RecurrenceEditScope, overwriteModified: boolean) => Promise<void> | void;
}

export function RecurringActionScopeDialog({
  open,
  onOpenChange,
  mode,
  taskTitle,
  recurrenceSummary,
  onConfirm,
}: RecurringActionScopeDialogProps) {
  const [scope, setScope] = useState<RecurrenceEditScope>('this_occurrence');
  const [overwriteModified, setOverwriteModified] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setScope('this_occurrence');
      setOverwriteModified(false);
      setIsSubmitting(false);
    }
  }, [open]);

  const isDelete = mode === 'delete';

  const options: Array<{value: RecurrenceEditScope; title: string; description: string}> = isDelete
    ? [
        {
          value: 'this_occurrence',
          title: 'This occurrence only',
          description: 'Move only this occurrence to Trash. Future occurrences remain scheduled.',
        },
        {
          value: 'this_and_future',
          title: 'This and future occurrences',
          description:
            'Move this and upcoming uncompleted occurrences to Trash and stop future generation.',
        },
        {
          value: 'entire_series',
          title: 'Entire recurring series',
          description:
            'Stop the series and move all uncompleted occurrences to Trash. Completed history is preserved.',
        },
      ]
    : [
        {
          value: 'this_occurrence',
          title: 'Only this occurrence',
          description:
            'Apply changes only to this instance and mark it as individually customized.',
        },
        {
          value: 'this_and_future',
          title: 'This and future occurrences',
          description:
            'Keep past occurrences intact and apply changes from this occurrence forward.',
        },
        {
          value: 'entire_series',
          title: 'Entire series',
          description:
            'Update the series template and all uncompleted occurrences across the series.',
        },
      ];

  const handleConfirm = async () => {
    setIsSubmitting(true);
    try {
      await onConfirm(scope, overwriteModified);
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            {isDelete ? (
              <Trash2 className="h-4 w-4 text-status-danger" />
            ) : (
              <Repeat className="h-4 w-4 text-accent-primary" />
            )}
            <DialogTitle>{isDelete ? 'Delete recurring task' : 'Edit recurring task'}</DialogTitle>
          </div>
          <DialogDescription>
            <span className="font-medium text-content-main">&ldquo;{taskTitle}&rdquo;</span>
            {recurrenceSummary
              ? ` repeats ${recurrenceSummary.toLowerCase()}.`
              : ' is a recurring task.'}{' '}
            Choose how to apply this {isDelete ? 'deletion' : 'change'}.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-2">
          {options.map((option) => {
            const selected = scope === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setScope(option.value)}
                className={cn(
                  'w-full rounded-lg border p-3 text-left transition-colors cursor-pointer',
                  selected
                    ? isDelete
                      ? 'border-status-danger bg-status-danger-subtle/30'
                      : 'border-accent-primary bg-accent-primary-subtle/30'
                    : 'border-border-default bg-surface-card hover:bg-surface-hover/60',
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'h-3.5 w-3.5 rounded-full border flex items-center justify-center shrink-0',
                      selected
                        ? isDelete
                          ? 'border-status-danger'
                          : 'border-accent-primary'
                        : 'border-border-strong',
                    )}
                  >
                    {selected && (
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full',
                          isDelete ? 'bg-status-danger' : 'bg-accent-primary',
                        )}
                      />
                    )}
                  </span>
                  <span className="text-xs font-semibold text-content-main">{option.title}</span>
                </div>
                <p className="mt-1 pl-5.5 text-[11px] leading-relaxed text-content-secondary">
                  {option.description}
                </p>
              </button>
            );
          })}

          {!isDelete && scope !== 'this_occurrence' && (
            <label className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-secondary/40 px-3 py-2 text-xs cursor-pointer">
              <span className="text-content-secondary">
                Overwrite individually modified future occurrences
              </span>
              <Switch checked={overwriteModified} onCheckedChange={setOverwriteModified} />
            </label>
          )}
        </div>

        <DialogFooter className="mt-4">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={isDelete ? 'danger' : 'primary'}
            disabled={isSubmitting}
            onClick={() => void handleConfirm()}
          >
            {isSubmitting ? 'Applying...' : isDelete ? 'Delete' : 'Apply Changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface RescheduleOccurrenceDialogProps {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (taskId: string, dueDate: string, dueTime: string | null) => Promise<void>;
}

export function RescheduleOccurrenceDialog({
  task,
  open,
  onOpenChange,
  onConfirm,
}: RescheduleOccurrenceDialogProps) {
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open && task) {
      setDueDate(task.dueDate ?? task.occurrenceDate ?? '');
      setDueTime(task.dueTime ?? '');
      setIsSaving(false);
    }
  }, [open, task]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <div className="flex items-center gap-2 text-accent-primary">
            <CalendarClock className="h-4 w-4" />
            <DialogTitle>Reschedule Occurrence</DialogTitle>
          </div>
          <DialogDescription>
            Move only this occurrence without shifting the rest of the recurring series.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-3">
          <div className="space-y-1">
            <label
              htmlFor="reschedule-due-date"
              className="text-xs font-medium text-content-secondary"
            >
              New Due Date
            </label>
            <Input
              id="reschedule-due-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="reschedule-due-time"
              className="text-xs font-medium text-content-secondary"
            >
              Due Time (optional)
            </label>
            <Input
              id="reschedule-due-time"
              type="time"
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
        </div>

        <DialogFooter className="mt-4">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!task || !dueDate || isSaving}
            onClick={async () => {
              if (!task || !dueDate) return;
              setIsSaving(true);
              try {
                await onConfirm(task.id, dueDate, dueTime.trim() || null);
                onOpenChange(false);
              } finally {
                setIsSaving(false);
              }
            }}
          >
            {isSaving ? 'Saving...' : 'Reschedule'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface StopSeriesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ruleSummary?: string | null;
  onConfirm: (deleteFutureUncompleted: boolean) => Promise<void>;
}

export function StopSeriesDialog({
  open,
  onOpenChange,
  ruleSummary,
  onConfirm,
}: StopSeriesDialogProps) {
  const [deleteFuture, setDeleteFuture] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setDeleteFuture(false);
      setIsSubmitting(false);
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 text-status-danger">
            <StopCircle className="h-4 w-4" />
            <DialogTitle>Stop Recurrence Series?</DialogTitle>
          </div>
          <DialogDescription>
            No new occurrences will be generated{ruleSummary ? ` for "${ruleSummary}"` : ''}.
            Completed tasks are always preserved.
          </DialogDescription>
        </DialogHeader>

        <label className="mt-2 flex items-start justify-between gap-3 rounded-lg border border-border-default bg-surface-secondary/40 p-3 text-xs cursor-pointer">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-medium text-content-main">
              <AlertTriangle className="h-3.5 w-3.5 text-status-warning" />
              <span>Also remove upcoming uncompleted occurrences</span>
            </div>
            <p className="text-[11px] text-content-secondary">
              Move uncompleted future tasks in this series to Trash.
            </p>
          </div>
          <Switch checked={deleteFuture} onCheckedChange={setDeleteFuture} />
        </label>

        <DialogFooter className="mt-4">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={isSubmitting}
            onClick={async () => {
              setIsSubmitting(true);
              try {
                await onConfirm(deleteFuture);
                onOpenChange(false);
              } finally {
                setIsSubmitting(false);
              }
            }}
          >
            {isSubmitting ? 'Stopping...' : 'Stop Series'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

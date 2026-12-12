import {useEffect} from 'react';
import {CalendarDays, Check, Flag, Tag} from 'lucide-react';
import {toast} from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {useUIStore} from '@/stores/uiStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {desktopWindowService} from '@/features/desktop/services/desktopWindowService';
import {toastWithUndo} from '@/features/undo/utils/undoToast';
import {
  addDaysLocalYmd,
  getLocalTodayYmd,
  PRIORITY_META,
} from '@/features/tasks/utils/taskValidation';
import type {TaskPriority} from '@/features/tasks/types/task';
import {cn} from '@/utils/cn';
import {isTauriRuntime} from '@/services/tauri';

const PRIORITIES: TaskPriority[] = [1, 2, 3, 4];

export function FocusedTaskQuickActionHost() {
  const focusedQuickAction = useUIStore((s) => s.focusedQuickAction);
  const closeFocusedQuickAction = useUIStore((s) => s.closeFocusedQuickAction);
  const confirmExitOpen = useUIStore((s) => s.confirmExitOpen);
  const setConfirmExitOpen = useUIStore((s) => s.setConfirmExitOpen);

  const allTasks = useTaskStore((s) => s.allTasks);
  const updateTask = useTaskStore((s) => s.updateTask);
  const labels = useLabelStore((s) => s.labels);
  const assignLabelToTask = useLabelStore((s) => s.assignLabelToTask);
  const removeLabelFromTask = useLabelStore((s) => s.removeLabelFromTask);

  const targetTask = focusedQuickAction
    ? (allTasks.find((t) => t.id === focusedQuickAction.taskId && !t.deletedAt) ?? null)
    : null;

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;

    void import('@tauri-apps/api/event').then(async ({listen}) => {
      unlisten = await listen('desktop://confirm-exit', () => {
        setConfirmExitOpen(true);
      });
    });

    return () => {
      unlisten?.();
    };
  }, [setConfirmExitOpen]);

  const today = getLocalTodayYmd();
  const tomorrow = addDaysLocalYmd(1);
  const nextWeek = addDaysLocalYmd(7);
  const attachedLabelIds = new Set((targetTask?.labels ?? []).map((l) => l.id));

  const handleSetPriority = async (priority: TaskPriority) => {
    if (!targetTask) return;
    closeFocusedQuickAction();
    try {
      await updateTask({id: targetTask.id, priority});
      toastWithUndo(`Priority set to P${priority}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update priority.');
    }
  };

  const handleSetDueDate = async (dueDate: string | null) => {
    if (!targetTask) return;
    closeFocusedQuickAction();
    try {
      await updateTask({id: targetTask.id, dueDate});
      toastWithUndo(dueDate ? `Scheduled for ${dueDate}` : 'Due date cleared');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update due date.');
    }
  };

  const handleToggleLabel = async (labelId: string) => {
    if (!targetTask) return;
    try {
      if (attachedLabelIds.has(labelId)) {
        await removeLabelFromTask(targetTask.id, labelId);
      } else {
        await assignLabelToTask(targetTask.id, labelId);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update task labels.');
    }
  };

  return (
    <>
      {/* Priority Quick Picker (P) */}
      <Dialog
        open={Boolean(targetTask && focusedQuickAction?.mode === 'priority')}
        onOpenChange={(open) => {
          if (!open) closeFocusedQuickAction();
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Flag className="h-4 w-4 text-accent-primary" />
              Set Priority
            </DialogTitle>
            <DialogDescription className="truncate">{targetTask?.title}</DialogDescription>
          </DialogHeader>
          <div className="mt-3 space-y-1.5">
            {PRIORITIES.map((p) => {
              const meta = PRIORITY_META[p];
              const isSelected = targetTask?.priority === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => void handleSetPriority(p)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-md border px-3 py-2 text-sm transition-colors cursor-pointer',
                    isSelected
                      ? 'border-accent-primary bg-surface-active text-content-main'
                      : 'border-border-subtle bg-surface-card hover:bg-surface-hover text-content-main',
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <Flag className={cn('h-3.5 w-3.5', meta.textClass)} />
                    <span>
                      {meta.shortLabel} · {meta.label}
                    </span>
                  </span>
                  {isSelected && <Check className="h-4 w-4 text-accent-primary" />}
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Due Date Quick Picker (D) */}
      <Dialog
        open={Boolean(targetTask && focusedQuickAction?.mode === 'dueDate')}
        onOpenChange={(open) => {
          if (!open) closeFocusedQuickAction();
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4 text-accent-primary" />
              Schedule Due Date
            </DialogTitle>
            <DialogDescription className="truncate">{targetTask?.title}</DialogDescription>
          </DialogHeader>
          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => void handleSetDueDate(today)}
              className="flex w-full items-center justify-between rounded-md border border-border-subtle bg-surface-card px-3 py-2 text-sm hover:bg-surface-hover cursor-pointer"
            >
              <span>Today</span>
              <span className="font-mono text-xs text-content-muted">{today}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSetDueDate(tomorrow)}
              className="flex w-full items-center justify-between rounded-md border border-border-subtle bg-surface-card px-3 py-2 text-sm hover:bg-surface-hover cursor-pointer"
            >
              <span>Tomorrow</span>
              <span className="font-mono text-xs text-content-muted">{tomorrow}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSetDueDate(nextWeek)}
              className="flex w-full items-center justify-between rounded-md border border-border-subtle bg-surface-card px-3 py-2 text-sm hover:bg-surface-hover cursor-pointer"
            >
              <span>Next Week</span>
              <span className="font-mono text-xs text-content-muted">{nextWeek}</span>
            </button>

            <div className="pt-1 space-y-1">
              <label
                htmlFor="quick-due-date-picker"
                className="text-xs font-medium text-content-secondary"
              >
                Pick custom date
              </label>
              <Input
                id="quick-due-date-picker"
                type="date"
                value={targetTask?.dueDate ?? ''}
                onChange={(e) => void handleSetDueDate(e.target.value || null)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            {targetTask?.dueDate && (
              <Button type="button" variant="secondary" onClick={() => void handleSetDueDate(null)}>
                Clear Date
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={closeFocusedQuickAction}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Labels Quick Picker (L) */}
      <Dialog
        open={Boolean(targetTask && focusedQuickAction?.mode === 'labels')}
        onOpenChange={(open) => {
          if (!open) closeFocusedQuickAction();
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Tag className="h-4 w-4 text-accent-primary" />
              Assign Labels
            </DialogTitle>
            <DialogDescription className="truncate">{targetTask?.title}</DialogDescription>
          </DialogHeader>
          <div className="mt-3 max-h-64 overflow-y-auto space-y-1">
            {labels.length === 0 ? (
              <p className="rounded-md border border-dashed border-border-default p-4 text-center text-xs text-content-muted">
                No labels created yet. Create labels from the Labels view.
              </p>
            ) : (
              labels.map((label) => {
                const active = attachedLabelIds.has(label.id);
                return (
                  <button
                    key={label.id}
                    type="button"
                    onClick={() => void handleToggleLabel(label.id)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-md border px-3 py-2 text-sm transition-colors cursor-pointer',
                      active
                        ? 'border-accent-primary bg-surface-active text-content-main'
                        : 'border-border-subtle bg-surface-card hover:bg-surface-hover text-content-main',
                    )}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{backgroundColor: label.color}}
                      />
                      <span className="truncate">{label.name}</span>
                    </span>
                    {active && <Check className="h-4 w-4 text-accent-primary shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="primary" onClick={closeFocusedQuickAction}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Before Exit Dialog (Desktop Window Close) */}
      <ConfirmDialog
        open={confirmExitOpen}
        onOpenChange={setConfirmExitOpen}
        title="Exit Taskora?"
        description="Background reminder and backup schedulers will pause until you reopen Taskora."
        confirmLabel="Exit Taskora"
        variant="danger"
        onConfirm={() => {
          setConfirmExitOpen(false);
          void desktopWindowService.requestAppExit();
        }}
      />
    </>
  );
}

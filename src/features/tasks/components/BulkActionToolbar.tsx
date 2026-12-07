import {useState} from 'react';
import {
  Archive,
  CalendarDays,
  Check,
  CheckCircle2,
  Flag,
  FolderInput,
  RotateCcw,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {useSelectionStore} from '@/stores/selectionStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {addDaysLocalYmd, getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import type {TaskPriority} from '@/features/tasks/types/task';

export interface BulkActionToolbarProps {
  scopeKey: string;
  allTaskIdsInScope?: string[];
}

export function BulkActionToolbar({scopeKey, allTaskIdsInScope = []}: BulkActionToolbarProps) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const selectedTaskIds = useSelectionStore((state) => state.selectedTaskIds);
  const selectionScope = useSelectionStore((state) => state.selectionScope);
  const selectAllInScope = useSelectionStore((state) => state.selectAllInScope);
  const clearSelection = useSelectionStore((state) => state.clearSelection);

  const bulkCompleteTasks = useTaskStore((state) => state.bulkCompleteTasks);
  const bulkUpdateTasks = useTaskStore((state) => state.bulkUpdateTasks);
  const bulkDeleteTasks = useTaskStore((state) => state.bulkDeleteTasks);

  const projects = useProjectStore((state) => state.projects);
  const labels = useLabelStore((state) => state.labels);

  if (selectionScope !== scopeKey || selectedTaskIds.length === 0) {
    return null;
  }

  const count = selectedTaskIds.length;
  const activeProjects = projects.filter((p) => !p.isArchived);

  const runAction = async (fn: () => Promise<void>, successMessage: string, clearAfter = false) => {
    setIsBusy(true);
    try {
      await fn();
      toast.success(successMessage);
      if (clearAfter) {
        clearSelection();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Bulk action failed.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <>
      <div
        role="region"
        aria-label="Bulk task actions"
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent-primary/40 bg-accent-primary-subtle/40 px-3 py-2"
      >
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-semibold text-accent-primary tabular-nums">
            {count} {count === 1 ? 'task' : 'tasks'} selected
          </span>
          {allTaskIdsInScope.length > count && (
            <button
              type="button"
              onClick={() => selectAllInScope(allTaskIdsInScope, scopeKey)}
              className="text-xs font-medium text-accent-primary hover:underline cursor-pointer"
            >
              Select all ({allTaskIdsInScope.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={isBusy}
            onClick={() =>
              void runAction(
                async () => {
                  await bulkCompleteTasks(selectedTaskIds, true);
                },
                `Completed ${count} ${count === 1 ? 'task' : 'tasks'}`,
                true,
              )
            }
            className="h-7 px-2.5 text-xs"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-accent-secondary" />
            <span>Complete</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={isBusy}
            onClick={() =>
              void runAction(
                async () => {
                  await bulkCompleteTasks(selectedTaskIds, false);
                },
                `Reopened ${count} ${count === 1 ? 'task' : 'tasks'}`,
                true,
              )
            }
            className="h-7 px-2.5 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reopen</span>
          </Button>

          {/* Priority */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={isBusy}
                className="h-7 px-2.5 text-xs"
              >
                <Flag className="h-3.5 w-3.5" />
                <span>Priority</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Set Priority</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {([1, 2, 3, 4] as TaskPriority[]).map((p) => (
                <DropdownMenuItem
                  key={p}
                  onSelect={() =>
                    void runAction(async () => {
                      await bulkUpdateTasks({taskIds: selectedTaskIds, priority: p});
                    }, `Priority updated to P${p} for ${count} tasks`)
                  }
                >
                  P{p} · {p === 1 ? 'Urgent' : p === 2 ? 'High' : p === 3 ? 'Medium' : 'Low'}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Due Date */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={isBusy}
                className="h-7 px-2.5 text-xs"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Due Date</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Reschedule Selected</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => {
                  const today = getLocalTodayYmd();
                  void runAction(async () => {
                    await bulkUpdateTasks({taskIds: selectedTaskIds, dueDate: today});
                  }, `Scheduled ${count} tasks for Today`);
                }}
              >
                Today
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  const tomorrow = addDaysLocalYmd(1);
                  void runAction(async () => {
                    await bulkUpdateTasks({taskIds: selectedTaskIds, dueDate: tomorrow});
                  }, `Scheduled ${count} tasks for Tomorrow`);
                }}
              >
                Tomorrow
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  const nextWeek = addDaysLocalYmd(7);
                  void runAction(async () => {
                    await bulkUpdateTasks({taskIds: selectedTaskIds, dueDate: nextWeek});
                  }, `Scheduled ${count} tasks for Next Week`);
                }}
              >
                Next Week
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() =>
                  void runAction(async () => {
                    await bulkUpdateTasks({taskIds: selectedTaskIds, dueDate: null});
                  }, `Cleared due date on ${count} tasks`)
                }
              >
                Clear Due Date
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Move to Project */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={isBusy}
                className="h-7 px-2.5 text-xs"
              >
                <FolderInput className="h-3.5 w-3.5" />
                <span>Move</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-64 overflow-y-auto">
              <DropdownMenuLabel>Move to Project</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() =>
                  void runAction(async () => {
                    await bulkUpdateTasks({
                      taskIds: selectedTaskIds,
                      projectId: null,
                      sectionId: null,
                    });
                  }, `Moved ${count} tasks to Inbox`)
                }
              >
                Inbox
              </DropdownMenuItem>
              {activeProjects.map((proj) => (
                <DropdownMenuItem
                  key={proj.id}
                  onSelect={() =>
                    void runAction(async () => {
                      await bulkUpdateTasks({
                        taskIds: selectedTaskIds,
                        projectId: proj.id,
                        sectionId: null,
                      });
                    }, `Moved ${count} tasks to ${proj.name}`)
                  }
                >
                  <span
                    className="h-2 w-2 rounded-xs shrink-0"
                    style={{backgroundColor: proj.color}}
                  />
                  <span className="truncate">{proj.name}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Assign Labels */}
          {labels.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isBusy}
                  className="h-7 px-2.5 text-xs"
                >
                  <Tag className="h-3.5 w-3.5" />
                  <span>Labels</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-64 overflow-y-auto">
                <DropdownMenuLabel>Add Label to Selected</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {labels.map((label) => (
                  <DropdownMenuItem
                    key={`add-${label.id}`}
                    onSelect={() =>
                      void runAction(async () => {
                        await bulkUpdateTasks({
                          taskIds: selectedTaskIds,
                          addLabelIds: [label.id],
                        });
                      }, `Added "${label.name}" to ${count} tasks`)
                    }
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{backgroundColor: label.color}}
                    />
                    <span className="truncate flex-1">{label.name}</span>
                    <Check className="h-3 w-3 text-content-muted opacity-60" />
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Remove Label from Selected</DropdownMenuLabel>
                {labels.map((label) => (
                  <DropdownMenuItem
                    key={`rem-${label.id}`}
                    onSelect={() =>
                      void runAction(async () => {
                        await bulkUpdateTasks({
                          taskIds: selectedTaskIds,
                          removeLabelIds: [label.id],
                        });
                      }, `Removed "${label.name}" from ${count} tasks`)
                    }
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0 opacity-60"
                      style={{backgroundColor: label.color}}
                    />
                    <span className="truncate flex-1">Remove {label.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* Archive */}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={isBusy}
            onClick={() =>
              void runAction(
                async () => {
                  await bulkUpdateTasks({taskIds: selectedTaskIds, isArchived: true});
                },
                `Archived ${count} ${count === 1 ? 'task' : 'tasks'}`,
                true,
              )
            }
            className="h-7 px-2.5 text-xs"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>Archive</span>
          </Button>

          {/* Delete */}
          <Button
            type="button"
            size="sm"
            variant="danger"
            disabled={isBusy}
            onClick={() => setConfirmDeleteOpen(true)}
            className="h-7 px-2.5 text-xs"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Trash</span>
          </Button>

          <button
            type="button"
            aria-label="Clear selection"
            onClick={clearSelection}
            className="ml-1 rounded p-1 text-content-muted hover:bg-surface-hover hover:text-content-main cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title={`Move ${count} ${count === 1 ? 'task' : 'tasks'} to Trash?`}
        description="Selected tasks and any nested subtasks will be moved to Trash. You can restore them later from Completed / Trash."
        confirmLabel="Move to Trash"
        variant="danger"
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          void runAction(
            async () => {
              await bulkDeleteTasks(selectedTaskIds);
            },
            `Moved ${count} ${count === 1 ? 'task' : 'tasks'} to Trash`,
            true,
          );
        }}
      />
    </>
  );
}

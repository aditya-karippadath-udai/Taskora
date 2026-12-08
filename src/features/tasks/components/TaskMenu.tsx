import type {ReactNode} from 'react';
import {
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  Flag,
  FolderInput,
  MoreHorizontal,
  Repeat,
  RotateCcw,
  SkipForward,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {IconButton} from '@/components/ui/icon-button';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import type {Task, TaskPriority} from '@/features/tasks/types/task';
import {
  addDaysLocalYmd,
  getLocalTodayYmd,
  PRIORITY_META,
} from '@/features/tasks/utils/taskValidation';

export interface TaskMenuHandlers {
  onOpenDetails: (task: Task) => void;
  onEdit: (task: Task) => void;
  onToggleComplete: (task: Task) => void;
  onToggleFavorite: (task: Task) => void;
  onChangePriority?: (task: Task, priority: TaskPriority) => void;
  onChangeDueDate?: (task: Task, dueDate: string | null) => void;
  onToggleLabel?: (task: Task, labelId: string) => void;
  onMoveTo?: (task: Task) => void;
  onDuplicate: (task: Task) => void;
  onDelete: (task: Task) => void;
  onSkipOccurrence?: (task: Task) => void;
  onRescheduleOccurrence?: (task: Task) => void;
  onEditSeries?: (task: Task) => void;
}

const PRIORITIES: TaskPriority[] = [1, 2, 3, 4];

export function TaskContextMenuWrapper({
  task,
  handlers,
  children,
}: {
  task: Task;
  handlers: TaskMenuHandlers;
  children: ReactNode;
}) {
  const labels = useLabelStore((state) => state.labels);
  const isCompleted = task.status === 'completed';
  const isRecurring = Boolean(task.isRecurring || task.recurrenceRuleId);
  const today = getLocalTodayYmd();
  const tomorrow = addDaysLocalYmd(1);
  const nextWeek = addDaysLocalYmd(7);
  const attachedLabelIds = new Set((task.labels ?? []).map((l) => l.id));

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <ContextMenuItem onSelect={() => handlers.onOpenDetails(task)}>
          <Eye className="h-4 w-4 text-content-secondary" />
          <span>Open Details</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => handlers.onEdit(task)}>
          <Edit3 className="h-4 w-4 text-content-secondary" />
          <span>Edit Task</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => handlers.onToggleComplete(task)}>
          {isCompleted ? (
            <>
              <RotateCcw className="h-4 w-4 text-content-secondary" />
              <span>{isRecurring ? 'Reopen occurrence' : 'Reopen Task'}</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4 text-accent-secondary" />
              <span>{isRecurring ? 'Complete this occurrence' : 'Complete Task'}</span>
            </>
          )}
        </ContextMenuItem>

        {isRecurring && !task.deletedAt && (
          <>
            <ContextMenuSeparator />
            {handlers.onRescheduleOccurrence && (
              <ContextMenuItem onSelect={() => handlers.onRescheduleOccurrence?.(task)}>
                <CalendarClock className="h-4 w-4 text-content-secondary" />
                <span>Reschedule occurrence...</span>
              </ContextMenuItem>
            )}
            {!isCompleted && handlers.onSkipOccurrence && (
              <ContextMenuItem onSelect={() => handlers.onSkipOccurrence?.(task)}>
                <SkipForward className="h-4 w-4 text-content-secondary" />
                <span>Skip occurrence</span>
              </ContextMenuItem>
            )}
            {task.recurrenceRuleId && handlers.onEditSeries && (
              <ContextMenuItem onSelect={() => handlers.onEditSeries?.(task)}>
                <Repeat className="h-4 w-4 text-accent-primary" />
                <span>Edit recurrence series...</span>
              </ContextMenuItem>
            )}
          </>
        )}

        <ContextMenuSeparator />

        {handlers.onChangePriority && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <Flag className="h-4 w-4 text-content-secondary" />
              <span>Priority</span>
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-40">
              {PRIORITIES.map((p) => {
                const meta = PRIORITY_META[p];
                return (
                  <ContextMenuItem
                    key={p}
                    onSelect={() => handlers.onChangePriority?.(task, p)}
                    className="justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{backgroundColor: meta.colorHex}}
                      />
                      <span>
                        {meta.shortLabel} · {meta.label}
                      </span>
                    </span>
                    {task.priority === p && <Check className="h-3.5 w-3.5 text-accent-primary" />}
                  </ContextMenuItem>
                );
              })}
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}

        {handlers.onChangeDueDate && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <Calendar className="h-4 w-4 text-content-secondary" />
              <span>Due Date</span>
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-44">
              <ContextMenuItem onSelect={() => handlers.onChangeDueDate?.(task, today)}>
                <span>Today</span>
                <span className="ml-auto font-mono text-xs text-content-muted">{today}</span>
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => handlers.onChangeDueDate?.(task, tomorrow)}>
                <span>Tomorrow</span>
                <span className="ml-auto font-mono text-xs text-content-muted">{tomorrow}</span>
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => handlers.onChangeDueDate?.(task, nextWeek)}>
                <span>Next Week</span>
                <span className="ml-auto font-mono text-xs text-content-muted">{nextWeek}</span>
              </ContextMenuItem>
              {task.dueDate && (
                <>
                  <ContextMenuSeparator />
                  <ContextMenuItem onSelect={() => handlers.onChangeDueDate?.(task, null)}>
                    <span className="text-content-secondary">Clear Due Date</span>
                  </ContextMenuItem>
                </>
              )}
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}

        {handlers.onToggleLabel && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <Tag className="h-4 w-4 text-content-secondary" />
              <span>Assign Labels</span>
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-48 max-h-60 overflow-y-auto">
              {labels.length === 0 ? (
                <div className="px-2.5 py-2 text-xs text-content-muted">No labels created</div>
              ) : (
                labels.map((label) => {
                  const active = attachedLabelIds.has(label.id);
                  return (
                    <ContextMenuItem
                      key={label.id}
                      onSelect={() => handlers.onToggleLabel?.(task, label.id)}
                      className="justify-between"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{backgroundColor: label.color}}
                        />
                        <span className="truncate">{label.name}</span>
                      </span>
                      {active && <Check className="h-3.5 w-3.5 text-accent-primary shrink-0" />}
                    </ContextMenuItem>
                  );
                })
              )}
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}

        {handlers.onMoveTo && (
          <ContextMenuItem onSelect={() => handlers.onMoveTo?.(task)}>
            <FolderInput className="h-4 w-4 text-content-secondary" />
            <span>Move to Project...</span>
          </ContextMenuItem>
        )}

        <ContextMenuSeparator />

        <ContextMenuItem onSelect={() => handlers.onToggleFavorite(task)}>
          <Star className="h-4 w-4 text-status-warning" />
          <span>{task.isFavorite ? 'Remove Favorite' : 'Mark as Favorite'}</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => handlers.onDuplicate(task)}>
          <Copy className="h-4 w-4 text-content-secondary" />
          <span>Duplicate Task</span>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          onSelect={() => handlers.onDelete(task)}
          className="text-status-danger focus:text-status-danger"
        >
          <Trash2 className="h-4 w-4" />
          <span>{isRecurring ? 'Delete...' : 'Move to Trash'}</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function TaskActionsDropdown({task, handlers}: {task: Task; handlers: TaskMenuHandlers}) {
  const labels = useLabelStore((state) => state.labels);
  const isCompleted = task.status === 'completed';
  const isRecurring = Boolean(task.isRecurring || task.recurrenceRuleId);
  const today = getLocalTodayYmd();
  const tomorrow = addDaysLocalYmd(1);
  const nextWeek = addDaysLocalYmd(7);
  const attachedLabelIds = new Set((task.labels ?? []).map((l) => l.id));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton
          label={`Actions for ${task.title}`}
          size="sm"
          onClick={(event) => event.stopPropagation()}
        >
          <MoreHorizontal className="h-4 w-4" />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onSelect={() => handlers.onOpenDetails(task)}>
          <Eye className="h-4 w-4 text-content-secondary" />
          <span>Open Details</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => handlers.onEdit(task)}>
          <Edit3 className="h-4 w-4 text-content-secondary" />
          <span>Edit Task</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => handlers.onToggleComplete(task)}>
          {isCompleted ? (
            <>
              <RotateCcw className="h-4 w-4 text-content-secondary" />
              <span>{isRecurring ? 'Reopen occurrence' : 'Reopen Task'}</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4 text-accent-secondary" />
              <span>{isRecurring ? 'Complete this occurrence' : 'Complete Task'}</span>
            </>
          )}
        </DropdownMenuItem>

        {isRecurring && !task.deletedAt && (
          <>
            <DropdownMenuSeparator />
            {handlers.onRescheduleOccurrence && (
              <DropdownMenuItem onSelect={() => handlers.onRescheduleOccurrence?.(task)}>
                <CalendarClock className="h-4 w-4 text-content-secondary" />
                <span>Reschedule occurrence...</span>
              </DropdownMenuItem>
            )}
            {!isCompleted && handlers.onSkipOccurrence && (
              <DropdownMenuItem onSelect={() => handlers.onSkipOccurrence?.(task)}>
                <SkipForward className="h-4 w-4 text-content-secondary" />
                <span>Skip occurrence</span>
              </DropdownMenuItem>
            )}
            {task.recurrenceRuleId && handlers.onEditSeries && (
              <DropdownMenuItem onSelect={() => handlers.onEditSeries?.(task)}>
                <Repeat className="h-4 w-4 text-accent-primary" />
                <span>Edit recurrence series...</span>
              </DropdownMenuItem>
            )}
          </>
        )}

        <DropdownMenuSeparator />

        {handlers.onChangePriority && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Flag className="h-4 w-4 text-content-secondary" />
              <span>Priority</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-40">
              {PRIORITIES.map((p) => {
                const meta = PRIORITY_META[p];
                return (
                  <DropdownMenuItem
                    key={p}
                    onSelect={() => handlers.onChangePriority?.(task, p)}
                    className="justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{backgroundColor: meta.colorHex}}
                      />
                      <span>
                        {meta.shortLabel} · {meta.label}
                      </span>
                    </span>
                    {task.priority === p && <Check className="h-3.5 w-3.5 text-accent-primary" />}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}

        {handlers.onChangeDueDate && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Calendar className="h-4 w-4 text-content-secondary" />
              <span>Due Date</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-44">
              <DropdownMenuItem onSelect={() => handlers.onChangeDueDate?.(task, today)}>
                <span>Today</span>
                <span className="ml-auto font-mono text-xs text-content-muted">{today}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => handlers.onChangeDueDate?.(task, tomorrow)}>
                <span>Tomorrow</span>
                <span className="ml-auto font-mono text-xs text-content-muted">{tomorrow}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => handlers.onChangeDueDate?.(task, nextWeek)}>
                <span>Next Week</span>
                <span className="ml-auto font-mono text-xs text-content-muted">{nextWeek}</span>
              </DropdownMenuItem>
              {task.dueDate && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => handlers.onChangeDueDate?.(task, null)}>
                    <span className="text-content-secondary">Clear Due Date</span>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}

        {handlers.onToggleLabel && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Tag className="h-4 w-4 text-content-secondary" />
              <span>Assign Labels</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-48 max-h-60 overflow-y-auto">
              {labels.length === 0 ? (
                <div className="px-2.5 py-2 text-xs text-content-muted">No labels created</div>
              ) : (
                labels.map((label) => {
                  const active = attachedLabelIds.has(label.id);
                  return (
                    <DropdownMenuItem
                      key={label.id}
                      onSelect={() => handlers.onToggleLabel?.(task, label.id)}
                      className="justify-between"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{backgroundColor: label.color}}
                        />
                        <span className="truncate">{label.name}</span>
                      </span>
                      {active && <Check className="h-3.5 w-3.5 text-accent-primary shrink-0" />}
                    </DropdownMenuItem>
                  );
                })
              )}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}

        {handlers.onMoveTo && (
          <DropdownMenuItem onSelect={() => handlers.onMoveTo?.(task)}>
            <FolderInput className="h-4 w-4 text-content-secondary" />
            <span>Move to Project...</span>
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator />

        <DropdownMenuItem onSelect={() => handlers.onToggleFavorite(task)}>
          <Star className="h-4 w-4 text-status-warning" />
          <span>{task.isFavorite ? 'Remove Favorite' : 'Mark as Favorite'}</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => handlers.onDuplicate(task)}>
          <Copy className="h-4 w-4 text-content-secondary" />
          <span>Duplicate Task</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => handlers.onDelete(task)}
          className="text-status-danger focus:text-status-danger"
        >
          <Trash2 className="h-4 w-4" />
          <span>{isRecurring ? 'Delete...' : 'Move to Trash'}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

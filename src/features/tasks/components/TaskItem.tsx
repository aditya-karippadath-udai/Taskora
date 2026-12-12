import {useSortable} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {CalendarDays, Check, Clock, GitBranch, GripVertical, Repeat, Star} from 'lucide-react';
import {cn} from '@/utils/cn';
import {TaskCheckbox} from '@/features/tasks/components/TaskCheckbox';
import {TaskPriorityIndicator} from '@/features/tasks/components/TaskPriority';
import {
  TaskActionsDropdown,
  TaskContextMenuWrapper,
  type TaskMenuHandlers,
} from '@/features/tasks/components/TaskMenu';
import {LabelBadge} from '@/features/labels/components/LabelBadge';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useUIStore} from '@/stores/uiStore';
import type {Task, TaskPriority, ViewDensity} from '@/features/tasks/types/task';
import {
  formatDueDateLabel,
  formatDurationLabel,
  isTaskDueToday,
  isTaskOverdue,
} from '@/features/tasks/utils/taskValidation';

export interface TaskItemProps {
  task: Task;
  isSelected: boolean;
  isFocused?: boolean;
  isBulkSelected?: boolean;
  hasAnyBulkSelected?: boolean;
  canDrag?: boolean;
  showProjectContext?: boolean;
  density?: ViewDensity;
  showDescriptions?: boolean;
  showLabels?: boolean;
  showDueTimes?: boolean;
  highlightQuery?: string;
  onSelect: (task: Task) => void;
  onFocusTask?: (task: Task) => void;
  onToggleBulkSelect?: (task: Task) => void;
  onToggleComplete: (task: Task) => void;
  onPriorityChange: (task: Task, priority: TaskPriority) => void;
  onToggleFavorite: (task: Task) => void;
  menuHandlers: TaskMenuHandlers;
}

function renderHighlightedText(text: string, query?: string) {
  const trimmed = query?.trim();
  if (!trimmed) {
    return text;
  }
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'ig');
  const parts = text.split(regex);
  return parts.map((part, index) =>
    part.toLowerCase() === trimmed.toLowerCase() ? (
      <mark
        key={`${part}-${index}`}
        className="rounded-xs bg-accent-primary-subtle px-0.5 text-accent-primary font-semibold"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export function TaskItem({
  task,
  isSelected,
  isFocused = false,
  isBulkSelected = false,
  hasAnyBulkSelected = false,
  canDrag = false,
  showProjectContext = true,
  density = 'comfortable',
  showDescriptions = true,
  showLabels = true,
  showDueTimes = true,
  highlightQuery,
  onSelect,
  onFocusTask,
  onToggleBulkSelect,
  onToggleComplete,
  onPriorityChange,
  onToggleFavorite,
  menuHandlers,
}: TaskItemProps) {
  const {attributes, listeners, setNodeRef, transform, transition, isDragging} = useSortable({
    id: task.id,
    disabled: !canDrag,
  });

  const projects = useProjectStore((state) => state.projects);
  const uiDensity = useUIStore((state) => state.density);
  const rowSpacing = useUIStore((state) => state.rowSpacing);
  const project =
    showProjectContext && task.projectId
      ? projects.find((p) => p.id === task.projectId)
      : undefined;

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isCompact = density === 'compact' || uiDensity === 'compact' || rowSpacing === 'compact';
  const isRelaxed = !isCompact && rowSpacing === 'relaxed';
  const isCompleted = task.status === 'completed';
  const overdue = isTaskOverdue(task);
  const dueToday = isTaskDueToday(task);
  const dueLabel = formatDueDateLabel(task.dueDate, showDueTimes ? task.dueTime : null);
  const durationLabel = formatDurationLabel(task.estimatedDuration);
  const labels = showLabels ? (task.labels ?? []) : [];

  const hasMetaRow =
    Boolean(dueLabel) ||
    Boolean(durationLabel) ||
    Boolean(task.isRecurring) ||
    task.subtaskCount > 0 ||
    Boolean(project) ||
    labels.length > 0;

  return (
    <TaskContextMenuWrapper task={task} handlers={menuHandlers}>
      <div
        ref={setNodeRef}
        style={style}
        tabIndex={0}
        onFocus={() => onFocusTask?.(task)}
        onClick={() => onSelect(task)}
        data-task-id={task.id}
        data-focused={isFocused ? 'true' : 'false'}
        className={cn(
          'group flex items-start gap-2.5 rounded-lg border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/45',
          isCompact ? 'px-2.5 py-1.5' : isRelaxed ? 'px-3.5 py-3.5' : 'px-3 py-2.5',
          isDragging && 'opacity-60 shadow-(--shadow-elevated) z-10',
          isBulkSelected
            ? 'border-accent-primary/60 bg-accent-primary-subtle/30'
            : isSelected
              ? 'border-accent-primary/50 bg-surface-active'
              : isFocused
                ? 'border-accent-primary/40 bg-surface-card ring-1 ring-accent-primary/35'
                : 'border-border-subtle bg-surface-card hover:border-border-default hover:bg-surface-hover/70',
        )}
      >
        {/* Drag Handle */}
        {canDrag && (
          <button
            type="button"
            aria-label="Drag to reorder task"
            onClick={(event) => event.stopPropagation()}
            className="mt-0.5 -ml-1 hidden cursor-grab rounded p-0.5 text-content-muted opacity-0 transition-opacity group-hover:opacity-100 active:cursor-grabbing sm:inline-flex"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}

        {/* Multi-select checkbox */}
        {onToggleBulkSelect && (
          <button
            type="button"
            role="checkbox"
            aria-checked={isBulkSelected}
            aria-label={`Select "${task.title}"`}
            onClick={(event) => {
              event.stopPropagation();
              onToggleBulkSelect(task);
            }}
            className={cn(
              'mt-1 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border transition-all cursor-pointer',
              isBulkSelected
                ? 'border-accent-primary bg-accent-primary text-white opacity-100'
                : hasAnyBulkSelected
                  ? 'border-border-strong bg-surface-primary opacity-100 hover:border-accent-primary'
                  : 'border-border-strong bg-surface-primary opacity-0 group-hover:opacity-100 hover:border-accent-primary',
            )}
          >
            {isBulkSelected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
          </button>
        )}

        {/* Completion Checkbox */}
        <div className="mt-0.5">
          <TaskCheckbox
            checked={isCompleted}
            priority={task.priority}
            onToggle={() => onToggleComplete(task)}
            label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
          />
        </div>

        {/* Main Body */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p
              className={cn(
                'text-sm font-medium leading-snug break-words',
                isCompleted ? 'line-through text-content-muted' : 'text-content-main',
              )}
            >
              {renderHighlightedText(task.title, highlightQuery)}
            </p>
          </div>

          {showDescriptions && task.description && !isCompact && (
            <p className="mt-0.5 line-clamp-1 text-xs text-content-secondary">
              {renderHighlightedText(task.description, highlightQuery)}
            </p>
          )}

          {hasMetaRow && (
            <div
              className={cn(
                'flex flex-wrap items-center gap-2.5 text-xs text-content-muted',
                isCompact ? 'mt-0.5' : 'mt-1.5',
              )}
            >
              {dueLabel && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 font-mono tabular-nums',
                    overdue && 'font-medium text-status-danger',
                    !overdue && dueToday && !isCompleted && 'font-medium text-accent-secondary',
                  )}
                >
                  <CalendarDays className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{overdue ? `Overdue · ${dueLabel}` : dueLabel}</span>
                </span>
              )}

              {task.isRecurring && (
                <span
                  className="inline-flex items-center gap-1 text-accent-primary"
                  title={task.recurrenceSummary ?? 'Recurring task'}
                >
                  <Repeat className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{task.recurrenceSummary ?? 'Recurring'}</span>
                  {task.isRecurrenceModified && (
                    <span className="text-[11px] text-content-muted">· Modified</span>
                  )}
                </span>
              )}

              {durationLabel && (
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{durationLabel}</span>
                </span>
              )}

              {task.subtaskCount > 0 && (
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <GitBranch className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>
                    {task.completedSubtaskCount}/{task.subtaskCount}
                  </span>
                </span>
              )}

              {project && (
                <span className="inline-flex items-center gap-1.5 text-content-secondary">
                  <span
                    className="h-2 w-2 rounded-xs shrink-0"
                    style={{backgroundColor: project.color}}
                    aria-hidden="true"
                  />
                  <span className="truncate max-w-36">{project.name}</span>
                </span>
              )}

              {labels.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {labels.map((label) => (
                    <LabelBadge key={label.id} label={label} size="xs" />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1">
          <TaskPriorityIndicator
            priority={task.priority}
            onChange={(nextPriority) => onPriorityChange(task, nextPriority)}
          />

          <button
            type="button"
            aria-label={task.isFavorite ? 'Remove favorite' : 'Mark as favorite'}
            onClick={(event) => {
              event.stopPropagation();
              onToggleFavorite(task);
            }}
            className={cn(
              'rounded p-1 transition-colors cursor-pointer',
              task.isFavorite
                ? 'text-status-warning'
                : 'text-content-muted opacity-0 group-hover:opacity-100 hover:text-status-warning',
            )}
          >
            <Star
              className="h-3.5 w-3.5"
              fill={task.isFavorite ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </button>

          <TaskActionsDropdown task={task} handlers={menuHandlers} />
        </div>
      </div>
    </TaskContextMenuWrapper>
  );
}

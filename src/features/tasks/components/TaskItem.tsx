import {useSortable} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {CalendarDays, Clock, GitBranch, GripVertical, Star} from 'lucide-react';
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
import type {Task, TaskPriority} from '@/features/tasks/types/task';
import {
  formatDueDateLabel,
  formatDurationLabel,
  isTaskDueToday,
  isTaskOverdue,
} from '@/features/tasks/utils/taskValidation';

export interface TaskItemProps {
  task: Task;
  isSelected: boolean;
  canDrag?: boolean;
  showProjectContext?: boolean;
  highlightQuery?: string;
  onSelect: (task: Task) => void;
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
  canDrag = false,
  showProjectContext = true,
  highlightQuery,
  onSelect,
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
  const project =
    showProjectContext && task.projectId
      ? projects.find((p) => p.id === task.projectId)
      : undefined;

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isCompleted = task.status === 'completed';
  const overdue = isTaskOverdue(task);
  const dueToday = isTaskDueToday(task);
  const dueLabel = formatDueDateLabel(task.dueDate, task.dueTime);
  const durationLabel = formatDurationLabel(task.estimatedDuration);
  const labels = task.labels ?? [];

  const hasMetaRow =
    Boolean(dueLabel) ||
    Boolean(durationLabel) ||
    task.subtaskCount > 0 ||
    Boolean(project) ||
    labels.length > 0;

  return (
    <TaskContextMenuWrapper task={task} handlers={menuHandlers}>
      <div
        ref={setNodeRef}
        style={style}
        onClick={() => onSelect(task)}
        className={cn(
          'group flex items-start gap-2.5 rounded-lg border px-3 py-2.5 transition-colors duration-150 cursor-pointer',
          isDragging && 'opacity-60 shadow-(--shadow-elevated) z-10',
          isSelected
            ? 'border-accent-primary/50 bg-surface-active'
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

          {task.description && (
            <p className="mt-0.5 line-clamp-1 text-xs text-content-secondary">
              {renderHighlightedText(task.description, highlightQuery)}
            </p>
          )}

          {hasMetaRow && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-xs text-content-muted">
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

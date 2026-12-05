import {useEffect, useState} from 'react';
import {
  CalendarDays,
  Clock,
  Copy,
  Edit3,
  History,
  Hourglass,
  Star,
  Target,
  Trash2,
} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {Input} from '@/components/ui/input';
import {TaskCheckbox} from '@/features/tasks/components/TaskCheckbox';
import {TaskPriorityIndicator} from '@/features/tasks/components/TaskPriority';
import {TaskDescription} from '@/features/tasks/components/TaskDescription';
import {SubtaskList} from '@/features/tasks/components/SubtaskList';
import type {Task, TaskPriority} from '@/features/tasks/types/task';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useUIStore} from '@/stores/uiStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {
  formatDurationLabel,
  formatTimestamp,
  isTaskOverdue,
} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

export function TaskDetails({task}: {task: Task}) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(task.title);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const activityByTask = useTaskStore((state) => state.activityByTask);
  const loadTaskActivity = useTaskStore((state) => state.loadTaskActivity);
  const loadSubtasks = useTaskStore((state) => state.loadSubtasks);
  const updateTask = useTaskStore((state) => state.updateTask);
  const completeTask = useTaskStore((state) => state.completeTask);
  const reopenTask = useTaskStore((state) => state.reopenTask);
  const duplicateTask = useTaskStore((state) => state.duplicateTask);
  const deleteTask = useTaskStore((state) => state.deleteTask);

  const openTaskEditor = useUIStore((state) => state.openTaskEditor);
  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);

  useEffect(() => {
    setTitleDraft(task.title);
    setIsEditingTitle(false);
    void loadSubtasks(task.id);
    void loadTaskActivity(task.id);
  }, [task.id, task.title, loadSubtasks, loadTaskActivity]);

  const activities = activityByTask[task.id] ?? [];
  const isCompleted = task.status === 'completed';
  const overdue = isTaskOverdue(task);

  const handleSaveTitle = async () => {
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      toast.error('Task title cannot be empty.');
      setTitleDraft(task.title);
      setIsEditingTitle(false);
      return;
    }
    if (trimmed === task.title) {
      setIsEditingTitle(false);
      return;
    }
    try {
      await updateTask({id: task.id, title: trimmed});
      setIsEditingTitle(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to rename task.');
    }
  };

  const handleToggleComplete = async () => {
    try {
      if (isCompleted) {
        await reopenTask(task.id);
        toast.success(`Reopened "${task.title}"`);
      } else {
        await completeTask(task.id);
        toast.success(`Completed "${task.title}"`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to change status.');
    }
  };

  const handleDuplicate = async () => {
    try {
      const copy = await duplicateTask(task.id);
      toast.success(`Duplicated "${task.title}"`);
      openTaskPanel(copy);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to duplicate task.');
    }
  };

  const handleDelete = async () => {
    try {
      await deleteTask(task.id);
      toast.success(`Moved "${task.title}" to Trash`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to delete task.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row: Checkbox, Title, Favorite */}
      <div className="space-y-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-1">
            <TaskCheckbox
              checked={isCompleted}
              priority={task.priority}
              onToggle={() => void handleToggleComplete()}
            />
          </div>

          <div className="min-w-0 flex-1">
            {isEditingTitle ? (
              <Input
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => void handleSaveTitle()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSaveTitle();
                  } else if (e.key === 'Escape') {
                    setTitleDraft(task.title);
                    setIsEditingTitle(false);
                  }
                }}
                autoFocus
                className="text-sm font-semibold"
              />
            ) : (
              <h3
                onClick={() => setIsEditingTitle(true)}
                className={cn(
                  'font-display text-base font-semibold leading-snug break-words cursor-pointer hover:text-accent-primary transition-colors',
                  isCompleted ? 'line-through text-content-muted' : 'text-content-main',
                )}
                title="Click to edit title"
              >
                {task.title}
              </h3>
            )}
          </div>

          <button
            type="button"
            aria-label={task.isFavorite ? 'Remove favorite' : 'Mark as favorite'}
            onClick={() => void updateTask({id: task.id, isFavorite: !task.isFavorite})}
            className={cn(
              'rounded p-1 transition-colors cursor-pointer shrink-0',
              task.isFavorite
                ? 'text-status-warning'
                : 'text-content-muted hover:text-status-warning',
            )}
          >
            <Star
              className="h-4 w-4"
              fill={task.isFavorite ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </button>
        </div>

        <TaskDescription
          description={task.description}
          onSave={async (nextDescription) => {
            await updateTask({id: task.id, description: nextDescription});
            toast.success('Description saved');
          }}
        />
      </div>

      {/* Action Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => openTaskEditor(task)}>
          <Edit3 className="h-3.5 w-3.5" />
          Edit
        </Button>
        <Button size="sm" variant="secondary" onClick={() => void handleDuplicate()}>
          <Copy className="h-3.5 w-3.5" />
          Duplicate
        </Button>
        <Button
          size="sm"
          variant={isCompleted ? 'outline' : 'primary'}
          onClick={() => void handleToggleComplete()}
        >
          {isCompleted ? 'Reopen' : 'Complete'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-status-danger hover:text-status-danger"
          onClick={() => setConfirmDeleteOpen(true)}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Trash
        </Button>
      </div>

      {/* Metadata Grid */}
      <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-card">
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
          <span className="text-content-secondary">Priority</span>
          <TaskPriorityIndicator
            priority={task.priority}
            onChange={(nextPriority: TaskPriority) =>
              void updateTask({id: task.id, priority: nextPriority})
            }
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-content-secondary">
            <CalendarDays className="h-3.5 w-3.5 text-content-muted" />
            Due Date
          </span>
          <input
            type="date"
            aria-label="Edit due date"
            value={task.dueDate ?? ''}
            onChange={(e) => void updateTask({id: task.id, dueDate: e.target.value || null})}
            className={cn(
              'rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-xs tabular-nums hover:border-border-default focus:border-accent-primary focus:outline-none',
              overdue ? 'text-status-danger font-medium' : 'text-content-main',
            )}
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-content-secondary">
            <Clock className="h-3.5 w-3.5 text-content-muted" />
            Due Time
          </span>
          <input
            type="time"
            aria-label="Edit due time"
            value={task.dueTime ?? ''}
            onChange={(e) => void updateTask({id: task.id, dueTime: e.target.value || null})}
            className="rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-xs text-content-main tabular-nums hover:border-border-default focus:border-accent-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-content-secondary">
            <Target className="h-3.5 w-3.5 text-content-muted" />
            Deadline
          </span>
          <input
            type="date"
            aria-label="Edit deadline"
            value={task.deadline ?? ''}
            onChange={(e) => void updateTask({id: task.id, deadline: e.target.value || null})}
            className="rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-xs text-content-main tabular-nums hover:border-border-default focus:border-accent-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-content-secondary">
            <Hourglass className="h-3.5 w-3.5 text-content-muted" />
            Estimated / Actual
          </span>
          <span className="font-mono text-content-main tabular-nums">
            {formatDurationLabel(task.estimatedDuration) ?? '—'} ·{' '}
            <span className="text-content-muted">{task.actualDuration}m logged</span>
          </span>
        </div>
      </div>

      {/* Subtasks */}
      <div className="rounded-lg border border-border-default bg-surface-card p-3.5">
        <SubtaskList parentTask={task} />
      </div>

      {/* Audit Timestamps */}
      <div className="space-y-1.5 rounded-lg border border-border-subtle bg-surface-secondary/40 px-3.5 py-3 text-xs text-content-muted">
        <div className="flex items-center justify-between gap-2">
          <span>Created</span>
          <span className="font-mono tabular-nums">{formatTimestamp(task.createdAt)}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>Last modified</span>
          <span className="font-mono tabular-nums">{formatTimestamp(task.updatedAt)}</span>
        </div>
        {task.completedAt && (
          <div className="flex items-center justify-between gap-2 text-accent-secondary">
            <span>Completed</span>
            <span className="font-mono tabular-nums">{formatTimestamp(task.completedAt)}</span>
          </div>
        )}
      </div>

      {/* Activity History */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
          <History className="h-3.5 w-3.5 text-content-muted" />
          <span>Activity History</span>
        </div>

        {activities.length === 0 ? (
          <p className="text-xs text-content-muted">No recorded activity entries yet.</p>
        ) : (
          <ul className="space-y-2 border-l border-border-default pl-3">
            {activities.map((entry) => (
              <li key={entry.id} className="space-y-0.5 text-xs">
                <p className="text-content-main">{entry.eventDescription}</p>
                <p className="font-mono text-[11px] text-content-muted tabular-nums">
                  {formatTimestamp(entry.timestamp)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Move task to Trash?"
        description={`"${task.title}" and any nested subtasks will be moved to Trash. You can restore them later.`}
        confirmLabel="Move to Trash"
        variant="danger"
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

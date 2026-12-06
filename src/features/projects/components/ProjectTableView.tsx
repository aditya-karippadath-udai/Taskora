import {useMemo, useState} from 'react';
import {ArrowDown, ArrowUp, ArrowUpDown, Check, Columns3, GitBranch, Plus} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {TaskCheckbox} from '@/features/tasks/components/TaskCheckbox';
import {TaskPriorityIndicator} from '@/features/tasks/components/TaskPriority';
import {TaskActionsDropdown, type TaskMenuHandlers} from '@/features/tasks/components/TaskMenu';
import {MoveToProjectDialog} from '@/features/tasks/components/MoveToProjectDialog';
import {LabelBadge} from '@/features/labels/components/LabelBadge';
import type {Project, Section} from '@/features/projects/types/project';
import type {Task, TaskPriority} from '@/features/tasks/types/task';
import {
  formatDueDateLabel,
  formatDurationLabel,
  isTaskOverdue,
} from '@/features/tasks/utils/taskValidation';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useUIStore} from '@/stores/uiStore';
import {cn} from '@/utils/cn';

type TableSortColumn = 'title' | 'status' | 'priority' | 'due_date' | 'section' | 'duration';

type OptionalColumnKey = 'status' | 'priority' | 'due_date' | 'labels' | 'section' | 'duration';

const OPTIONAL_COLUMN_LABELS: {key: OptionalColumnKey; label: string}[] = [
  {key: 'status', label: 'Status'},
  {key: 'priority', label: 'Priority'},
  {key: 'due_date', label: 'Due Date'},
  {key: 'labels', label: 'Labels'},
  {key: 'section', label: 'Section'},
  {key: 'duration', label: 'Est. Duration'},
];

export function ProjectTableView({
  project,
  sections,
  tasks,
  showCompleted,
}: {
  project: Project;
  sections: Section[];
  tasks: Task[];
  showCompleted: boolean;
}) {
  const selectedTaskId = useDetailsPanelStore((state) => state.selectedTaskId);
  const isDetailsOpen = useDetailsPanelStore((state) => state.isOpen);
  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);
  const openTaskEditor = useUIStore((state) => state.openTaskEditor);

  const createTask = useTaskStore((state) => state.createTask);
  const updateTask = useTaskStore((state) => state.updateTask);
  const completeTask = useTaskStore((state) => state.completeTask);
  const reopenTask = useTaskStore((state) => state.reopenTask);
  const duplicateTask = useTaskStore((state) => state.duplicateTask);
  const deleteTask = useTaskStore((state) => state.deleteTask);
  const loadSubtasks = useTaskStore((state) => state.loadSubtasks);
  const loadTaskActivity = useTaskStore((state) => state.loadTaskActivity);

  const [sortColumn, setSortColumn] = useState<TableSortColumn>('priority');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [visibleCols, setVisibleCols] = useState<Record<OptionalColumnKey, boolean>>({
    status: true,
    priority: true,
    due_date: true,
    labels: true,
    section: true,
    duration: true,
  });

  const [quickRowTitle, setQuickRowTitle] = useState('');
  const [moveTaskTarget, setMoveTaskTarget] = useState<Task | null>(null);
  const [deleteTaskTarget, setDeleteTaskTarget] = useState<Task | null>(null);

  const sectionNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sections) {
      map.set(s.id, s.name);
    }
    return map;
  }, [sections]);

  const sortedTasks = useMemo(() => {
    const base = showCompleted ? tasks : tasks.filter((t) => t.status === 'todo');
    const factor = sortDir === 'asc' ? 1 : -1;

    return [...base].sort((a, b) => {
      switch (sortColumn) {
        case 'title':
          return a.title.localeCompare(b.title) * factor;
        case 'status':
          return a.status.localeCompare(b.status) * factor;
        case 'priority':
          return (a.priority - b.priority) * factor || a.position - b.position;
        case 'due_date': {
          if (!a.dueDate && !b.dueDate) {
            return a.position - b.position;
          }
          if (!a.dueDate) {
            return 1;
          }
          if (!b.dueDate) {
            return -1;
          }
          return a.dueDate.localeCompare(b.dueDate) * factor;
        }
        case 'section': {
          const secA = a.sectionId
            ? (sectionNameById.get(a.sectionId) ?? 'Unsectioned')
            : 'Unsectioned';
          const secB = b.sectionId
            ? (sectionNameById.get(b.sectionId) ?? 'Unsectioned')
            : 'Unsectioned';
          return secA.localeCompare(secB) * factor;
        }
        case 'duration':
          return ((a.estimatedDuration ?? 0) - (b.estimatedDuration ?? 0)) * factor;
        default:
          return a.position - b.position;
      }
    });
  }, [tasks, showCompleted, sortColumn, sortDir, sectionNameById]);

  const toggleSort = (col: TableSortColumn) => {
    if (sortColumn === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(col);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (col: TableSortColumn) => {
    if (sortColumn !== col) {
      return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-accent-primary" />
    ) : (
      <ArrowDown className="h-3 w-3 text-accent-primary" />
    );
  };

  const handleSelectTask = (task: Task) => {
    openTaskPanel(task);
    void loadSubtasks(task.id);
    void loadTaskActivity(task.id);
  };

  const handleToggleComplete = async (task: Task) => {
    try {
      if (task.status === 'completed') {
        await reopenTask(task.id);
      } else {
        await completeTask(task.id);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update task.');
    }
  };

  const handlePriorityChange = async (task: Task, priority: TaskPriority) => {
    try {
      await updateTask({id: task.id, priority});
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update priority.');
    }
  };

  const handleDuplicateTask = async (task: Task) => {
    try {
      const copy = await duplicateTask(task.id);
      toast.success(`Duplicated "${task.title}"`);
      openTaskPanel(copy);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to duplicate task.');
    }
  };

  const menuHandlers: TaskMenuHandlers = {
    onOpenDetails: handleSelectTask,
    onEdit: (task) => openTaskEditor(task),
    onMoveTo: (task) => setMoveTaskTarget(task),
    onToggleComplete: (task) => void handleToggleComplete(task),
    onToggleFavorite: (task) => void updateTask({id: task.id, isFavorite: !task.isFavorite}),
    onDuplicate: (task) => void handleDuplicateTask(task),
    onDelete: (task) => setDeleteTaskTarget(task),
  };

  const handleQuickAddRow = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = quickRowTitle.trim();
    if (!trimmed) {
      return;
    }
    try {
      await createTask({title: trimmed, projectId: project.id});
      setQuickRowTitle('');
      toast.success(`Added "${trimmed}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to create task.');
    }
  };

  return (
    <div className="space-y-3">
      {/* Table Controls Bar */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-content-muted font-mono tabular-nums">
          {sortedTasks.length} {sortedTasks.length === 1 ? 'task' : 'tasks'} shown
        </p>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="sm" variant="secondary">
              <Columns3 className="h-3.5 w-3.5" />
              Columns
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Visible Columns</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {OPTIONAL_COLUMN_LABELS.map((col) => {
              const checked = visibleCols[col.key];
              return (
                <DropdownMenuItem
                  key={col.key}
                  onSelect={(e) => {
                    e.preventDefault();
                    setVisibleCols((prev) => ({...prev, [col.key]: !prev[col.key]}));
                  }}
                  className="justify-between"
                >
                  <span>{col.label}</span>
                  {checked && <Check className="h-3.5 w-3.5 text-accent-primary" />}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto rounded-xl border border-border-default bg-surface-card">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border-default bg-surface-secondary/60 text-xs font-semibold text-content-secondary">
              <th className="w-10 px-3 py-2.5" aria-label="Done" />
              <th className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => toggleSort('title')}
                  className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                >
                  Task name
                  {renderSortIcon('title')}
                </button>
              </th>
              {visibleCols.status && (
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('status')}
                    className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                  >
                    Status
                    {renderSortIcon('status')}
                  </button>
                </th>
              )}
              {visibleCols.priority && (
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('priority')}
                    className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                  >
                    Priority
                    {renderSortIcon('priority')}
                  </button>
                </th>
              )}
              {visibleCols.due_date && (
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('due_date')}
                    className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                  >
                    Due date
                    {renderSortIcon('due_date')}
                  </button>
                </th>
              )}
              {visibleCols.labels && <th className="px-3 py-2.5 whitespace-nowrap">Labels</th>}
              {visibleCols.section && (
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('section')}
                    className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                  >
                    Section
                    {renderSortIcon('section')}
                  </button>
                </th>
              )}
              {visibleCols.duration && (
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('duration')}
                    className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                  >
                    Est. duration
                    {renderSortIcon('duration')}
                  </button>
                </th>
              )}
              <th className="w-10 px-2 py-2.5" aria-label="Actions" />
            </tr>
          </thead>

          <tbody className="divide-y divide-border-subtle">
            {sortedTasks.map((task) => {
              const isCompleted = task.status === 'completed';
              const isSelected = isDetailsOpen && selectedTaskId === task.id;
              const overdue = isTaskOverdue(task);
              const dueLabel = formatDueDateLabel(task.dueDate, task.dueTime);
              const durationLabel = formatDurationLabel(task.estimatedDuration);
              const sectionLabel = task.sectionId
                ? (sectionNameById.get(task.sectionId) ?? 'Unsectioned')
                : 'Unsectioned';

              return (
                <tr
                  key={task.id}
                  onClick={() => handleSelectTask(task)}
                  className={cn(
                    'transition-colors cursor-pointer',
                    isSelected ? 'bg-surface-active' : 'hover:bg-surface-hover/60',
                  )}
                >
                  <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                    <TaskCheckbox
                      checked={isCompleted}
                      priority={task.priority}
                      onToggle={() => void handleToggleComplete(task)}
                      label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
                    />
                  </td>

                  <td className="px-3 py-2.5 max-w-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          'truncate font-medium',
                          isCompleted ? 'line-through text-content-muted' : 'text-content-main',
                        )}
                      >
                        {task.title}
                      </span>
                      {task.subtaskCount > 0 && (
                        <span className="inline-flex items-center gap-0.5 font-mono text-xs text-content-muted tabular-nums shrink-0">
                          <GitBranch className="h-3 w-3" />
                          {task.completedSubtaskCount}/{task.subtaskCount}
                        </span>
                      )}
                    </div>
                  </td>

                  {visibleCols.status && (
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={cn(
                          'inline-flex items-center rounded px-2 py-0.5 text-xs font-medium',
                          isCompleted
                            ? 'bg-accent-secondary-subtle text-accent-secondary'
                            : 'bg-surface-secondary text-content-secondary',
                        )}
                      >
                        {isCompleted ? 'Completed' : 'Active'}
                      </span>
                    </td>
                  )}

                  {visibleCols.priority && (
                    <td
                      className="px-3 py-2.5 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <TaskPriorityIndicator
                        priority={task.priority}
                        onChange={(p) => void handlePriorityChange(task, p)}
                      />
                    </td>
                  )}

                  {visibleCols.due_date && (
                    <td className="px-3 py-2.5 whitespace-nowrap font-mono text-xs tabular-nums">
                      {dueLabel ? (
                        <span
                          className={cn(
                            overdue ? 'text-status-danger font-medium' : 'text-content-secondary',
                          )}
                        >
                          {dueLabel}
                        </span>
                      ) : (
                        <span className="text-content-muted">—</span>
                      )}
                    </td>
                  )}

                  {visibleCols.labels && (
                    <td className="px-3 py-2.5">
                      {task.labels.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1 max-w-48">
                          {task.labels.map((label) => (
                            <LabelBadge key={label.id} label={label} size="xs" />
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-content-muted">—</span>
                      )}
                    </td>
                  )}

                  {visibleCols.section && (
                    <td className="px-3 py-2.5 whitespace-nowrap text-xs text-content-secondary">
                      {sectionLabel}
                    </td>
                  )}

                  {visibleCols.duration && (
                    <td className="px-3 py-2.5 whitespace-nowrap font-mono text-xs text-content-secondary tabular-nums">
                      {durationLabel ?? '—'}
                    </td>
                  )}

                  <td className="px-2 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <TaskActionsDropdown task={task} handlers={menuHandlers} />
                  </td>
                </tr>
              );
            })}

            {sortedTasks.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-xs text-content-muted">
                  No tasks match the current view filter. Add a task below.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Inline Add Task Row */}
        <form
          onSubmit={(e) => void handleQuickAddRow(e)}
          className="flex items-center gap-2 border-t border-border-subtle bg-surface-secondary/30 px-3 py-2"
        >
          <Plus className="h-4 w-4 text-content-muted shrink-0" />
          <Input
            value={quickRowTitle}
            onChange={(e) => setQuickRowTitle(e.target.value)}
            placeholder="Quick add a task row to this project..."
            className="h-8 border-transparent bg-transparent text-sm focus-visible:ring-0"
          />
          {quickRowTitle.trim() && (
            <Button type="submit" size="sm" variant="primary">
              Add Task
            </Button>
          )}
        </form>
      </div>

      <MoveToProjectDialog
        task={moveTaskTarget}
        open={Boolean(moveTaskTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setMoveTaskTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTaskTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTaskTarget(null);
          }
        }}
        title="Move task to Trash?"
        description={
          deleteTaskTarget
            ? `"${deleteTaskTarget.title}" and any nested subtasks will be moved to Trash.`
            : ''
        }
        confirmLabel="Move to Trash"
        variant="danger"
        onConfirm={() => {
          if (deleteTaskTarget) {
            const target = deleteTaskTarget;
            setDeleteTaskTarget(null);
            void deleteTask(target.id).then(() =>
              toast.success(`Moved "${target.title}" to Trash`),
            );
          }
        }}
      />
    </div>
  );
}

import {useMemo, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Columns3,
  GitBranch,
  Plus,
  Repeat,
} from 'lucide-react';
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
import {TaskActionsDropdown} from '@/features/tasks/components/TaskMenu';
import {MoveToProjectDialog} from '@/features/tasks/components/MoveToProjectDialog';
import {LabelBadge} from '@/features/labels/components/LabelBadge';
import {useTaskActions} from '@/features/tasks/hooks/useTaskActions';
import type {Project, Section} from '@/features/projects/types/project';
import type {Task} from '@/features/tasks/types/task';
import {
  formatDueDateLabel,
  formatDurationLabel,
  formatTimestamp,
  isTaskOverdue,
} from '@/features/tasks/utils/taskValidation';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useSelectionStore} from '@/stores/selectionStore';
import {useViewPreferencesStore} from '@/stores/viewPreferencesStore';
import {createDefaultViewPreferences} from '@/features/workspace/services/webWorkspaceStorage';
import {cn} from '@/utils/cn';

type TableSortColumn =
  'title' | 'status' | 'priority' | 'due_date' | 'section' | 'duration' | 'created_at';

type OptionalColumnKey =
  'status' | 'priority' | 'due_date' | 'labels' | 'section' | 'duration' | 'created_at';

const OPTIONAL_COLUMN_LABELS: {key: OptionalColumnKey; label: string}[] = [
  {key: 'status', label: 'Status'},
  {key: 'priority', label: 'Priority'},
  {key: 'due_date', label: 'Due Date'},
  {key: 'labels', label: 'Labels'},
  {key: 'section', label: 'Section'},
  {key: 'duration', label: 'Est. Duration'},
  {key: 'created_at', label: 'Created Date'},
];

const DEFAULT_WIDTHS: Record<string, number> = {
  title: 260,
  status: 110,
  priority: 105,
  due_date: 135,
  labels: 170,
  section: 140,
  duration: 120,
  created_at: 165,
};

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
  const scopeKey = `project:${project.id}`;
  const selectedTaskId = useDetailsPanelStore((state) => state.selectedTaskId);
  const isDetailsOpen = useDetailsPanelStore((state) => state.isOpen);

  const selectedBulkIds = useSelectionStore((state) => state.selectedTaskIds);
  const selectionScope = useSelectionStore((state) => state.selectionScope);
  const toggleTaskSelection = useSelectionStore((state) => state.toggleTaskSelection);
  const selectAllInScope = useSelectionStore((state) => state.selectAllInScope);
  const clearSelection = useSelectionStore((state) => state.clearSelection);

  const prefs = useViewPreferencesStore(
    (state) => state.prefsByScope[scopeKey] ?? createDefaultViewPreferences(scopeKey),
  );
  const updatePreferences = useViewPreferencesStore((state) => state.updatePreferences);

  const createTask = useTaskStore((state) => state.createTask);

  const {
    deleteTarget,
    setDeleteTarget,
    moveTarget,
    setMoveTarget,
    handleSelectTask,
    handleToggleComplete,
    handlePriorityChange,
    confirmSoftDelete,
    menuHandlers,
  } = useTaskActions();

  const [sortColumn, setSortColumn] = useState<TableSortColumn>('priority');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [visibleCols, setVisibleCols] = useState<Record<OptionalColumnKey, boolean>>({
    status: true,
    priority: true,
    due_date: true,
    labels: true,
    section: true,
    duration: true,
    created_at: false,
  });

  const [quickRowTitle, setQuickRowTitle] = useState('');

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
        case 'created_at':
          return a.createdAt.localeCompare(b.createdAt) * factor;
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

  const getColWidth = (key: string) => prefs.columnWidths[key] ?? DEFAULT_WIDTHS[key] ?? 140;

  const startResize = (key: string, event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = getColWidth(key);

    const onMouseMove = (moveEvt: MouseEvent) => {
      const nextWidth = Math.max(85, Math.min(540, startWidth + (moveEvt.clientX - startX)));
      void updatePreferences(scopeKey, {
        columnWidths: {
          ...prefs.columnWidths,
          [key]: nextWidth,
        },
      });
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const activeScopeSelected = selectionScope === scopeKey ? selectedBulkIds : [];
  const allSelected =
    sortedTasks.length > 0 && sortedTasks.every((t) => activeScopeSelected.includes(t.id));
  const cellPy = prefs.density === 'compact' ? 'py-1.5' : 'py-2.5';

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
        <table className="min-w-full table-fixed border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border-default bg-surface-secondary/60 text-xs font-semibold text-content-secondary">
              <th className="w-9 px-2.5 py-2.5 text-center">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={allSelected}
                  aria-label="Select all project tasks"
                  onClick={() => {
                    if (allSelected) {
                      clearSelection();
                    } else {
                      selectAllInScope(
                        sortedTasks.map((t) => t.id),
                        scopeKey,
                      );
                    }
                  }}
                  className={cn(
                    'mx-auto flex h-3.5 w-3.5 items-center justify-center rounded-xs border transition-colors cursor-pointer',
                    allSelected
                      ? 'border-accent-primary bg-accent-primary text-white'
                      : 'border-border-strong bg-surface-primary hover:border-accent-primary',
                  )}
                >
                  {allSelected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                </button>
              </th>
              <th className="w-9 px-2 py-2.5" aria-label="Done" />
              <th
                style={{width: `${getColWidth('title')}px`, minWidth: `${getColWidth('title')}px`}}
                className="relative px-3 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('title')}
                  className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                >
                  Task name
                  {renderSortIcon('title')}
                </button>
                <span
                  role="separator"
                  aria-orientation="vertical"
                  onMouseDown={(e) => startResize('title', e)}
                  className="absolute right-0 top-1.5 bottom-1.5 w-1.5 cursor-col-resize rounded hover:bg-accent-primary/50"
                />
              </th>
              {visibleCols.status && (
                <th
                  style={{
                    width: `${getColWidth('status')}px`,
                    minWidth: `${getColWidth('status')}px`,
                  }}
                  className="relative px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('status')}
                    className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                  >
                    Status
                    {renderSortIcon('status')}
                  </button>
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    onMouseDown={(e) => startResize('status', e)}
                    className="absolute right-0 top-1.5 bottom-1.5 w-1.5 cursor-col-resize rounded hover:bg-accent-primary/50"
                  />
                </th>
              )}
              {visibleCols.priority && (
                <th
                  style={{
                    width: `${getColWidth('priority')}px`,
                    minWidth: `${getColWidth('priority')}px`,
                  }}
                  className="relative px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('priority')}
                    className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                  >
                    Priority
                    {renderSortIcon('priority')}
                  </button>
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    onMouseDown={(e) => startResize('priority', e)}
                    className="absolute right-0 top-1.5 bottom-1.5 w-1.5 cursor-col-resize rounded hover:bg-accent-primary/50"
                  />
                </th>
              )}
              {visibleCols.due_date && (
                <th
                  style={{
                    width: `${getColWidth('due_date')}px`,
                    minWidth: `${getColWidth('due_date')}px`,
                  }}
                  className="relative px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('due_date')}
                    className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                  >
                    Due date
                    {renderSortIcon('due_date')}
                  </button>
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    onMouseDown={(e) => startResize('due_date', e)}
                    className="absolute right-0 top-1.5 bottom-1.5 w-1.5 cursor-col-resize rounded hover:bg-accent-primary/50"
                  />
                </th>
              )}
              {visibleCols.labels && (
                <th
                  style={{
                    width: `${getColWidth('labels')}px`,
                    minWidth: `${getColWidth('labels')}px`,
                  }}
                  className="relative px-3 py-2.5 whitespace-nowrap"
                >
                  Labels
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    onMouseDown={(e) => startResize('labels', e)}
                    className="absolute right-0 top-1.5 bottom-1.5 w-1.5 cursor-col-resize rounded hover:bg-accent-primary/50"
                  />
                </th>
              )}
              {visibleCols.section && (
                <th
                  style={{
                    width: `${getColWidth('section')}px`,
                    minWidth: `${getColWidth('section')}px`,
                  }}
                  className="relative px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('section')}
                    className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                  >
                    Section
                    {renderSortIcon('section')}
                  </button>
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    onMouseDown={(e) => startResize('section', e)}
                    className="absolute right-0 top-1.5 bottom-1.5 w-1.5 cursor-col-resize rounded hover:bg-accent-primary/50"
                  />
                </th>
              )}
              {visibleCols.duration && (
                <th
                  style={{
                    width: `${getColWidth('duration')}px`,
                    minWidth: `${getColWidth('duration')}px`,
                  }}
                  className="relative px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('duration')}
                    className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                  >
                    Est. duration
                    {renderSortIcon('duration')}
                  </button>
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    onMouseDown={(e) => startResize('duration', e)}
                    className="absolute right-0 top-1.5 bottom-1.5 w-1.5 cursor-col-resize rounded hover:bg-accent-primary/50"
                  />
                </th>
              )}
              {visibleCols.created_at && (
                <th
                  style={{
                    width: `${getColWidth('created_at')}px`,
                    minWidth: `${getColWidth('created_at')}px`,
                  }}
                  className="relative px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('created_at')}
                    className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                  >
                    Created date
                    {renderSortIcon('created_at')}
                  </button>
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    onMouseDown={(e) => startResize('created_at', e)}
                    className="absolute right-0 top-1.5 bottom-1.5 w-1.5 cursor-col-resize rounded hover:bg-accent-primary/50"
                  />
                </th>
              )}
              <th className="w-10 px-2 py-2.5" aria-label="Actions" />
            </tr>
          </thead>

          <tbody className="divide-y divide-border-subtle">
            {sortedTasks.map((task) => {
              const isCompleted = task.status === 'completed';
              const isSelected = isDetailsOpen && selectedTaskId === task.id;
              const isBulkSelected =
                selectionScope === scopeKey && selectedBulkIds.includes(task.id);
              const overdue = isTaskOverdue(task);
              const dueLabel = formatDueDateLabel(
                task.dueDate,
                prefs.showDueTimes ? task.dueTime : null,
              );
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
                    isBulkSelected
                      ? 'bg-accent-primary-subtle/25'
                      : isSelected
                        ? 'bg-surface-active'
                        : 'hover:bg-surface-hover/60',
                  )}
                >
                  <td
                    className={cn('px-2.5 text-center', cellPy)}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isBulkSelected}
                      aria-label={`Select "${task.title}"`}
                      onClick={() => toggleTaskSelection(task.id, scopeKey)}
                      className={cn(
                        'mx-auto flex h-3.5 w-3.5 items-center justify-center rounded-xs border transition-colors cursor-pointer',
                        isBulkSelected
                          ? 'border-accent-primary bg-accent-primary text-white'
                          : 'border-border-strong bg-surface-primary hover:border-accent-primary',
                      )}
                    >
                      {isBulkSelected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                    </button>
                  </td>

                  <td className={cn('px-2', cellPy)} onClick={(e) => e.stopPropagation()}>
                    <TaskCheckbox
                      checked={isCompleted}
                      priority={task.priority}
                      onToggle={() => void handleToggleComplete(task)}
                      label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
                    />
                  </td>

                  <td className={cn('px-3', cellPy)}>
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          'truncate font-medium',
                          isCompleted ? 'line-through text-content-muted' : 'text-content-main',
                        )}
                      >
                        {task.title}
                      </span>
                      {task.isRecurring && (
                        <span
                          className="inline-flex items-center gap-1 text-xs text-accent-primary shrink-0"
                          title={
                            task.isRecurrenceModified
                              ? `${task.recurrenceSummary ?? 'Recurring'} (Modified)`
                              : (task.recurrenceSummary ?? 'Recurring task')
                          }
                        >
                          <Repeat className="h-3 w-3" />
                        </span>
                      )}
                      {task.subtaskCount > 0 && (
                        <span className="inline-flex items-center gap-0.5 font-mono text-xs text-content-muted tabular-nums shrink-0">
                          <GitBranch className="h-3 w-3" />
                          {task.completedSubtaskCount}/{task.subtaskCount}
                        </span>
                      )}
                    </div>
                  </td>

                  {visibleCols.status && (
                    <td className={cn('px-3 whitespace-nowrap', cellPy)}>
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
                      className={cn('px-3 whitespace-nowrap', cellPy)}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <TaskPriorityIndicator
                        priority={task.priority}
                        onChange={(p) => void handlePriorityChange(task, p)}
                      />
                    </td>
                  )}

                  {visibleCols.due_date && (
                    <td
                      className={cn(
                        'px-3 whitespace-nowrap font-mono text-xs tabular-nums',
                        cellPy,
                      )}
                    >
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
                    <td className={cn('px-3', cellPy)}>
                      {task.labels.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1">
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
                    <td
                      className={cn(
                        'px-3 whitespace-nowrap text-xs text-content-secondary truncate',
                        cellPy,
                      )}
                    >
                      {sectionLabel}
                    </td>
                  )}

                  {visibleCols.duration && (
                    <td
                      className={cn(
                        'px-3 whitespace-nowrap font-mono text-xs text-content-secondary tabular-nums',
                        cellPy,
                      )}
                    >
                      {durationLabel ?? '—'}
                    </td>
                  )}

                  {visibleCols.created_at && (
                    <td
                      className={cn(
                        'px-3 whitespace-nowrap font-mono text-xs text-content-muted tabular-nums',
                        cellPy,
                      )}
                    >
                      {formatTimestamp(task.createdAt)}
                    </td>
                  )}

                  <td
                    className={cn('px-2 text-right', cellPy)}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <TaskActionsDropdown task={task} handlers={menuHandlers} />
                  </td>
                </tr>
              );
            })}

            {sortedTasks.length === 0 && (
              <tr>
                <td colSpan={11} className="px-4 py-8 text-center text-xs text-content-muted">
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
        task={moveTarget}
        open={Boolean(moveTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setMoveTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="Move task to Trash?"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" and any nested subtasks will be moved to Trash.`
            : ''
        }
        confirmLabel="Move to Trash"
        variant="danger"
        onConfirm={() => void confirmSoftDelete()}
      />
    </div>
  );
}

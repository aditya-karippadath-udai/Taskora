import {useMemo, useRef, useState} from 'react';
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
import type {
  SortDirection,
  TableColumnKey,
  Task,
  TaskSortField,
  ViewDensity,
} from '@/features/tasks/types/task';
import {
  formatDueDateLabel,
  formatTimestamp,
  isTaskOverdue,
  sortTasks,
} from '@/features/tasks/utils/taskValidation';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useSelectionStore} from '@/stores/selectionStore';
import {useViewPreferencesStore} from '@/stores/viewPreferencesStore';
import {createDefaultViewPreferences} from '@/features/workspace/services/webWorkspaceStorage';
import {cn} from '@/utils/cn';

const TABLE_COLUMNS: {
  key: TableColumnKey;
  label: string;
  sortField?: TaskSortField;
  defaultWidth: number;
}[] = [
  {key: 'task', label: 'Task', sortField: 'title', defaultWidth: 280},
  {key: 'priority', label: 'Priority', sortField: 'priority', defaultWidth: 110},
  {key: 'status', label: 'Status', sortField: 'status', defaultWidth: 110},
  {key: 'dueDate', label: 'Due Date', sortField: 'due_date', defaultWidth: 140},
  {key: 'project', label: 'Project', sortField: 'project', defaultWidth: 150},
  {key: 'section', label: 'Section', defaultWidth: 130},
  {key: 'labels', label: 'Labels', defaultWidth: 180},
  {key: 'createdAt', label: 'Created Date', sortField: 'created_at', defaultWidth: 165},
];

export interface TaskTableViewProps {
  tasks: Task[];
  scopeKey: string;
  density?: ViewDensity;
  showDueTimes?: boolean;
  sectionNamesById?: Record<string, string>;
  onInlineCreate?: (title: string) => Promise<void>;
  inlineCreatePlaceholder?: string;
}

export function TaskTableView({
  tasks,
  scopeKey,
  density = 'comfortable',
  showDueTimes = true,
  sectionNamesById = {},
  onInlineCreate,
  inlineCreatePlaceholder = 'Quick add a task row...',
}: TaskTableViewProps) {
  const [quickRowTitle, setQuickRowTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const prefs = useViewPreferencesStore(
    (state) => state.prefsByScope[scopeKey] ?? createDefaultViewPreferences(scopeKey),
  );
  const updatePreferences = useViewPreferencesStore((state) => state.updatePreferences);

  const selectedTaskId = useDetailsPanelStore((state) => state.selectedTaskId);
  const isDetailsOpen = useDetailsPanelStore((state) => state.isOpen);

  const selectedBulkIds = useSelectionStore((state) => state.selectedTaskIds);
  const selectionScope = useSelectionStore((state) => state.selectionScope);
  const toggleTaskSelection = useSelectionStore((state) => state.toggleTaskSelection);
  const selectAllInScope = useSelectionStore((state) => state.selectAllInScope);
  const clearSelection = useSelectionStore((state) => state.clearSelection);

  const projects = useProjectStore((state) => state.projects);
  const sectionsByProject = useProjectStore((state) => state.sectionsByProject);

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

  const resizeRef = useRef<{
    columnKey: TableColumnKey;
    startX: number;
    startWidth: number;
  } | null>(null);

  const {projectNamesById, projectColorsById, allSectionNames} = useMemo(() => {
    const pNames: Record<string, string> = {};
    const pColors: Record<string, string> = {};
    for (const p of projects) {
      pNames[p.id] = p.name;
      pColors[p.id] = p.color;
    }
    const sNames: Record<string, string> = {...sectionNamesById};
    for (const list of Object.values(sectionsByProject)) {
      for (const s of list) {
        sNames[s.id] = s.name;
      }
    }
    return {projectNamesById: pNames, projectColorsById: pColors, allSectionNames: sNames};
  }, [projects, sectionsByProject, sectionNamesById]);

  const sortedTasks = useMemo(
    () =>
      sortTasks(tasks, prefs.sortBy, prefs.sortDirection, {
        projectNamesById,
      }),
    [tasks, prefs.sortBy, prefs.sortDirection, projectNamesById],
  );

  const visibleColumnSet = useMemo(() => new Set(prefs.visibleColumns), [prefs.visibleColumns]);

  const toggleColumnVisibility = (key: TableColumnKey) => {
    if (key === 'task') return; // always keep task title visible
    const exists = visibleColumnSet.has(key);
    const next = exists
      ? prefs.visibleColumns.filter((k) => k !== key)
      : [...prefs.visibleColumns, key];
    void updatePreferences(scopeKey, {visibleColumns: next});
  };

  const handleSort = (field?: TaskSortField) => {
    if (!field) return;
    if (prefs.sortBy === field) {
      const nextDir: SortDirection = prefs.sortDirection === 'asc' ? 'desc' : 'asc';
      void updatePreferences(scopeKey, {sortDirection: nextDir});
    } else {
      void updatePreferences(scopeKey, {sortBy: field, sortDirection: 'asc'});
    }
  };

  const getColumnWidth = (col: (typeof TABLE_COLUMNS)[number]) => {
    return prefs.columnWidths[col.key] ?? col.defaultWidth;
  };

  const startResize = (colKey: TableColumnKey, defaultWidth: number, event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const startWidth = prefs.columnWidths[colKey] ?? defaultWidth;
    resizeRef.current = {columnKey: colKey, startX: event.clientX, startWidth};

    let latestWidth = startWidth;
    const onMouseMove = (moveEvt: MouseEvent) => {
      if (!resizeRef.current) return;
      const delta = moveEvt.clientX - resizeRef.current.startX;
      latestWidth = Math.max(85, Math.min(540, resizeRef.current.startWidth + delta));
      void updatePreferences(scopeKey, {
        columnWidths: {
          ...prefs.columnWidths,
          [colKey]: latestWidth,
        },
      });
    };

    const onMouseUp = () => {
      resizeRef.current = null;
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const renderSortIcon = (field?: TaskSortField) => {
    if (!field) return null;
    if (prefs.sortBy !== field) {
      return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    }
    return prefs.sortDirection === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-accent-primary" />
    ) : (
      <ArrowDown className="h-3 w-3 text-accent-primary" />
    );
  };

  const activeScopeSelected = selectionScope === scopeKey ? selectedBulkIds : [];
  const allSelected =
    sortedTasks.length > 0 && sortedTasks.every((t) => activeScopeSelected.includes(t.id));

  const cellPy = density === 'compact' ? 'py-1.5' : 'py-2.5';

  const handleQuickAddRow = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!onInlineCreate) return;
    const trimmed = quickRowTitle.trim();
    if (!trimmed) return;
    setIsCreating(true);
    try {
      await onInlineCreate(trimmed);
      setQuickRowTitle('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to create task.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Header Controls */}
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono text-xs text-content-muted tabular-nums">
          {sortedTasks.length} {sortedTasks.length === 1 ? 'task' : 'tasks'}
        </p>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="sm" variant="secondary" className="h-8 text-xs">
              <Columns3 className="h-3.5 w-3.5" />
              Columns
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Visible Columns</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {TABLE_COLUMNS.filter((c) => c.key !== 'task').map((col) => {
              const checked = visibleColumnSet.has(col.key);
              return (
                <DropdownMenuItem
                  key={col.key}
                  onSelect={(e) => {
                    e.preventDefault();
                    toggleColumnVisibility(col.key);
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
                  aria-label="Select all visible tasks"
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
              <th className="w-9 px-2 py-2.5" aria-label="Complete" />

              {TABLE_COLUMNS.filter((col) => visibleColumnSet.has(col.key)).map((col) => (
                <th
                  key={col.key}
                  style={{width: `${getColumnWidth(col)}px`, minWidth: `${getColumnWidth(col)}px`}}
                  className="relative select-none px-3 py-2.5"
                >
                  {col.sortField ? (
                    <button
                      type="button"
                      onClick={() => handleSort(col.sortField)}
                      className="inline-flex items-center gap-1.5 hover:text-content-main cursor-pointer whitespace-nowrap"
                    >
                      <span>{col.label}</span>
                      {renderSortIcon(col.sortField)}
                    </button>
                  ) : (
                    <span className="whitespace-nowrap">{col.label}</span>
                  )}

                  {/* Column Resize Handle */}
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    aria-label={`Resize ${col.label} column`}
                    onMouseDown={(e) => startResize(col.key, col.defaultWidth, e)}
                    className="absolute right-0 top-1.5 bottom-1.5 w-1.5 cursor-col-resize rounded hover:bg-accent-primary/50"
                  />
                </th>
              ))}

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
              const dueLabel = formatDueDateLabel(task.dueDate, showDueTimes ? task.dueTime : null);
              const projectName = task.projectId
                ? (projectNamesById[task.projectId] ?? 'Project')
                : 'Inbox';
              const projectColor = task.projectId ? projectColorsById[task.projectId] : undefined;
              const sectionName = task.sectionId ? (allSectionNames[task.sectionId] ?? '—') : '—';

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

                  {visibleColumnSet.has('task') && (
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
                  )}

                  {visibleColumnSet.has('priority') && (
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

                  {visibleColumnSet.has('status') && (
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

                  {visibleColumnSet.has('dueDate') && (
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

                  {visibleColumnSet.has('project') && (
                    <td
                      className={cn(
                        'px-3 whitespace-nowrap text-xs text-content-secondary',
                        cellPy,
                      )}
                    >
                      <span className="inline-flex items-center gap-1.5 truncate max-w-full">
                        {projectColor && (
                          <span
                            className="h-2 w-2 rounded-xs shrink-0"
                            style={{backgroundColor: projectColor}}
                          />
                        )}
                        <span className="truncate">{projectName}</span>
                      </span>
                    </td>
                  )}

                  {visibleColumnSet.has('section') && (
                    <td
                      className={cn(
                        'px-3 whitespace-nowrap text-xs text-content-secondary truncate',
                        cellPy,
                      )}
                    >
                      {sectionName}
                    </td>
                  )}

                  {visibleColumnSet.has('labels') && (
                    <td className={cn('px-3', cellPy)}>
                      {task.labels.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1">
                          {task.labels.slice(0, 3).map((label) => (
                            <LabelBadge key={label.id} label={label} size="xs" />
                          ))}
                          {task.labels.length > 3 && (
                            <span className="font-mono text-[11px] text-content-muted">
                              +{task.labels.length - 3}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-content-muted">—</span>
                      )}
                    </td>
                  )}

                  {visibleColumnSet.has('createdAt') && (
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
                <td
                  colSpan={visibleColumnSet.size + 3}
                  className="px-4 py-8 text-center text-xs text-content-muted"
                >
                  No tasks match the current view.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {onInlineCreate && (
          <form
            onSubmit={(e) => void handleQuickAddRow(e)}
            className="flex items-center gap-2 border-t border-border-subtle bg-surface-secondary/30 px-3 py-2"
          >
            <Plus className="h-4 w-4 text-content-muted shrink-0" />
            <Input
              value={quickRowTitle}
              onChange={(e) => setQuickRowTitle(e.target.value)}
              placeholder={inlineCreatePlaceholder}
              disabled={isCreating}
              className="h-8 border-transparent bg-transparent text-sm focus-visible:ring-0"
            />
            {quickRowTitle.trim() && (
              <Button type="submit" size="sm" variant="primary" disabled={isCreating}>
                Add Task
              </Button>
            )}
          </form>
        )}
      </div>

      <MoveToProjectDialog
        task={moveTarget}
        open={Boolean(moveTarget)}
        onOpenChange={(open) => {
          if (!open) setMoveTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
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

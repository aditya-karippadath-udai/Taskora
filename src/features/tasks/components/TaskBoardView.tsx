import {useMemo, useState} from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {
  CalendarDays,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  MoreHorizontal,
  Plus,
  Repeat,
  Star,
} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {IconButton} from '@/components/ui/icon-button';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {TaskCheckbox} from '@/features/tasks/components/TaskCheckbox';
import {TaskPriorityIndicator} from '@/features/tasks/components/TaskPriority';
import {
  TaskActionsDropdown,
  TaskContextMenuWrapper,
  type TaskMenuHandlers,
} from '@/features/tasks/components/TaskMenu';
import {MoveToProjectDialog} from '@/features/tasks/components/MoveToProjectDialog';
import {LabelBadge} from '@/features/labels/components/LabelBadge';
import {useTaskActions} from '@/features/tasks/hooks/useTaskActions';
import type {BoardGroupMode, Task, TaskPriority, ViewDensity} from '@/features/tasks/types/task';
import {
  PRIORITY_META,
  addDaysLocalYmd,
  formatDueDateLabel,
  getLocalTodayYmd,
  isTaskOverdue,
} from '@/features/tasks/utils/taskValidation';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useSelectionStore} from '@/stores/selectionStore';
import {useViewPreferencesStore} from '@/stores/viewPreferencesStore';
import {cn} from '@/utils/cn';

interface BoardColumnDef {
  key: string;
  title: string;
  color?: string;
  tasks: Task[];
  canDrop: boolean;
}

function BoardCard({
  task,
  isSelected,
  isBulkSelected,
  hasAnyBulkSelected,
  density,
  showDescriptions,
  showLabels,
  showDueTimes,
  projectName,
  projectColor,
  onSelect,
  onToggleBulkSelect,
  onToggleComplete,
  onPriorityChange,
  onToggleFavorite,
  menuHandlers,
}: {
  task: Task;
  isSelected: boolean;
  isBulkSelected: boolean;
  hasAnyBulkSelected: boolean;
  density: ViewDensity;
  showDescriptions: boolean;
  showLabels: boolean;
  showDueTimes: boolean;
  projectName?: string;
  projectColor?: string;
  onSelect: (task: Task) => void;
  onToggleBulkSelect?: (task: Task) => void;
  onToggleComplete: (task: Task) => void;
  onPriorityChange: (task: Task, priority: TaskPriority) => void;
  onToggleFavorite: (task: Task) => void;
  menuHandlers: TaskMenuHandlers;
}) {
  const {attributes, listeners, setNodeRef, transform, transition, isDragging} = useSortable({
    id: task.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isCompleted = task.status === 'completed';
  const isCompact = density === 'compact';
  const overdue = isTaskOverdue(task);
  const dueLabel = formatDueDateLabel(task.dueDate, showDueTimes ? task.dueTime : null);

  return (
    <TaskContextMenuWrapper task={task} handlers={menuHandlers}>
      <div
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        onClick={() => onSelect(task)}
        className={cn(
          'group rounded-lg border transition-colors cursor-pointer',
          isCompact ? 'p-2 space-y-1.5' : 'p-3 space-y-2',
          isDragging && 'opacity-50 shadow-(--shadow-elevated)',
          isBulkSelected
            ? 'border-accent-primary/60 bg-accent-primary-subtle/30'
            : isSelected
              ? 'border-accent-primary/60 bg-surface-active'
              : 'border-border-subtle bg-surface-card hover:border-border-default hover:bg-surface-hover/70',
        )}
      >
        <div className="flex items-start gap-2">
          {onToggleBulkSelect && (
            <button
              type="button"
              role="checkbox"
              aria-checked={isBulkSelected}
              aria-label={`Select "${task.title}"`}
              onClick={(e) => {
                e.stopPropagation();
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

          <div className="mt-0.5" onClick={(e) => e.stopPropagation()}>
            <TaskCheckbox
              checked={isCompleted}
              priority={task.priority}
              onToggle={() => onToggleComplete(task)}
              label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
            />
          </div>

          <p
            className={cn(
              'min-w-0 flex-1 text-sm font-medium leading-snug break-words',
              isCompleted ? 'line-through text-content-muted' : 'text-content-main',
            )}
          >
            {task.title}
          </p>

          <div
            className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
            onClick={(e) => e.stopPropagation()}
          >
            <TaskActionsDropdown task={task} handlers={menuHandlers} />
          </div>
        </div>

        {showDescriptions && task.description && !isCompact && (
          <p className="line-clamp-2 text-xs text-content-secondary">{task.description}</p>
        )}

        {showLabels && task.labels.length > 0 && (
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
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5 text-xs text-content-muted">
          <div className="flex items-center gap-2 min-w-0">
            {dueLabel && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 font-mono tabular-nums truncate',
                  overdue && 'text-status-danger font-medium',
                )}
              >
                <CalendarDays className="h-3 w-3 shrink-0" />
                <span>{dueLabel}</span>
              </span>
            )}
            {task.isRecurring && (
              <span
                className="inline-flex items-center gap-1 text-accent-primary truncate max-w-28"
                title={
                  task.isRecurrenceModified
                    ? `${task.recurrenceSummary ?? 'Recurring'} (Modified)`
                    : (task.recurrenceSummary ?? 'Recurring task')
                }
              >
                <Repeat className="h-3 w-3 shrink-0" />
                <span className="truncate">{task.recurrenceSummary ?? 'Recurring'}</span>
              </span>
            )}
            {projectName && (
              <span className="inline-flex items-center gap-1 truncate text-content-secondary">
                <span
                  className="h-2 w-2 rounded-xs shrink-0"
                  style={{backgroundColor: projectColor ?? '#64748B'}}
                />
                <span className="truncate max-w-24">{projectName}</span>
              </span>
            )}
            {task.subtaskCount > 0 && (
              <span className="inline-flex items-center gap-1 font-mono tabular-nums shrink-0">
                <GitBranch className="h-3 w-3" />
                <span>
                  {task.completedSubtaskCount}/{task.subtaskCount}
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
            <TaskPriorityIndicator
              priority={task.priority}
              onChange={(nextPriority) => onPriorityChange(task, nextPriority)}
            />
            <button
              type="button"
              aria-label={task.isFavorite ? 'Remove favorite' : 'Favorite task'}
              onClick={() => onToggleFavorite(task)}
              className={cn(
                'rounded p-0.5 transition-colors cursor-pointer',
                task.isFavorite
                  ? 'text-status-warning'
                  : 'text-content-muted opacity-0 group-hover:opacity-100 hover:text-status-warning',
              )}
            >
              <Star className="h-3.5 w-3.5" fill={task.isFavorite ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
      </div>
    </TaskContextMenuWrapper>
  );
}

function DroppableColumnShell({
  id,
  collapsed,
  children,
}: {
  id: string;
  collapsed: boolean;
  children: React.ReactNode;
}) {
  const {setNodeRef, isOver} = useDroppable({id});
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex shrink-0 flex-col rounded-xl border border-border-default bg-surface-secondary/50 transition-all max-h-[calc(100vh-280px)]',
        collapsed ? 'w-14 items-center p-2' : 'w-76 p-3',
        isOver && 'border-accent-primary/60 bg-accent-primary-subtle/20',
      )}
    >
      {children}
    </div>
  );
}

export interface TaskBoardViewProps {
  tasks: Task[];
  scopeKey: string;
  boardGroupMode?: BoardGroupMode;
  density?: ViewDensity;
  showDescriptions?: boolean;
  showLabels?: boolean;
  showDueTimes?: boolean;
  defaultProjectId?: string | null;
  defaultDueDate?: string | null;
}

export function TaskBoardView({
  tasks,
  scopeKey,
  boardGroupMode = 'status',
  density = 'comfortable',
  showDescriptions = true,
  showLabels = true,
  showDueTimes = true,
  defaultProjectId = null,
  defaultDueDate = null,
}: TaskBoardViewProps) {
  const [addingColumnKey, setAddingColumnKey] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [activeDragTaskId, setActiveDragTaskId] = useState<string | null>(null);

  const selectedTaskId = useDetailsPanelStore((state) => state.selectedTaskId);
  const isDetailsOpen = useDetailsPanelStore((state) => state.isOpen);

  const selectedBulkIds = useSelectionStore((state) => state.selectedTaskIds);
  const selectionScope = useSelectionStore((state) => state.selectionScope);
  const toggleTaskSelection = useSelectionStore((state) => state.toggleTaskSelection);
  const selectAllInScope = useSelectionStore((state) => state.selectAllInScope);

  const collapsedGroupsByScope = useViewPreferencesStore((state) => state.collapsedGroupsByScope);
  const toggleGroupCollapsed = useViewPreferencesStore((state) => state.toggleGroupCollapsed);

  const projects = useProjectStore((state) => state.projects);
  const createTask = useTaskStore((state) => state.createTask);
  const updateTask = useTaskStore((state) => state.updateTask);
  const completeTask = useTaskStore((state) => state.completeTask);
  const reopenTask = useTaskStore((state) => state.reopenTask);
  const moveTaskToProject = useTaskStore((state) => state.moveTaskToProject);
  const reorderTasks = useTaskStore((state) => state.reorderTasks);

  const {
    deleteTarget,
    setDeleteTarget,
    moveTarget,
    setMoveTarget,
    handleSelectTask,
    handleToggleComplete,
    handlePriorityChange,
    handleToggleFavorite,
    confirmSoftDelete,
    menuHandlers,
  } = useTaskActions();

  const sensors = useSensors(
    useSensor(PointerSensor, {activationConstraint: {distance: 6}}),
    useSensor(KeyboardSensor, {coordinateGetter: sortableKeyboardCoordinates}),
  );

  const todayYmd = getLocalTodayYmd();
  const tomorrowYmd = addDaysLocalYmd(1);

  const projectById = useMemo(() => {
    const map = new Map<string, {name: string; color: string}>();
    for (const p of projects) {
      map.set(p.id, {name: p.name, color: p.color});
    }
    return map;
  }, [projects]);

  const columns = useMemo<BoardColumnDef[]>(() => {
    if (boardGroupMode === 'priority') {
      return ([1, 2, 3, 4] as TaskPriority[]).map((p) => ({
        key: `board-col:priority:${p}`,
        title: `P${p} · ${PRIORITY_META[p].label}`,
        color: PRIORITY_META[p].colorHex,
        canDrop: true,
        tasks: tasks.filter((t) => t.priority === p).sort((a, b) => a.position - b.position),
      }));
    }

    if (boardGroupMode === 'due_date') {
      const overdue = tasks.filter(
        (t) => t.status === 'todo' && Boolean(t.dueDate) && (t.dueDate ?? '') < todayYmd,
      );
      const today = tasks.filter((t) => t.dueDate === todayYmd);
      const tomorrow = tasks.filter((t) => t.dueDate === tomorrowYmd);
      const upcoming = tasks.filter((t) => Boolean(t.dueDate) && (t.dueDate ?? '') > tomorrowYmd);
      const noDate = tasks.filter((t) => !t.dueDate);

      return [
        {
          key: 'board-col:due:overdue',
          title: 'Overdue',
          color: '#EF4444',
          tasks: overdue,
          canDrop: false,
        },
        {key: 'board-col:due:today', title: 'Today', color: '#16A34A', tasks: today, canDrop: true},
        {
          key: 'board-col:due:tomorrow',
          title: 'Tomorrow',
          color: '#3B82F6',
          tasks: tomorrow,
          canDrop: true,
        },
        {
          key: 'board-col:due:upcoming',
          title: 'Upcoming',
          color: '#8B5CF6',
          tasks: upcoming,
          canDrop: true,
        },
        {key: 'board-col:due:none', title: 'No Date', tasks: noDate, canDrop: true},
      ];
    }

    if (boardGroupMode === 'project') {
      const activeProjects = projects.filter((p) => !p.isArchived);
      const cols: BoardColumnDef[] = [
        {
          key: 'board-col:project:__inbox__',
          title: 'Inbox',
          canDrop: true,
          tasks: tasks.filter((t) => !t.projectId).sort((a, b) => a.position - b.position),
        },
        ...activeProjects.map((proj) => ({
          key: `board-col:project:${proj.id}`,
          title: proj.name,
          color: proj.color,
          canDrop: true,
          tasks: tasks
            .filter((t) => t.projectId === proj.id)
            .sort((a, b) => a.position - b.position),
        })),
      ];
      return cols;
    }

    // default 'status'
    return [
      {
        key: 'board-col:status:todo',
        title: 'To Do',
        color: '#3B82F6',
        canDrop: true,
        tasks: tasks.filter((t) => t.status === 'todo').sort((a, b) => a.position - b.position),
      },
      {
        key: 'board-col:status:completed',
        title: 'Completed',
        color: '#16A34A',
        canDrop: true,
        tasks: tasks
          .filter((t) => t.status === 'completed')
          .sort((a, b) => a.position - b.position),
      },
    ];
  }, [boardGroupMode, tasks, projects, todayYmd, tomorrowYmd]);

  const taskToColumnKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const col of columns) {
      for (const task of col.tasks) {
        map.set(task.id, col.key);
      }
    }
    return map;
  }, [columns]);

  const activeDragTask = useMemo(
    () => tasks.find((t) => t.id === activeDragTaskId) ?? null,
    [tasks, activeDragTaskId],
  );

  const hasAnyBulkSelected = selectionScope === scopeKey && selectedBulkIds.length > 0;

  const handleAddTaskInColumn = async (event: React.FormEvent, colKey: string) => {
    event.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) {
      return;
    }

    let priority: TaskPriority = 4;
    let dueDate: string | null = defaultDueDate;
    let projectId: string | null = defaultProjectId;
    let markCompleted = false;

    if (colKey.startsWith('board-col:priority:')) {
      priority = Number(colKey.split(':')[2]) as TaskPriority;
    } else if (colKey === 'board-col:due:today') {
      dueDate = todayYmd;
    } else if (colKey === 'board-col:due:tomorrow') {
      dueDate = tomorrowYmd;
    } else if (colKey === 'board-col:due:upcoming') {
      dueDate = addDaysLocalYmd(3);
    } else if (colKey === 'board-col:due:none') {
      dueDate = null;
    } else if (colKey === 'board-col:project:__inbox__') {
      projectId = null;
    } else if (colKey.startsWith('board-col:project:')) {
      projectId = colKey.slice('board-col:project:'.length);
    } else if (colKey === 'board-col:status:completed') {
      markCompleted = true;
    }

    try {
      const created = await createTask({
        title: trimmed,
        priority,
        dueDate,
        projectId,
      });
      if (markCompleted) {
        await completeTask(created.id);
      }
      setNewTaskTitle('');
      toast.success(`Added "${trimmed}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to add task.');
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragTaskId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragTaskId(null);
    const {active, over} = event;
    if (!over) {
      return;
    }
    const draggedId = String(active.id);
    const overId = String(over.id);
    if (draggedId === overId) {
      return;
    }

    const sourceColKey = taskToColumnKey.get(draggedId);
    const targetColKey = overId.startsWith('board-col:') ? overId : taskToColumnKey.get(overId);
    if (!sourceColKey || !targetColKey) {
      return;
    }

    try {
      if (sourceColKey === targetColKey) {
        const col = columns.find((c) => c.key === sourceColKey);
        if (!col) return;
        const oldIdx = col.tasks.findIndex((t) => t.id === draggedId);
        const newIdx = col.tasks.findIndex((t) => t.id === overId);
        if (oldIdx !== -1 && newIdx !== -1 && oldIdx !== newIdx) {
          const reordered = arrayMove(col.tasks, oldIdx, newIdx);
          await reorderTasks(
            reordered.map((t) => t.id),
            null,
          );
        }
        return;
      }

      if (targetColKey.startsWith('board-col:status:')) {
        const nextStatus = targetColKey.endsWith(':completed') ? 'completed' : 'todo';
        if (nextStatus === 'completed') {
          await completeTask(draggedId);
        } else {
          await reopenTask(draggedId);
        }
      } else if (targetColKey.startsWith('board-col:priority:')) {
        const nextPriority = Number(targetColKey.split(':')[2]) as TaskPriority;
        await updateTask({id: draggedId, priority: nextPriority});
      } else if (targetColKey === 'board-col:due:today') {
        await updateTask({id: draggedId, dueDate: todayYmd});
      } else if (targetColKey === 'board-col:due:tomorrow') {
        await updateTask({id: draggedId, dueDate: tomorrowYmd});
      } else if (targetColKey === 'board-col:due:upcoming') {
        await updateTask({id: draggedId, dueDate: addDaysLocalYmd(3)});
      } else if (targetColKey === 'board-col:due:none') {
        await updateTask({id: draggedId, dueDate: null});
      } else if (targetColKey === 'board-col:project:__inbox__') {
        await moveTaskToProject(draggedId, null, null);
      } else if (targetColKey.startsWith('board-col:project:')) {
        const nextProjId = targetColKey.slice('board-col:project:'.length);
        await moveTaskToProject(draggedId, nextProjId, null);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to move task card.');
    }
  };

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={(e) => void handleDragEnd(e)}
      >
        <div className="flex items-start gap-4 overflow-x-auto pb-4">
          {columns.map((col) => {
            const isCollapsed = Boolean(collapsedGroupsByScope[scopeKey]?.[col.key]);
            const isAddingHere = addingColumnKey === col.key;

            if (isCollapsed) {
              return (
                <DroppableColumnShell key={col.key} id={col.key} collapsed>
                  <button
                    type="button"
                    aria-label={`Expand ${col.title}`}
                    onClick={() => toggleGroupCollapsed(scopeKey, col.key)}
                    className="flex flex-col items-center gap-3 py-2 text-content-secondary hover:text-content-main cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                    {col.color && (
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{backgroundColor: col.color}}
                      />
                    )}
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      {col.tasks.length}
                    </span>
                    <span
                      className="text-xs font-semibold tracking-wide"
                      style={{writingMode: 'vertical-rl'}}
                    >
                      {col.title}
                    </span>
                  </button>
                </DroppableColumnShell>
              );
            }

            return (
              <DroppableColumnShell key={col.key} id={col.key} collapsed={false}>
                <div className="mb-3 flex items-center justify-between gap-2 px-0.5">
                  <div className="flex min-w-0 items-center gap-2">
                    {col.color && (
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{backgroundColor: col.color}}
                        aria-hidden="true"
                      />
                    )}
                    <h3 className="truncate text-sm font-semibold text-content-main">
                      {col.title}
                    </h3>
                    <span className="font-mono text-xs text-content-muted tabular-nums">
                      {col.tasks.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <IconButton
                      label={`Add task to ${col.title}`}
                      size="sm"
                      onClick={() => {
                        setAddingColumnKey(col.key);
                        setNewTaskTitle('');
                      }}
                    >
                      <Plus className="h-4 w-4" />
                    </IconButton>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <IconButton label={`Column options for ${col.title}`} size="sm">
                          <MoreHorizontal className="h-4 w-4" />
                        </IconButton>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            setAddingColumnKey(col.key);
                            setNewTaskTitle('');
                          }}
                        >
                          <Plus className="h-4 w-4" />
                          Add Task
                        </DropdownMenuItem>
                        {col.tasks.length > 0 && (
                          <DropdownMenuItem
                            onSelect={() =>
                              selectAllInScope(
                                col.tasks.map((t) => t.id),
                                scopeKey,
                              )
                            }
                          >
                            <CheckSquare className="h-4 w-4" />
                            Select All in Column
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onSelect={() => toggleGroupCollapsed(scopeKey, col.key)}>
                          <ChevronLeft className="h-4 w-4" />
                          Collapse Column
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                  <SortableContext
                    items={col.tasks.map((t) => t.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {col.tasks.map((task) => {
                      const proj = task.projectId ? projectById.get(task.projectId) : undefined;
                      return (
                        <BoardCard
                          key={task.id}
                          task={task}
                          isSelected={isDetailsOpen && selectedTaskId === task.id}
                          isBulkSelected={
                            selectionScope === scopeKey && selectedBulkIds.includes(task.id)
                          }
                          hasAnyBulkSelected={hasAnyBulkSelected}
                          density={density}
                          showDescriptions={showDescriptions}
                          showLabels={showLabels}
                          showDueTimes={showDueTimes}
                          projectName={proj?.name}
                          projectColor={proj?.color}
                          onSelect={handleSelectTask}
                          onToggleBulkSelect={(t) => toggleTaskSelection(t.id, scopeKey)}
                          onToggleComplete={(t) => void handleToggleComplete(t)}
                          onPriorityChange={(t, p) => void handlePriorityChange(t, p)}
                          onToggleFavorite={(t) => void handleToggleFavorite(t)}
                          menuHandlers={menuHandlers}
                        />
                      );
                    })}
                  </SortableContext>

                  {col.tasks.length === 0 && !isAddingHere && (
                    <div className="rounded-lg border border-dashed border-border-default px-3 py-6 text-center text-xs text-content-muted">
                      Drag cards here or add a task
                    </div>
                  )}
                </div>

                <div className="mt-2.5 pt-2 border-t border-border-subtle">
                  {isAddingHere ? (
                    <form
                      onSubmit={(e) => void handleAddTaskInColumn(e, col.key)}
                      className="space-y-2"
                    >
                      <Input
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder="Task title..."
                        autoFocus
                        className="h-8 text-xs"
                      />
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="submit"
                          size="sm"
                          variant="primary"
                          disabled={!newTaskTitle.trim()}
                        >
                          Add
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setAddingColumnKey(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAddingColumnKey(col.key);
                        setNewTaskTitle('');
                      }}
                      className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-content-secondary hover:bg-surface-hover hover:text-content-main transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add task
                    </button>
                  )}
                </div>
              </DroppableColumnShell>
            );
          })}
        </div>

        <DragOverlay>
          {activeDragTask ? (
            <div className="w-72 rounded-lg border border-accent-primary bg-surface-elevated p-3 text-sm font-medium text-content-main shadow-(--shadow-elevated)">
              {activeDragTask.title}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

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
    </>
  );
}

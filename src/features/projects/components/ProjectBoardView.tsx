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
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  GitBranch,
  MoreHorizontal,
  Pencil,
  Plus,
  Star,
  Trash2,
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
  DropdownMenuSeparator,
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
import type {Project, Section} from '@/features/projects/types/project';
import type {Task, TaskPriority} from '@/features/tasks/types/task';
import {formatDueDateLabel, isTaskOverdue} from '@/features/tasks/utils/taskValidation';
import {validateSectionName} from '@/features/projects/utils/projectMeta';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useUIStore} from '@/stores/uiStore';
import {cn} from '@/utils/cn';

const UNSECTIONED_COLUMN_ID = 'board-col:unsectioned';

function getColumnId(sectionId: string | null): string {
  return sectionId ? `board-col:${sectionId}` : UNSECTIONED_COLUMN_ID;
}

function parseColumnId(columnId: string): string | null | undefined {
  if (columnId === UNSECTIONED_COLUMN_ID) {
    return null;
  }
  if (columnId.startsWith('board-col:')) {
    return columnId.slice('board-col:'.length);
  }
  return undefined;
}

function BoardTaskCard({
  task,
  isSelected,
  onSelect,
  onToggleComplete,
  onPriorityChange,
  onToggleFavorite,
  menuHandlers,
}: {
  task: Task;
  isSelected: boolean;
  onSelect: (task: Task) => void;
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
  const overdue = isTaskOverdue(task);
  const dueLabel = formatDueDateLabel(task.dueDate, task.dueTime);

  return (
    <TaskContextMenuWrapper task={task} handlers={menuHandlers}>
      <div
        ref={setNodeRef}
        style={style}
        {...attributes}
        {...listeners}
        onClick={() => onSelect(task)}
        className={cn(
          'group rounded-lg border p-3 transition-colors cursor-pointer space-y-2',
          isDragging && 'opacity-50 shadow-(--shadow-elevated)',
          isSelected
            ? 'border-accent-primary/60 bg-surface-active'
            : 'border-border-subtle bg-surface-card hover:border-border-default hover:bg-surface-hover/70',
        )}
      >
        <div className="flex items-start gap-2">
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

        {task.description && (
          <p className="line-clamp-2 text-xs text-content-secondary">{task.description}</p>
        )}

        {task.labels.length > 0 && (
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

function DroppableBoardColumn({id, children}: {id: string; children: React.ReactNode}) {
  const {setNodeRef, isOver} = useDroppable({id});
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex w-76 shrink-0 flex-col rounded-xl border border-border-default bg-surface-secondary/50 p-3 transition-colors max-h-[calc(100vh-290px)]',
        isOver && 'border-accent-primary/60 bg-accent-primary-subtle/20',
      )}
    >
      {children}
    </div>
  );
}

export function ProjectBoardView({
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

  const createSection = useProjectStore((state) => state.createSection);
  const updateSection = useProjectStore((state) => state.updateSection);
  const deleteSection = useProjectStore((state) => state.deleteSection);
  const reorderSections = useProjectStore((state) => state.reorderSections);

  const createTask = useTaskStore((state) => state.createTask);
  const updateTask = useTaskStore((state) => state.updateTask);
  const completeTask = useTaskStore((state) => state.completeTask);
  const reopenTask = useTaskStore((state) => state.reopenTask);
  const duplicateTask = useTaskStore((state) => state.duplicateTask);
  const deleteTask = useTaskStore((state) => state.deleteTask);
  const moveTaskToSection = useTaskStore((state) => state.moveTaskToSection);
  const reorderTasks = useTaskStore((state) => state.reorderTasks);
  const loadSubtasks = useTaskStore((state) => state.loadSubtasks);
  const loadTaskActivity = useTaskStore((state) => state.loadTaskActivity);

  const [addingColumnKey, setAddingColumnKey] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [isAddingSection, setIsAddingSection] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');

  const [renamingSectionId, setRenamingSectionId] = useState<string | null>(null);
  const [renameSectionValue, setRenameSectionValue] = useState('');

  const [deleteSectionTarget, setDeleteSectionTarget] = useState<Section | null>(null);
  const [deleteTaskTarget, setDeleteTaskTarget] = useState<Task | null>(null);
  const [moveTaskTarget, setMoveTaskTarget] = useState<Task | null>(null);
  const [activeDragTaskId, setActiveDragTaskId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {activationConstraint: {distance: 6}}),
    useSensor(KeyboardSensor, {coordinateGetter: sortableKeyboardCoordinates}),
  );

  const visibleTasks = useMemo(
    () => (showCompleted ? tasks : tasks.filter((t) => t.status === 'todo')),
    [tasks, showCompleted],
  );

  const tasksByColumn = useMemo(() => {
    const map = new Map<string, Task[]>();
    map.set(UNSECTIONED_COLUMN_ID, []);
    for (const section of sections) {
      map.set(getColumnId(section.id), []);
    }

    for (const task of visibleTasks) {
      const colId = getColumnId(task.sectionId);
      const bucket = map.get(colId) ?? map.get(UNSECTIONED_COLUMN_ID)!;
      bucket.push(task);
    }

    for (const [, list] of map) {
      list.sort((a, b) => a.position - b.position);
    }
    return map;
  }, [visibleTasks, sections]);

  const activeDragTask = useMemo(
    () => tasks.find((t) => t.id === activeDragTaskId) ?? null,
    [tasks, activeDragTaskId],
  );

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

  const handleToggleFavorite = async (task: Task) => {
    try {
      await updateTask({id: task.id, isFavorite: !task.isFavorite});
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update favorite.');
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
    onToggleFavorite: (task) => void handleToggleFavorite(task),
    onDuplicate: (task) => void handleDuplicateTask(task),
    onDelete: (task) => setDeleteTaskTarget(task),
  };

  const handleAddTaskInColumn = async (event: React.FormEvent, sectionId: string | null) => {
    event.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) {
      return;
    }
    try {
      await createTask({
        title: trimmed,
        projectId: project.id,
        sectionId,
      });
      setNewTaskTitle('');
      toast.success(`Added "${trimmed}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to create task.');
    }
  };

  const handleCreateSection = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const cleanName = validateSectionName(newSectionName);
      await createSection({projectId: project.id, name: cleanName});
      setNewSectionName('');
      setIsAddingSection(false);
      toast.success(`Added section "${cleanName}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to create section.');
    }
  };

  const handleCommitRename = async (section: Section) => {
    const trimmed = renameSectionValue.trim();
    setRenamingSectionId(null);
    if (!trimmed || trimmed === section.name) {
      return;
    }
    try {
      await updateSection({id: section.id, name: trimmed});
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to rename section.');
    }
  };

  const handleMoveColumn = async (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= sections.length) {
      return;
    }
    const reordered = arrayMove(sections, index, nextIdx).map((s) => s.id);
    try {
      await reorderSections(project.id, reordered);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to reorder columns.');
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

    const draggedTask = tasks.find((t) => t.id === draggedId);
    if (!draggedTask) {
      return;
    }

    const sourceSectionId = draggedTask.sectionId ?? null;
    let targetSectionId: string | null = sourceSectionId;
    const directSection = parseColumnId(overId);
    const overTask = tasks.find((t) => t.id === overId);

    if (directSection !== undefined) {
      targetSectionId = directSection;
    } else if (overTask) {
      targetSectionId = overTask.sectionId ?? null;
    }

    try {
      if (sourceSectionId !== targetSectionId) {
        await moveTaskToSection(draggedId, targetSectionId);
        return;
      }

      const colTasks = tasksByColumn.get(getColumnId(sourceSectionId)) ?? [];
      const oldIdx = colTasks.findIndex((t) => t.id === draggedId);
      const newIdx = overTask ? colTasks.findIndex((t) => t.id === overTask.id) : -1;
      if (oldIdx !== -1 && newIdx !== -1 && oldIdx !== newIdx) {
        const reordered = arrayMove(colTasks, oldIdx, newIdx);
        await reorderTasks(
          reordered.map((t) => t.id),
          null,
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to move task card.');
    }
  };

  const columns: {key: string; section: Section | null; title: string; tasks: Task[]}[] = [
    {
      key: UNSECTIONED_COLUMN_ID,
      section: null,
      title: 'Unsectioned',
      tasks: tasksByColumn.get(UNSECTIONED_COLUMN_ID) ?? [],
    },
    ...sections.map((section) => ({
      key: getColumnId(section.id),
      section,
      title: section.name,
      tasks: tasksByColumn.get(getColumnId(section.id)) ?? [],
    })),
  ];

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={(event) => void handleDragEnd(event)}
      >
        <div className="flex items-start gap-4 overflow-x-auto pb-4">
          {columns.map((col) => {
            const section = col.section;
            const sectionIndex = section ? sections.findIndex((s) => s.id === section.id) : -1;
            const isAddingHere = addingColumnKey === col.key;

            return (
              <DroppableBoardColumn key={col.key} id={col.key}>
                {/* Column Header */}
                <div className="mb-3 flex items-center justify-between gap-2 px-0.5">
                  <div className="flex min-w-0 items-center gap-2">
                    {section && renamingSectionId === section.id ? (
                      <Input
                        value={renameSectionValue}
                        onChange={(e) => setRenameSectionValue(e.target.value)}
                        onBlur={() => void handleCommitRename(section)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleCommitRename(section);
                          } else if (e.key === 'Escape') {
                            setRenamingSectionId(null);
                          }
                        }}
                        autoFocus
                        className="h-7 text-sm font-semibold"
                      />
                    ) : (
                      <h3
                        onDoubleClick={() => {
                          if (section) {
                            setRenamingSectionId(section.id);
                            setRenameSectionValue(section.name);
                          }
                        }}
                        className="truncate text-sm font-semibold text-content-main"
                      >
                        {col.title}
                      </h3>
                    )}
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

                    {section && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <IconButton label={`Column menu for ${section.name}`} size="sm">
                            <MoreHorizontal className="h-4 w-4" />
                          </IconButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => {
                              setRenamingSectionId(section.id);
                              setRenameSectionValue(section.name);
                            }}
                          >
                            <Pencil className="h-4 w-4 text-content-secondary" />
                            Rename Column
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={sectionIndex <= 0}
                            onSelect={() => void handleMoveColumn(sectionIndex, -1)}
                          >
                            <ArrowLeft className="h-4 w-4 text-content-secondary" />
                            Move Left
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={sectionIndex === sections.length - 1}
                            onSelect={() => void handleMoveColumn(sectionIndex, 1)}
                          >
                            <ArrowRight className="h-4 w-4 text-content-secondary" />
                            Move Right
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-status-danger focus:text-status-danger"
                            onSelect={() => setDeleteSectionTarget(section)}
                          >
                            <Trash2 className="h-4 w-4" />
                            Delete Section
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>

                {/* Cards */}
                <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                  <SortableContext
                    items={col.tasks.map((t) => t.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {col.tasks.map((task) => (
                      <BoardTaskCard
                        key={task.id}
                        task={task}
                        isSelected={isDetailsOpen && selectedTaskId === task.id}
                        onSelect={handleSelectTask}
                        onToggleComplete={(t) => void handleToggleComplete(t)}
                        onPriorityChange={(t, p) => void handlePriorityChange(t, p)}
                        onToggleFavorite={(t) => void handleToggleFavorite(t)}
                        menuHandlers={menuHandlers}
                      />
                    ))}
                  </SortableContext>

                  {col.tasks.length === 0 && !isAddingHere && (
                    <div className="rounded-lg border border-dashed border-border-default px-3 py-6 text-center text-xs text-content-muted">
                      Drag cards here or add a task
                    </div>
                  )}
                </div>

                {/* Inline Add Task */}
                <div className="mt-2.5 pt-2 border-t border-border-subtle">
                  {isAddingHere ? (
                    <form
                      onSubmit={(e) => void handleAddTaskInColumn(e, section?.id ?? null)}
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
              </DroppableBoardColumn>
            );
          })}

          {/* Add Section Column */}
          <div className="w-72 shrink-0">
            {isAddingSection ? (
              <form
                onSubmit={(e) => void handleCreateSection(e)}
                className="rounded-xl border border-border-default bg-surface-card p-3 space-y-2.5"
              >
                <Input
                  value={newSectionName}
                  onChange={(e) => setNewSectionName(e.target.value)}
                  placeholder="New section name..."
                  autoFocus
                  className="h-8 text-sm"
                />
                <div className="flex items-center gap-2">
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    disabled={!newSectionName.trim()}
                  >
                    Add Section
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setIsAddingSection(false);
                      setNewSectionName('');
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setIsAddingSection(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border-default bg-surface-secondary/30 px-4 py-3 text-sm font-medium text-content-secondary hover:border-accent-primary hover:text-content-main transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add Section
              </button>
            )}
          </div>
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
        task={moveTaskTarget}
        open={Boolean(moveTaskTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setMoveTaskTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteSectionTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteSectionTarget(null);
          }
        }}
        title="Delete section?"
        description={
          deleteSectionTarget
            ? `Section "${deleteSectionTarget.name}" will be removed. Its tasks will move to Unsectioned inside "${project.name}".`
            : ''
        }
        confirmLabel="Delete Section"
        variant="danger"
        onConfirm={() => {
          if (deleteSectionTarget) {
            const target = deleteSectionTarget;
            setDeleteSectionTarget(null);
            void deleteSection(target.id, project.id).then(() =>
              toast.success(`Removed section "${target.name}"`),
            );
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
    </>
  );
}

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
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Plus,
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
import {TaskItem} from '@/features/tasks/components/TaskItem';
import {MoveToProjectDialog} from '@/features/tasks/components/MoveToProjectDialog';
import type {TaskMenuHandlers} from '@/features/tasks/components/TaskMenu';
import type {Project, Section} from '@/features/projects/types/project';
import type {Task, TaskPriority} from '@/features/tasks/types/task';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useUIStore} from '@/stores/uiStore';
import {validateSectionName} from '@/features/projects/utils/projectMeta';
import {cn} from '@/utils/cn';

const UNSECTIONED_DROP_ID = 'section:unsectioned';

function getSectionDropId(sectionId: string | null): string {
  return sectionId ? `section:${sectionId}` : UNSECTIONED_DROP_ID;
}

function parseSectionDropId(dropId: string): string | null | undefined {
  if (dropId === UNSECTIONED_DROP_ID) {
    return null;
  }
  if (dropId.startsWith('section:')) {
    return dropId.slice('section:'.length);
  }
  return undefined;
}

function DroppableSectionContainer({
  id,
  children,
  className,
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
}) {
  const {setNodeRef, isOver} = useDroppable({id});
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'rounded-lg transition-colors',
        isOver && 'ring-1 ring-accent-primary/50 bg-accent-primary-subtle/20',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ProjectListView({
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

  const [addingSectionName, setAddingSectionName] = useState('');
  const [isAddingSection, setIsAddingSection] = useState(false);

  const [renamingSectionId, setRenamingSectionId] = useState<string | null>(null);
  const [renameSectionValue, setRenameSectionValue] = useState('');

  const [inlineTaskSectionId, setInlineTaskSectionId] = useState<string | null | undefined>(
    undefined,
  );
  const [inlineTaskTitle, setInlineTaskTitle] = useState('');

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

  const tasksByContainer = useMemo(() => {
    const map = new Map<string, Task[]>();
    map.set(UNSECTIONED_DROP_ID, []);
    for (const section of sections) {
      map.set(getSectionDropId(section.id), []);
    }

    for (const task of visibleTasks) {
      const containerId = getSectionDropId(task.sectionId);
      const bucket = map.get(containerId) ?? map.get(UNSECTIONED_DROP_ID)!;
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
        toast.success(`Reopened "${task.title}"`);
      } else {
        await completeTask(task.id);
        toast.success(`Completed "${task.title}"`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update task.');
    }
  };

  const handlePriorityChange = async (task: Task, priority: TaskPriority) => {
    try {
      await updateTask({id: task.id, priority});
      toast.success(`Priority set to P${priority}`);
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

  const handleCreateSection = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const cleanName = validateSectionName(addingSectionName);
      await createSection({projectId: project.id, name: cleanName});
      setAddingSectionName('');
      setIsAddingSection(false);
      toast.success(`Added section "${cleanName}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to create section.');
    }
  };

  const handleCommitRenameSection = async (section: Section) => {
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

  const handleMoveSection = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sections.length) {
      return;
    }
    const nextOrder = arrayMove(sections, index, targetIdx).map((s) => s.id);
    try {
      await reorderSections(project.id, nextOrder);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to reorder sections.');
    }
  };

  const handleInlineAddTask = async (event: React.FormEvent, sectionId: string | null) => {
    event.preventDefault();
    const trimmed = inlineTaskTitle.trim();
    if (!trimmed) {
      return;
    }
    try {
      await createTask({
        title: trimmed,
        projectId: project.id,
        sectionId,
      });
      setInlineTaskTitle('');
      toast.success(`Added "${trimmed}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to create task.');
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
    const directDropSection = parseSectionDropId(overId);
    const overTask = tasks.find((t) => t.id === overId);

    if (directDropSection !== undefined) {
      targetSectionId = directDropSection;
    } else if (overTask) {
      targetSectionId = overTask.sectionId ?? null;
    }

    try {
      if (sourceSectionId !== targetSectionId) {
        await moveTaskToSection(draggedId, targetSectionId);
        return;
      }

      const containerTasks = tasksByContainer.get(getSectionDropId(sourceSectionId)) ?? [];
      const oldIdx = containerTasks.findIndex((t) => t.id === draggedId);
      const newIdx = overTask ? containerTasks.findIndex((t) => t.id === overTask.id) : -1;
      if (oldIdx !== -1 && newIdx !== -1 && oldIdx !== newIdx) {
        const reordered = arrayMove(containerTasks, oldIdx, newIdx);
        await reorderTasks(
          reordered.map((t) => t.id),
          null,
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to move task.');
    }
  };

  const unsectionedTasks = tasksByContainer.get(UNSECTIONED_DROP_ID) ?? [];

  return (
    <div className="space-y-6">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={(event) => void handleDragEnd(event)}
      >
        {/* Unsectioned Tasks Block */}
        {(unsectionedTasks.length > 0 || sections.length === 0) && (
          <DroppableSectionContainer id={UNSECTIONED_DROP_ID} className="space-y-2 p-1">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-content-muted">
                  {sections.length > 0 ? 'Unsectioned' : 'Tasks'}
                </h2>
                <span className="font-mono text-xs text-content-muted tabular-nums">
                  {unsectionedTasks.length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setInlineTaskSectionId(null);
                  setInlineTaskTitle('');
                }}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-content-secondary hover:bg-surface-hover hover:text-content-main transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add task
              </button>
            </div>

            <SortableContext
              items={unsectionedTasks.map((t) => t.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-1.5">
                {unsectionedTasks.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    isSelected={isDetailsOpen && selectedTaskId === task.id}
                    canDrag
                    showProjectContext={false}
                    onSelect={handleSelectTask}
                    onToggleComplete={(t) => void handleToggleComplete(t)}
                    onPriorityChange={(t, p) => void handlePriorityChange(t, p)}
                    onToggleFavorite={(t) => void handleToggleFavorite(t)}
                    menuHandlers={menuHandlers}
                  />
                ))}
              </div>
            </SortableContext>

            {unsectionedTasks.length === 0 && inlineTaskSectionId !== null && (
              <div className="rounded-lg border border-dashed border-border-default px-4 py-5 text-center text-xs text-content-muted">
                No unsectioned tasks yet. Drag tasks here or click &ldquo;Add task&rdquo;.
              </div>
            )}

            {inlineTaskSectionId === null && (
              <form
                onSubmit={(e) => void handleInlineAddTask(e, null)}
                className="flex items-center gap-2 rounded-lg border border-border-default bg-surface-card p-2"
              >
                <Input
                  value={inlineTaskTitle}
                  onChange={(e) => setInlineTaskTitle(e.target.value)}
                  placeholder="Task title..."
                  autoFocus
                  className="h-8 text-sm"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={!inlineTaskTitle.trim()}
                >
                  Add
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setInlineTaskSectionId(undefined)}
                >
                  Cancel
                </Button>
              </form>
            )}
          </DroppableSectionContainer>
        )}

        {/* Section Blocks */}
        {sections.map((section, index) => {
          const sectionTasks = tasksByContainer.get(getSectionDropId(section.id)) ?? [];
          const isRenaming = renamingSectionId === section.id;

          return (
            <DroppableSectionContainer
              key={section.id}
              id={getSectionDropId(section.id)}
              className="space-y-2 rounded-xl border border-border-subtle bg-surface-card/40 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    aria-label={section.isCollapsed ? 'Expand section' : 'Collapse section'}
                    onClick={() =>
                      void updateSection({id: section.id, isCollapsed: !section.isCollapsed})
                    }
                    className="rounded p-1 text-content-muted hover:bg-surface-hover hover:text-content-main cursor-pointer"
                  >
                    {section.isCollapsed ? (
                      <ChevronRight className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>

                  {isRenaming ? (
                    <Input
                      value={renameSectionValue}
                      onChange={(e) => setRenameSectionValue(e.target.value)}
                      onBlur={() => void handleCommitRenameSection(section)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleCommitRenameSection(section);
                        } else if (e.key === 'Escape') {
                          setRenamingSectionId(null);
                        }
                      }}
                      autoFocus
                      className="h-7 w-56 text-sm font-semibold"
                    />
                  ) : (
                    <h3
                      onDoubleClick={() => {
                        setRenamingSectionId(section.id);
                        setRenameSectionValue(section.name);
                      }}
                      className="truncate text-sm font-semibold text-content-main cursor-text"
                      title="Double-click to rename section"
                    >
                      {section.name}
                    </h3>
                  )}

                  <span className="font-mono text-xs text-content-muted tabular-nums">
                    {sectionTasks.length}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <IconButton
                    label={`Add task to ${section.name}`}
                    size="sm"
                    onClick={() => {
                      setInlineTaskSectionId(section.id);
                      setInlineTaskTitle('');
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </IconButton>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <IconButton label={`Section options for ${section.name}`} size="sm">
                        <MoreHorizontal className="h-4 w-4" />
                      </IconButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() => {
                          setInlineTaskSectionId(section.id);
                          setInlineTaskTitle('');
                        }}
                      >
                        <Plus className="h-4 w-4 text-content-secondary" />
                        Add Task
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => {
                          setRenamingSectionId(section.id);
                          setRenameSectionValue(section.name);
                        }}
                      >
                        <Pencil className="h-4 w-4 text-content-secondary" />
                        Rename Section
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={index === 0}
                        onSelect={() => void handleMoveSection(index, -1)}
                      >
                        <ArrowUp className="h-4 w-4 text-content-secondary" />
                        Move Up
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={index === sections.length - 1}
                        onSelect={() => void handleMoveSection(index, 1)}
                      >
                        <ArrowDown className="h-4 w-4 text-content-secondary" />
                        Move Down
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
                </div>
              </div>

              {!section.isCollapsed && (
                <div className="space-y-2 pt-1">
                  <SortableContext
                    items={sectionTasks.map((t) => t.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-1.5">
                      {sectionTasks.map((task) => (
                        <TaskItem
                          key={task.id}
                          task={task}
                          isSelected={isDetailsOpen && selectedTaskId === task.id}
                          canDrag
                          showProjectContext={false}
                          onSelect={handleSelectTask}
                          onToggleComplete={(t) => void handleToggleComplete(t)}
                          onPriorityChange={(t, p) => void handlePriorityChange(t, p)}
                          onToggleFavorite={(t) => void handleToggleFavorite(t)}
                          menuHandlers={menuHandlers}
                        />
                      ))}
                    </div>
                  </SortableContext>

                  {sectionTasks.length === 0 && inlineTaskSectionId !== section.id && (
                    <div className="rounded-md border border-dashed border-border-default px-3 py-3 text-center text-xs text-content-muted">
                      Drop tasks here or click + to add a task to {section.name}.
                    </div>
                  )}

                  {inlineTaskSectionId === section.id && (
                    <form
                      onSubmit={(e) => void handleInlineAddTask(e, section.id)}
                      className="flex items-center gap-2 rounded-lg border border-border-default bg-surface-card p-2"
                    >
                      <Input
                        value={inlineTaskTitle}
                        onChange={(e) => setInlineTaskTitle(e.target.value)}
                        placeholder={`Add task in ${section.name}...`}
                        autoFocus
                        className="h-8 text-sm"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        variant="primary"
                        disabled={!inlineTaskTitle.trim()}
                      >
                        Add
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setInlineTaskSectionId(undefined)}
                      >
                        Cancel
                      </Button>
                    </form>
                  )}
                </div>
              )}
            </DroppableSectionContainer>
          );
        })}

        <DragOverlay>
          {activeDragTask ? (
            <div className="rounded-lg border border-accent-primary bg-surface-elevated px-3 py-2 text-sm font-medium text-content-main shadow-(--shadow-elevated)">
              {activeDragTask.title}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Add Section Control */}
      <div>
        {isAddingSection ? (
          <form
            onSubmit={(e) => void handleCreateSection(e)}
            className="flex items-center gap-2 rounded-lg border border-border-default bg-surface-card p-2.5"
          >
            <Input
              value={addingSectionName}
              onChange={(e) => setAddingSectionName(e.target.value)}
              placeholder="Section name (e.g. In Progress, QA Review)..."
              autoFocus
              className="h-8 text-sm"
            />
            <Button type="submit" size="sm" variant="primary" disabled={!addingSectionName.trim()}>
              Add Section
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setIsAddingSection(false);
                setAddingSectionName('');
              }}
            >
              Cancel
            </Button>
          </form>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setIsAddingSection(true)}
            className="text-content-secondary hover:text-content-main"
          >
            <FolderPlus className="h-4 w-4" />
            Add Section
          </Button>
        )}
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
        open={Boolean(deleteSectionTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteSectionTarget(null);
          }
        }}
        title="Delete section?"
        description={
          deleteSectionTarget
            ? `Section "${deleteSectionTarget.name}" will be removed. Its tasks will remain safely in "${project.name}" as Unsectioned.`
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
    </div>
  );
}

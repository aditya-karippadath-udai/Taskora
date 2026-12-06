import {useMemo, useState} from 'react';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {toast} from 'sonner';
import {TaskItem} from '@/features/tasks/components/TaskItem';
import {MoveToProjectDialog} from '@/features/tasks/components/MoveToProjectDialog';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import type {TaskMenuHandlers} from '@/features/tasks/components/TaskMenu';
import type {
  PriorityFilter,
  SortDirection,
  Task,
  TaskGroupBy,
  TaskPriority,
  TaskSortField,
} from '@/features/tasks/types/task';
import {filterTasksByPriority, groupTasks, sortTasks} from '@/features/tasks/utils/taskValidation';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useUIStore} from '@/stores/uiStore';

export interface TaskListProps {
  tasks: Task[];
  sortBy?: TaskSortField;
  sortDirection?: SortDirection;
  groupBy?: TaskGroupBy;
  priorityFilter?: PriorityFilter;
  enableReorder?: boolean;
  showProjectContext?: boolean;
  highlightQuery?: string;
}

export function TaskList({
  tasks,
  sortBy = 'manual',
  sortDirection = 'asc',
  groupBy = 'none',
  priorityFilter = 'all',
  enableReorder = true,
  showProjectContext = true,
  highlightQuery,
}: TaskListProps) {
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [moveTarget, setMoveTarget] = useState<Task | null>(null);

  const selectedTaskId = useDetailsPanelStore((state) => state.selectedTaskId);
  const isDetailsOpen = useDetailsPanelStore((state) => state.isOpen);
  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);
  const openTaskEditor = useUIStore((state) => state.openTaskEditor);

  const completeTask = useTaskStore((state) => state.completeTask);
  const reopenTask = useTaskStore((state) => state.reopenTask);
  const updateTask = useTaskStore((state) => state.updateTask);
  const deleteTask = useTaskStore((state) => state.deleteTask);
  const duplicateTask = useTaskStore((state) => state.duplicateTask);
  const reorderTasks = useTaskStore((state) => state.reorderTasks);
  const loadSubtasks = useTaskStore((state) => state.loadSubtasks);
  const loadTaskActivity = useTaskStore((state) => state.loadTaskActivity);

  const sensors = useSensors(
    useSensor(PointerSensor, {activationConstraint: {distance: 6}}),
    useSensor(KeyboardSensor, {coordinateGetter: sortableKeyboardCoordinates}),
  );

  const organizedGroups = useMemo(() => {
    const filtered = filterTasksByPriority(tasks, priorityFilter);
    const sorted = sortTasks(filtered, sortBy, sortDirection);
    return groupTasks(sorted, groupBy);
  }, [tasks, priorityFilter, sortBy, sortDirection, groupBy]);

  const canDrag =
    enableReorder &&
    sortBy === 'manual' &&
    sortDirection === 'asc' &&
    groupBy === 'none' &&
    priorityFilter === 'all';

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
      toast.error(error instanceof Error ? error.message : 'Unable to update task status.');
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
      toast.error(error instanceof Error ? error.message : 'Unable to update favorite status.');
    }
  };

  const handleDuplicate = async (task: Task) => {
    try {
      const copy = await duplicateTask(task.id);
      toast.success(`Duplicated "${task.title}"`);
      openTaskPanel(copy);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to duplicate task.');
    }
  };

  const confirmSoftDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await deleteTask(target.id);
      toast.success(`Moved "${target.title}" to Trash`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to move task to Trash.');
    }
  };

  const menuHandlers: TaskMenuHandlers = {
    onOpenDetails: handleSelectTask,
    onEdit: (task) => openTaskEditor(task),
    onMoveTo: (task) => setMoveTarget(task),
    onToggleComplete: (task) => void handleToggleComplete(task),
    onToggleFavorite: (task) => void handleToggleFavorite(task),
    onDuplicate: (task) => void handleDuplicate(task),
    onDelete: (task) => setDeleteTarget(task),
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const {active, over} = event;
    if (!over || active.id === over.id || !canDrag) {
      return;
    }

    const flat = organizedGroups[0]?.tasks ?? [];
    const oldIndex = flat.findIndex((item) => item.id === active.id);
    const newIndex = flat.findIndex((item) => item.id === over.id);
    if (oldIndex === -1 || newIndex === -1) {
      return;
    }

    const reordered = arrayMove(flat, oldIndex, newIndex);
    try {
      await reorderTasks(
        reordered.map((t) => t.id),
        null,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to save task order.');
    }
  };

  return (
    <>
      <div className="space-y-5">
        {organizedGroups.map((group) => (
          <div key={group.key} className="space-y-2">
            {groupBy !== 'none' && (
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-semibold text-content-secondary">{group.label}</h3>
                <span className="font-mono text-xs text-content-muted tabular-nums">
                  {group.tasks.length}
                </span>
              </div>
            )}

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={(event) => void handleDragEnd(event)}
            >
              <SortableContext
                items={group.tasks.map((t) => t.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-1.5">
                  {group.tasks.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      isSelected={isDetailsOpen && selectedTaskId === task.id}
                      canDrag={canDrag}
                      showProjectContext={showProjectContext}
                      highlightQuery={highlightQuery}
                      onSelect={handleSelectTask}
                      onToggleComplete={(t) => void handleToggleComplete(t)}
                      onPriorityChange={(t, p) => void handlePriorityChange(t, p)}
                      onToggleFavorite={(t) => void handleToggleFavorite(t)}
                      menuHandlers={menuHandlers}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        ))}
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
            ? `"${deleteTarget.title}" and any nested subtasks will be moved to Trash. You can restore them later from Completed / Trash.`
            : ''
        }
        confirmLabel="Move to Trash"
        variant="danger"
        onConfirm={() => void confirmSoftDelete()}
      />
    </>
  );
}

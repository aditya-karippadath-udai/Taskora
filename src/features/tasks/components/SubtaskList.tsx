import {useEffect, useState} from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {Check, ChevronDown, ChevronRight, Edit3, GripVertical, Plus, Trash2, X} from 'lucide-react';
import {toast} from 'sonner';
import {cn} from '@/utils/cn';
import {TaskCheckbox} from '@/features/tasks/components/TaskCheckbox';
import {Input} from '@/components/ui/input';
import {Button} from '@/components/ui/button';
import {IconButton} from '@/components/ui/icon-button';
import type {Task} from '@/features/tasks/types/task';
import {useTaskStore} from '@/features/tasks/stores/taskStore';

const MAX_DISPLAY_NESTING = 5;

function SubtaskRow({subtask, depth}: {subtask: Task; depth: number}) {
  const [isExpanded, setIsExpanded] = useState(depth < 2);
  const [isAddingChild, setIsAddingChild] = useState(false);
  const [childTitle, setChildTitle] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(subtask.title);

  const subtasksByParent = useTaskStore((state) => state.subtasksByParent);
  const loadSubtasks = useTaskStore((state) => state.loadSubtasks);
  const createSubtask = useTaskStore((state) => state.createSubtask);
  const updateSubtask = useTaskStore((state) => state.updateSubtask);
  const completeTask = useTaskStore((state) => state.completeTask);
  const reopenTask = useTaskStore((state) => state.reopenTask);
  const deleteTask = useTaskStore((state) => state.deleteTask);

  const {attributes, listeners, setNodeRef, transform, transition, isDragging} = useSortable({
    id: subtask.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const children = subtasksByParent[subtask.id] ?? [];

  useEffect(() => {
    if (isExpanded && subtask.subtaskCount > 0 && subtasksByParent[subtask.id] === undefined) {
      void loadSubtasks(subtask.id);
    }
  }, [isExpanded, loadSubtasks, subtask.id, subtask.subtaskCount, subtasksByParent]);

  const handleToggle = async () => {
    try {
      if (subtask.status === 'completed') {
        await reopenTask(subtask.id);
      } else {
        await completeTask(subtask.id);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update subtask.');
    }
  };

  const handleSaveEdit = async () => {
    const trimmed = editTitle.trim();
    if (!trimmed) {
      toast.error('Subtask title cannot be empty.');
      return;
    }
    try {
      await updateSubtask({id: subtask.id, title: trimmed});
      setIsEditing(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to rename subtask.');
    }
  };

  const handleAddChild = async () => {
    const trimmed = childTitle.trim();
    if (!trimmed) {
      return;
    }
    try {
      await createSubtask({parentTaskId: subtask.id, title: trimmed});
      setChildTitle('');
      setIsAddingChild(false);
      setIsExpanded(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to add nested subtask.');
    }
  };

  const handleDelete = async () => {
    try {
      await deleteTask(subtask.id);
      toast.success('Subtask moved to Trash');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to delete subtask.');
    }
  };

  const isCompleted = subtask.status === 'completed';

  return (
    <div ref={setNodeRef} style={style} className={cn(isDragging && 'opacity-60')}>
      <div className="group flex items-center gap-1.5 rounded-md px-1.5 py-1.5 hover:bg-surface-hover/70 transition-colors">
        <button
          type="button"
          aria-label="Drag to reorder subtask"
          className="cursor-grab text-content-muted opacity-0 group-hover:opacity-100 active:cursor-grabbing"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>

        {subtask.subtaskCount > 0 ? (
          <button
            type="button"
            aria-label={isExpanded ? 'Collapse subtasks' : 'Expand subtasks'}
            onClick={() => setIsExpanded((prev) => !prev)}
            className="rounded p-0.5 text-content-muted hover:text-content-main cursor-pointer"
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}

        <TaskCheckbox
          checked={isCompleted}
          priority={subtask.priority}
          size="sm"
          onToggle={() => void handleToggle()}
          label={`Toggle ${subtask.title}`}
        />

        {isEditing ? (
          <div className="flex flex-1 items-center gap-1">
            <Input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSaveEdit();
                } else if (e.key === 'Escape') {
                  setIsEditing(false);
                  setEditTitle(subtask.title);
                }
              }}
              className="h-7 text-xs"
              autoFocus
            />
            <IconButton label="Save subtask" size="sm" onClick={() => void handleSaveEdit()}>
              <Check className="h-3.5 w-3.5 text-accent-secondary" />
            </IconButton>
            <IconButton
              label="Cancel edit"
              size="sm"
              onClick={() => {
                setIsEditing(false);
                setEditTitle(subtask.title);
              }}
            >
              <X className="h-3.5 w-3.5" />
            </IconButton>
          </div>
        ) : (
          <span
            className={cn(
              'flex-1 text-xs leading-snug break-words',
              isCompleted ? 'line-through text-content-muted' : 'text-content-main',
            )}
          >
            {subtask.title}
          </span>
        )}

        {subtask.subtaskCount > 0 && (
          <span className="font-mono text-[11px] text-content-muted tabular-nums">
            {subtask.completedSubtaskCount}/{subtask.subtaskCount}
          </span>
        )}

        {!isEditing && (
          <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
            {depth < MAX_DISPLAY_NESTING && (
              <IconButton
                label="Add nested subtask"
                size="sm"
                onClick={() => setIsAddingChild((prev) => !prev)}
              >
                <Plus className="h-3 w-3" />
              </IconButton>
            )}
            <IconButton
              label="Edit subtask"
              size="sm"
              onClick={() => {
                setEditTitle(subtask.title);
                setIsEditing(true);
              }}
            >
              <Edit3 className="h-3 w-3" />
            </IconButton>
            <IconButton label="Delete subtask" size="sm" onClick={() => void handleDelete()}>
              <Trash2 className="h-3 w-3 text-status-danger" />
            </IconButton>
          </div>
        )}
      </div>

      {isAddingChild && (
        <div className="ml-8 mt-1 mb-2 flex items-center gap-1.5">
          <Input
            value={childTitle}
            onChange={(e) => setChildTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleAddChild();
              } else if (e.key === 'Escape') {
                setIsAddingChild(false);
              }
            }}
            placeholder="Nested subtask title..."
            className="h-7 text-xs"
            autoFocus
          />
          <Button
            size="sm"
            variant="primary"
            className="h-7 px-2.5 text-xs"
            onClick={() => void handleAddChild()}
          >
            Add
          </Button>
        </div>
      )}

      {isExpanded && children.length > 0 && (
        <div className="ml-5 border-l border-border-subtle pl-2">
          <SubtaskBranch parentTaskId={subtask.id} depth={depth + 1} />
        </div>
      )}
    </div>
  );
}

function SubtaskBranch({parentTaskId, depth}: {parentTaskId: string; depth: number}) {
  const subtasks = useTaskStore((state) => state.subtasksByParent[parentTaskId] ?? []);
  const loadSubtasks = useTaskStore((state) => state.loadSubtasks);
  const reorderTasks = useTaskStore((state) => state.reorderTasks);

  const sensors = useSensors(
    useSensor(PointerSensor, {activationConstraint: {distance: 5}}),
    useSensor(KeyboardSensor, {coordinateGetter: sortableKeyboardCoordinates}),
  );

  useEffect(() => {
    void loadSubtasks(parentTaskId);
  }, [loadSubtasks, parentTaskId]);

  const handleDragEnd = async (event: DragEndEvent) => {
    const {active, over} = event;
    if (!over || active.id === over.id) {
      return;
    }
    const oldIndex = subtasks.findIndex((s) => s.id === active.id);
    const newIndex = subtasks.findIndex((s) => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) {
      return;
    }
    const reordered = arrayMove(subtasks, oldIndex, newIndex);
    try {
      await reorderTasks(
        reordered.map((s) => s.id),
        parentTaskId,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to reorder subtasks.');
    }
  };

  if (subtasks.length === 0) {
    return null;
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={(event) => void handleDragEnd(event)}
    >
      <SortableContext items={subtasks.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-0.5">
          {subtasks.map((subtask) => (
            <SubtaskRow key={subtask.id} subtask={subtask} depth={depth} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

export function SubtaskList({parentTask}: {parentTask: Task}) {
  const [newTitle, setNewTitle] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const subtasks = useTaskStore((state) => state.subtasksByParent[parentTask.id] ?? []);
  const createSubtask = useTaskStore((state) => state.createSubtask);

  const completedCount = subtasks.filter((s) => s.status === 'completed').length;
  const totalCount = subtasks.length;

  const handleCreate = async () => {
    const trimmed = newTitle.trim();
    if (!trimmed) {
      return;
    }
    setIsSubmitting(true);
    try {
      await createSubtask({parentTaskId: parentTask.id, title: trimmed});
      setNewTitle('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to add subtask.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold text-content-secondary">Subtasks</h4>
        <span className="font-mono text-xs text-content-muted tabular-nums">
          Progress: {completedCount}/{totalCount} completed
        </span>
      </div>

      {totalCount > 0 && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-secondary">
          <div
            className="h-full rounded-full bg-accent-secondary transition-all duration-200"
            style={{width: `${Math.round((completedCount / totalCount) * 100)}%`}}
          />
        </div>
      )}

      <SubtaskBranch parentTaskId={parentTask.id} depth={1} />

      <div className="flex items-center gap-2">
        <Input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void handleCreate();
            }
          }}
          placeholder="Add a subtask..."
          className="h-8 text-xs"
          disabled={isSubmitting}
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={isSubmitting || !newTitle.trim()}
          onClick={() => void handleCreate()}
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>
    </div>
  );
}

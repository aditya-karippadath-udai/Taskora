import {useState} from 'react';
import {toast} from 'sonner';
import type {TaskMenuHandlers} from '@/features/tasks/components/TaskMenu';
import type {Task, TaskPriority} from '@/features/tasks/types/task';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useUIStore} from '@/stores/uiStore';
import {useSelectionStore} from '@/stores/selectionStore';
import {toastWithUndo} from '@/features/undo/utils/undoToast';

export function useTaskActions() {
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [moveTarget, setMoveTarget] = useState<Task | null>(null);

  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);
  const openTaskEditor = useUIStore((state) => state.openTaskEditor);
  const openRecurringDeleteDialog = useUIStore((state) => state.openRecurringDeleteDialog);
  const openRescheduleOccurrence = useUIStore((state) => state.openRescheduleOccurrence);
  const openEditRecurrenceSeries = useUIStore((state) => state.openEditRecurrenceSeries);
  const setFocusedTaskId = useSelectionStore((state) => state.setFocusedTaskId);

  const completeTask = useTaskStore((state) => state.completeTask);
  const reopenTask = useTaskStore((state) => state.reopenTask);
  const updateTask = useTaskStore((state) => state.updateTask);
  const deleteTask = useTaskStore((state) => state.deleteTask);
  const duplicateTask = useTaskStore((state) => state.duplicateTask);
  const skipRecurringOccurrence = useTaskStore((state) => state.skipRecurringOccurrence);
  const loadSubtasks = useTaskStore((state) => state.loadSubtasks);
  const loadTaskActivity = useTaskStore((state) => state.loadTaskActivity);

  const handleSelectTask = (task: Task) => {
    setFocusedTaskId(task.id);
    openTaskPanel(task);
    void loadSubtasks(task.id);
    void loadTaskActivity(task.id);
  };

  const handleToggleComplete = async (task: Task) => {
    try {
      const isRecurring = Boolean(task.isRecurring || task.recurrenceRuleId);
      if (task.status === 'completed') {
        await reopenTask(task.id);
        toastWithUndo(`Reopened "${task.title}"`);
      } else {
        await completeTask(task.id);
        if (isRecurring) {
          toast.success(`Completed "${task.title}"`);
        } else {
          toastWithUndo(`Completed "${task.title}"`);
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update task status.');
    }
  };

  const handlePriorityChange = async (task: Task, priority: TaskPriority) => {
    try {
      await updateTask({id: task.id, priority});
      toastWithUndo(`Priority set to P${priority}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update priority.');
    }
  };

  const handleDueDateChange = async (task: Task, dueDate: string | null) => {
    try {
      await updateTask({id: task.id, dueDate});
      toastWithUndo(dueDate ? `Scheduled for ${dueDate}` : 'Due date cleared');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update due date.');
    }
  };

  const handleToggleLabel = async (task: Task, labelId: string) => {
    const currentIds = (task.labels ?? []).map((l) => l.id);
    const exists = currentIds.includes(labelId);
    const nextIds = exists ? currentIds.filter((id) => id !== labelId) : [...currentIds, labelId];
    try {
      await updateTask({id: task.id, labelIds: nextIds});
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update task labels.');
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
      toastWithUndo(`Moved "${target.title}" to Trash`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to move task to Trash.');
    }
  };

  const handleSkipOccurrence = async (task: Task) => {
    try {
      await skipRecurringOccurrence(task.id);
      toast.success(`Skipped occurrence "${task.title}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to skip occurrence.');
    }
  };

  const menuHandlers: TaskMenuHandlers = {
    onOpenDetails: handleSelectTask,
    onEdit: (task) => openTaskEditor(task),
    onMoveTo: (task) => setMoveTarget(task),
    onToggleComplete: (task) => void handleToggleComplete(task),
    onToggleFavorite: (task) => void handleToggleFavorite(task),
    onChangePriority: (task, priority) => void handlePriorityChange(task, priority),
    onChangeDueDate: (task, dueDate) => void handleDueDateChange(task, dueDate),
    onToggleLabel: (task, labelId) => void handleToggleLabel(task, labelId),
    onDuplicate: (task) => void handleDuplicate(task),
    onDelete: (task) => {
      if (task.isRecurring || task.recurrenceRuleId) {
        openRecurringDeleteDialog(task);
      } else {
        setDeleteTarget(task);
      }
    },
    onSkipOccurrence: (task) => void handleSkipOccurrence(task),
    onRescheduleOccurrence: (task) => openRescheduleOccurrence(task),
    onEditSeries: (task) => {
      if (task.recurrenceRuleId) {
        openEditRecurrenceSeries(task.recurrenceRuleId);
      }
    },
  };

  return {
    deleteTarget,
    setDeleteTarget,
    moveTarget,
    setMoveTarget,
    handleSelectTask,
    handleToggleComplete,
    handlePriorityChange,
    handleDueDateChange,
    handleToggleLabel,
    handleToggleFavorite,
    handleDuplicate,
    confirmSoftDelete,
    menuHandlers,
  };
}

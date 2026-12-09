import {useState} from 'react';
import {toast} from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {TaskForm} from '@/features/tasks/components/TaskForm';
import {RecurringActionScopeDialog} from '@/features/recurrence/components/RecurringActionScopeDialog';
import type {UpdateTaskInput} from '@/features/tasks/types/task';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useReminderStore} from '@/features/reminders/stores/reminderStore';
import {useUIStore} from '@/stores/uiStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';

export function TaskEditor() {
  const isOpen = useUIStore((state) => state.isTaskEditorOpen);
  const editingTask = useUIStore((state) => state.editingTask);
  const defaultDueDate = useUIStore((state) => state.taskEditorDefaultDueDate);
  const defaultProjectId = useUIStore((state) => state.taskEditorDefaultProjectId);
  const defaultSectionId = useUIStore((state) => state.taskEditorDefaultSectionId);
  const closeTaskEditor = useUIStore((state) => state.closeTaskEditor);

  const createTask = useTaskStore((state) => state.createTask);
  const createRecurrenceRule = useTaskStore((state) => state.createRecurrenceRule);
  const updateTask = useTaskStore((state) => state.updateTask);
  const editRecurringOccurrence = useTaskStore((state) => state.editRecurringOccurrence);
  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);

  const [pendingRecurringEdit, setPendingRecurringEdit] = useState<UpdateTaskInput | null>(null);

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            closeTaskEditor();
          }
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingTask ? 'Edit Task' : 'Create Detailed Task'}</DialogTitle>
            <DialogDescription>
              {editingTask
                ? 'Modify task metadata, scheduling, project assignment, labels, and subtasks.'
                : 'Configure scheduling, recurrence, project organization, labels, priority, and initial subtasks.'}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-3">
            <TaskForm
              key={
                editingTask?.id ?? `new-${defaultDueDate ?? 'none'}-${defaultProjectId ?? 'inbox'}`
              }
              initialTask={editingTask}
              defaultDueDate={defaultDueDate}
              defaultProjectId={defaultProjectId}
              defaultSectionId={defaultSectionId}
              onSaveCreate={async (input) => {
                const created = await createTask(input);
                toast.success(`Created "${created.title}"`);
                closeTaskEditor();
                openTaskPanel(created);
              }}
              onSaveCreateRecurring={async (input) => {
                const created = await createRecurrenceRule(input);
                toast.success(
                  `Created recurring series "${created.rule.titleTemplate}" (${created.createdTasks.length} ${created.createdTasks.length === 1 ? 'occurrence' : 'occurrences'})`,
                );
                closeTaskEditor();
                if (created.createdTasks[0]) {
                  openTaskPanel(created.createdTasks[0]);
                }
              }}
              onSaveUpdate={async (input) => {
                if (editingTask && (editingTask.isRecurring || editingTask.recurrenceRuleId)) {
                  setPendingRecurringEdit(input);
                  return;
                }
                const updated = await updateTask(input);
                void useReminderStore.getState().loadTaskReminders(updated.id);
                void useReminderStore.getState().loadUpcoming();
                toast.success(`Updated "${updated.title}"`);
                closeTaskEditor();
              }}
              onCancel={closeTaskEditor}
            />
          </div>
        </DialogContent>
      </Dialog>

      <RecurringActionScopeDialog
        open={Boolean(pendingRecurringEdit)}
        onOpenChange={(open) => {
          if (!open) setPendingRecurringEdit(null);
        }}
        mode="edit"
        taskTitle={pendingRecurringEdit?.title ?? editingTask?.title ?? ''}
        recurrenceSummary={editingTask?.recurrenceSummary}
        onConfirm={async (scope, overwriteModified) => {
          if (!pendingRecurringEdit) return;
          const pending = pendingRecurringEdit;
          try {
            const updated = await editRecurringOccurrence({
              taskId: pending.id,
              scope,
              overwriteModified,
              title: pending.title,
              description: pending.description,
              priority: pending.priority,
              dueDate: pending.dueDate,
              dueTime: pending.dueTime,
              estimatedDuration: pending.estimatedDuration,
              isFavorite: pending.isFavorite,
              projectId: pending.projectId,
              sectionId: pending.sectionId,
              labelIds: pending.labelIds,
            });
            setPendingRecurringEdit(null);
            void useReminderStore.getState().loadTaskReminders(updated.id);
            void useReminderStore.getState().loadUpcoming();
            toast.success(`Updated "${updated.title}"`);
            closeTaskEditor();
          } catch (error) {
            toast.error(
              error instanceof Error ? error.message : 'Unable to update recurring task.',
            );
          }
        }}
      />
    </>
  );
}

import {toast} from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {TaskForm} from '@/features/tasks/components/TaskForm';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useUIStore} from '@/stores/uiStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';

export function TaskEditor() {
  const isOpen = useUIStore((state) => state.isTaskEditorOpen);
  const editingTask = useUIStore((state) => state.editingTask);
  const defaultDueDate = useUIStore((state) => state.taskEditorDefaultDueDate);
  const closeTaskEditor = useUIStore((state) => state.closeTaskEditor);

  const createTask = useTaskStore((state) => state.createTask);
  const updateTask = useTaskStore((state) => state.updateTask);
  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);

  return (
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
              ? 'Modify task metadata, scheduling, and subtasks. Changes persist immediately in local storage.'
              : 'Configure scheduling, duration, priority, favorite status, and initial subtasks.'}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-3">
          <TaskForm
            key={editingTask?.id ?? `new-${defaultDueDate ?? 'none'}`}
            initialTask={editingTask}
            defaultDueDate={defaultDueDate}
            onSaveCreate={async (input) => {
              const created = await createTask(input);
              toast.success(`Created "${created.title}"`);
              closeTaskEditor();
              openTaskPanel(created);
            }}
            onSaveUpdate={async (input) => {
              const updated = await updateTask(input);
              toast.success(`Updated "${updated.title}"`);
              closeTaskEditor();
            }}
            onCancel={closeTaskEditor}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

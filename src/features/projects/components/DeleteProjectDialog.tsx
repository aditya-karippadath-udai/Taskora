import {useState} from 'react';
import {AlertTriangle, Inbox, Trash2} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import type {DeleteProjectMode, Project} from '@/features/projects/types/project';
import {cn} from '@/utils/cn';

export function DeleteProjectDialog({
  project,
  open,
  onOpenChange,
  onConfirm,
}: {
  project: Project | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (project: Project, mode: DeleteProjectMode) => Promise<void>;
}) {
  const [mode, setMode] = useState<DeleteProjectMode>('move_to_inbox');
  const [isDeleting, setIsDeleting] = useState(false);

  if (!project) {
    return null;
  }

  const handleConfirm = async () => {
    setIsDeleting(true);
    try {
      await onConfirm(project, mode);
      onOpenChange(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 text-status-danger">
            <AlertTriangle className="h-5 w-5" />
            <DialogTitle>Delete Project &ldquo;{project.name}&rdquo;?</DialogTitle>
          </div>
          <DialogDescription>
            Choose how Taskora should handle the{' '}
            <span className="font-mono font-semibold text-content-main tabular-nums">
              {project.taskCount}
            </span>{' '}
            {project.taskCount === 1 ? 'task' : 'tasks'} currently organized inside this project.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-3 space-y-2.5">
          <button
            type="button"
            onClick={() => setMode('move_to_inbox')}
            className={cn(
              'flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors cursor-pointer',
              mode === 'move_to_inbox'
                ? 'border-accent-primary bg-surface-active'
                : 'border-border-default bg-surface-card hover:bg-surface-hover',
            )}
          >
            <Inbox className="mt-0.5 h-4 w-4 shrink-0 text-accent-primary" />
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-content-main">
                Delete project and move tasks to Inbox
              </p>
              <p className="text-xs text-content-secondary">
                All tasks and subtasks remain active and will be moved safely to your Inbox.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode('soft_delete_tasks')}
            className={cn(
              'flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors cursor-pointer',
              mode === 'soft_delete_tasks'
                ? 'border-status-danger bg-status-danger-subtle/50'
                : 'border-border-default bg-surface-card hover:bg-surface-hover',
            )}
          >
            <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-status-danger" />
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-content-main">
                Delete project and move its tasks to Trash
              </p>
              <p className="text-xs text-content-secondary">
                All tasks in this project are soft-deleted and can be restored from Trash if needed.
              </p>
            </div>
          </button>
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={isDeleting}
            onClick={() => void handleConfirm()}
          >
            {isDeleting ? 'Deleting...' : 'Delete Project'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

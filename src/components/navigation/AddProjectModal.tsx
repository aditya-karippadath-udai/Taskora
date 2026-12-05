import {FolderPlus} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {useUIStore} from '@/stores/uiStore';

export function AddProjectModal() {
  const isOpen = useUIStore((state) => state.isAddProjectOpen);
  const closeAddProject = useUIStore((state) => state.closeAddProject);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          closeAddProject();
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 text-accent-primary">
            <FolderPlus className="h-5 w-5" />
            <DialogTitle>Create Project (Phase 2)</DialogTitle>
          </div>
          <DialogDescription>
            Project creation, custom colors, and favorite pinning will connect to SQLite in Phase 2.
            Sample projects shown in the sidebar are read-only Phase 1 previews.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-3 rounded-lg border border-border-default bg-surface-secondary/50 p-4">
          <div className="space-y-1.5">
            <label
              htmlFor="project-preview-name"
              className="text-xs font-medium text-content-secondary"
            >
              Project Name Preview
            </label>
            <Input
              id="project-preview-name"
              disabled
              placeholder="Project creation disabled in Phase 1"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="primary" onClick={closeAddProject}>
            Got it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

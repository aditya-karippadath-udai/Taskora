import {useEffect, useState} from 'react';
import {BookmarkPlus} from 'lucide-react';
import {toast} from 'sonner';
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
import type {Project} from '@/features/projects/types/project';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {validateProjectName} from '@/features/projects/utils/projectMeta';

export function SaveTemplateDialog({
  project,
  open,
  onOpenChange,
}: {
  project: Project | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const saveProjectAsTemplate = useProjectStore((state) => state.saveProjectAsTemplate);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open && project) {
      setName(`${project.name} Template`);
      setDescription(project.description ?? '');
      setError(null);
    }
  }, [open, project]);

  if (!project) {
    return null;
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    let cleanName = '';
    try {
      cleanName = validateProjectName(name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid template name.');
      return;
    }

    setIsSaving(true);
    try {
      await saveProjectAsTemplate({
        projectId: project.id,
        name: cleanName,
        description: description.trim() || null,
      });
      toast.success(`Saved template "${cleanName}"`);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save template.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 text-accent-primary">
            <BookmarkPlus className="h-5 w-5" />
            <DialogTitle>Save Project as Template</DialogTitle>
          </div>
          <DialogDescription>
            Reuse this project&apos;s icon, color, default view, and section structure for future
            projects.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-3 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="tpl-name" className="text-xs font-medium text-content-secondary">
              Template Name
            </label>
            <Input
              id="tpl-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sprint Workflow"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tpl-desc" className="text-xs font-medium text-content-secondary">
              Description (optional)
            </label>
            <textarea
              id="tpl-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-border-default bg-surface-secondary px-3 py-2 text-sm text-content-main placeholder:text-content-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
            />
          </div>

          {error && (
            <p className="rounded-md border border-status-danger/30 bg-status-danger-subtle px-3 py-2 text-xs text-status-danger">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save Template'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

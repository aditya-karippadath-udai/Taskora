import {useEffect, useState} from 'react';
import {Tag} from 'lucide-react';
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
import {useLabelStore} from '@/features/labels/stores/labelStore';
import type {Label} from '@/features/labels/types/label';
import {validateLabelName, WORKSPACE_COLOR_PALETTE} from '@/features/projects/utils/projectMeta';
import {cn} from '@/utils/cn';

export function LabelModal({
  open,
  onOpenChange,
  editingLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingLabel: Label | null;
}) {
  const createLabel = useLabelStore((state) => state.createLabel);
  const updateLabel = useLabelStore((state) => state.updateLabel);

  const [name, setName] = useState('');
  const [color, setColor] = useState(WORKSPACE_COLOR_PALETTE[0].hex);
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(editingLabel?.name ?? '');
      setColor(editingLabel?.color ?? WORKSPACE_COLOR_PALETTE[0].hex);
      setDescription(editingLabel?.description ?? '');
      setError(null);
    }
  }, [open, editingLabel]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    let cleanName = '';
    try {
      cleanName = validateLabelName(name);
    } catch (validationErr) {
      setError(validationErr instanceof Error ? validationErr.message : 'Invalid label name.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingLabel) {
        await updateLabel({
          id: editingLabel.id,
          name: cleanName,
          color,
          description: description.trim() || null,
        });
        toast.success(`Updated label "${cleanName}"`);
      } else {
        await createLabel({
          name: cleanName,
          color,
          description: description.trim() || null,
        });
        toast.success(`Created label "${cleanName}"`);
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save label.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 text-accent-primary">
            <Tag className="h-5 w-5" />
            <DialogTitle>{editingLabel ? 'Edit Label' : 'Create Label'}</DialogTitle>
          </div>
          <DialogDescription>
            Labels work across all projects so you can slice tasks by context, focus mode, or area.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-3 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="label-name-input"
              className="text-xs font-medium text-content-secondary"
            >
              Label Name
            </label>
            <Input
              id="label-name-input"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) {
                  setError(null);
                }
              }}
              placeholder="e.g. Deep Work, Waiting, Bug"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-content-secondary">Color</span>
            <div className="flex flex-wrap items-center gap-2">
              {WORKSPACE_COLOR_PALETTE.map((swatch) => (
                <button
                  key={swatch.hex}
                  type="button"
                  aria-label={`Select color ${swatch.name}`}
                  onClick={() => setColor(swatch.hex)}
                  style={{backgroundColor: swatch.hex}}
                  className={cn(
                    'h-7 w-7 rounded-md transition-transform cursor-pointer',
                    color.toUpperCase() === swatch.hex.toUpperCase()
                      ? 'ring-2 ring-offset-2 ring-offset-surface-elevated ring-accent-primary scale-105'
                      : 'opacity-80 hover:opacity-100',
                  )}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="label-desc-input"
              className="text-xs font-medium text-content-secondary"
            >
              Description (optional)
            </label>
            <textarea
              id="label-desc-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="When to use this label..."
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
              {isSaving ? 'Saving...' : editingLabel ? 'Save Changes' : 'Create Label'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

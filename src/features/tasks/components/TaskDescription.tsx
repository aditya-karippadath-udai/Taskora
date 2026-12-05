import {useEffect, useState} from 'react';
import {Button} from '@/components/ui/button';

export interface TaskDescriptionProps {
  description: string | null;
  onSave: (nextDescription: string | null) => Promise<void>;
}

export function TaskDescription({description, onSave}: TaskDescriptionProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(description ?? '');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setDraft(description ?? '');
    setIsEditing(false);
  }, [description]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSave(draft.trim() || null);
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  if (isEditing) {
    return (
      <div className="space-y-2">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={4}
          placeholder="Add notes, links, or implementation context..."
          className="w-full rounded-md border border-border-default bg-surface-secondary px-3 py-2 text-sm text-content-main placeholder:text-content-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
          autoFocus
        />
        <div className="flex items-center justify-end gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setDraft(description ?? '');
              setIsEditing(false);
            }}
          >
            Cancel
          </Button>
          <Button size="sm" variant="primary" disabled={isSaving} onClick={() => void handleSave()}>
            Save Description
          </Button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setIsEditing(true)}
      className="w-full rounded-md border border-transparent px-2 py-1.5 -mx-2 text-left text-sm leading-relaxed transition-colors hover:border-border-subtle hover:bg-surface-hover/50 cursor-pointer"
    >
      {description ? (
        <span className="whitespace-pre-wrap text-content-secondary">{description}</span>
      ) : (
        <span className="text-content-muted">Add a description...</span>
      )}
    </button>
  );
}

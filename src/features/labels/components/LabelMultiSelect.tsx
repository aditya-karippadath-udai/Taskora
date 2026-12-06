import {useMemo, useState} from 'react';
import {Check, Plus, Tag} from 'lucide-react';
import {toast} from 'sonner';
import {Input} from '@/components/ui/input';
import {Button} from '@/components/ui/button';
import {LabelBadge} from '@/features/labels/components/LabelBadge';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {WORKSPACE_COLOR_PALETTE} from '@/features/projects/utils/projectMeta';
import {cn} from '@/utils/cn';

export function LabelMultiSelect({
  selectedLabelIds,
  onChange,
  compact = false,
}: {
  selectedLabelIds: string[];
  onChange: (nextLabelIds: string[]) => void;
  compact?: boolean;
}) {
  const labels = useLabelStore((state) => state.labels);
  const createLabel = useLabelStore((state) => state.createLabel);

  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const selectedLabels = useMemo(
    () => labels.filter((l) => selectedLabelIds.includes(l.id)),
    [labels, selectedLabelIds],
  );

  const filteredLabels = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return labels;
    }
    return labels.filter((l) => l.name.toLowerCase().includes(trimmed));
  }, [labels, query]);

  const exactMatchExists = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return trimmed ? labels.some((l) => l.name.toLowerCase() === trimmed) : true;
  }, [labels, query]);

  const toggleLabel = (labelId: string) => {
    if (selectedLabelIds.includes(labelId)) {
      onChange(selectedLabelIds.filter((id) => id !== labelId));
    } else {
      onChange([...selectedLabelIds, labelId]);
    }
  };

  const handleQuickCreate = async () => {
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }
    setIsCreating(true);
    try {
      const color = WORKSPACE_COLOR_PALETTE[labels.length % WORKSPACE_COLOR_PALETTE.length].hex;
      const created = await createLabel({name: trimmed, color});
      onChange([...selectedLabelIds, created.id]);
      setQuery('');
      toast.success(`Created label "${created.name}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to create label.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {selectedLabels.map((label) => (
          <LabelBadge
            key={label.id}
            label={label}
            size={compact ? 'xs' : 'sm'}
            onRemove={() => toggleLabel(label.id)}
          />
        ))}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={cn(
            'inline-flex items-center gap-1 rounded-md border border-dashed border-border-default px-2 py-1 text-xs text-content-secondary hover:border-accent-primary hover:text-content-main transition-colors cursor-pointer',
          )}
        >
          <Tag className="h-3 w-3" />
          <span>{selectedLabels.length === 0 ? 'Add labels' : 'Edit labels'}</span>
        </button>
      </div>

      {isOpen && (
        <div className="rounded-lg border border-border-default bg-surface-elevated p-2.5 space-y-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim() && !exactMatchExists) {
                e.preventDefault();
                void handleQuickCreate();
              }
            }}
            placeholder="Search or type a new label name..."
            className="h-8 text-xs"
          />

          <div className="max-h-40 overflow-y-auto space-y-0.5">
            {filteredLabels.length === 0 && !query.trim() && (
              <p className="px-2 py-2 text-xs text-content-muted">
                No labels yet. Type a name above to create one.
              </p>
            )}

            {filteredLabels.map((label) => {
              const checked = selectedLabelIds.includes(label.id);
              return (
                <button
                  key={label.id}
                  type="button"
                  onClick={() => toggleLabel(label.id)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors cursor-pointer',
                    checked
                      ? 'bg-surface-active text-content-main font-medium'
                      : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                  )}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{backgroundColor: label.color}}
                    />
                    <span className="truncate">{label.name}</span>
                  </span>
                  {checked && <Check className="h-3.5 w-3.5 text-accent-primary shrink-0" />}
                </button>
              );
            })}

            {query.trim() && !exactMatchExists && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isCreating}
                onClick={() => void handleQuickCreate()}
                className="w-full justify-start h-8 text-xs text-accent-primary"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create &ldquo;{query.trim()}&rdquo;</span>
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import {useEffect, useState} from 'react';
import {AlertCircle, CheckCircle2, Eye} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {Switch} from '@/components/ui/switch';
import {
  FILTER_COLOR_OPTIONS,
  FILTER_ICON_OPTIONS,
  FilterIcon,
} from '@/features/filters/components/FilterIcon';
import {
  FilterGroupEditor,
  createDefaultCondition,
} from '@/features/filters/components/FilterGroupEditor';
import {filterService} from '@/features/filters/services/filterService';
import {useFilterStore} from '@/features/filters/stores/filterStore';
import type {FilterDefinition, FilterPreviewResult} from '@/features/filters/types/filter';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {projectService} from '@/features/projects/services/projectService';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import type {Section} from '@/features/projects/types/project';
import {formatDueDateLabel, PRIORITY_META} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

const EMPTY_DEFINITION = (): FilterDefinition => ({
  version: 1,
  logic: 'all',
  conditions: [createDefaultCondition('priority')],
});

export function FilterBuilderDialog({onSaved}: {onSaved?: (filterId: string) => void}) {
  const builderOpen = useFilterStore((s) => s.builderOpen);
  const editingFilter = useFilterStore((s) => s.editingFilter);
  const draftDefinition = useFilterStore((s) => s.draftDefinition);
  const draftName = useFilterStore((s) => s.draftName);
  const closeBuilder = useFilterStore((s) => s.closeBuilder);
  const createFilter = useFilterStore((s) => s.createFilter);
  const updateFilter = useFilterStore((s) => s.updateFilter);

  const projects = useProjectStore((s) => s.projects);
  const labels = useLabelStore((s) => s.labels);

  const [sections, setSections] = useState<Section[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('filter');
  const [color, setColor] = useState(FILTER_COLOR_OPTIONS[0]);
  const [isFavorite, setIsFavorite] = useState(false);
  const [definition, setDefinition] = useState<FilterDefinition>(EMPTY_DEFINITION);
  const [preview, setPreview] = useState<FilterPreviewResult | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!builderOpen) return;
    if (editingFilter) {
      setName(editingFilter.name);
      setDescription(editingFilter.description ?? '');
      setIcon(editingFilter.icon || 'filter');
      setColor(editingFilter.color || FILTER_COLOR_OPTIONS[0]);
      setIsFavorite(editingFilter.isFavorite);
      setDefinition(editingFilter.queryDefinition);
    } else {
      setName(draftName || '');
      setDescription('');
      setIcon('filter');
      setColor(FILTER_COLOR_OPTIONS[0]);
      setIsFavorite(false);
      setDefinition(draftDefinition ?? EMPTY_DEFINITION());
    }

    let cancelled = false;
    void Promise.all(
      projects
        .filter((p) => p.deletedAt === null)
        .map((p) => projectService.getProjectSections(p.id)),
    ).then((nested) => {
      if (!cancelled) {
        setSections(nested.flat());
      }
    });
    return () => {
      cancelled = true;
    };
  }, [builderOpen, editingFilter, draftDefinition, draftName, projects]);

  useEffect(() => {
    if (!builderOpen) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsPreviewLoading(true);
      void filterService
        .previewCustomFilter({
          queryDefinition: definition,
          limit: 8,
        })
        .then((res) => {
          if (!cancelled) setPreview(res);
        })
        .finally(() => {
          if (!cancelled) setIsPreviewLoading(false);
        });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [builderOpen, definition]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error('Filter name is required.');
      return;
    }
    if (preview && !preview.valid) {
      toast.error(preview.errors[0] || 'Please fix the filter conditions before saving.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingFilter) {
        const updated = await updateFilter({
          id: editingFilter.id,
          name: trimmed,
          description: description.trim() || null,
          icon,
          color,
          isFavorite,
          queryDefinition: definition,
        });
        toast.success(`Updated filter "${updated.name}"`);
        closeBuilder();
        onSaved?.(updated.id);
      } else {
        const created = await createFilter({
          name: trimmed,
          description: description.trim() || null,
          icon,
          color,
          isFavorite,
          queryDefinition: definition,
        });
        toast.success(`Created filter "${created.name}"`);
        closeBuilder();
        onSaved?.(created.id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save custom filter.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog
      open={builderOpen}
      onOpenChange={(open) => {
        if (!open) closeBuilder();
      }}
    >
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FilterIcon icon={icon} color={color} className="h-4 w-4" />
            <span>{editingFilter ? 'Edit Custom Filter' : 'Custom Filter Builder'}</span>
          </DialogTitle>
          <DialogDescription>
            Combine conditions with AND/OR logic, nested groups, and preview matching tasks live.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => void handleSave(e)}
          className="flex-1 overflow-y-auto space-y-4 pr-1"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-content-secondary">Filter Name *</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Urgent Backend This Week"
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-content-secondary">Description</label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional note on what this filter tracks..."
              />
            </div>
          </div>

          {/* Icon & Color & Favorite */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border-subtle bg-surface-secondary/30 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-content-secondary">Icon:</span>
              <div className="flex flex-wrap items-center gap-1">
                {FILTER_ICON_OPTIONS.map((opt) => {
                  const IconComp = opt.Icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setIcon(opt.id)}
                      aria-label={`Select ${opt.label} icon`}
                      className={cn(
                        'rounded-md p-1.5 transition-colors cursor-pointer',
                        icon === opt.id
                          ? 'bg-surface-active text-accent-primary ring-1 ring-accent-primary/40'
                          : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                      )}
                    >
                      <IconComp className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                {FILTER_COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={`Select color ${c}`}
                    className={cn(
                      'h-4 w-4 rounded-sm cursor-pointer transition-transform',
                      color === c && 'ring-2 ring-offset-1 ring-accent-primary scale-110',
                    )}
                    style={{backgroundColor: c}}
                  />
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs text-content-secondary cursor-pointer">
                <Switch checked={isFavorite} onCheckedChange={setIsFavorite} />
                <span>Favorite</span>
              </label>
            </div>
          </div>

          {/* Visual Nested Condition Tree */}
          <FilterGroupEditor
            logic={definition.logic}
            conditions={definition.conditions}
            onLogicChange={(logic) => setDefinition((prev) => ({...prev, logic}))}
            onConditionsChange={(conditions) => setDefinition((prev) => ({...prev, conditions}))}
            projects={projects}
            sections={sections}
            labels={labels}
          />

          {/* Live Filter Preview */}
          <div className="rounded-lg border border-border-default bg-surface-secondary/30 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-content-main">
                <Eye className="h-3.5 w-3.5 text-accent-primary" />
                <span>Live Filter Preview</span>
              </div>
              <span className="font-mono text-xs text-content-muted tabular-nums">
                {isPreviewLoading
                  ? 'Evaluating...'
                  : preview?.valid
                    ? `${preview.totalCount} matching ${preview.totalCount === 1 ? 'task' : 'tasks'}`
                    : 'Invalid conditions'}
              </span>
            </div>

            {preview && !preview.valid && (
              <div className="flex items-start gap-2 rounded-md border border-status-danger/40 bg-status-danger-subtle px-3 py-2 text-xs text-status-danger">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{preview.errors.join(' ')}</span>
              </div>
            )}

            {preview?.valid && preview.warnings.length > 0 && (
              <p className="text-xs text-content-muted">{preview.warnings.join(' ')}</p>
            )}

            {preview?.valid && preview.sampleTasks.length === 0 ? (
              <p className="py-2 text-center text-xs text-content-muted">
                No tasks currently match this filter.
              </p>
            ) : (
              preview?.valid && (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {preview.sampleTasks.map((task) => {
                    const prio = PRIORITY_META[task.priority];
                    const dueLabel = formatDueDateLabel(task.dueDate, task.dueTime);
                    return (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-3 rounded-md border border-border-subtle bg-surface-card px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <CheckCircle2
                            className={cn(
                              'h-3.5 w-3.5 shrink-0',
                              task.status === 'completed'
                                ? 'text-accent-secondary'
                                : 'text-content-muted',
                            )}
                          />
                          <span
                            className={cn(
                              'truncate font-medium',
                              task.status === 'completed'
                                ? 'line-through text-content-muted'
                                : 'text-content-main',
                            )}
                          >
                            {task.title}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                          {dueLabel && <span className="text-content-muted">{dueLabel}</span>}
                          <span className={cn('font-semibold', prio.textClass)}>
                            {prio.shortLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" onClick={closeBuilder}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving || !name.trim()}>
              {isSaving ? 'Saving...' : editingFilter ? 'Save Changes' : 'Save Filter'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

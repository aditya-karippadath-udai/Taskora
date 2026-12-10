import {useCallback, useEffect, useMemo, useState} from 'react';
import {useParams, useSearchParams} from 'react-router-dom';
import {MoreHorizontal, Pencil, Plus, Tag, Trash2} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {IconButton} from '@/components/ui/icon-button';
import {SearchInput} from '@/components/ui/search-input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {InlineViewFilterBar} from '@/features/filters/components/InlineViewFilterBar';
import type {FilterScopeOverride} from '@/features/filters/types/filter';
import {LabelModal} from '@/features/labels/components/LabelModal';
import {TaskList} from '@/features/tasks/components/TaskList';
import type {Label} from '@/features/labels/types/label';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {cn} from '@/utils/cn';

export function LabelsPage() {
  const {labelId: routeLabelId} = useParams<{labelId?: string}>();
  const [searchParams, setSearchParams] = useSearchParams();
  const labels = useLabelStore((state) => state.labels);
  const tasksByLabel = useLabelStore((state) => state.tasksByLabel);
  const loadTasksByLabel = useLabelStore((state) => state.loadTasksByLabel);
  const deleteLabel = useLabelStore((state) => state.deleteLabel);
  const allTasks = useTaskStore((state) => state.allTasks);

  const [query, setQuery] = useState('');
  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(
    routeLabelId ?? searchParams.get('selected'),
  );
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [editingLabel, setEditingLabel] = useState<Label | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Label | null>(null);
  const [viewFilterIds, setViewFilterIds] = useState<Set<string> | null>(null);

  useEffect(() => {
    const paramId = routeLabelId ?? searchParams.get('selected');
    if (paramId && labels.some((l) => l.id === paramId)) {
      setSelectedLabelId(paramId);
    } else if (!selectedLabelId && labels.length > 0) {
      setSelectedLabelId(labels[0].id);
    } else if (selectedLabelId && !labels.some((l) => l.id === selectedLabelId)) {
      setSelectedLabelId(labels[0]?.id ?? null);
    }
  }, [labels, routeLabelId, searchParams, selectedLabelId]);

  useEffect(() => {
    if (selectedLabelId) {
      void loadTasksByLabel(selectedLabelId);
    }
  }, [selectedLabelId, allTasks, loadTasksByLabel]);

  const filteredLabels = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return labels;
    }
    return labels.filter(
      (label) =>
        label.name.toLowerCase().includes(trimmed) ||
        (label.description?.toLowerCase().includes(trimmed) ?? false),
    );
  }, [labels, query]);

  const selectedLabel = useMemo(
    () => labels.find((l) => l.id === selectedLabelId) ?? null,
    [labels, selectedLabelId],
  );

  const rawSelectedTasks = useMemo(
    () => (selectedLabel ? (tasksByLabel[selectedLabel.id] ?? []) : []),
    [selectedLabel, tasksByLabel],
  );

  const selectedTasks = useMemo(
    () =>
      viewFilterIds === null
        ? rawSelectedTasks
        : rawSelectedTasks.filter((t) => viewFilterIds.has(t.id)),
    [rawSelectedTasks, viewFilterIds],
  );

  const scopeOverride = useMemo<FilterScopeOverride | undefined>(
    () => (selectedLabel ? {labelId: selectedLabel.id} : undefined),
    [selectedLabel],
  );

  const handleViewFilterChange = useCallback((ids: Set<string> | null) => {
    setViewFilterIds(ids);
  }, []);

  const handleSelectLabel = (labelId: string) => {
    setSelectedLabelId(labelId);
    setSearchParams({selected: labelId});
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-content-main">
            Labels
          </h1>
          <p className="text-sm text-content-secondary">
            Tag tasks across any project to slice work by context, energy level, or domain.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={() => {
            setEditingLabel(null);
            setLabelModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          New Label
        </Button>
      </header>

      {labels.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <Tag className="mx-auto h-9 w-9 text-content-muted" />
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-content-main">
                No labels created yet
              </h2>
              <p className="mx-auto max-w-md text-xs text-content-secondary">
                Create reusable labels such as &ldquo;Deep Work&rdquo;, &ldquo;Waiting&rdquo;, or
                &ldquo;Review&rdquo; to filter tasks across projects.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => {
                setEditingLabel(null);
                setLabelModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Create Your First Label
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Labels Directory */}
          <Card className="lg:col-span-4 h-fit">
            <CardHeader className="pb-3 space-y-3">
              <CardTitle className="text-sm">All Labels ({labels.length})</CardTitle>
              <SearchInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onClear={() => setQuery('')}
                placeholder="Filter labels..."
              />
            </CardHeader>
            <CardContent className="pt-0 space-y-1">
              {filteredLabels.map((label) => {
                const active = selectedLabel?.id === label.id;
                return (
                  <div
                    key={label.id}
                    onClick={() => handleSelectLabel(label.id)}
                    className={cn(
                      'group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors cursor-pointer',
                      active
                        ? 'bg-surface-active text-content-main font-medium'
                        : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{backgroundColor: label.color}}
                      />
                      <span className="truncate">{label.name}</span>
                    </div>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="font-mono text-xs text-content-muted tabular-nums">
                        {label.taskCount}
                      </span>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <IconButton
                            label={`Actions for label ${label.name}`}
                            size="sm"
                            className="opacity-0 group-hover:opacity-100"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </IconButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => {
                              setEditingLabel(label);
                              setLabelModalOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4 text-content-secondary" />
                            Edit Label
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-status-danger focus:text-status-danger"
                            onSelect={() => setDeleteTarget(label)}
                          >
                            <Trash2 className="h-4 w-4" />
                            Delete Label
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Tasks Matching Selected Label */}
          <div className="lg:col-span-8 space-y-4">
            {selectedLabel && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-default bg-surface-card px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="h-3.5 w-3.5 rounded-full shrink-0"
                      style={{backgroundColor: selectedLabel.color}}
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-semibold text-content-main truncate">
                        {selectedLabel.name}
                      </h2>
                      {selectedLabel.description && (
                        <p className="text-xs text-content-secondary truncate">
                          {selectedLabel.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xs text-content-muted tabular-nums">
                      {selectedTasks.length} {selectedTasks.length === 1 ? 'task' : 'tasks'}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditingLabel(selectedLabel);
                        setLabelModalOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                  </div>
                </div>

                <InlineViewFilterBar
                  scopeOverride={scopeOverride}
                  placeholder={`Filter #${selectedLabel.name} tasks (e.g. priority:p1, due:today)...`}
                  onMatchedIdsChange={handleViewFilterChange}
                />

                {selectedTasks.length === 0 ? (
                  <Card>
                    <CardContent className="py-10 text-center text-xs text-content-muted">
                      {rawSelectedTasks.length === 0
                        ? `No tasks are currently tagged with "${selectedLabel.name}". Assign this label from any task editor or task details panel.`
                        : 'No tasks match your active filter.'}
                    </CardContent>
                  </Card>
                ) : (
                  <TaskList tasks={selectedTasks} enableReorder={false} />
                )}
              </>
            )}
          </div>
        </div>
      )}

      <LabelModal
        open={labelModalOpen}
        onOpenChange={setLabelModalOpen}
        editingLabel={editingLabel}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="Delete label?"
        description={
          deleteTarget
            ? `Label "${deleteTarget.name}" will be removed from all tasks. Your tasks will remain intact.`
            : ''
        }
        confirmLabel="Delete Label"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) {
            const target = deleteTarget;
            setDeleteTarget(null);
            void deleteLabel(target.id).then(() => toast.success(`Deleted label "${target.name}"`));
          }
        }}
      />
    </div>
  );
}

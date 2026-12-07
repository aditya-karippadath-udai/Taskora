import {useEffect, useMemo, useState} from 'react';
import {useNavigate, useParams} from 'react-router-dom';
import {
  AlertCircle,
  CalendarClock,
  CalendarOff,
  Flame,
  Layers,
  Pencil,
  Plus,
  SlidersHorizontal,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {IconButton} from '@/components/ui/icon-button';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Switch} from '@/components/ui/switch';
import {TaskList} from '@/features/tasks/components/TaskList';
import {TaskBoardView} from '@/features/tasks/components/TaskBoardView';
import {TaskTableView} from '@/features/tasks/components/TaskTableView';
import {TaskViewToolbar} from '@/features/tasks/components/TaskViewToolbar';
import {BulkActionToolbar} from '@/features/tasks/components/BulkActionToolbar';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {useViewPreferencesStore} from '@/stores/viewPreferencesStore';
import {createDefaultViewPreferences} from '@/features/workspace/services/webWorkspaceStorage';
import {
  applySavedFilterCriteria,
  getLocalTodayYmd,
  isTaskOverdue,
} from '@/features/tasks/utils/taskValidation';
import type {
  BoardGroupMode,
  SavedFilter,
  SavedFilterCriteria,
  TaskPriority,
  TaskStatus,
} from '@/features/tasks/types/task';
import {cn} from '@/utils/cn';

type PresetFilterId =
  'high_priority' | 'overdue' | 'due_today' | 'no_due_date' | 'unlabeled' | 'all_active';

interface PresetFilterOption {
  id: PresetFilterId;
  label: string;
  description: string;
  icon: typeof Flame;
}

const PRESET_FILTERS: PresetFilterOption[] = [
  {
    id: 'high_priority',
    label: 'High Priority (P1 & P2)',
    description: 'Urgent and high-priority open tasks across all projects',
    icon: Flame,
  },
  {
    id: 'overdue',
    label: 'Overdue',
    description: 'Open tasks past their scheduled due date',
    icon: AlertCircle,
  },
  {
    id: 'due_today',
    label: 'Due Today',
    description: 'Open tasks scheduled for today',
    icon: CalendarClock,
  },
  {
    id: 'no_due_date',
    label: 'No Due Date',
    description: 'Open tasks without a scheduled date',
    icon: CalendarOff,
  },
  {
    id: 'unlabeled',
    label: 'Unlabeled',
    description: 'Open tasks that do not have any labels yet',
    icon: Tag,
  },
  {
    id: 'all_active',
    label: 'All Active Tasks',
    description: 'Every open root task across Inbox and projects',
    icon: Layers,
  },
];

const FILTER_COLORS = ['#3B82F6', '#16A34A', '#EF4444', '#F59E0B', '#8B5CF6', '#EC4899'];

const SCOPE_KEY = 'filters';

function parseFilterJson(json: string): SavedFilterCriteria {
  try {
    return JSON.parse(json) as SavedFilterCriteria;
  } catch {
    return {};
  }
}

export function FiltersPage() {
  const {filterId} = useParams<{filterId?: string}>();
  const navigate = useNavigate();

  const allTasks = useTaskStore((state) => state.allTasks);
  const savedFilters = useTaskStore((state) => state.savedFilters);
  const createSavedFilter = useTaskStore((state) => state.createSavedFilter);
  const updateSavedFilter = useTaskStore((state) => state.updateSavedFilter);
  const deleteSavedFilter = useTaskStore((state) => state.deleteSavedFilter);

  const projects = useProjectStore((state) => state.projects);
  const labels = useLabelStore((state) => state.labels);

  const prefs = useViewPreferencesStore(
    (state) => state.prefsByScope[SCOPE_KEY] ?? createDefaultViewPreferences(SCOPE_KEY),
  );
  const loadPreferences = useViewPreferencesStore((state) => state.loadPreferences);

  const [activePreset, setActivePreset] = useState<PresetFilterId>('high_priority');
  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(null);
  const [selectedSavedFilterId, setSelectedSavedFilterId] = useState<string | null>(
    filterId ?? null,
  );
  const [boardGroupMode, setBoardGroupMode] = useState<BoardGroupMode>('priority');

  // Saved Filter Editor Dialog state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingFilter, setEditingFilter] = useState<SavedFilter | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavedFilter | null>(null);

  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formColor, setFormColor] = useState(FILTER_COLORS[0]);
  const [formFavorite, setFormFavorite] = useState(false);
  const [formPriority, setFormPriority] = useState<'all' | '1' | '2' | '3' | '4'>('all');
  const [formProjectId, setFormProjectId] = useState<string>('all');
  const [formLabelId, setFormLabelId] = useState<string>('all');
  const [formStatus, setFormStatus] = useState<'todo' | 'completed' | 'all'>('todo');
  const [formDueRange, setFormDueRange] = useState<
    'all' | 'overdue' | 'today' | 'upcoming' | 'no_date'
  >('all');
  const [formSearch, setFormSearch] = useState('');

  useEffect(() => {
    void loadPreferences(SCOPE_KEY);
  }, [loadPreferences]);

  useEffect(() => {
    if (filterId) {
      setSelectedSavedFilterId(filterId);
      setSelectedLabelId(null);
    }
  }, [filterId]);

  const activeTasks = useMemo(() => allTasks.filter((task) => task.status === 'todo'), [allTasks]);
  const todayYmd = getLocalTodayYmd();

  const presetCounts = useMemo(
    () => ({
      high_priority: activeTasks.filter((t) => t.priority === 1 || t.priority === 2).length,
      overdue: activeTasks.filter((t) => isTaskOverdue(t, todayYmd)).length,
      due_today: activeTasks.filter((t) => t.dueDate === todayYmd).length,
      no_due_date: activeTasks.filter((t) => !t.dueDate).length,
      unlabeled: activeTasks.filter((t) => t.labels.length === 0).length,
      all_active: activeTasks.length,
    }),
    [activeTasks, todayYmd],
  );

  const selectedSavedFilter = useMemo(
    () => savedFilters.find((f) => f.id === selectedSavedFilterId) ?? null,
    [savedFilters, selectedSavedFilterId],
  );

  const matchingTasks = useMemo(() => {
    if (selectedSavedFilter) {
      const criteria = parseFilterJson(selectedSavedFilter.filterJson);
      return applySavedFilterCriteria(allTasks, criteria, todayYmd);
    }

    if (selectedLabelId) {
      return activeTasks.filter((task) =>
        task.labels.some((label) => label.id === selectedLabelId),
      );
    }

    switch (activePreset) {
      case 'high_priority':
        return activeTasks.filter((t) => t.priority === 1 || t.priority === 2);
      case 'overdue':
        return activeTasks.filter((t) => isTaskOverdue(t, todayYmd));
      case 'due_today':
        return activeTasks.filter((t) => t.dueDate === todayYmd);
      case 'no_due_date':
        return activeTasks.filter((t) => !t.dueDate);
      case 'unlabeled':
        return activeTasks.filter((t) => t.labels.length === 0);
      case 'all_active':
      default:
        return activeTasks;
    }
  }, [allTasks, activeTasks, selectedSavedFilter, selectedLabelId, activePreset, todayYmd]);

  const selectedLabel = labels.find((l) => l.id === selectedLabelId) ?? null;
  const currentPresetMeta = PRESET_FILTERS.find((f) => f.id === activePreset)!;

  const openCreateDialog = () => {
    setEditingFilter(null);
    setFormName('');
    setFormDescription('');
    setFormColor(FILTER_COLORS[0]);
    setFormFavorite(false);
    setFormPriority('all');
    setFormProjectId('all');
    setFormLabelId('all');
    setFormStatus('todo');
    setFormDueRange('all');
    setFormSearch('');
    setEditorOpen(true);
  };

  const openEditDialog = (filter: SavedFilter) => {
    const c = parseFilterJson(filter.filterJson);
    setEditingFilter(filter);
    setFormName(filter.name);
    setFormDescription(filter.description ?? '');
    setFormColor(filter.color);
    setFormFavorite(filter.isFavorite);
    setFormPriority(c.priority ? (String(c.priority) as '1' | '2' | '3' | '4') : 'all');
    setFormProjectId(c.projectId ?? 'all');
    setFormLabelId(c.labelId ?? 'all');
    setFormStatus(c.status ?? 'todo');
    setFormDueRange(c.dueRange ?? 'all');
    setFormSearch(c.search ?? '');
    setEditorOpen(true);
  };

  const handleSaveFilter = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = formName.trim();
    if (!trimmedName) {
      toast.error('Filter name is required.');
      return;
    }

    const criteria: SavedFilterCriteria = {
      priority: formPriority === 'all' ? null : (Number(formPriority) as TaskPriority),
      projectId: formProjectId === 'all' ? null : formProjectId,
      labelId: formLabelId === 'all' ? null : formLabelId,
      status: formStatus as TaskStatus | 'all',
      dueRange: formDueRange,
      search: formSearch.trim() || undefined,
    };

    try {
      if (editingFilter) {
        const updated = await updateSavedFilter({
          id: editingFilter.id,
          name: trimmedName,
          description: formDescription.trim() || null,
          filterJson: JSON.stringify(criteria),
          color: formColor,
          isFavorite: formFavorite,
        });
        toast.success(`Updated filter "${updated.name}"`);
        setSelectedSavedFilterId(updated.id);
      } else {
        const created = await createSavedFilter({
          name: trimmedName,
          description: formDescription.trim() || null,
          filterJson: JSON.stringify(criteria),
          color: formColor,
          isFavorite: formFavorite,
        });
        toast.success(`Created filter "${created.name}"`);
        setSelectedSavedFilterId(created.id);
        setSelectedLabelId(null);
        navigate(`/filters/${created.id}`);
      }
      setEditorOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to save filter.');
    }
  };

  const handleToggleFavoriteFilter = async (filter: SavedFilter) => {
    try {
      await updateSavedFilter({id: filter.id, isFavorite: !filter.isFavorite});
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update favorite status.');
    }
  };

  const handleDeleteFilterConfirm = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await deleteSavedFilter(target.id);
      toast.success(`Deleted filter "${target.name}"`);
      if (selectedSavedFilterId === target.id) {
        setSelectedSavedFilterId(null);
        navigate('/filters');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to delete filter.');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-content-main">
            Filters &amp; Custom Views
          </h1>
          <p className="text-sm text-content-secondary">
            Save reusable filter combinations and slice tasks across Inbox, projects, and labels.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/labels')}>
            <Tag className="h-3.5 w-3.5" />
            Manage Labels ({labels.length})
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={openCreateDialog}>
            <Plus className="h-4 w-4" />
            New Custom Filter
          </Button>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Filter Sidebar */}
        <div className="lg:col-span-4 space-y-5">
          {/* Saved Custom Filters */}
          <div className="rounded-xl border border-border-default bg-surface-card p-3 space-y-1.5">
            <div className="flex items-center justify-between px-2 pb-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-content-muted">
                Saved Filters ({savedFilters.length})
              </p>
              <button
                type="button"
                onClick={openCreateDialog}
                className="text-xs font-medium text-accent-primary hover:underline cursor-pointer"
              >
                + Add
              </button>
            </div>

            {savedFilters.length === 0 ? (
              <p className="px-2 py-2 text-xs text-content-muted">
                No custom filters saved yet. Click &ldquo;New Custom Filter&rdquo; to build one.
              </p>
            ) : (
              savedFilters.map((filter) => {
                const active = selectedSavedFilterId === filter.id;
                const count = applySavedFilterCriteria(
                  allTasks,
                  parseFilterJson(filter.filterJson),
                  todayYmd,
                ).length;

                return (
                  <div
                    key={filter.id}
                    onClick={() => {
                      setSelectedSavedFilterId(filter.id);
                      setSelectedLabelId(null);
                      navigate(`/filters/${filter.id}`);
                    }}
                    className={cn(
                      'group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors cursor-pointer',
                      active
                        ? 'bg-surface-active text-accent-primary font-medium'
                        : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                    )}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{backgroundColor: filter.color}}
                      />
                      <span className="truncate">{filter.name}</span>
                    </span>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        aria-label={filter.isFavorite ? 'Unpin filter' : 'Pin filter'}
                        onClick={() => void handleToggleFavoriteFilter(filter)}
                        className={cn(
                          'rounded p-0.5 cursor-pointer',
                          filter.isFavorite
                            ? 'text-status-warning'
                            : 'text-content-muted opacity-0 group-hover:opacity-100 hover:text-status-warning',
                        )}
                      >
                        <Star
                          className="h-3.5 w-3.5"
                          fill={filter.isFavorite ? 'currentColor' : 'none'}
                        />
                      </button>
                      <span className="font-mono text-xs text-content-muted tabular-nums">
                        {count}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Smart Preset Filters */}
          <div className="rounded-xl border border-border-default bg-surface-card p-3 space-y-1">
            <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-content-muted">
              Smart Filters
            </p>
            {PRESET_FILTERS.map((preset) => {
              const Icon = preset.icon;
              const isSelected =
                !selectedSavedFilterId && !selectedLabelId && activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setSelectedSavedFilterId(null);
                    setSelectedLabelId(null);
                    setActivePreset(preset.id);
                    if (filterId) navigate('/filters');
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer',
                    isSelected
                      ? 'bg-surface-active text-accent-primary font-medium'
                      : 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
                  )}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{preset.label}</span>
                  </span>
                  <span className="font-mono text-xs text-content-muted tabular-nums">
                    {presetCounts[preset.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick Label Filters */}
          <div className="rounded-xl border border-border-default bg-surface-card p-3 space-y-2">
            <div className="flex items-center justify-between px-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-content-muted">
                Filter by Label
              </p>
              <button
                type="button"
                onClick={() => navigate('/labels')}
                className="text-xs font-medium text-accent-primary hover:text-accent-primary-hover cursor-pointer"
              >
                Edit
              </button>
            </div>

            {labels.length === 0 ? (
              <p className="px-2 py-2 text-xs text-content-muted">
                No labels yet. Create labels to slice tasks across projects.
              </p>
            ) : (
              <div className="space-y-1">
                {labels.map((label) => {
                  const active = !selectedSavedFilterId && selectedLabelId === label.id;
                  return (
                    <button
                      key={label.id}
                      type="button"
                      onClick={() => {
                        setSelectedSavedFilterId(null);
                        setSelectedLabelId(label.id);
                        if (filterId) navigate('/filters');
                      }}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors cursor-pointer',
                        active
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
                      <span className="font-mono text-xs text-content-muted tabular-nums">
                        {label.taskCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Filtered Results */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-default bg-surface-card px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {selectedSavedFilter && (
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{backgroundColor: selectedSavedFilter.color}}
                  />
                )}
                <h2 className="font-display text-base font-semibold text-content-main truncate">
                  {selectedSavedFilter
                    ? selectedSavedFilter.name
                    : selectedLabel
                      ? `Label: ${selectedLabel.name}`
                      : currentPresetMeta.label}
                </h2>
              </div>
              <p className="text-xs text-content-secondary">
                {selectedSavedFilter
                  ? selectedSavedFilter.description || 'Custom saved filter criteria'
                  : selectedLabel
                    ? selectedLabel.description || 'Active tasks tagged with this label'
                    : currentPresetMeta.description}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-xs text-content-muted tabular-nums">
                {matchingTasks.length} {matchingTasks.length === 1 ? 'task' : 'tasks'}
              </span>

              {selectedSavedFilter && (
                <>
                  <IconButton
                    label="Edit filter"
                    size="sm"
                    onClick={() => openEditDialog(selectedSavedFilter)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton
                    label="Delete filter"
                    size="sm"
                    onClick={() => setDeleteTarget(selectedSavedFilter)}
                    className="text-status-danger hover:text-status-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </>
              )}
            </div>
          </div>

          <TaskViewToolbar
            scopeKey={SCOPE_KEY}
            taskIds={matchingTasks.map((t) => t.id)}
            showCompletedToggle={false}
            boardGroupMode={boardGroupMode}
            onBoardGroupModeChange={setBoardGroupMode}
          />

          <BulkActionToolbar
            scopeKey={SCOPE_KEY}
            allTaskIdsInScope={matchingTasks.map((t) => t.id)}
          />

          {matchingTasks.length === 0 && prefs.viewMode === 'list' ? (
            <Card>
              <CardContent className="py-10 text-center space-y-2">
                <SlidersHorizontal className="mx-auto h-7 w-7 text-content-muted" />
                <p className="text-xs text-content-muted">No tasks match this filter right now.</p>
              </CardContent>
            </Card>
          ) : prefs.viewMode === 'board' ? (
            <TaskBoardView
              tasks={matchingTasks}
              scopeKey={SCOPE_KEY}
              boardGroupMode={boardGroupMode}
              density={prefs.density}
              showDescriptions={prefs.showDescriptions}
              showLabels={prefs.showLabels}
              showDueTimes={prefs.showDueTimes}
            />
          ) : prefs.viewMode === 'table' ? (
            <TaskTableView
              tasks={matchingTasks}
              scopeKey={SCOPE_KEY}
              density={prefs.density}
              showDueTimes={prefs.showDueTimes}
            />
          ) : (
            <TaskList
              tasks={matchingTasks}
              scopeKey={SCOPE_KEY}
              sortBy={prefs.sortBy}
              sortDirection={prefs.sortDirection}
              groupBy={prefs.groupBy}
              enableReorder={false}
              density={prefs.density}
              showDescriptions={prefs.showDescriptions}
              showLabels={prefs.showLabels}
              showDueTimes={prefs.showDueTimes}
            />
          )}
        </div>
      </div>

      {/* Create / Edit Saved Filter Dialog */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingFilter ? 'Edit Custom Filter' : 'New Custom Filter'}</DialogTitle>
            <DialogDescription>
              Combine priority, project, label, schedule range, and keywords into a reusable view.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleSaveFilter(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-content-secondary">Filter Name *</label>
              <Input
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g., Urgent Engineering Tasks"
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-content-secondary">Description</label>
              <Input
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Optional short note..."
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">Priority</label>
                <Select
                  value={formPriority}
                  onValueChange={(val) => setFormPriority(val as typeof formPriority)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Any Priority</SelectItem>
                    <SelectItem value="1">P1 · Urgent</SelectItem>
                    <SelectItem value="2">P2 · High</SelectItem>
                    <SelectItem value="3">P3 · Medium</SelectItem>
                    <SelectItem value="4">P4 · Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">Status</label>
                <Select
                  value={formStatus}
                  onValueChange={(val) => setFormStatus(val as typeof formStatus)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todo">Active (To Do)</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="all">All Statuses</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">Project</label>
                <Select value={formProjectId} onValueChange={setFormProjectId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Projects</SelectItem>
                    <SelectItem value="__inbox__">Inbox</SelectItem>
                    {projects
                      .filter((p) => !p.isArchived)
                      .map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">Label</label>
                <Select value={formLabelId} onValueChange={setFormLabelId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Any Label</SelectItem>
                    {labels.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">Due Range</label>
                <Select
                  value={formDueRange}
                  onValueChange={(val) => setFormDueRange(val as typeof formDueRange)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Any Date</SelectItem>
                    <SelectItem value="overdue">Overdue</SelectItem>
                    <SelectItem value="today">Due Today</SelectItem>
                    <SelectItem value="upcoming">Upcoming</SelectItem>
                    <SelectItem value="no_date">No Due Date</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-secondary">
                  Contains Keyword
                </label>
                <Input
                  value={formSearch}
                  onChange={(e) => setFormSearch(e.target.value)}
                  placeholder="Optional text match..."
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-content-secondary">Color:</span>
                <div className="flex items-center gap-1.5">
                  {FILTER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setFormColor(c)}
                      className={cn(
                        'h-5 w-5 rounded-full cursor-pointer transition-transform',
                        formColor === c && 'ring-2 ring-offset-2 ring-accent-primary scale-110',
                      )}
                      style={{backgroundColor: c}}
                      aria-label={`Select color ${c}`}
                    />
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-content-secondary cursor-pointer">
                <Switch checked={formFavorite} onCheckedChange={setFormFavorite} />
                <span>Pin to Favorites</span>
              </label>
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEditorOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={!formName.trim()}>
                {editingFilter ? 'Save Changes' : 'Create Filter'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete custom filter?"
        description={
          deleteTarget
            ? `Filter "${deleteTarget.name}" will be removed. Your tasks will not be affected.`
            : ''
        }
        confirmLabel="Delete Filter"
        variant="danger"
        onConfirm={() => void handleDeleteFilterConfirm()}
      />
    </div>
  );
}

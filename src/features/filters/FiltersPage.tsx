import {useCallback, useEffect, useMemo, useState} from 'react';
import {useNavigate, useParams} from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CalendarOff,
  Copy,
  Flame,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {IconButton} from '@/components/ui/icon-button';
import {SearchInput} from '@/components/ui/search-input';
import {FilterIcon} from '@/features/filters/components/FilterIcon';
import {filterService} from '@/features/filters/services/filterService';
import {useFilterStore} from '@/features/filters/stores/filterStore';
import type {CustomFilter} from '@/features/filters/types/filter';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {BulkActionToolbar} from '@/features/tasks/components/BulkActionToolbar';
import {TaskBoardView} from '@/features/tasks/components/TaskBoardView';
import {TaskList} from '@/features/tasks/components/TaskList';
import {TaskTableView} from '@/features/tasks/components/TaskTableView';
import {TaskViewToolbar} from '@/features/tasks/components/TaskViewToolbar';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import type {BoardGroupMode, Task} from '@/features/tasks/types/task';
import {getLocalTodayYmd, isTaskOverdue} from '@/features/tasks/utils/taskValidation';
import {createDefaultViewPreferences} from '@/features/workspace/services/webWorkspaceStorage';
import {useViewPreferencesStore} from '@/stores/viewPreferencesStore';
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

const SCOPE_KEY = 'filters';
const FILTER_PAGE_SIZE = 100;

export function FiltersPage() {
  const {filterId} = useParams<{filterId?: string}>();
  const navigate = useNavigate();

  const allTasks = useTaskStore((s) => s.allTasks);
  const labels = useLabelStore((s) => s.labels);

  const customFilters = useFilterStore((s) => s.filters);
  const deletedFilters = useFilterStore((s) => s.deletedFilters);
  const lastSavedFilterId = useFilterStore((s) => s.lastSavedFilterId);
  const clearLastSavedFilterId = useFilterStore((s) => s.clearLastSavedFilterId);
  const fetchFilters = useFilterStore((s) => s.fetchFilters);
  const deleteFilter = useFilterStore((s) => s.deleteFilter);
  const restoreFilter = useFilterStore((s) => s.restoreFilter);
  const duplicateFilter = useFilterStore((s) => s.duplicateFilter);
  const reorderFilters = useFilterStore((s) => s.reorderFilters);
  const toggleFavorite = useFilterStore((s) => s.toggleFavorite);
  const openBuilder = useFilterStore((s) => s.openBuilder);

  const prefs = useViewPreferencesStore(
    (s) => s.prefsByScope[SCOPE_KEY] ?? createDefaultViewPreferences(SCOPE_KEY),
  );
  const loadPreferences = useViewPreferencesStore((s) => s.loadPreferences);

  const [filterSearch, setFilterSearch] = useState('');
  const [activePreset, setActivePreset] = useState<PresetFilterId>('high_priority');
  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(null);
  const [selectedFilterId, setSelectedFilterId] = useState<string | null>(filterId ?? null);
  const [boardGroupMode, setBoardGroupMode] = useState<BoardGroupMode>('priority');
  const [deleteTarget, setDeleteTarget] = useState<CustomFilter | null>(null);

  const [executedTasks, setExecutedTasks] = useState<Task[]>([]);
  const [executedTotal, setExecutedTotal] = useState(0);
  const [executedHasMore, setExecutedHasMore] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);

  useEffect(() => {
    void loadPreferences(SCOPE_KEY);
    void fetchFilters();
  }, [loadPreferences, fetchFilters]);

  useEffect(() => {
    if (filterId) {
      setSelectedFilterId(filterId);
      setSelectedLabelId(null);
    }
  }, [filterId]);

  useEffect(() => {
    if (lastSavedFilterId) {
      setSelectedFilterId(lastSavedFilterId);
      setSelectedLabelId(null);
      navigate(`/filters/${lastSavedFilterId}`);
      clearLastSavedFilterId();
    }
  }, [lastSavedFilterId, navigate, clearLastSavedFilterId]);

  const selectedCustomFilter = useMemo(
    () => customFilters.find((f) => f.id === selectedFilterId) ?? null,
    [customFilters, selectedFilterId],
  );

  const runSelectedCustomFilter = useCallback(
    async (offset = 0, append = false) => {
      if (!selectedCustomFilter) return;
      setIsExecuting(true);
      try {
        const page = await filterService.executeCustomFilter({
          filterId: selectedCustomFilter.id,
          sortBy: prefs.sortBy,
          sortDirection: prefs.sortDirection,
          limit: FILTER_PAGE_SIZE,
          offset,
        });
        setExecutedTasks((prev) => (append ? [...prev, ...page.items] : page.items));
        setExecutedTotal(page.totalCount);
        setExecutedHasMore(page.hasMore);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to execute custom filter.');
      } finally {
        setIsExecuting(false);
      }
    },
    [selectedCustomFilter, prefs.sortBy, prefs.sortDirection],
  );

  useEffect(() => {
    if (selectedCustomFilter) {
      void runSelectedCustomFilter(0, false);
    } else {
      setExecutedTasks([]);
      setExecutedTotal(0);
      setExecutedHasMore(false);
    }
  }, [selectedCustomFilter, runSelectedCustomFilter, allTasks]);

  const activeTasks = useMemo(() => allTasks.filter((t) => t.status === 'todo'), [allTasks]);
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

  const visibleCustomFilters = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    if (!q) return customFilters;
    return customFilters.filter(
      (f) => f.name.toLowerCase().includes(q) || (f.description ?? '').toLowerCase().includes(q),
    );
  }, [customFilters, filterSearch]);

  const matchingTasks = useMemo(() => {
    if (selectedCustomFilter) {
      return executedTasks;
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
  }, [selectedCustomFilter, executedTasks, selectedLabelId, activeTasks, activePreset, todayYmd]);

  const selectedLabel = labels.find((l) => l.id === selectedLabelId) ?? null;
  const currentPresetMeta = PRESET_FILTERS.find((f) => f.id === activePreset)!;

  const handleDuplicate = async (filter: CustomFilter) => {
    try {
      const copy = await duplicateFilter(filter.id);
      toast.success(`Duplicated "${filter.name}"`);
      setSelectedFilterId(copy.id);
      navigate(`/filters/${copy.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to duplicate filter.');
    }
  };

  const handleMoveFilter = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= customFilters.length) return;
    const ids = customFilters.map((f) => f.id);
    const [item] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, item);
    await reorderFilters(ids);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await deleteFilter(target.id);
      toast.success(`Moved filter "${target.name}" to deleted filters`);
      if (selectedFilterId === target.id) {
        setSelectedFilterId(null);
        navigate('/filters');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete filter.');
    }
  };

  const handleRestore = async (filter: CustomFilter) => {
    try {
      const restored = await restoreFilter(filter.id);
      toast.success(`Restored filter "${restored.name}"`);
      setSelectedFilterId(restored.id);
      navigate(`/filters/${restored.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to restore filter.');
    }
  };

  const displayedCount = selectedCustomFilter ? executedTotal : matchingTasks.length;

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-content-main">
            Filters &amp; Custom Views
          </h1>
          <p className="text-sm text-content-secondary">
            Build nested condition filters and save reusable slices across all your tasks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/labels')}>
            <Tag className="h-3.5 w-3.5" />
            Manage Labels ({labels.length})
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={() => openBuilder()}>
            <Plus className="h-4 w-4" />
            New Custom Filter
          </Button>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Sidebar */}
        <div className="lg:col-span-4 space-y-5">
          {/* Saved Custom Filters */}
          <div className="rounded-xl border border-border-default bg-surface-card p-3 space-y-2">
            <div className="flex items-center justify-between px-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-content-muted">
                Custom Filters ({customFilters.length})
              </p>
              <button
                type="button"
                onClick={() => openBuilder()}
                className="text-xs font-medium text-accent-primary hover:underline cursor-pointer"
              >
                + New
              </button>
            </div>

            {customFilters.length > 3 && (
              <SearchInput
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
                onClear={() => setFilterSearch('')}
                placeholder="Search saved filters..."
              />
            )}

            {visibleCustomFilters.length === 0 ? (
              <p className="px-2 py-2 text-xs text-content-muted">
                {customFilters.length === 0
                  ? 'No custom filters saved yet. Click "New Custom Filter" to build one.'
                  : 'No saved filters match that search.'}
              </p>
            ) : (
              <div className="space-y-1">
                {visibleCustomFilters.map((filter, idx) => {
                  const active = selectedFilterId === filter.id;
                  return (
                    <div
                      key={filter.id}
                      onClick={() => {
                        setSelectedFilterId(filter.id);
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
                        <FilterIcon icon={filter.icon} color={filter.color} />
                        <span className="truncate">{filter.name}</span>
                      </span>

                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!filterSearch && customFilters.length > 1 && (
                          <>
                            <button
                              type="button"
                              aria-label="Move filter up"
                              disabled={idx === 0}
                              onClick={() => void handleMoveFilter(idx, -1)}
                              className="rounded p-0.5 text-content-muted opacity-0 group-hover:opacity-100 disabled:opacity-20 hover:text-content-main cursor-pointer"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              aria-label="Move filter down"
                              disabled={idx === customFilters.length - 1}
                              onClick={() => void handleMoveFilter(idx, 1)}
                              className="rounded p-0.5 text-content-muted opacity-0 group-hover:opacity-100 disabled:opacity-20 hover:text-content-main cursor-pointer"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          aria-label={filter.isFavorite ? 'Unpin filter' : 'Pin filter'}
                          onClick={() => void toggleFavorite(filter)}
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
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {deletedFilters.length > 0 && (
              <div className="border-t border-border-subtle pt-2 space-y-1">
                <p className="px-1 text-[11px] font-medium text-content-muted">
                  Deleted Filters ({deletedFilters.length})
                </p>
                {deletedFilters.map((deleted) => (
                  <div
                    key={deleted.id}
                    className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs text-content-muted"
                  >
                    <span className="truncate">{deleted.name}</span>
                    <button
                      type="button"
                      onClick={() => void handleRestore(deleted)}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-accent-primary hover:bg-surface-hover cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore
                    </button>
                  </div>
                ))}
              </div>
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
                !selectedFilterId && !selectedLabelId && activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setSelectedFilterId(null);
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
                  const active = !selectedFilterId && selectedLabelId === label.id;
                  return (
                    <button
                      key={label.id}
                      type="button"
                      onClick={() => {
                        setSelectedFilterId(null);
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
                          className="h-2.5 w-2.5 rounded-xs shrink-0"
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

        {/* Main Results */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-default bg-surface-card px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {selectedCustomFilter && (
                  <FilterIcon icon={selectedCustomFilter.icon} color={selectedCustomFilter.color} />
                )}
                <h2 className="font-display text-base font-semibold text-content-main truncate">
                  {selectedCustomFilter
                    ? selectedCustomFilter.name
                    : selectedLabel
                      ? `Label: ${selectedLabel.name}`
                      : currentPresetMeta.label}
                </h2>
              </div>
              <p className="text-xs text-content-secondary">
                {selectedCustomFilter
                  ? selectedCustomFilter.description ||
                    `${selectedCustomFilter.queryDefinition.conditions.length} filter rules (${selectedCustomFilter.queryDefinition.logic.toUpperCase()})`
                  : selectedLabel
                    ? selectedLabel.description || 'Active tasks tagged with this label'
                    : currentPresetMeta.description}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono text-xs text-content-muted tabular-nums mr-1">
                {isExecuting
                  ? 'Loading...'
                  : `${displayedCount} ${displayedCount === 1 ? 'task' : 'tasks'}`}
              </span>

              {selectedCustomFilter && (
                <>
                  <IconButton
                    label="Edit filter"
                    size="sm"
                    onClick={() => openBuilder({filter: selectedCustomFilter})}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton
                    label="Duplicate filter"
                    size="sm"
                    onClick={() => void handleDuplicate(selectedCustomFilter)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton
                    label="Delete filter"
                    size="sm"
                    onClick={() => setDeleteTarget(selectedCustomFilter)}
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

          {selectedCustomFilter && executedHasMore && (
            <div className="pt-2 text-center">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isExecuting}
                onClick={() => void runSelectedCustomFilter(executedTasks.length, true)}
              >
                Load More Tasks ({executedTasks.length} of {executedTotal})
              </Button>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete custom filter?"
        description={
          deleteTarget
            ? `Filter "${deleteTarget.name}" will be moved to deleted filters and can be restored later. Your tasks will not be affected.`
            : ''
        }
        confirmLabel="Delete Filter"
        variant="danger"
        onConfirm={() => void handleDeleteConfirm()}
      />
    </div>
  );
}

import {useCallback, useEffect, useMemo, useState} from 'react';
import {Layers, Plus, Sparkles} from 'lucide-react';
import {toast} from 'sonner';
import {PageHeader} from '@/components/common/page-header';
import {EmptyState} from '@/components/common/empty-state';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {SearchInput} from '@/components/ui/search-input';
import {LoadingIndicator} from '@/components/ui/loading-indicator';
import {InlineViewFilterBar} from '@/features/filters/components/InlineViewFilterBar';
import type {FilterScopeOverride} from '@/features/filters/types/filter';
import {TaskList} from '@/features/tasks/components/TaskList';
import {TaskBoardView} from '@/features/tasks/components/TaskBoardView';
import {TaskTableView} from '@/features/tasks/components/TaskTableView';
import {TaskViewToolbar} from '@/features/tasks/components/TaskViewToolbar';
import {BulkActionToolbar} from '@/features/tasks/components/BulkActionToolbar';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useLabelStore} from '@/features/labels/stores/labelStore';
import {useUIStore} from '@/stores/uiStore';
import {useViewPreferencesStore} from '@/stores/viewPreferencesStore';
import {createDefaultViewPreferences} from '@/features/workspace/services/webWorkspaceStorage';
import {filterTasksByPriority} from '@/features/tasks/utils/taskValidation';
import type {BoardGroupMode, PriorityFilter} from '@/features/tasks/types/task';

const SCOPE_KEY = 'anytime';

export function AnytimePage() {
  const [inlineTitle, setInlineTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [labelFilter, setLabelFilter] = useState<string>('all');
  const [boardGroupMode, setBoardGroupMode] = useState<BoardGroupMode>('priority');
  const [viewFilterIds, setViewFilterIds] = useState<Set<string> | null>(null);

  const anytimeTasks = useTaskStore((state) => state.anytimeTasks);
  const isLoading = useTaskStore((state) => state.isLoading);
  const hasLoaded = useTaskStore((state) => state.hasLoaded);
  const createTask = useTaskStore((state) => state.createTask);

  const projects = useProjectStore((state) => state.projects);
  const labels = useLabelStore((state) => state.labels);
  const openTaskEditor = useUIStore((state) => state.openTaskEditor);
  const openQuickAdd = useUIStore((state) => state.openQuickAdd);

  const prefs = useViewPreferencesStore(
    (state) => state.prefsByScope[SCOPE_KEY] ?? createDefaultViewPreferences(SCOPE_KEY),
  );
  const loadPreferences = useViewPreferencesStore((state) => state.loadPreferences);

  useEffect(() => {
    void loadPreferences(SCOPE_KEY);
  }, [loadPreferences]);

  const scopeOverride = useMemo<FilterScopeOverride>(
    () => ({scope: 'anytime', includeCompleted: false}),
    [],
  );

  const handleViewFilterChange = useCallback((ids: Set<string> | null) => {
    setViewFilterIds(ids);
  }, []);

  const filteredTasks = useMemo(() => {
    let list = filterTasksByPriority(anytimeTasks, priorityFilter);

    if (viewFilterIds !== null) {
      list = list.filter((t) => viewFilterIds.has(t.id));
    }

    if (projectFilter === '__inbox__') {
      list = list.filter((t) => !t.projectId);
    } else if (projectFilter !== 'all') {
      list = list.filter((t) => t.projectId === projectFilter);
    }

    if (labelFilter !== 'all') {
      list = list.filter((t) => t.labels.some((l) => l.id === labelFilter));
    }

    const trimmed = searchQuery.trim().toLowerCase();
    if (!trimmed) {
      return list;
    }
    return list.filter(
      (task) =>
        task.title.toLowerCase().includes(trimmed) ||
        (task.description ?? '').toLowerCase().includes(trimmed),
    );
  }, [anytimeTasks, priorityFilter, viewFilterIds, projectFilter, labelFilter, searchQuery]);

  const handleInlineCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = inlineTitle.trim();
    if (!trimmed) {
      return;
    }
    setIsCreating(true);
    try {
      await createTask({
        title: trimmed,
        dueDate: null,
        projectId: projectFilter !== 'all' && projectFilter !== '__inbox__' ? projectFilter : null,
      });
      setInlineTitle('');
      toast.success(`Added "${trimmed}" to Anytime`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create task.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <PageHeader
        title="Anytime"
        description="Incomplete tasks without a fixed due date, ready whenever you have capacity."
        meta={`${anytimeTasks.length} unscheduled ${anytimeTasks.length === 1 ? 'task' : 'tasks'}`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => openQuickAdd(null)}>
              <Sparkles className="h-3.5 w-3.5" />
              Quick Add
            </Button>
            <Button variant="primary" size="sm" onClick={() => openTaskEditor(null, null)}>
              <Plus className="h-4 w-4" />
              New Unscheduled Task
            </Button>
          </div>
        }
      />

      <div className="grid gap-3 md:grid-cols-12">
        <form onSubmit={(e) => void handleInlineCreate(e)} className="flex gap-2 md:col-span-7">
          <Input
            value={inlineTitle}
            onChange={(e) => setInlineTitle(e.target.value)}
            placeholder="Add an unscheduled task or sentence..."
            disabled={isCreating}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title="Parse sentence in Natural Language Quick Add"
            disabled={!inlineTitle.trim()}
            onClick={() => {
              const sentence = inlineTitle;
              setInlineTitle('');
              openQuickAdd(null, null, null, sentence);
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Parse
          </Button>
          <Button type="submit" variant="secondary" disabled={isCreating || !inlineTitle.trim()}>
            Add
          </Button>
        </form>

        <div className="md:col-span-5">
          <SearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
            placeholder="Search Anytime tasks..."
            className="h-9"
          />
        </div>
      </div>

      <InlineViewFilterBar
        scopeOverride={scopeOverride}
        placeholder="Filter Anytime tasks (e.g. duration:>1h, priority:p2, label:deep-work)..."
        onMatchedIdsChange={handleViewFilterChange}
      />

      <TaskViewToolbar
        scopeKey={SCOPE_KEY}
        taskIds={filteredTasks.map((t) => t.id)}
        showCompletedToggle={false}
        priorityFilter={priorityFilter}
        onPriorityFilterChange={setPriorityFilter}
        projectFilter={projectFilter}
        onProjectFilterChange={setProjectFilter}
        projects={projects}
        labelFilter={labelFilter}
        onLabelFilterChange={setLabelFilter}
        labels={labels}
        boardGroupMode={boardGroupMode}
        onBoardGroupModeChange={setBoardGroupMode}
      />

      <BulkActionToolbar scopeKey={SCOPE_KEY} allTaskIdsInScope={filteredTasks.map((t) => t.id)} />

      {!hasLoaded && isLoading ? (
        <div className="py-10 flex justify-center">
          <LoadingIndicator label="Loading Anytime tasks..." />
        </div>
      ) : filteredTasks.length === 0 && prefs.viewMode === 'list' ? (
        <EmptyState
          icon={Layers}
          title={
            searchQuery.trim() ||
            priorityFilter !== 'all' ||
            projectFilter !== 'all' ||
            labelFilter !== 'all'
              ? 'No matching unscheduled tasks'
              : 'No unscheduled tasks'
          }
          description={
            searchQuery.trim() ||
            priorityFilter !== 'all' ||
            projectFilter !== 'all' ||
            labelFilter !== 'all'
              ? 'Try clearing one or more active filters to view all unscheduled work.'
              : 'Tasks without a due date appear here automatically so you can pick them up anytime.'
          }
          actionLabel={
            searchQuery.trim() ||
            priorityFilter !== 'all' ||
            projectFilter !== 'all' ||
            labelFilter !== 'all'
              ? 'Reset Filters'
              : 'Create Task'
          }
          onAction={() => {
            if (
              searchQuery.trim() ||
              priorityFilter !== 'all' ||
              projectFilter !== 'all' ||
              labelFilter !== 'all'
            ) {
              setSearchQuery('');
              setPriorityFilter('all');
              setProjectFilter('all');
              setLabelFilter('all');
            } else {
              openTaskEditor(null, null);
            }
          }}
        />
      ) : prefs.viewMode === 'board' ? (
        <TaskBoardView
          tasks={filteredTasks}
          scopeKey={SCOPE_KEY}
          boardGroupMode={boardGroupMode}
          density={prefs.density}
          showDescriptions={prefs.showDescriptions}
          showLabels={prefs.showLabels}
          showDueTimes={prefs.showDueTimes}
        />
      ) : prefs.viewMode === 'table' ? (
        <TaskTableView
          tasks={filteredTasks}
          scopeKey={SCOPE_KEY}
          density={prefs.density}
          showDueTimes={prefs.showDueTimes}
          onInlineCreate={async (title) => {
            await createTask({title, dueDate: null});
            toast.success(`Added "${title}" to Anytime`);
          }}
        />
      ) : (
        <TaskList
          tasks={filteredTasks}
          scopeKey={SCOPE_KEY}
          sortBy={prefs.sortBy}
          sortDirection={prefs.sortDirection}
          groupBy={prefs.groupBy}
          priorityFilter={priorityFilter}
          enableReorder={!searchQuery.trim() && projectFilter === 'all' && labelFilter === 'all'}
          density={prefs.density}
          showDescriptions={prefs.showDescriptions}
          showLabels={prefs.showLabels}
          showDueTimes={prefs.showDueTimes}
          highlightQuery={searchQuery}
        />
      )}
    </div>
  );
}

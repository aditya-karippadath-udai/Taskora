import {useCallback, useEffect, useMemo, useState} from 'react';
import {Inbox, Plus, Sparkles} from 'lucide-react';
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
import {useUIStore} from '@/stores/uiStore';
import {useViewPreferencesStore} from '@/stores/viewPreferencesStore';
import {createDefaultViewPreferences} from '@/features/workspace/services/webWorkspaceStorage';
import {filterTasksByPriority} from '@/features/tasks/utils/taskValidation';
import type {BoardGroupMode, PriorityFilter} from '@/features/tasks/types/task';

const SCOPE_KEY = 'inbox';

export function InboxPage() {
  const [inlineTitle, setInlineTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [boardGroupMode, setBoardGroupMode] = useState<BoardGroupMode>('status');
  const [viewFilterIds, setViewFilterIds] = useState<Set<string> | null>(null);

  const allTasks = useTaskStore((state) => state.allTasks);
  const inboxTasks = useTaskStore((state) => state.inboxTasks);
  const isLoading = useTaskStore((state) => state.isLoading);
  const hasLoaded = useTaskStore((state) => state.hasLoaded);
  const error = useTaskStore((state) => state.error);
  const createTask = useTaskStore((state) => state.createTask);
  const refreshAllViews = useTaskStore((state) => state.refreshAllViews);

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
    () => ({scope: 'inbox', includeCompleted: prefs.showCompleted}),
    [prefs.showCompleted],
  );

  const handleViewFilterChange = useCallback((ids: Set<string> | null) => {
    setViewFilterIds(ids);
  }, []);

  const baseTasks = useMemo(() => {
    if (!prefs.showCompleted) {
      return inboxTasks;
    }
    return allTasks.filter((t) => !t.projectId && !t.deletedAt && !t.isArchived);
  }, [prefs.showCompleted, inboxTasks, allTasks]);

  const filteredTasks = useMemo(() => {
    let list = filterTasksByPriority(baseTasks, priorityFilter);
    if (viewFilterIds !== null) {
      list = list.filter((t) => viewFilterIds.has(t.id));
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
  }, [baseTasks, priorityFilter, viewFilterIds, searchQuery]);

  const handleInlineCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = inlineTitle.trim();
    if (!trimmed) {
      return;
    }
    setIsCreating(true);
    try {
      await createTask({title: trimmed});
      setInlineTitle('');
      toast.success(`Added "${trimmed}" to Inbox`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create task.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <PageHeader
        title="Inbox"
        description="Default destination for newly captured tasks, quick thoughts, and incoming work."
        meta={`${inboxTasks.length} active ${inboxTasks.length === 1 ? 'task' : 'tasks'}`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => openQuickAdd(null)}>
              <Sparkles className="h-3.5 w-3.5" />
              Quick Add
            </Button>
            <Button variant="primary" size="sm" onClick={() => openTaskEditor(null, null)}>
              <Plus className="h-4 w-4" />
              New Task
            </Button>
          </div>
        }
      />

      {/* Inline Add + Inbox Search */}
      <div className="grid gap-3 md:grid-cols-12">
        <form onSubmit={(e) => void handleInlineCreate(e)} className="flex gap-2 md:col-span-7">
          <Input
            value={inlineTitle}
            onChange={(e) => setInlineTitle(e.target.value)}
            placeholder="Add a task or sentence to Inbox..."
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
            placeholder="Filter Inbox tasks..."
            className="h-9"
          />
        </div>
      </div>

      <InlineViewFilterBar
        scopeOverride={scopeOverride}
        placeholder="Filter Inbox with syntax (e.g. priority:p1, due:today) or saved filter..."
        onMatchedIdsChange={handleViewFilterChange}
      />

      <TaskViewToolbar
        scopeKey={SCOPE_KEY}
        taskIds={filteredTasks.map((t) => t.id)}
        priorityFilter={priorityFilter}
        onPriorityFilterChange={setPriorityFilter}
        boardGroupMode={boardGroupMode}
        onBoardGroupModeChange={setBoardGroupMode}
      />

      <BulkActionToolbar scopeKey={SCOPE_KEY} allTaskIdsInScope={filteredTasks.map((t) => t.id)} />

      {error && (
        <div className="flex items-center justify-between rounded-lg border border-status-danger/30 bg-status-danger-subtle px-4 py-3 text-sm text-status-danger">
          <span>{error}</span>
          <Button size="sm" variant="secondary" onClick={() => void refreshAllViews()}>
            Retry
          </Button>
        </div>
      )}

      {!hasLoaded && isLoading ? (
        <div className="py-10 flex justify-center">
          <LoadingIndicator label="Loading Inbox tasks..." />
        </div>
      ) : filteredTasks.length === 0 && prefs.viewMode === 'list' ? (
        <EmptyState
          icon={Inbox}
          title={searchQuery.trim() ? 'No matching Inbox tasks' : 'Inbox is clear'}
          description={
            searchQuery.trim()
              ? 'Try clearing your search filter to see all active Inbox items.'
              : 'Capture your next task using the inline bar above, Ctrl+N, or the New Task editor.'
          }
          actionLabel={searchQuery.trim() ? 'Clear Search' : 'Create Task'}
          onAction={() => {
            if (searchQuery.trim()) {
              setSearchQuery('');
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
            await createTask({title});
            toast.success(`Added "${title}" to Inbox`);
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
          enableReorder={!searchQuery.trim()}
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

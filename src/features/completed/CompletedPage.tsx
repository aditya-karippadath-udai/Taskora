import {useCallback, useEffect, useMemo, useState} from 'react';
import {CheckCircle2, RotateCcw, Trash2} from 'lucide-react';
import {toast} from 'sonner';
import {PageHeader} from '@/components/common/page-header';
import {EmptyState} from '@/components/common/empty-state';
import {Button} from '@/components/ui/button';
import {SearchInput} from '@/components/ui/search-input';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {InlineViewFilterBar} from '@/features/filters/components/InlineViewFilterBar';
import type {FilterScopeOverride} from '@/features/filters/types/filter';
import {TaskCheckbox} from '@/features/tasks/components/TaskCheckbox';
import {TaskPriorityIndicator} from '@/features/tasks/components/TaskPriority';
import type {CompletedDateGroup, Task} from '@/features/tasks/types/task';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {formatTimestamp, getCompletedDateGroup} from '@/features/tasks/utils/taskValidation';

const GROUP_META: {key: CompletedDateGroup; label: string}[] = [
  {key: 'today', label: 'Today'},
  {key: 'yesterday', label: 'Yesterday'},
  {key: 'previous_7_days', label: 'Previous 7 Days'},
  {key: 'previous_30_days', label: 'Previous 30 Days'},
  {key: 'older', label: 'Older'},
];

const PAGE_SIZE = 50;

export function CompletedPage() {
  const [activeTab, setActiveTab] = useState<'completed' | 'trash'>('completed');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | CompletedDateGroup>('all');
  const [permDeleteTarget, setPermDeleteTarget] = useState<Task | null>(null);
  const [viewFilterIds, setViewFilterIds] = useState<Set<string> | null>(null);

  const [pagedCompleted, setPagedCompleted] = useState<Task[]>([]);
  const [totalCompletedCount, setTotalCompletedCount] = useState<number>(0);
  const [hasMoreCompleted, setHasMoreCompleted] = useState(false);
  const [isLoadingPage, setIsLoadingPage] = useState(false);

  const completedTasks = useTaskStore((state) => state.completedTasks);
  const deletedTasks = useTaskStore((state) => state.deletedTasks);
  const reopenTask = useTaskStore((state) => state.reopenTask);
  const deleteTask = useTaskStore((state) => state.deleteTask);
  const restoreTask = useTaskStore((state) => state.restoreTask);
  const permanentlyDeleteTask = useTaskStore((state) => state.permanentlyDeleteTask);
  const loadCompletedTasksPage = useTaskStore((state) => state.loadCompletedTasksPage);

  const openTaskPanel = useDetailsPanelStore((state) => state.openTaskPanel);
  const loadSubtasks = useTaskStore((state) => state.loadSubtasks);
  const loadTaskActivity = useTaskStore((state) => state.loadTaskActivity);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingPage(true);
    void loadCompletedTasksPage({
      limit: PAGE_SIZE,
      offset: 0,
      dateGroup: dateFilter,
      search: searchQuery.trim() || undefined,
    })
      .then((res) => {
        if (!cancelled) {
          setPagedCompleted(res.items);
          setTotalCompletedCount(res.totalCount);
          setHasMoreCompleted(res.hasMore);
          setIsLoadingPage(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsLoadingPage(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [dateFilter, searchQuery, completedTasks, loadCompletedTasksPage]);

  const handleLoadMore = async () => {
    if (isLoadingPage || !hasMoreCompleted) return;
    setIsLoadingPage(true);
    try {
      const res = await loadCompletedTasksPage({
        limit: PAGE_SIZE,
        offset: pagedCompleted.length,
        dateGroup: dateFilter,
        search: searchQuery.trim() || undefined,
      });
      setPagedCompleted((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        return [...prev, ...res.items.filter((t) => !seen.has(t.id))];
      });
      setTotalCompletedCount(res.totalCount);
      setHasMoreCompleted(res.hasMore);
    } finally {
      setIsLoadingPage(false);
    }
  };

  const scopeOverride = useMemo<FilterScopeOverride>(
    () => ({scope: 'completed', includeCompleted: true}),
    [],
  );

  const handleViewFilterChange = useCallback((ids: Set<string> | null) => {
    setViewFilterIds(ids);
  }, []);

  const filteredCompletedTasks = useMemo(
    () =>
      viewFilterIds === null
        ? pagedCompleted
        : pagedCompleted.filter((t) => viewFilterIds.has(t.id)),
    [pagedCompleted, viewFilterIds],
  );

  const groupedCompleted = useMemo(() => {
    return GROUP_META.map((group) => ({
      ...group,
      tasks: filteredCompletedTasks.filter(
        (task) => getCompletedDateGroup(task.completedAt) === group.key,
      ),
    })).filter((group) => group.tasks.length > 0);
  }, [filteredCompletedTasks]);

  const filteredDeleted = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    if (!trimmed) {
      return deletedTasks;
    }
    return deletedTasks.filter(
      (task) =>
        task.title.toLowerCase().includes(trimmed) ||
        (task.description ?? '').toLowerCase().includes(trimmed),
    );
  }, [deletedTasks, searchQuery]);

  const handleReopen = async (task: Task) => {
    try {
      await reopenTask(task.id);
      toast.success(`Reopened "${task.title}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to reopen task.');
    }
  };

  const handleSoftDelete = async (task: Task) => {
    try {
      await deleteTask(task.id);
      toast.success(`Moved "${task.title}" to Trash`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to move task to Trash.');
    }
  };

  const handleRestore = async (task: Task) => {
    try {
      await restoreTask(task.id);
      toast.success(`Restored "${task.title}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to restore task.');
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!permDeleteTarget) {
      return;
    }
    const target = permDeleteTarget;
    setPermDeleteTarget(null);
    try {
      await permanentlyDeleteTask(target.id);
      toast.success(`Permanently deleted "${target.title}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to permanently delete task.');
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <PageHeader
        title="Completed & Trash"
        description="Review your completion logbook, reopen finished work, or restore and manage deleted tasks."
        meta={`${completedTasks.length} completed · ${deletedTasks.length} in Trash`}
      />

      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as 'completed' | 'trash')}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="completed">Completed ({completedTasks.length})</TabsTrigger>
            <TabsTrigger value="trash">Trash ({deletedTasks.length})</TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery('')}
              placeholder={
                activeTab === 'completed' ? 'Search completed tasks...' : 'Search Trash...'
              }
              containerClassName="w-64"
              className="h-9"
            />

            {activeTab === 'completed' && (
              <Select
                value={dateFilter}
                onValueChange={(val) => setDateFilter(val as 'all' | CompletedDateGroup)}
              >
                <SelectTrigger className="h-9 w-44 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Dates</SelectItem>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="yesterday">Yesterday</SelectItem>
                  <SelectItem value="previous_7_days">Previous 7 Days</SelectItem>
                  <SelectItem value="previous_30_days">Previous 30 Days</SelectItem>
                  <SelectItem value="older">Older</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        {/* Completed History Tab */}
        <TabsContent value="completed" className="space-y-6">
          <InlineViewFilterBar
            scopeOverride={scopeOverride}
            placeholder="Filter completed history (e.g. completed:thisweek, project:Work, priority:p1)..."
            onMatchedIdsChange={handleViewFilterChange}
          />

          {groupedCompleted.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No completed tasks found"
              description="Completed tasks and their timestamps will appear here grouped by completion date."
            />
          ) : (
            <>
              {groupedCompleted.map((group) => (
                <section key={group.key} className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-xs font-semibold text-content-secondary">{group.label}</h2>
                    <span className="font-mono text-xs text-content-muted tabular-nums">
                      {group.tasks.length}
                    </span>
                  </div>

                  <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-card">
                    {group.tasks.map((task) => (
                      <div
                        key={task.id}
                        onClick={() => {
                          openTaskPanel(task);
                          void loadSubtasks(task.id);
                          void loadTaskActivity(task.id);
                        }}
                        className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-surface-hover/60 transition-colors cursor-pointer"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="mt-0.5">
                            <TaskCheckbox
                              checked
                              priority={task.priority}
                              onToggle={() => void handleReopen(task)}
                              label={`Reopen ${task.title}`}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-content-muted line-through break-words">
                              {task.title}
                            </p>
                            <p className="mt-0.5 font-mono text-xs text-content-muted tabular-nums">
                              Completed {formatTimestamp(task.completedAt)}
                            </p>
                          </div>
                        </div>

                        <div
                          className="flex shrink-0 items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <TaskPriorityIndicator priority={task.priority} compact />
                          <Button size="sm" variant="ghost" onClick={() => void handleReopen(task)}>
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reopen
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-status-danger hover:text-status-danger"
                            onClick={() => void handleSoftDelete(task)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}

              {hasMoreCompleted && (
                <div className="flex justify-center pt-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={isLoadingPage}
                    onClick={() => void handleLoadMore()}
                    className="font-mono text-xs tabular-nums"
                  >
                    Load more ({Math.max(0, totalCompletedCount - pagedCompleted.length)} remaining)
                  </Button>
                </div>
              )}
            </>
          )}
        </TabsContent>

        {/* Trash Tab */}
        <TabsContent value="trash" className="space-y-4">
          {filteredDeleted.length === 0 ? (
            <EmptyState
              icon={Trash2}
              title="Trash is empty"
              description="Soft-deleted tasks appear here. You can restore them with all subtasks intact or permanently remove them."
            />
          ) : (
            <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-card">
              {filteredDeleted.map((task) => (
                <div
                  key={task.id}
                  className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-content-main break-words">
                      {task.title}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-content-muted tabular-nums">
                      Deleted {formatTimestamp(task.deletedAt)}
                      {task.subtaskCount > 0 && ` · ${task.subtaskCount} subtasks`}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => void handleRestore(task)}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => setPermDeleteTarget(task)}>
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Forever
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={Boolean(permDeleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setPermDeleteTarget(null);
          }
        }}
        title="Permanently delete task?"
        description={
          permDeleteTarget
            ? `"${permDeleteTarget.title}" and all of its subtasks and activity logs will be permanently deleted from SQLite. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Forever"
        variant="danger"
        onConfirm={() => void handleConfirmPermanentDelete()}
      />
    </div>
  );
}

import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Plus,
  Sparkles,
} from 'lucide-react';
import {toast} from 'sonner';
import {PageHeader} from '@/components/common/page-header';
import {EmptyState} from '@/components/common/empty-state';
import {SectionHeader} from '@/components/common/section-header';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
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
import {
  addDaysLocalYmd,
  filterTasksByPriority,
  getLocalTodayYmd,
} from '@/features/tasks/utils/taskValidation';
import type {BoardGroupMode, PriorityFilter} from '@/features/tasks/types/task';
import {formatWorkspaceDate} from '@/utils/date';

const SCOPE_KEY = 'today';

export function TodayPage() {
  const [inlineTitle, setInlineTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [boardGroupMode, setBoardGroupMode] = useState<BoardGroupMode>('priority');
  const [viewFilterIds, setViewFilterIds] = useState<Set<string> | null>(null);

  const todayTasks = useTaskStore((state) => state.todayTasks);
  const isLoading = useTaskStore((state) => state.isLoading);
  const hasLoaded = useTaskStore((state) => state.hasLoaded);
  const error = useTaskStore((state) => state.error);
  const createTask = useTaskStore((state) => state.createTask);
  const bulkUpdateTasks = useTaskStore((state) => state.bulkUpdateTasks);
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
    () => ({scope: 'today', includeCompleted: prefs.showCompleted}),
    [prefs.showCompleted],
  );

  const handleViewFilterChange = useCallback((ids: Set<string> | null) => {
    setViewFilterIds(ids);
  }, []);

  const todayYmd = getLocalTodayYmd();
  const tomorrowYmd = addDaysLocalYmd(1);

  const overdueFiltered = useMemo(() => {
    const base = filterTasksByPriority(todayTasks.overdue, priorityFilter);
    return viewFilterIds ? base.filter((t) => viewFilterIds.has(t.id)) : base;
  }, [todayTasks.overdue, priorityFilter, viewFilterIds]);

  const dueTodayFiltered = useMemo(() => {
    const base = filterTasksByPriority(todayTasks.dueToday, priorityFilter);
    return viewFilterIds ? base.filter((t) => viewFilterIds.has(t.id)) : base;
  }, [todayTasks.dueToday, priorityFilter, viewFilterIds]);

  const completedTodayFiltered = useMemo(() => {
    const base = filterTasksByPriority(todayTasks.completedToday, priorityFilter);
    return viewFilterIds ? base.filter((t) => viewFilterIds.has(t.id)) : base;
  }, [todayTasks.completedToday, priorityFilter, viewFilterIds]);

  const allDayTasks = useMemo(() => dueTodayFiltered.filter((t) => !t.dueTime), [dueTodayFiltered]);
  const scheduledTimedTasks = useMemo(
    () =>
      dueTodayFiltered
        .filter((t) => Boolean(t.dueTime))
        .sort((a, b) => (a.dueTime ?? '').localeCompare(b.dueTime ?? '')),
    [dueTodayFiltered],
  );

  const combinedScopeTasks = useMemo(() => {
    const list = [...overdueFiltered, ...dueTodayFiltered];
    return prefs.showCompleted ? [...list, ...completedTodayFiltered] : list;
  }, [overdueFiltered, dueTodayFiltered, completedTodayFiltered, prefs.showCompleted]);

  const handleCreateTodayTask = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = inlineTitle.trim();
    if (!trimmed) {
      return;
    }
    setIsCreating(true);
    try {
      await createTask({title: trimmed, dueDate: todayYmd});
      setInlineTitle('');
      toast.success(`Scheduled "${trimmed}" for Today`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create task.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleRescheduleAllOverdue = async (targetYmd: string, label: string) => {
    if (todayTasks.overdue.length === 0) return;
    try {
      await bulkUpdateTasks({
        taskIds: todayTasks.overdue.map((t) => t.id),
        dueDate: targetYmd,
      });
      toast.success(`Rescheduled ${todayTasks.overdue.length} overdue tasks to ${label}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reschedule tasks.');
    }
  };

  const totalPending = todayTasks.overdue.length + todayTasks.dueToday.length;
  const totalDailyWithCompleted = todayTasks.dueToday.length + todayTasks.completedToday.length;

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Today"
        description={`Daily focus agenda for ${formatWorkspaceDate()}.`}
        meta={`${todayTasks.completedToday.length}/${totalDailyWithCompleted} completed today · ${todayTasks.overdue.length} overdue`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => openQuickAdd(todayYmd)}>
              <Sparkles className="h-3.5 w-3.5" />
              Quick Add
            </Button>
            <Button variant="primary" size="sm" onClick={() => openTaskEditor(null, todayYmd)}>
              <Plus className="h-4 w-4" />
              Add for Today
            </Button>
          </div>
        }
      />

      {/* Quick Inline Add Scheduled for Today */}
      <form onSubmit={(e) => void handleCreateTodayTask(e)} className="flex gap-2">
        <Input
          value={inlineTitle}
          onChange={(e) => setInlineTitle(e.target.value)}
          placeholder="Add a task scheduled for today and press Enter..."
          disabled={isCreating}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          title="Parse sentence with Today context"
          disabled={!inlineTitle.trim()}
          onClick={() => {
            const sentence = inlineTitle;
            setInlineTitle('');
            openQuickAdd(todayYmd, null, null, sentence);
          }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Parse
        </Button>
        <Button type="submit" variant="secondary" disabled={isCreating || !inlineTitle.trim()}>
          Schedule Today
        </Button>
      </form>

      <InlineViewFilterBar
        scopeOverride={scopeOverride}
        placeholder="Filter Today's tasks (e.g. priority:p1, has:reminder, label:urgent)..."
        onMatchedIdsChange={handleViewFilterChange}
      />

      <TaskViewToolbar
        scopeKey={SCOPE_KEY}
        taskIds={combinedScopeTasks.map((t) => t.id)}
        showGroupSelector={false}
        priorityFilter={priorityFilter}
        onPriorityFilterChange={setPriorityFilter}
        boardGroupMode={boardGroupMode}
        onBoardGroupModeChange={setBoardGroupMode}
      />

      <BulkActionToolbar
        scopeKey={SCOPE_KEY}
        allTaskIdsInScope={combinedScopeTasks.map((t) => t.id)}
      />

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
          <LoadingIndicator label="Loading Today's schedule..." />
        </div>
      ) : prefs.viewMode === 'board' ? (
        <TaskBoardView
          tasks={combinedScopeTasks}
          scopeKey={SCOPE_KEY}
          boardGroupMode={boardGroupMode}
          density={prefs.density}
          showDescriptions={prefs.showDescriptions}
          showLabels={prefs.showLabels}
          showDueTimes={prefs.showDueTimes}
          defaultDueDate={todayYmd}
        />
      ) : prefs.viewMode === 'table' ? (
        <TaskTableView
          tasks={combinedScopeTasks}
          scopeKey={SCOPE_KEY}
          density={prefs.density}
          showDueTimes={prefs.showDueTimes}
          onInlineCreate={async (title) => {
            await createTask({title, dueDate: todayYmd});
            toast.success(`Scheduled "${title}" for Today`);
          }}
        />
      ) : (
        <div className="space-y-8">
          {/* Overdue Section */}
          {overdueFiltered.length > 0 && (
            <section className="space-y-3">
              <SectionHeader
                title={`Overdue (${overdueFiltered.length})`}
                subtitle="Incomplete tasks scheduled before today"
                action={
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleRescheduleAllOverdue(todayYmd, 'Today')}
                    >
                      <CalendarCheck2 className="h-3.5 w-3.5" />
                      Reschedule to Today
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleRescheduleAllOverdue(tomorrowYmd, 'Tomorrow')}
                    >
                      Move to Tomorrow
                    </Button>
                  </div>
                }
              />
              <div className="rounded-xl border border-status-danger/30 bg-status-danger-subtle/30 p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-status-danger">
                  <AlertCircle className="h-3.5 w-3.5" />
                  <span>Past-due tasks ready for rescheduling</span>
                </div>
                <TaskList
                  tasks={overdueFiltered}
                  scopeKey={SCOPE_KEY}
                  sortBy={prefs.sortBy}
                  sortDirection={prefs.sortDirection}
                  enableReorder={false}
                  density={prefs.density}
                  showDescriptions={prefs.showDescriptions}
                  showLabels={prefs.showLabels}
                  showDueTimes={prefs.showDueTimes}
                />
              </div>
            </section>
          )}

          {dueTodayFiltered.length === 0 && totalPending === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="Nothing scheduled for today"
              description="Schedule tasks with today's date or add a new task above to plan your day."
              actionLabel="Schedule a Task"
              onAction={() => openTaskEditor(null, todayYmd)}
            />
          ) : (
            <>
              {/* All-day tasks */}
              <section className="space-y-3">
                <SectionHeader
                  title={`All-Day Tasks (${allDayTasks.length})`}
                  subtitle="Tasks due today without a specific time"
                />
                {allDayTasks.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border-default bg-surface-card px-4 py-5 text-center text-xs text-content-muted">
                    No un-timed tasks due today.
                  </div>
                ) : (
                  <TaskList
                    tasks={allDayTasks}
                    scopeKey={SCOPE_KEY}
                    sortBy={prefs.sortBy}
                    sortDirection={prefs.sortDirection}
                    enableReorder
                    density={prefs.density}
                    showDescriptions={prefs.showDescriptions}
                    showLabels={prefs.showLabels}
                    showDueTimes={prefs.showDueTimes}
                  />
                )}
              </section>

              {/* Scheduled timed tasks */}
              {scheduledTimedTasks.length > 0 && (
                <section className="space-y-3">
                  <SectionHeader
                    title={`Scheduled Tasks (${scheduledTimedTasks.length})`}
                    subtitle="Time-anchored tasks ordered chronologically"
                  />
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs text-content-muted px-1">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Timed schedule</span>
                    </div>
                    <TaskList
                      tasks={scheduledTimedTasks}
                      scopeKey={SCOPE_KEY}
                      sortBy="due_date"
                      sortDirection="asc"
                      enableReorder={false}
                      density={prefs.density}
                      showDescriptions={prefs.showDescriptions}
                      showLabels={prefs.showLabels}
                      showDueTimes={prefs.showDueTimes}
                    />
                  </div>
                </section>
              )}
            </>
          )}

          {/* Completed Today Section */}
          {prefs.showCompleted && completedTodayFiltered.length > 0 && (
            <section className="space-y-3">
              <SectionHeader
                title={`Completed Today (${completedTodayFiltered.length})`}
                subtitle="Tasks completed today"
                action={
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-accent-secondary">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Done
                  </span>
                }
              />
              <TaskList
                tasks={completedTodayFiltered}
                scopeKey={SCOPE_KEY}
                enableReorder={false}
                density={prefs.density}
                showDescriptions={prefs.showDescriptions}
                showLabels={prefs.showLabels}
                showDueTimes={prefs.showDueTimes}
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  CalendarCheck2,
  CalendarDays,
  CalendarRange,
  List,
  Plus,
  Sparkles,
} from 'lucide-react';
import {toast} from 'sonner';
import {PageHeader} from '@/components/common/page-header';
import {EmptyState} from '@/components/common/empty-state';
import {Button} from '@/components/ui/button';
import {InlineViewFilterBar} from '@/features/filters/components/InlineViewFilterBar';
import type {FilterScopeOverride} from '@/features/filters/types/filter';
import {TaskList} from '@/features/tasks/components/TaskList';
import {BulkActionToolbar} from '@/features/tasks/components/BulkActionToolbar';
import {CalendarView, type CalendarViewMode} from '@/features/calendar/CalendarView';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useUIStore} from '@/stores/uiStore';
import {
  addDaysLocalYmd,
  formatLongLocalDate,
  getLocalTodayYmd,
} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

const SCOPE_KEY = 'upcoming';

export function UpcomingPage() {
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [calendarMode, setCalendarMode] = useState<CalendarViewMode>('monthly');
  const [selectedDateYmd, setSelectedDateYmd] = useState<string>(getLocalTodayYmd());
  const [showOverdueTasks, setShowOverdueTasks] = useState(false);
  const [viewFilterIds, setViewFilterIds] = useState<Set<string> | null>(null);

  const allTasks = useTaskStore((state) => state.allTasks);
  const upcomingTasksStore = useTaskStore((state) => state.upcomingTasks);
  const overdueTasksStore = useTaskStore((state) => state.overdueTasks);
  const createTask = useTaskStore((state) => state.createTask);
  const bulkUpdateTasks = useTaskStore((state) => state.bulkUpdateTasks);
  const openTaskEditor = useUIStore((state) => state.openTaskEditor);
  const openQuickAdd = useUIStore((state) => state.openQuickAdd);

  const scopeOverride = useMemo<FilterScopeOverride>(
    () => ({scope: 'upcoming', includeCompleted: false}),
    [],
  );

  const handleViewFilterChange = useCallback((ids: Set<string> | null) => {
    setViewFilterIds(ids);
  }, []);

  const todayYmd = getLocalTodayYmd();
  const tomorrowYmd = addDaysLocalYmd(1);

  const futureTasks = useMemo(() => {
    const source =
      upcomingTasksStore.length > 0
        ? upcomingTasksStore
        : allTasks.filter((t) => t.status === 'todo' && t.dueDate !== null && t.dueDate > todayYmd);
    return [...source]
      .filter(
        (t) =>
          t.status === 'todo' &&
          Boolean(t.dueDate) &&
          (viewFilterIds === null || viewFilterIds.has(t.id)),
      )
      .sort((a, b) => {
        const dateCmp = (a.dueDate ?? '').localeCompare(b.dueDate ?? '');
        if (dateCmp !== 0) return dateCmp;
        return (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99');
      });
  }, [upcomingTasksStore, allTasks, todayYmd, viewFilterIds]);

  const overdueTasks = useMemo(
    () =>
      overdueTasksStore.length > 0
        ? overdueTasksStore
        : allTasks.filter(
            (t) => t.status === 'todo' && Boolean(t.dueDate) && (t.dueDate ?? '') < todayYmd,
          ),
    [overdueTasksStore, allTasks, todayYmd],
  );

  // Group future incomplete tasks by exact local YYYY-MM-DD date
  const groupedByDate = useMemo(() => {
    const map = new Map<string, typeof futureTasks>();
    for (const task of futureTasks) {
      if (!task.dueDate) continue;
      const bucket = map.get(task.dueDate);
      if (bucket) {
        bucket.push(task);
      } else {
        map.set(task.dueDate, [task]);
      }
    }
    return Array.from(map.entries()).map(([ymd, tasks]) => ({
      ymd,
      label:
        ymd === todayYmd
          ? `Today · ${formatLongLocalDate(ymd)}`
          : ymd === tomorrowYmd
            ? `Tomorrow · ${formatLongLocalDate(ymd)}`
            : formatLongLocalDate(ymd),
      tasks,
    }));
  }, [futureTasks, todayYmd, tomorrowYmd]);

  // For CalendarView, pass all active tasks with dueDate (respecting active view filter)
  const calendarTasks = useMemo(
    () =>
      allTasks.filter(
        (t) =>
          Boolean(t.dueDate) &&
          !t.deletedAt &&
          !t.isArchived &&
          (viewFilterIds === null || viewFilterIds.has(t.id)),
      ),
    [allTasks, viewFilterIds],
  );

  useEffect(() => {
    if (!selectedDateYmd) {
      setSelectedDateYmd(todayYmd);
    }
  }, [selectedDateYmd, todayYmd]);

  const handleRescheduleAllOverdueToToday = async () => {
    if (overdueTasks.length === 0) return;
    try {
      await bulkUpdateTasks({
        taskIds: overdueTasks.map((t) => t.id),
        dueDate: todayYmd,
      });
      toast.success(`Rescheduled ${overdueTasks.length} overdue tasks to Today`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to reschedule overdue tasks.');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Upcoming"
        description="Future task planning across chronological dates and integrated calendar views."
        meta={`${futureTasks.length} upcoming ${futureTasks.length === 1 ? 'task' : 'tasks'}${
          overdueTasks.length > 0 ? ` · ${overdueTasks.length} overdue` : ''
        }`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center rounded-md border border-border-default bg-surface-secondary/50 p-0.5"
              role="group"
              aria-label="Upcoming view mode"
            >
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  viewMode === 'list'
                    ? 'bg-surface-card text-content-main shadow-(--shadow-subtle)'
                    : 'text-content-secondary hover:text-content-main',
                )}
              >
                <List className="h-3.5 w-3.5" />
                <span>Schedule</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  viewMode === 'calendar'
                    ? 'bg-surface-card text-content-main shadow-(--shadow-subtle)'
                    : 'text-content-secondary hover:text-content-main',
                )}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Calendar</span>
              </button>
            </div>

            <Button variant="secondary" size="sm" onClick={() => openQuickAdd(tomorrowYmd)}>
              <Sparkles className="h-3.5 w-3.5" />
              Quick Add
            </Button>
            <Button variant="primary" size="sm" onClick={() => openTaskEditor(null, tomorrowYmd)}>
              <Plus className="h-4 w-4" />
              Schedule Task
            </Button>
          </div>
        }
      />

      {/* Separate Overdue Banner */}
      {overdueTasks.length > 0 && (
        <div className="rounded-xl border border-status-danger/30 bg-status-danger-subtle/30 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-status-danger">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                {overdueTasks.length} overdue {overdueTasks.length === 1 ? 'task' : 'tasks'} kept
                separate from your upcoming plan
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handleRescheduleAllOverdueToToday()}
              >
                <CalendarCheck2 className="h-3.5 w-3.5" />
                Move all to Today
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setShowOverdueTasks((prev) => !prev)}
              >
                {showOverdueTasks ? 'Hide' : 'Review'}
              </Button>
            </div>
          </div>

          {showOverdueTasks && (
            <TaskList
              tasks={overdueTasks}
              scopeKey={`${SCOPE_KEY}:overdue`}
              enableReorder={false}
            />
          )}
        </div>
      )}

      <InlineViewFilterBar
        scopeOverride={scopeOverride}
        placeholder="Filter Upcoming schedule (e.g. due:thisweek project:Work, priority:p1)..."
        onMatchedIdsChange={handleViewFilterChange}
      />

      <BulkActionToolbar scopeKey={SCOPE_KEY} allTaskIdsInScope={futureTasks.map((t) => t.id)} />

      {viewMode === 'calendar' ? (
        <CalendarView
          tasks={calendarTasks}
          mode={calendarMode}
          onModeChange={setCalendarMode}
          selectedDateYmd={selectedDateYmd}
          onSelectDateYmd={setSelectedDateYmd}
        />
      ) : groupedByDate.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title="No upcoming tasks scheduled"
          description="Tasks with future due dates appear here grouped by calendar day, or switch to Calendar view to plan visually."
          actionLabel="Schedule for Tomorrow"
          onAction={() => openTaskEditor(null, tomorrowYmd)}
        />
      ) : (
        <div className="space-y-6">
          {groupedByDate.map((group) => (
            <section key={group.ymd} className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-border-subtle pb-1.5">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-sm font-semibold text-content-main">
                    {group.label}
                  </h2>
                  <span className="font-mono text-xs text-content-muted tabular-nums">
                    {group.tasks.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openTaskEditor(null, group.ymd)}
                  className="inline-flex items-center gap-1 text-xs text-content-secondary hover:text-accent-primary transition-colors cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add task
                </button>
              </div>

              <TaskList
                tasks={group.tasks}
                scopeKey={SCOPE_KEY}
                enableReorder={false}
                onInlineCreate={async (title) => {
                  await createTask({title, dueDate: group.ymd});
                  toast.success(`Scheduled "${title}" for ${group.label}`);
                }}
                inlineCreatePlaceholder={`Add task for ${group.label}...`}
              />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

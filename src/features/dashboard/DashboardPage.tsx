import {useMemo} from 'react';
import {useNavigate} from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Plus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {toast} from 'sonner';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {SectionHeader} from '@/components/common/section-header';
import {TaskList} from '@/features/tasks/components/TaskList';
import {formatWorkspaceDate, getTimeOfDayGreeting} from '@/utils/date';
import {addDaysLocalYmd, getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {ProjectIcon} from '@/features/projects/components/ProjectIcon';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useUIStore} from '@/stores/uiStore';
import {cn} from '@/utils/cn';

const MOTIVATIONAL_LINES = [
  'Clear focus beats busyness. Pick one priority task and start there.',
  'Small consistent completions compound across the week.',
  'Organize the work once, then execute with calm momentum.',
];

export function DashboardPage() {
  const navigate = useNavigate();
  const allTasks = useTaskStore((state) => state.allTasks);
  const todayTasks = useTaskStore((state) => state.todayTasks);
  const upcomingTasksStore = useTaskStore((state) => state.upcomingTasks);
  const dashboardSummary = useTaskStore((state) => state.dashboardSummary);
  const updateTask = useTaskStore((state) => state.updateTask);

  const favoriteProjects = useProjectStore((state) => state.favoriteProjects);
  const recentProjects = useProjectStore((state) => state.recentProjects);
  const projects = useProjectStore((state) => state.projects);
  const openQuickAdd = useUIStore((state) => state.openQuickAdd);
  const openAddProject = useUIStore((state) => state.openAddProject);

  const greeting = getTimeOfDayGreeting();
  const formattedDate = formatWorkspaceDate();
  const todayYmd = getLocalTodayYmd();
  const tomorrowYmd = addDaysLocalYmd(1);
  const sevenDaysOutYmd = addDaysLocalYmd(7);

  const motivationalLine = MOTIVATIONAL_LINES[new Date().getDate() % MOTIVATIONAL_LINES.length];

  const upcomingNext7Days = useMemo(() => {
    const source =
      upcomingTasksStore.length > 0
        ? upcomingTasksStore
        : allTasks.filter((t) => t.status === 'todo' && t.dueDate !== null && t.dueDate > todayYmd);
    return source
      .filter(
        (t) =>
          t.status === 'todo' &&
          t.dueDate !== null &&
          t.dueDate > todayYmd &&
          t.dueDate <= sevenDaysOutYmd,
      )
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
  }, [upcomingTasksStore, allTasks, todayYmd, sevenDaysOutYmd]);

  const activeTodayAndOverdue = useMemo(
    () => [...todayTasks.overdue, ...todayTasks.dueToday],
    [todayTasks.dueToday, todayTasks.overdue],
  );

  // Merge favorite & recently accessed projects without duplicates
  const projectsOverview = useMemo(() => {
    const seen = new Set<string>();
    const combined = [...favoriteProjects, ...recentProjects, ...projects];
    return combined
      .filter((p) => {
        if (p.isArchived || seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      })
      .slice(0, 6);
  }, [favoriteProjects, recentProjects, projects]);

  const dueTodayCount = dashboardSummary?.dueTodayCount ?? todayTasks.dueToday.length;
  const completedTodayCount =
    dashboardSummary?.completedTodayCount ?? todayTasks.completedToday.length;
  const overdueCount = dashboardSummary?.overdueCount ?? todayTasks.overdue.length;
  const upcomingCount = dashboardSummary?.upcomingCount ?? upcomingTasksStore.length;

  const completedThisWeek = dashboardSummary?.completedThisWeekCount ?? 0;
  const completedPreviousWeek = dashboardSummary?.completedPreviousWeekCount ?? 0;
  const weekDelta = completedThisWeek - completedPreviousWeek;
  const dailyCompletions = dashboardSummary?.dailyCompletions ?? [];
  const maxDailyCount = Math.max(1, ...dailyCompletions.map((d) => d.count));

  const overviewCards = [
    {
      label: 'Tasks Due Today',
      value: dueTodayCount,
      note: 'Scheduled for today',
      icon: CalendarDays,
      toneClass: 'text-accent-primary',
      onClick: () => navigate('/today'),
    },
    {
      label: 'Completed Today',
      value: completedTodayCount,
      note: 'Finished today',
      icon: CheckCircle2,
      toneClass: 'text-accent-secondary',
      onClick: () => navigate('/completed'),
    },
    {
      label: 'Overdue Tasks',
      value: overdueCount,
      note: 'Needs rescheduling or focus',
      icon: AlertCircle,
      toneClass: overdueCount > 0 ? 'text-status-danger' : 'text-content-muted',
      onClick: () => navigate('/today'),
    },
    {
      label: 'Upcoming Tasks',
      value: upcomingCount,
      note: 'Scheduled after today',
      icon: CalendarClock,
      toneClass: 'text-status-warning',
      onClick: () => navigate('/upcoming'),
    },
  ];

  const handlePostponeOverdueToTomorrow = async () => {
    if (todayTasks.overdue.length === 0) return;
    try {
      await Promise.all(
        todayTasks.overdue.map((task) => updateTask({id: task.id, dueDate: tomorrowYmd})),
      );
      toast.success(`Moved ${todayTasks.overdue.length} overdue tasks to Tomorrow`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to reschedule tasks.');
    }
  };

  return (
    <div className="space-y-8 pb-8">
      {/* Welcome Header */}
      <section className="flex flex-col gap-4 border-b border-border-subtle pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-content-muted tabular-nums">
            {formattedDate} · Offline Workspace
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-content-main sm:text-3xl text-balance">
            {greeting}
          </h1>
          <p className="max-w-2xl text-sm text-content-secondary leading-relaxed">
            {motivationalLine}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button variant="secondary" size="md" onClick={() => navigate('/today')}>
            Open Today
          </Button>
          <Button variant="primary" size="md" onClick={() => openQuickAdd(null)}>
            <Plus className="h-4 w-4" />
            Quick Add Task
          </Button>
        </div>
      </section>

      {/* Overview Metric Cards */}
      <section aria-label="Overview metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {overviewCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card
              key={item.label}
              onClick={item.onClick}
              className="cursor-pointer transition-colors duration-150 hover:border-content-muted/40"
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-content-secondary">
                  {item.label}
                </CardTitle>
                <Icon className={cn('h-4 w-4 shrink-0', item.toneClass)} aria-hidden="true" />
              </CardHeader>
              <CardContent>
                <div className="font-mono text-2xl font-semibold tracking-tight text-content-main tabular-nums">
                  {item.value}
                </div>
                <p className="mt-1 text-xs text-content-muted">{item.note}</p>
              </CardContent>
            </Card>
          );
        })}
      </section>

      {/* Main Dashboard Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Today's Focus & Upcoming Preview */}
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader className="pb-3">
              <SectionHeader
                title="Today's Focus"
                subtitle="Active overdue and due-today tasks with inline controls"
                action={
                  <div className="flex items-center gap-3">
                    {todayTasks.overdue.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handlePostponeOverdueToTomorrow()}
                        className="text-xs font-medium text-content-secondary hover:text-content-main transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Move overdue to Tomorrow
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate('/today')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary hover:text-accent-primary-hover transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Open Today
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                }
              />
            </CardHeader>
            <CardContent className="pt-0">
              {activeTodayAndOverdue.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-default px-4 py-8 text-center space-y-2">
                  <p className="text-sm font-medium text-content-main">
                    No tasks scheduled for today yet
                  </p>
                  <p className="text-xs text-content-secondary">
                    Add a task with today&apos;s date to populate your daily focus list.
                  </p>
                  <Button size="sm" variant="secondary" onClick={() => openQuickAdd(todayYmd)}>
                    Schedule Task for Today
                  </Button>
                </div>
              ) : (
                <TaskList
                  tasks={activeTodayAndOverdue.slice(0, 8)}
                  enableReorder={false}
                  enableSelection={false}
                  enableWindowing={false}
                />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <SectionHeader
                title="Upcoming Preview"
                subtitle="Tasks scheduled over the next 7 days"
                action={
                  <button
                    type="button"
                    onClick={() => navigate('/upcoming')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary hover:text-accent-primary-hover transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Upcoming &amp; Calendar
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                }
              />
            </CardHeader>
            <CardContent className="pt-0">
              {upcomingNext7Days.length === 0 ? (
                <p className="py-4 text-xs text-content-muted">
                  No tasks scheduled in the next 7 days.
                </p>
              ) : (
                <TaskList
                  tasks={upcomingNext7Days.slice(0, 6)}
                  enableReorder={false}
                  enableSelection={false}
                  enableWindowing={false}
                />
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Productivity Overview & Projects Overview */}
        <div className="space-y-6 lg:col-span-5">
          {/* Productivity Overview */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle>Productivity Overview</CardTitle>
                  <CardDescription>Real completion cadence over the last 7 days</CardDescription>
                </div>
                <div className="text-right">
                  <p className="font-mono text-xl font-semibold text-content-main tabular-nums">
                    {completedThisWeek}
                  </p>
                  <p className="text-[11px] text-content-muted">this week</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* 7-Day Bar Chart */}
              <div
                className="grid grid-cols-7 gap-2 items-end pt-2 h-32 border-b border-border-subtle pb-2"
                aria-label="Tasks completed per day over the last 7 days"
              >
                {dailyCompletions.length === 0 ? (
                  <p className="col-span-7 text-center text-xs text-content-muted self-center">
                    Complete tasks to track your daily cadence.
                  </p>
                ) : (
                  dailyCompletions.map((day) => {
                    const heightPct =
                      day.count > 0
                        ? Math.max(12, Math.round((day.count / maxDailyCount) * 100))
                        : 4;
                    const isTodayBar = day.date === todayYmd;
                    return (
                      <div
                        key={day.date}
                        className="flex flex-col items-center gap-1.5 h-full justify-end"
                      >
                        <span className="font-mono text-[10px] text-content-muted tabular-nums">
                          {day.count > 0 ? day.count : ''}
                        </span>
                        <div className="w-full flex items-end justify-center h-20">
                          <div
                            title={`${day.date}: ${day.count} completed`}
                            className={cn(
                              'w-full max-w-7 rounded-t transition-all duration-300',
                              day.count === 0
                                ? 'bg-surface-secondary'
                                : isTodayBar
                                  ? 'bg-accent-primary'
                                  : 'bg-accent-secondary/80',
                            )}
                            style={{height: `${heightPct}%`}}
                          />
                        </div>
                        <span
                          className={cn(
                            'text-[11px] font-medium',
                            isTodayBar ? 'text-accent-primary' : 'text-content-muted',
                          )}
                        >
                          {day.label}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Trend vs Previous Week */}
              <div className="flex items-center justify-between text-xs">
                <span className="text-content-secondary">Trend vs previous 7 days</span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 font-mono font-medium tabular-nums',
                    weekDelta > 0
                      ? 'text-accent-secondary'
                      : weekDelta < 0
                        ? 'text-status-warning'
                        : 'text-content-muted',
                  )}
                >
                  {weekDelta > 0 ? (
                    <TrendingUp className="h-3.5 w-3.5" />
                  ) : weekDelta < 0 ? (
                    <TrendingDown className="h-3.5 w-3.5" />
                  ) : null}
                  <span>
                    {weekDelta > 0 ? `+${weekDelta}` : weekDelta} ({completedPreviousWeek} prev)
                  </span>
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Projects Overview */}
          <Card>
            <CardHeader className="pb-3">
              <SectionHeader
                title="Projects Overview"
                subtitle="Favorite & recently accessed projects"
                action={
                  <button
                    type="button"
                    onClick={() => navigate('/projects')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary hover:text-accent-primary-hover transition-colors cursor-pointer whitespace-nowrap"
                  >
                    All Projects
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                }
              />
            </CardHeader>
            <CardContent className="pt-0">
              {projectsOverview.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-default px-4 py-6 text-center space-y-2">
                  <p className="text-sm font-medium text-content-main">No projects yet</p>
                  <p className="text-xs text-content-secondary">
                    Create a project or start from a template to organize tasks by milestone.
                  </p>
                  <Button size="sm" variant="secondary" onClick={() => openAddProject()}>
                    <Plus className="h-3.5 w-3.5" />
                    New Project
                  </Button>
                </div>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {projectsOverview.map((project) => {
                    const pct =
                      project.taskCount > 0
                        ? Math.round((project.completedTaskCount / project.taskCount) * 100)
                        : 0;
                    const remaining = Math.max(0, project.taskCount - project.completedTaskCount);
                    return (
                      <button
                        key={project.id}
                        type="button"
                        onClick={() => navigate(`/projects/${project.id}`)}
                        className="flex w-full flex-col gap-2 py-3 px-2 -mx-2 rounded-md text-left hover:bg-surface-hover transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <ProjectIcon icon={project.icon} color={project.color} />
                            <span className="text-sm font-medium text-content-main truncate">
                              {project.name}
                            </span>
                          </div>
                          <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
                            {project.completedTaskCount} done · {remaining} left · {pct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-secondary">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{width: `${pct}%`, backgroundColor: project.color}}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

import {useMemo} from 'react';
import {useNavigate} from 'react-router-dom';
import {AlertCircle, ArrowRight, CalendarClock, CheckCircle2, ListTodo, Plus} from 'lucide-react';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {SectionHeader} from '@/components/common/section-header';
import {TaskList} from '@/features/tasks/components/TaskList';
import {formatWorkspaceDate, getTimeOfDayGreeting} from '@/utils/date';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';
import {ProjectIcon} from '@/features/projects/components/ProjectIcon';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {useTaskStore} from '@/features/tasks/stores/taskStore';
import {useUIStore} from '@/stores/uiStore';
import {cn} from '@/utils/cn';

export function DashboardPage() {
  const navigate = useNavigate();
  const allTasks = useTaskStore((state) => state.allTasks);
  const todayTasks = useTaskStore((state) => state.todayTasks);
  const completedTasks = useTaskStore((state) => state.completedTasks);
  const favoriteProjects = useProjectStore((state) => state.favoriteProjects);
  const projects = useProjectStore((state) => state.projects);
  const openQuickAdd = useUIStore((state) => state.openQuickAdd);
  const openAddProject = useUIStore((state) => state.openAddProject);

  const greeting = getTimeOfDayGreeting();
  const formattedDate = formatWorkspaceDate();
  const todayYmd = getLocalTodayYmd();

  const upcomingTasks = useMemo(
    () =>
      allTasks
        .filter(
          (task) => task.status === 'todo' && task.dueDate !== null && task.dueDate > todayYmd,
        )
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '')),
    [allTasks, todayYmd],
  );

  const activeTodayAndOverdue = useMemo(
    () => [...todayTasks.overdue, ...todayTasks.dueToday],
    [todayTasks.dueToday, todayTasks.overdue],
  );

  const activeTotalCount = useMemo(
    () => allTasks.filter((t) => t.status === 'todo').length,
    [allTasks],
  );

  const totalRootCount = activeTotalCount + completedTasks.length;
  const completionRate =
    totalRootCount > 0 ? Math.round((completedTasks.length / totalRootCount) * 100) : 0;

  const highlightedProjects = favoriteProjects.length > 0 ? favoriteProjects : projects.slice(0, 4);

  const overviewCards = [
    {
      label: 'Tasks Completed',
      value: completedTasks.length,
      note: 'Persisted completion log',
      icon: CheckCircle2,
      toneClass: 'text-accent-secondary',
    },
    {
      label: 'Tasks Remaining',
      value: activeTotalCount,
      note: 'Active tasks across workspace',
      icon: ListTodo,
      toneClass: 'text-accent-primary',
    },
    {
      label: 'Overdue Tasks',
      value: todayTasks.overdue.length,
      note: 'Past local due date',
      icon: AlertCircle,
      toneClass: 'text-status-danger',
    },
    {
      label: 'Upcoming Tasks',
      value: upcomingTasks.length,
      note: 'Scheduled after today',
      icon: CalendarClock,
      toneClass: 'text-status-warning',
    },
  ];

  const priorityBreakdown = useMemo(() => {
    const active = allTasks.filter((t) => t.status === 'todo');
    return [
      {
        label: 'P1 · Urgent',
        count: active.filter((t) => t.priority === 1).length,
        colorClass: 'bg-status-danger',
      },
      {
        label: 'P2 · High',
        count: active.filter((t) => t.priority === 2).length,
        colorClass: 'bg-status-warning',
      },
      {
        label: 'P3 · Medium',
        count: active.filter((t) => t.priority === 3).length,
        colorClass: 'bg-accent-primary',
      },
      {
        label: 'P4 · Low',
        count: active.filter((t) => t.priority === 4).length,
        colorClass: 'bg-content-muted',
      },
    ];
  }, [allTasks]);

  return (
    <div className="space-y-8 pb-8">
      {/* Welcome Section */}
      <section className="flex flex-col gap-4 border-b border-border-subtle pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-content-muted tabular-nums">
            {formattedDate} · Local-First Workspace
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-content-main sm:text-3xl text-balance">
            {greeting}, ready for focused work.
          </h1>
          <p className="max-w-2xl text-sm text-content-secondary leading-relaxed">
            Your tasks, priorities, and subtasks are synchronized live across Inbox, Today, Anytime,
            and Completed views.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button variant="secondary" size="md" onClick={() => navigate('/inbox')}>
            Open Inbox
          </Button>
          <Button variant="primary" size="md" onClick={() => openQuickAdd(null)}>
            <Plus className="h-4 w-4" />
            Quick Add
          </Button>
        </div>
      </section>

      {/* Four Overview Cards */}
      <section aria-label="Overview metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {overviewCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card
              key={item.label}
              className="transition-colors duration-150 hover:border-content-muted/40"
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
        {/* Left Column: Today's & Upcoming Tasks */}
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader className="pb-3">
              <SectionHeader
                title="Today & Overdue"
                subtitle="Active tasks due today or past due"
                action={
                  <button
                    type="button"
                    onClick={() => navigate('/today')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary hover:text-accent-primary-hover transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Open Today
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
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
                    Use Quick Add with today&apos;s date to populate your daily focus list.
                  </p>
                  <Button size="sm" variant="secondary" onClick={() => openQuickAdd(todayYmd)}>
                    Schedule Task for Today
                  </Button>
                </div>
              ) : (
                <TaskList tasks={activeTodayAndOverdue.slice(0, 6)} enableReorder={false} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <SectionHeader
                title="Upcoming Schedule"
                subtitle="Tasks with future due dates"
                action={
                  <button
                    type="button"
                    onClick={() => navigate('/upcoming')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary hover:text-accent-primary-hover transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Upcoming View
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                }
              />
            </CardHeader>
            <CardContent className="pt-0">
              {upcomingTasks.length === 0 ? (
                <p className="py-4 text-xs text-content-muted">
                  No upcoming tasks scheduled after today.
                </p>
              ) : (
                <TaskList tasks={upcomingTasks.slice(0, 5)} enableReorder={false} />
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Priority Summary & Projects Preview */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Active Priority Distribution</CardTitle>
              <CardDescription>Live breakdown of open tasks by priority level</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5">
              {priorityBreakdown.map((item) => {
                const pct =
                  activeTotalCount > 0 ? Math.round((item.count / activeTotalCount) * 100) : 0;
                return (
                  <div key={item.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-content-main">{item.label}</span>
                      <span className="font-mono text-content-secondary tabular-nums">
                        {item.count} tasks · {pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-secondary">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          item.colorClass,
                        )}
                        style={{width: `${pct}%`}}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-xs text-content-muted">
                <span>Overall completion rate</span>
                <span className="font-mono font-medium text-accent-secondary tabular-nums">
                  {completionRate}% ({completedTasks.length}/{totalRootCount})
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <SectionHeader
                title={favoriteProjects.length > 0 ? 'Favorite Projects' : 'Active Projects'}
                subtitle={
                  favoriteProjects.length > 0
                    ? 'Pinned projects for quick access'
                    : 'Your active workspace projects'
                }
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
              {highlightedProjects.length === 0 ? (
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
                  {highlightedProjects.map((project) => {
                    const pct =
                      project.taskCount > 0
                        ? Math.round((project.completedTaskCount / project.taskCount) * 100)
                        : 0;
                    return (
                      <button
                        key={project.id}
                        type="button"
                        onClick={() => navigate(`/projects/${project.id}`)}
                        className="flex w-full items-start justify-between gap-3 py-3 px-2 -mx-2 rounded-md text-left hover:bg-surface-hover transition-colors cursor-pointer"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="mt-0.5">
                            <ProjectIcon icon={project.icon} color={project.color} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-content-main truncate">
                              {project.name}
                            </p>
                            {project.description && (
                              <p className="mt-0.5 text-xs text-content-secondary line-clamp-1">
                                {project.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
                          {project.completedTaskCount}/{project.taskCount} · {pct}%
                        </span>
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

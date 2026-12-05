import {useNavigate} from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Folder,
  ListTodo,
  Plus,
} from 'lucide-react';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {SectionHeader} from '@/components/common/section-header';
import {formatWorkspaceDate, getTimeOfDayGreeting} from '@/utils/date';
import {
  DEMO_OVERVIEW_METRICS,
  DEMO_PRODUCTIVITY_WEEK,
  DEMO_PROJECTS,
  DEMO_TODAY_TASKS,
  DEMO_UPCOMING_TASKS,
} from '@/services/demoData';
import {useDetailsPanelStore} from '@/stores/detailsPanelStore';
import {useUIStore} from '@/stores/uiStore';
import type {SampleTask} from '@/types/sample';
import {cn} from '@/utils/cn';

const PRIORITY_TEXT: Record<SampleTask['priority'], {label: string; colorClass: string}> = {
  p1: {label: 'P1', colorClass: 'text-status-danger'},
  p2: {label: 'P2', colorClass: 'text-status-warning'},
  p3: {label: 'P3', colorClass: 'text-accent-primary'},
  p4: {label: 'P4', colorClass: 'text-content-muted'},
};

export function DashboardPage() {
  const navigate = useNavigate();
  const openPanel = useDetailsPanelStore((state) => state.openPanel);
  const selectedSampleTask = useDetailsPanelStore((state) => state.selectedSampleTask);
  const isPanelOpen = useDetailsPanelStore((state) => state.isOpen);
  const openQuickAdd = useUIStore((state) => state.openQuickAdd);

  const greeting = getTimeOfDayGreeting();
  const formattedDate = formatWorkspaceDate();
  const favoriteProjects = DEMO_PROJECTS.filter((project) => project.isFavorite);

  const overviewCards = [
    {
      label: 'Tasks Completed',
      value: DEMO_OVERVIEW_METRICS.completed,
      note: 'Sample weekly count',
      icon: CheckCircle2,
      toneClass: 'text-accent-secondary',
    },
    {
      label: 'Tasks Remaining',
      value: DEMO_OVERVIEW_METRICS.remaining,
      note: 'Sample active queue',
      icon: ListTodo,
      toneClass: 'text-accent-primary',
    },
    {
      label: 'Overdue Tasks',
      value: DEMO_OVERVIEW_METRICS.overdue,
      note: 'Sample past-due items',
      icon: AlertCircle,
      toneClass: 'text-status-danger',
    },
    {
      label: 'Upcoming Tasks',
      value: DEMO_OVERVIEW_METRICS.upcoming,
      note: 'Sample 7-day horizon',
      icon: CalendarClock,
      toneClass: 'text-status-warning',
    },
  ];

  return (
    <div className="space-y-8 pb-8">
      {/* Welcome Section */}
      <section className="flex flex-col gap-4 border-b border-border-subtle pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-content-muted tabular-nums">
            {formattedDate} · Sample Workspace Preview
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-content-main sm:text-3xl text-balance">
            {greeting}, ready for focused work.
          </h1>
          <p className="max-w-2xl text-sm text-content-secondary leading-relaxed">
            Organize priorities, projects, and upcoming milestones in one calm desktop workspace.
            Values below are static Phase 1 demo data and are not stored in SQLite.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button variant="secondary" size="md" onClick={() => navigate('/settings')}>
            Workspace Settings
          </Button>
          <Button variant="primary" size="md" onClick={openQuickAdd}>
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
        {/* Left Column: Today's & Upcoming Sample Tasks */}
        <div className="space-y-6 lg:col-span-7">
          {/* Today's Tasks */}
          <Card>
            <CardHeader className="pb-3">
              <SectionHeader
                title="Today's Tasks"
                subtitle="Sample preview · Click any row to inspect in the right details panel"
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
              <div className="divide-y divide-border-subtle">
                {DEMO_TODAY_TASKS.map((task) => {
                  const isSelected = isPanelOpen && selectedSampleTask?.id === task.id;
                  const priority = PRIORITY_TEXT[task.priority];
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => openPanel(task)}
                      className={cn(
                        'flex w-full items-start justify-between gap-4 py-3 px-2 -mx-2 rounded-md text-left transition-colors cursor-pointer',
                        isSelected ? 'bg-surface-active' : 'hover:bg-surface-hover',
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <Circle
                          className="mt-0.5 h-4 w-4 shrink-0 text-content-muted"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-content-main leading-snug">
                            {task.title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-content-secondary">
                            <span>{task.project}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={cn(
                                'font-mono tabular-nums',
                                task.status === 'overdue' && 'text-status-danger font-medium',
                              )}
                            >
                              {task.dueLabel}
                            </span>
                          </div>
                        </div>
                      </div>

                      <span
                        className={cn(
                          'shrink-0 font-mono text-xs font-semibold tabular-nums',
                          priority.colorClass,
                        )}
                      >
                        {priority.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Upcoming Tasks */}
          <Card>
            <CardHeader className="pb-3">
              <SectionHeader
                title="Upcoming Tasks"
                subtitle="Sample horizon preview · Scheduling arrives in Phase 2"
                action={
                  <button
                    type="button"
                    onClick={() => navigate('/upcoming')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary hover:text-accent-primary-hover transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Open Upcoming
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                }
              />
            </CardHeader>
            <CardContent className="pt-0">
              <div className="divide-y divide-border-subtle">
                {DEMO_UPCOMING_TASKS.map((task) => {
                  const isSelected = isPanelOpen && selectedSampleTask?.id === task.id;
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => openPanel(task)}
                      className={cn(
                        'flex w-full items-start justify-between gap-4 py-3 px-2 -mx-2 rounded-md text-left transition-colors cursor-pointer',
                        isSelected ? 'bg-surface-active' : 'hover:bg-surface-hover',
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <Clock
                          className="mt-0.5 h-4 w-4 shrink-0 text-content-muted"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-content-main leading-snug">
                            {task.title}
                          </p>
                          <p className="mt-1 text-xs text-content-secondary">{task.project}</p>
                        </div>
                      </div>

                      <span className="shrink-0 font-mono text-xs text-content-muted tabular-nums whitespace-nowrap">
                        {task.dueLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Favorite Projects & Productivity Overview */}
        <div className="space-y-6 lg:col-span-5">
          {/* Favorite Projects */}
          <Card>
            <CardHeader className="pb-3">
              <SectionHeader
                title="Favorite Projects"
                subtitle="Sample pinned projects"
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
              <div className="divide-y divide-border-subtle">
                {favoriteProjects.map((project) => (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => navigate('/projects')}
                    className="flex w-full items-start justify-between gap-3 py-3 px-2 -mx-2 rounded-md text-left hover:bg-surface-hover transition-colors cursor-pointer"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <Folder
                        className="mt-0.5 h-4 w-4 shrink-0"
                        style={{color: project.color}}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-content-main truncate">
                          {project.name}
                        </p>
                        <p className="mt-0.5 text-xs text-content-secondary line-clamp-2">
                          {project.description}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-content-muted tabular-nums shrink-0">
                      {project.sampleTaskCount} sample
                    </span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Productivity Overview */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Productivity Overview</CardTitle>
              <CardDescription>
                Sample weekly completion distribution · Live analytics arrive in a later phase
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5">
              {DEMO_PRODUCTIVITY_WEEK.map((day) => {
                const percentage = Math.round((day.completed / day.planned) * 100);
                return (
                  <div key={day.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-content-main">{day.label}</span>
                      <span className="font-mono text-content-secondary tabular-nums">
                        {day.completed} / {day.planned} tasks · {percentage}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-secondary">
                      <div
                        className="h-full rounded-full bg-accent-primary transition-all duration-300"
                        style={{width: `${percentage}%`}}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-xs text-content-muted">
                <span>Sample completion rate</span>
                <span className="font-mono font-medium text-accent-secondary tabular-nums">
                  77% average
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

import {useEffect, useMemo, useState} from 'react';
import {History, RotateCcw} from 'lucide-react';
import {PageHeader} from '@/components/common/page-header';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {CompletionHeatmap} from '@/features/productivity/components/CompletionHeatmap';
import {useProductivityStore} from '@/features/productivity/stores/productivityStore';
import {useProjectStore} from '@/features/projects/stores/projectStore';
import {getLocalTodayYmd} from '@/features/tasks/utils/taskValidation';

const EVENT_TYPE_OPTIONS = [
  {value: 'all', label: 'All Events'},
  {value: 'completed', label: 'Completed'},
  {value: 'created', label: 'Created'},
  {value: 'reopened', label: 'Reopened'},
  {value: 'updated', label: 'Updated'},
  {value: 'deleted', label: 'Deleted'},
  {value: 'restored', label: 'Restored'},
  {value: 'moved_project', label: 'Moved Project'},
  {value: 'moved_section', label: 'Moved Section'},
];

const PAGE_LIMIT = 40;

function formatLocalTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
}

export function ProductivityActivityPage() {
  const heatmap = useProductivityStore((s) => s.heatmap);
  const activityPage = useProductivityStore((s) => s.activityPage);
  const activityItems = useProductivityStore((s) => s.activityItems);
  const isLoadingActivity = useProductivityStore((s) => s.isLoadingActivity);
  const dataVersion = useProductivityStore((s) => s.dataVersion);
  const loadHeatmap = useProductivityStore((s) => s.loadHeatmap);
  const loadActivityHistory = useProductivityStore((s) => s.loadActivityHistory);

  const projects = useProjectStore((s) => s.projects);
  const archivedProjects = useProjectStore((s) => s.archivedProjects);
  const allProjects = useMemo(
    () => [...projects, ...archivedProjects],
    [projects, archivedProjects],
  );

  const localToday = getLocalTodayYmd();
  const currentYear = Number(localToday.slice(0, 4));
  const [heatmapMode, setHeatmapMode] = useState<'rolling-3m' | 'rolling-12m' | 'year'>(
    'rolling-12m',
  );
  const [heatmapYear, setHeatmapYear] = useState(currentYear);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [eventType, setEventType] = useState('all');
  const [projectId, setProjectId] = useState('all');

  useEffect(() => {
    if (heatmapMode === 'year') {
      void loadHeatmap(heatmapYear);
    } else if (heatmapMode === 'rolling-3m') {
      void loadHeatmap(undefined, 3);
    } else {
      void loadHeatmap(undefined, 12);
    }
  }, [heatmapMode, heatmapYear, dataVersion, loadHeatmap]);

  useEffect(() => {
    void loadActivityHistory(
      {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        eventType: eventType === 'all' ? undefined : eventType,
        projectId: projectId === 'all' ? undefined : projectId,
        limit: PAGE_LIMIT,
        offset: 0,
      },
      false,
    );
  }, [startDate, endDate, eventType, projectId, dataVersion, loadActivityHistory]);

  const groupedByDay = useMemo(() => {
    const groups: {date: string; entries: typeof activityItems}[] = [];
    for (const item of activityItems) {
      const existing = groups[groups.length - 1];
      if (existing && existing.date === item.localDate) {
        existing.entries.push(item);
      } else {
        groups.push({date: item.localDate, entries: [item]});
      }
    }
    return groups;
  }, [activityItems]);

  const handleLoadMore = () => {
    void loadActivityHistory(
      {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        eventType: eventType === 'all' ? undefined : eventType,
        projectId: projectId === 'all' ? undefined : projectId,
        limit: PAGE_LIMIT,
        offset: activityItems.length,
      },
      true,
    );
  };

  const handleResetFilters = () => {
    setStartDate('');
    setEndDate('');
    setEventType('all');
    setProjectId('all');
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Activity & History"
        description="Chronological log of task creation, completion, reopening, and project updates stored in SQLite."
      />

      <CompletionHeatmap
        heatmap={heatmap}
        mode={heatmapMode}
        selectedYear={heatmapYear}
        currentYear={currentYear}
        onModeChange={setHeatmapMode}
        onYearChange={setHeatmapYear}
      />

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-accent-primary" />
                Task Activity Feed
              </CardTitle>
              <CardDescription>
                Filter recorded history by date range, event type, or project.
              </CardDescription>
            </div>
            {activityPage && (
              <span className="font-mono text-xs text-content-muted tabular-nums">
                {activityItems.length} of {activityPage.totalCount} events
              </span>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Filter activity from date"
              className="font-mono text-xs"
            />
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="Filter activity to date"
              className="font-mono text-xs"
            />
            <Select value={eventType} onValueChange={setEventType}>
              <SelectTrigger aria-label="Filter by event type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EVENT_TYPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger aria-label="Filter by project">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Projects</SelectItem>
                {allProjects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="button" variant="secondary" size="sm" onClick={handleResetFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {groupedByDay.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border-default bg-surface-secondary/30 p-8 text-center text-xs text-content-muted">
              {isLoadingActivity
                ? 'Loading activity history...'
                : 'No activity events match the active filters.'}
            </div>
          ) : (
            groupedByDay.map((group) => (
              <div key={group.date} className="space-y-2">
                <div className="flex items-center justify-between border-b border-border-subtle pb-1.5">
                  <span className="font-mono text-xs font-semibold text-content-main tabular-nums">
                    {group.date}
                  </span>
                  <span className="font-mono text-[11px] text-content-muted tabular-nums">
                    {group.entries.length} {group.entries.length === 1 ? 'event' : 'events'}
                  </span>
                </div>

                <div className="divide-y divide-border-subtle rounded-lg border border-border-default bg-surface-secondary/25">
                  {group.entries.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-col gap-1 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              entry.eventType === 'completed'
                                ? 'success'
                                : entry.eventType === 'deleted'
                                  ? 'danger'
                                  : entry.eventType === 'reopened'
                                    ? 'warning'
                                    : 'neutral'
                            }
                          >
                            {entry.eventType}
                          </Badge>
                          <span className="text-sm font-medium text-content-main truncate">
                            {entry.taskTitle}
                          </span>
                        </div>
                        <p className="text-xs text-content-secondary">{entry.eventDescription}</p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 text-xs text-content-muted">
                        {entry.projectName && (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-sm"
                              style={{backgroundColor: entry.projectColor ?? '#64748B'}}
                              aria-hidden="true"
                            />
                            <span>{entry.projectName}</span>
                          </span>
                        )}
                        <span className="font-mono tabular-nums">
                          {formatLocalTime(entry.timestamp)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}

          {activityPage?.hasMore && (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleLoadMore}
                disabled={isLoadingActivity}
              >
                {isLoadingActivity ? 'Loading...' : 'Load More Activity'}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

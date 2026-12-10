import {useEffect, useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowUpRight, FolderKanban} from 'lucide-react';
import {PageHeader} from '@/components/common/page-header';
import {Badge} from '@/components/ui/badge';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Switch} from '@/components/ui/switch';
import {ProjectProgressChart} from '@/features/productivity/components/ProjectProgressChart';
import {useAnalytics} from '@/features/productivity/hooks/useAnalytics';
import {cn} from '@/utils/cn';

function formatMinutes(minutes: number): string {
  if (minutes <= 0) return '0m';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function ProductivityProjectsPage() {
  const {projectAnalytics, settings, dataVersion, isLoadingProjects, loadProjectAnalytics} =
    useAnalytics();

  const [includeArchived, setIncludeArchived] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [initializedArchived, setInitializedArchived] = useState(false);

  useEffect(() => {
    if (settings && !initializedArchived) {
      setIncludeArchived(settings.includeArchivedProjects);
      setInitializedArchived(true);
    }
  }, [settings, initializedArchived]);

  useEffect(() => {
    void loadProjectAnalytics(includeArchived);
  }, [includeArchived, dataVersion, loadProjectAnalytics]);

  useEffect(() => {
    if (projectAnalytics.length > 0 && selectedIds.length === 0) {
      setSelectedIds(projectAnalytics.slice(0, 6).map((p) => p.projectId));
    }
  }, [projectAnalytics, selectedIds.length]);

  const comparedItems = useMemo(() => {
    if (selectedIds.length === 0) return projectAnalytics;
    const set = new Set(selectedIds);
    return projectAnalytics.filter((p) => set.has(p.projectId));
  }, [projectAnalytics, selectedIds]);

  const toggleProjectSelection = (projectId: string) => {
    setSelectedIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId],
    );
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Project Analytics"
        description="Compare completion percentages, remaining tasks, overdue counts, 30-day velocity, and open estimated effort across projects."
        actions={
          <label className="flex items-center gap-2 text-xs text-content-secondary cursor-pointer">
            <span>Include archived</span>
            <Switch
              checked={includeArchived}
              onCheckedChange={setIncludeArchived}
              aria-label="Include archived projects"
            />
          </label>
        }
      />

      {projectAnalytics.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-content-muted mr-1">Compare:</span>
          {projectAnalytics.map((proj) => {
            const selected = selectedIds.includes(proj.projectId);
            return (
              <button
                key={proj.projectId}
                type="button"
                onClick={() => toggleProjectSelection(proj.projectId)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  selected
                    ? 'border-accent-primary bg-surface-active text-accent-primary'
                    : 'border-border-default bg-surface-secondary text-content-secondary hover:text-content-main',
                )}
              >
                <span
                  className="h-2 w-2 rounded-sm"
                  style={{backgroundColor: proj.projectColor}}
                  aria-hidden="true"
                />
                <span>{proj.projectName}</span>
              </button>
            );
          })}
        </div>
      )}

      <ProjectProgressChart items={comparedItems} />

      <Card>
        <CardHeader>
          <CardTitle>Project Breakdown</CardTitle>
          <CardDescription>
            Click any project to open its workspace view and section-level analytics.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoadingProjects && projectAnalytics.length === 0 ? (
            <p className="py-6 text-center text-xs text-content-muted">
              Loading project analytics...
            </p>
          ) : projectAnalytics.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border-default bg-surface-secondary/30 p-8 text-center space-y-2">
              <FolderKanban className="mx-auto h-7 w-7 text-content-muted" />
              <p className="text-sm font-medium text-content-main">No projects found</p>
              <p className="text-xs text-content-secondary">
                Create a project or toggle archived projects above to inspect project metrics.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border-subtle text-content-muted">
                    <th className="py-2 font-medium">Project</th>
                    <th className="py-2 font-medium text-right">Total</th>
                    <th className="py-2 font-medium text-right">Completed</th>
                    <th className="py-2 font-medium text-right">Remaining</th>
                    <th className="py-2 font-medium text-right">Overdue</th>
                    <th className="py-2 font-medium text-right">30d Done</th>
                    <th className="py-2 font-medium text-right">Est. Open</th>
                    <th className="py-2 font-medium text-right">Progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {projectAnalytics.map((proj) => (
                    <tr key={proj.projectId} className="hover:bg-surface-hover/50">
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-sm shrink-0"
                            style={{backgroundColor: proj.projectColor}}
                            aria-hidden="true"
                          />
                          <Link
                            to={`/projects/${proj.projectId}`}
                            className="inline-flex items-center gap-1 font-medium text-content-main hover:text-accent-primary"
                          >
                            <span>{proj.projectName}</span>
                            <ArrowUpRight className="h-3 w-3 text-content-muted" />
                          </Link>
                          {proj.isArchived && <Badge variant="neutral">Archived</Badge>}
                        </div>
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-content-secondary">
                        {proj.totalTasks}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-accent-secondary">
                        {proj.completedTasks}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-content-main">
                        {proj.remainingTasks}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-status-danger">
                        {proj.overdueTasks}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-content-secondary">
                        {proj.completedLast30Days}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-content-secondary">
                        {formatMinutes(proj.estimatedRemainingMinutes)}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-content-main">
                        {proj.completionPercentage}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

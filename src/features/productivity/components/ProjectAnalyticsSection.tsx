import {useEffect, useState} from 'react';
import {Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {BarChart3, ChevronDown, ChevronRight} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useProductivityStore} from '@/features/productivity/stores/productivityStore';

interface ProjectAnalyticsSectionProps {
  projectId: string;
  projectColor: string;
}

export function ProjectAnalyticsSection({projectId, projectColor}: ProjectAnalyticsSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const detail = useProductivityStore((s) => s.projectDetailById[projectId]);
  const dataVersion = useProductivityStore((s) => s.dataVersion);
  const loadProjectAnalyticsDetail = useProductivityStore((s) => s.loadProjectAnalyticsDetail);

  useEffect(() => {
    if (expanded) {
      void loadProjectAnalyticsDetail(projectId, {preset: '30d'});
    }
  }, [expanded, projectId, dataVersion, loadProjectAnalyticsDetail]);

  return (
    <section
      aria-label="Project analytics breakdown"
      className="rounded-xl border border-border-default bg-surface-card"
    >
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-accent-primary" />
          <h2 className="font-display text-sm font-semibold text-content-main">
            Project Analytics & Section Velocity
          </h2>
          {detail && (
            <span className="font-mono text-xs text-content-muted tabular-nums">
              · {detail.recentCompletedCount7d} done (7d) · {detail.upcomingDueCount} upcoming (7d)
            </span>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Hide Analytics
            </>
          ) : (
            <>
              <ChevronRight className="h-3.5 w-3.5" />
              Show Analytics
            </>
          )}
        </Button>
      </div>

      {expanded && (
        <div className="border-t border-border-subtle p-4 space-y-5">
          {!detail ? (
            <p className="text-xs text-content-muted">Loading project analytics...</p>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-content-main">30-Day Completion Trend</span>
                  <span className="font-mono text-content-muted tabular-nums">
                    {detail.summary.completedLast30Days} completed in 30d
                  </span>
                </div>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={detail.trends}
                      margin={{top: 6, right: 8, left: -16, bottom: 0}}
                    >
                      <CartesianGrid
                        stroke="var(--border-subtle)"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{fill: 'var(--text-muted)', fontSize: 10}}
                        axisLine={{stroke: 'var(--border-default)'}}
                        tickLine={false}
                        minTickGap={16}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{fill: 'var(--text-muted)', fontSize: 10}}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-default)',
                          borderRadius: '8px',
                          color: 'var(--text-main)',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="completedCount"
                        name="Completed"
                        fill={projectColor || 'var(--color-primary)'}
                        radius={[3, 3, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-content-main">Section Progress</span>
                  <span className="font-mono text-content-muted tabular-nums">
                    {detail.sectionBreakdown.length} sections
                  </span>
                </div>
                {detail.sectionBreakdown.length === 0 ? (
                  <p className="text-xs text-content-muted">No tasks in sections yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {detail.sectionBreakdown.map((sec) => (
                      <div key={sec.sectionId ?? 'unsectioned'} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-content-main truncate pr-2">{sec.sectionName}</span>
                          <span className="font-mono text-content-secondary tabular-nums shrink-0">
                            {sec.completedTasks}/{sec.totalTasks} ({sec.completionPercentage}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-secondary">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.min(100, sec.completionPercentage)}%`,
                              backgroundColor: projectColor || 'var(--color-primary)',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

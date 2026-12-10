import {Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import type {ProjectAnalyticsItem} from '@/features/productivity/types/analytics';

interface ProjectProgressChartProps {
  items: ProjectAnalyticsItem[];
  title?: string;
  description?: string;
}

export function ProjectProgressChart({
  items,
  title = 'Project Progress Comparison',
  description = 'Completion rate and task volume across selected projects.',
}: ProjectProgressChartProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{title}</CardTitle>
          <span className="font-mono text-xs text-content-muted tabular-nums">
            {items.length} {items.length === 1 ? 'project' : 'projects'}
          </span>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border-default bg-surface-secondary/30 p-6 text-center text-xs text-content-muted">
            Select one or more projects to compare progress.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={items} margin={{top: 8, right: 8, left: -16, bottom: 0}}>
                <CartesianGrid
                  stroke="var(--border-subtle)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="projectName"
                  tick={{fill: 'var(--text-muted)', fontSize: 11}}
                  axisLine={{stroke: 'var(--border-default)'}}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{fill: 'var(--text-muted)', fontSize: 11}}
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
                  dataKey="completedTasks"
                  name="Completed"
                  fill="var(--color-secondary)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="remainingTasks"
                  name="Remaining"
                  fill="var(--color-primary)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="overdueTasks"
                  name="Overdue"
                  fill="var(--color-danger)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

import {Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import type {TaskCreationCompletionStats} from '@/features/productivity/types/analytics';
import {cn} from '@/utils/cn';

interface TaskBalanceChartProps {
  stats: TaskCreationCompletionStats | null;
}

export function TaskBalanceChart({stats}: TaskBalanceChartProps) {
  if (!stats) {
    return null;
  }

  const hasPoints = stats.points.some((p) => p.createdCount > 0 || p.completedCount > 0);
  const netLabel =
    stats.netBacklogChange > 0 ? `+${stats.netBacklogChange}` : `${stats.netBacklogChange}`;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Created vs Completed Balance</CardTitle>
          <span
            className={cn(
              'font-mono text-xs tabular-nums',
              stats.netBacklogChange <= 0 ? 'text-accent-secondary' : 'text-status-warning',
            )}
          >
            Net backlog: {netLabel}
          </span>
        </div>
        <CardDescription>
          Compare incoming task creation against completed work and current open backlog.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-2.5 rounded-lg border border-border-default bg-surface-secondary/40 p-3 text-xs">
          <div>
            <span className="text-content-muted">Created</span>
            <p className="mt-0.5 font-mono text-base font-semibold text-content-main tabular-nums">
              {stats.totalCreated}
            </p>
          </div>
          <div>
            <span className="text-content-muted">Completed</span>
            <p className="mt-0.5 font-mono text-base font-semibold text-accent-secondary tabular-nums">
              {stats.totalCompleted}
            </p>
          </div>
          <div>
            <span className="text-content-muted">Open Backlog</span>
            <p className="mt-0.5 font-mono text-base font-semibold text-content-main tabular-nums">
              {stats.openBacklogCount}
            </p>
          </div>
        </div>

        {!hasPoints ? (
          <div className="rounded-lg border border-dashed border-border-default bg-surface-secondary/30 p-6 text-center text-xs text-content-muted">
            No task creation or completion events recorded in this period.
          </div>
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.points} margin={{top: 6, right: 8, left: -16, bottom: 0}}>
                <CartesianGrid
                  stroke="var(--border-subtle)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{fill: 'var(--text-muted)', fontSize: 11}}
                  axisLine={{stroke: 'var(--border-default)'}}
                  tickLine={false}
                  minTickGap={20}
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
                  dataKey="createdCount"
                  name="Created"
                  fill="var(--text-muted)"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="completedCount"
                  name="Completed"
                  fill="var(--color-secondary)"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

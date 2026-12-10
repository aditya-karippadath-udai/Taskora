import {Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import type {PriorityDistributionResponse} from '@/features/productivity/types/analytics';

interface PriorityDistributionChartProps {
  data: PriorityDistributionResponse | null;
}

export function PriorityDistributionChart({data}: PriorityDistributionChartProps) {
  if (!data) {
    return null;
  }

  const hasTasks = data.totalActive + data.totalCompleted > 0;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Priority Distribution</CardTitle>
          <span className="font-mono text-xs text-content-muted tabular-nums">
            High priority (P1/P2): {data.highPriorityCompletedCount} done ·{' '}
            {data.highPriorityActiveCount} open
          </span>
        </div>
        <CardDescription>
          Active, completed, and overdue breakdown across P1–P4 priorities.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {!hasTasks ? (
          <div className="rounded-lg border border-dashed border-border-default bg-surface-secondary/30 p-6 text-center text-xs text-content-muted">
            No tasks available for priority breakdown yet.
          </div>
        ) : (
          <>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.buckets} margin={{top: 6, right: 8, left: -16, bottom: 0}}>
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
                    dataKey="completedCount"
                    name="Completed"
                    fill="var(--color-secondary)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="activeCount"
                    name="Active"
                    fill="var(--color-primary)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="overdueCount"
                    name="Overdue"
                    fill="var(--color-danger)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border-subtle text-content-muted">
                    <th className="py-1.5 font-medium">Priority</th>
                    <th className="py-1.5 font-medium text-right">Active</th>
                    <th className="py-1.5 font-medium text-right">Completed</th>
                    <th className="py-1.5 font-medium text-right">Overdue</th>
                    <th className="py-1.5 font-medium text-right">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data.buckets.map((bucket) => (
                    <tr key={bucket.priority}>
                      <td className="py-2 font-medium text-content-main">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-sm shrink-0"
                            style={{backgroundColor: bucket.color}}
                            aria-hidden="true"
                          />
                          {bucket.label}
                        </span>
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-content-secondary">
                        {bucket.activeCount}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-content-main">
                        {bucket.completedCount}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-status-danger">
                        {bucket.overdueCount}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-content-secondary">
                        {bucket.completionRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

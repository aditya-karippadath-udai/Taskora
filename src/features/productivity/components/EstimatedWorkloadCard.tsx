import {Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {Info} from 'lucide-react';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import type {EstimatedWorkloadResponse} from '@/features/productivity/types/analytics';

interface EstimatedWorkloadCardProps {
  data: EstimatedWorkloadResponse | null;
}

function formatMinutes(minutes: number): string {
  if (minutes <= 0) return '0m';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function EstimatedWorkloadCard({data}: EstimatedWorkloadCardProps) {
  if (!data) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Estimated Upcoming Workload</CardTitle>
          <span className="font-mono text-xs text-content-muted tabular-nums">
            {data.tasksWithEstimateCount} estimated · {data.tasksWithoutEstimateCount} unestimated
          </span>
        </div>
        <CardDescription>
          Planned task effort from task duration estimates for due today, overdue, and next 7 days.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-lg border border-border-default bg-surface-secondary/40 p-3">
            <span className="text-xs text-content-muted">Due Today</span>
            <p className="mt-0.5 font-mono text-base font-semibold text-accent-primary tabular-nums">
              {formatMinutes(data.dueTodayEstimatedMinutes)}
            </p>
          </div>
          <div className="rounded-lg border border-border-default bg-surface-secondary/40 p-3">
            <span className="text-xs text-content-muted">Overdue</span>
            <p className="mt-0.5 font-mono text-base font-semibold text-status-danger tabular-nums">
              {formatMinutes(data.overdueEstimatedMinutes)}
            </p>
          </div>
          <div className="rounded-lg border border-border-default bg-surface-secondary/40 p-3">
            <span className="text-xs text-content-muted">Next 7 Days</span>
            <p className="mt-0.5 font-mono text-base font-semibold text-content-main tabular-nums">
              {formatMinutes(data.next7DaysEstimatedMinutes)}
            </p>
          </div>
        </div>

        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.upcomingDailyWorkload}
              margin={{top: 6, right: 8, left: -16, bottom: 0}}
            >
              <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false} />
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
                dataKey="estimatedMinutes"
                name="Estimated Minutes"
                fill="var(--color-primary)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="flex items-start gap-2 rounded-md border border-border-subtle bg-surface-secondary/40 px-3 py-2 text-xs text-content-secondary">
          <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-content-muted" />
          <span>{data.disclaimer}</span>
        </div>
      </CardContent>
    </Card>
  );
}

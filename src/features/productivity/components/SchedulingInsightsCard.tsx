import {Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import type {SchedulingInsightsResponse} from '@/features/productivity/types/analytics';

interface SchedulingInsightsCardProps {
  data: SchedulingInsightsResponse | null;
}

export function SchedulingInsightsCard({data}: SchedulingInsightsCardProps) {
  if (!data) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Scheduling & Weekday Rhythm</CardTitle>
          {data.mostProductiveWeekday && (
            <span className="font-mono text-xs text-accent-primary tabular-nums">
              Peak: {data.mostProductiveWeekday} ({data.mostProductiveWeekdayCount})
            </span>
          )}
        </div>
        <CardDescription>
          On-time completion reliability, due-date coverage, and completions by weekday.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-lg border border-border-default bg-surface-secondary/40 p-3">
            <span className="text-xs text-content-muted">On-Time Rate</span>
            <p className="mt-0.5 font-mono text-base font-semibold text-content-main tabular-nums">
              {data.onTimeCompletionRate !== null ? `${data.onTimeCompletionRate}%` : '—'}
            </p>
          </div>
          <div className="rounded-lg border border-border-default bg-surface-secondary/40 p-3">
            <span className="text-xs text-content-muted">Completed On Time</span>
            <p className="mt-0.5 font-mono text-base font-semibold text-accent-secondary tabular-nums">
              {data.completedOnTimeCount}
            </p>
          </div>
          <div className="rounded-lg border border-border-default bg-surface-secondary/40 p-3">
            <span className="text-xs text-content-muted">Completed Late</span>
            <p className="mt-0.5 font-mono text-base font-semibold text-status-warning tabular-nums">
              {data.completedLateCount}
            </p>
          </div>
          <div className="rounded-lg border border-border-default bg-surface-secondary/40 p-3">
            <span className="text-xs text-content-muted">Unscheduled Open</span>
            <p className="mt-0.5 font-mono text-base font-semibold text-content-main tabular-nums">
              {data.tasksWithoutDueDate}
            </p>
          </div>
        </div>

        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.weekdayBreakdown}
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
                dataKey="completedCount"
                name="Completed"
                fill="var(--color-primary)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

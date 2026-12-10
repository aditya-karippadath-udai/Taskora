import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {BarChart3} from 'lucide-react';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type {
  CompletionTrendsResponse,
  DateRangePreset,
  PreferredChartType,
  TrendGranularity,
} from '@/features/productivity/types/analytics';
import {cn} from '@/utils/cn';

interface CompletionTrendChartProps {
  trends: CompletionTrendsResponse | null;
  preset: DateRangePreset;
  customStartDate: string;
  customEndDate: string;
  granularity: TrendGranularity;
  chartType: PreferredChartType;
  showMovingAverage: boolean;
  isLoading?: boolean;
  onPresetChange: (preset: DateRangePreset) => void;
  onCustomDatesChange: (start: string, end: string) => void;
  onGranularityChange: (granularity: TrendGranularity) => void;
  onChartTypeChange: (type: PreferredChartType) => void;
  onToggleMovingAverage: () => void;
}

const PRESETS: {value: DateRangePreset; label: string}[] = [
  {value: '7d', label: '7D'},
  {value: '30d', label: '30D'},
  {value: '90d', label: '90D'},
  {value: '6m', label: '6M'},
  {value: '12m', label: '12M'},
  {value: 'custom', label: 'Custom'},
];

const CHART_TYPES: {value: PreferredChartType; label: string}[] = [
  {value: 'bar', label: 'Bar'},
  {value: 'line', label: 'Line'},
  {value: 'area', label: 'Area'},
];

export function CompletionTrendChart({
  trends,
  preset,
  customStartDate,
  customEndDate,
  granularity,
  chartType,
  showMovingAverage,
  isLoading,
  onPresetChange,
  onCustomDatesChange,
  onGranularityChange,
  onChartTypeChange,
  onToggleMovingAverage,
}: CompletionTrendChartProps) {
  const points = trends?.points ?? [];
  const hasAnyData = points.some((p) => p.completedCount > 0 || p.createdCount > 0);

  return (
    <Card>
      <CardHeader className="gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Completion Trend</CardTitle>
            {trends && (
              <span className="font-mono text-xs text-content-muted tabular-nums">
                {trends.totalCompleted} completed · {trends.startDate} to {trends.endDate}
              </span>
            )}
          </div>
          <CardDescription>
            Completed tasks across local calendar periods with optional 7-day rolling average.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Range Presets */}
          <div className="inline-flex items-center rounded-lg border border-border-default bg-surface-secondary p-0.5">
            {PRESETS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => onPresetChange(item.value)}
                className={cn(
                  'rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer',
                  preset === item.value
                    ? 'bg-surface-card text-content-main shadow-xs'
                    : 'text-content-secondary hover:text-content-main',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Granularity */}
          <Select
            value={granularity}
            onValueChange={(value) => onGranularityChange(value as TrendGranularity)}
          >
            <SelectTrigger className="h-8 w-28 text-xs" aria-label="Trend granularity">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Auto</SelectItem>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
            </SelectContent>
          </Select>

          {/* Chart Type */}
          <div className="inline-flex items-center rounded-lg border border-border-default bg-surface-secondary p-0.5">
            {CHART_TYPES.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => onChartTypeChange(item.value)}
                className={cn(
                  'rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer',
                  chartType === item.value
                    ? 'bg-surface-card text-content-main shadow-xs'
                    : 'text-content-secondary hover:text-content-main',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleMovingAverage}
            className={cn(
              'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
              showMovingAverage
                ? 'border-accent-secondary/40 bg-accent-secondary-subtle text-accent-secondary'
                : 'border-border-default bg-surface-secondary text-content-secondary hover:text-content-main',
            )}
          >
            7d Avg
          </button>
        </div>
      </CardHeader>

      {preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle px-5 py-3 text-xs">
          <span className="text-content-secondary">From</span>
          <Input
            type="date"
            value={customStartDate}
            onChange={(e) => onCustomDatesChange(e.target.value, customEndDate)}
            className="h-8 w-36 font-mono text-xs"
            aria-label="Custom start date"
          />
          <span className="text-content-secondary">To</span>
          <Input
            type="date"
            value={customEndDate}
            onChange={(e) => onCustomDatesChange(customStartDate, e.target.value)}
            className="h-8 w-36 font-mono text-xs"
            aria-label="Custom end date"
          />
        </div>
      )}

      <CardContent className="pt-2">
        {isLoading && points.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-xs text-content-muted">
            Loading completion trends...
          </div>
        ) : !hasAnyData ? (
          <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-border-default bg-surface-secondary/30 px-4 text-center">
            <BarChart3 className="h-7 w-7 text-content-muted mb-2" />
            <p className="text-sm font-medium text-content-main">
              No completions recorded in this range
            </p>
            <p className="mt-1 max-w-sm text-xs text-content-secondary">
              Complete tasks or expand the date window to inspect your productivity trajectory.
            </p>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'bar' ? (
                <BarChart data={points} margin={{top: 8, right: 8, left: -16, bottom: 0}}>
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
                    dataKey="completedCount"
                    name="Completed"
                    fill="var(--color-primary)"
                    radius={[4, 4, 0, 0]}
                  />
                  {showMovingAverage && (
                    <Line
                      type="monotone"
                      dataKey="movingAverage7d"
                      name="7d Moving Avg"
                      stroke="var(--color-secondary)"
                      strokeWidth={2}
                      dot={false}
                    />
                  )}
                </BarChart>
              ) : chartType === 'line' ? (
                <LineChart data={points} margin={{top: 8, right: 8, left: -16, bottom: 0}}>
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
                  <Line
                    type="monotone"
                    dataKey="completedCount"
                    name="Completed"
                    stroke="var(--color-primary)"
                    strokeWidth={2}
                    dot={{r: 2.5, fill: 'var(--color-primary)'}}
                    activeDot={{r: 4}}
                  />
                  {showMovingAverage && (
                    <Line
                      type="monotone"
                      dataKey="movingAverage7d"
                      name="7d Moving Avg"
                      stroke="var(--color-secondary)"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  )}
                </LineChart>
              ) : (
                <AreaChart data={points} margin={{top: 8, right: 8, left: -16, bottom: 0}}>
                  <defs>
                    <linearGradient id="taskoraCompletionFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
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
                  <Area
                    type="monotone"
                    dataKey="completedCount"
                    name="Completed"
                    stroke="var(--color-primary)"
                    strokeWidth={2}
                    fill="url(#taskoraCompletionFill)"
                  />
                  {showMovingAverage && (
                    <Line
                      type="monotone"
                      dataKey="movingAverage7d"
                      name="7d Moving Avg"
                      stroke="var(--color-secondary)"
                      strokeWidth={2}
                      dot={false}
                    />
                  )}
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

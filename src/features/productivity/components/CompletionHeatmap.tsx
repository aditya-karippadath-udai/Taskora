import {useMemo} from 'react';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import type {
  CompletionHeatmapResponse,
  HeatmapDayCell,
} from '@/features/productivity/types/analytics';
import {cn} from '@/utils/cn';

interface CompletionHeatmapProps {
  heatmap: CompletionHeatmapResponse | null;
  mode: 'rolling-3m' | 'rolling-12m' | 'year';
  selectedYear: number;
  currentYear: number;
  onModeChange: (mode: 'rolling-3m' | 'rolling-12m' | 'year') => void;
  onYearChange: (year: number) => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const LEVEL_CLASSES: Record<number, string> = {
  0: 'bg-surface-secondary border border-border-subtle',
  1: 'bg-accent-primary/25 border border-accent-primary/20',
  2: 'bg-accent-primary/50 border border-accent-primary/30',
  3: 'bg-accent-primary/75 border border-accent-primary/40',
  4: 'bg-accent-primary border border-accent-primary',
};

export function CompletionHeatmap({
  heatmap,
  mode,
  selectedYear,
  currentYear,
  onModeChange,
  onYearChange,
}: CompletionHeatmapProps) {
  const weeks = useMemo(() => {
    if (!heatmap || heatmap.cells.length === 0) return [];
    const columns: (HeatmapDayCell | null)[][] = [];
    let currentColumn: (HeatmapDayCell | null)[] = new Array(7).fill(null);

    heatmap.cells.forEach((cell, idx) => {
      if (idx === 0 && cell.weekday > 0) {
        currentColumn = new Array(7).fill(null);
      }
      currentColumn[cell.weekday] = cell;
      if (cell.weekday === 6 || idx === heatmap.cells.length - 1) {
        columns.push(currentColumn);
        currentColumn = new Array(7).fill(null);
      }
    });
    return columns;
  }, [heatmap]);

  const availableYears = [currentYear, currentYear - 1, currentYear - 2];

  return (
    <Card>
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Completion Activity Heatmap</CardTitle>
            {heatmap && (
              <span className="font-mono text-xs text-content-muted tabular-nums">
                {heatmap.totalCompletions} tasks across {heatmap.activeDaysCount} active days
              </span>
            )}
          </div>
          <CardDescription>
            Daily task completion density by local calendar date (future days excluded).
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-border-default bg-surface-secondary p-0.5">
            <button
              type="button"
              onClick={() => onModeChange('rolling-3m')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                mode === 'rolling-3m'
                  ? 'bg-surface-card text-content-main shadow-xs'
                  : 'text-content-secondary hover:text-content-main',
              )}
            >
              3 Months
            </button>
            <button
              type="button"
              onClick={() => onModeChange('rolling-12m')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                mode === 'rolling-12m'
                  ? 'bg-surface-card text-content-main shadow-xs'
                  : 'text-content-secondary hover:text-content-main',
              )}
            >
              12 Months
            </button>
            <button
              type="button"
              onClick={() => onModeChange('year')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                mode === 'year'
                  ? 'bg-surface-card text-content-main shadow-xs'
                  : 'text-content-secondary hover:text-content-main',
              )}
            >
              Year
            </button>
          </div>

          {mode === 'year' && (
            <Select value={String(selectedYear)} onValueChange={(val) => onYearChange(Number(val))}>
              <SelectTrigger className="h-8 w-24 font-mono text-xs" aria-label="Heatmap year">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availableYears.map((yr) => (
                  <SelectItem key={yr} value={String(yr)}>
                    {yr}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {!heatmap || weeks.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border-default bg-surface-secondary/30 p-6 text-center text-xs text-content-muted">
            No heatmap dates available.
          </div>
        ) : (
          <div className="overflow-x-auto pb-1">
            <div className="inline-flex gap-2">
              <div className="grid grid-rows-7 gap-1 pt-0.5 text-[10px] text-content-muted">
                {WEEKDAY_LABELS.map((day, i) => (
                  <span key={day} className="h-3 leading-3">
                    {i % 2 === 1 ? day : ''}
                  </span>
                ))}
              </div>

              <div className="flex gap-1">
                {weeks.map((week, wIdx) => (
                  <div key={wIdx} className="grid grid-rows-7 gap-1">
                    {week.map((cell, dIdx) => {
                      if (!cell || cell.isFuture) {
                        return (
                          <span
                            key={`empty-${wIdx}-${dIdx}`}
                            className="h-3 w-3 rounded-[3px] opacity-0"
                            aria-hidden="true"
                          />
                        );
                      }

                      return (
                        <Tooltip key={cell.date} delayDuration={80}>
                          <TooltipTrigger asChild>
                            <span
                              className={cn(
                                'h-3 w-3 rounded-[3px] transition-colors',
                                LEVEL_CLASSES[cell.level] ?? LEVEL_CLASSES[0],
                              )}
                              aria-label={`${cell.date}: ${cell.count} completed`}
                            />
                          </TooltipTrigger>
                          <TooltipContent className="font-mono text-[11px] tabular-nums">
                            {cell.date} · {cell.count} {cell.count === 1 ? 'task' : 'tasks'}
                          </TooltipContent>
                        </Tooltip>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-content-muted">
          <span className="font-mono tabular-nums">
            Peak day: {heatmap?.maxDailyCount ?? 0} completed
          </span>
          <div className="flex items-center gap-1.5">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((lvl) => (
              <span
                key={lvl}
                className={cn('h-3 w-3 rounded-[3px]', LEVEL_CLASSES[lvl])}
                aria-hidden="true"
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

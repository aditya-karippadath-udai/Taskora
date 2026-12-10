import {Flame, Trophy} from 'lucide-react';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import type {StreakHistoryResponse} from '@/features/productivity/types/goals';
import {cn} from '@/utils/cn';

interface StreakCardProps {
  streakHistory: StreakHistoryResponse | null;
  compact?: boolean;
}

export function StreakCard({streakHistory, compact = false}: StreakCardProps) {
  if (!streakHistory) {
    return null;
  }

  const {summary, days} = streakHistory;
  const visibleDays = compact ? days.slice(-30) : days;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Flame
              className={cn(
                'h-4 w-4',
                summary.currentStreak > 0 ? 'text-status-warning' : 'text-content-muted',
              )}
            />
            Consistency & Streak
          </CardTitle>
          <span className="font-mono text-xs text-content-muted tabular-nums">
            Today: {summary.todayCompleted} / {summary.todayTarget} tasks
          </span>
        </div>
        <CardDescription>
          Daily streaks track qualifying days meeting your configured daily target.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-lg border border-border-default bg-surface-secondary/40 p-3">
            <span className="text-xs text-content-muted">Current Streak</span>
            <p className="mt-0.5 font-mono text-xl font-semibold text-content-main tabular-nums">
              {summary.currentStreak}d
            </p>
          </div>
          <div className="rounded-lg border border-border-default bg-surface-secondary/40 p-3">
            <span className="flex items-center gap-1 text-xs text-content-muted">
              <Trophy className="h-3 w-3 text-status-warning" />
              Longest
            </span>
            <p className="mt-0.5 font-mono text-xl font-semibold text-content-main tabular-nums">
              {summary.longestStreak}d
            </p>
          </div>
          <div className="rounded-lg border border-border-default bg-surface-secondary/40 p-3">
            <span className="text-xs text-content-muted">Qualified Days</span>
            <p className="mt-0.5 font-mono text-xl font-semibold text-accent-secondary tabular-nums">
              {summary.totalQualifiedDays}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-content-muted">
            <span>Last {visibleDays.length} days</span>
            <span>{summary.todayMet ? 'Today target reached' : 'Today in progress'}</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {visibleDays.map((day) => {
              const tone = day.metTarget
                ? 'bg-accent-secondary border-accent-secondary'
                : day.isToday
                  ? 'bg-accent-primary/30 border-accent-primary'
                  : !day.isWorkingDay
                    ? 'bg-surface-secondary/60 border-border-subtle opacity-60'
                    : 'bg-surface-secondary border-border-default';

              return (
                <Tooltip key={day.date} delayDuration={80}>
                  <TooltipTrigger asChild>
                    <span
                      className={cn('h-3.5 w-3.5 rounded-[3px] border transition-colors', tone)}
                      aria-label={`${day.date}: ${day.completedCount}/${day.targetCount}`}
                    />
                  </TooltipTrigger>
                  <TooltipContent className="font-mono text-[11px] tabular-nums">
                    {day.date} · {day.completedCount}/{day.targetCount}
                    {day.isToday ? ' (Today)' : !day.isWorkingDay ? ' (Rest day)' : ''}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

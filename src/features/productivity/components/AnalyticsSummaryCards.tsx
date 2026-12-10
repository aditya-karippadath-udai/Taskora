import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck2,
  CheckCircle2,
  Flame,
  HelpCircle,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {Card, CardContent} from '@/components/ui/card';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip';
import type {
  PeriodComparisonDelta,
  ProductivityOverview,
} from '@/features/productivity/types/analytics';
import {cn} from '@/utils/cn';

interface AnalyticsSummaryCardsProps {
  overview: ProductivityOverview | null;
  isLoading?: boolean;
}

function DeltaIndicator({delta}: {delta: PeriodComparisonDelta | null}) {
  if (!delta || !delta.hasSufficientPriorData) {
    return <span className="text-[11px] text-content-muted">No prior baseline</span>;
  }

  const isPositive = delta.delta > 0;
  const isNeutral = delta.delta === 0;
  const formattedDelta =
    delta.delta > 0
      ? `+${delta.delta}`
      : Number.isInteger(delta.delta)
        ? `${delta.delta}`
        : delta.delta.toFixed(1);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 font-mono text-[11px] tabular-nums',
        isPositive
          ? 'text-accent-secondary'
          : isNeutral
            ? 'text-content-muted'
            : 'text-status-warning',
      )}
      title={`Compared to ${delta.previousPeriodLabel}: ${delta.previousValue}`}
    >
      {isPositive && <ArrowUpRight className="h-3 w-3" />}
      {!isPositive && !isNeutral && <ArrowDownRight className="h-3 w-3" />}
      <span>
        {formattedDelta}
        {delta.percentageChange !== null
          ? ` (${delta.percentageChange > 0 ? '+' : ''}${delta.percentageChange}%)`
          : ''}
      </span>
      <span className="text-content-muted font-sans ml-0.5">{delta.previousPeriodLabel}</span>
    </span>
  );
}

export function AnalyticsSummaryCards({overview, isLoading}: AnalyticsSummaryCardsProps) {
  if (!overview && isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({length: 8}).map((_, idx) => (
          <Card key={idx}>
            <CardContent className="p-4 space-y-2 animate-pulse">
              <div className="h-3 w-24 rounded bg-surface-secondary" />
              <div className="h-7 w-16 rounded bg-surface-secondary" />
              <div className="h-3 w-28 rounded bg-surface-secondary" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!overview) {
    return null;
  }

  const cards = [
    {
      label: 'Completed Today',
      value: `${overview.todayCompleted}`,
      icon: CheckCircle2,
      iconTone: 'text-accent-primary',
      subline: <DeltaIndicator delta={overview.todayDelta} />,
      help: `Tasks completed on ${overview.effectiveToday} based on completion timestamps. ${overview.todayDue} scheduled due today.`,
    },
    {
      label: 'This Week',
      value: `${overview.weekCompleted}`,
      icon: CalendarCheck2,
      iconTone: 'text-accent-secondary',
      subline: <DeltaIndicator delta={overview.weekDelta} />,
      help: 'Total tasks completed from the start of your configured week through today.',
    },
    {
      label: 'This Month',
      value: `${overview.monthCompleted}`,
      icon: TrendingUp,
      iconTone: 'text-accent-primary',
      subline: <DeltaIndicator delta={overview.monthDelta} />,
      help: 'Total tasks completed during the current calendar month.',
    },
    {
      label: 'Current Streak',
      value: `${overview.currentStreak}d`,
      icon: Flame,
      iconTone: overview.currentStreak > 0 ? 'text-status-warning' : 'text-content-muted',
      subline: (
        <span className="text-[11px] text-content-muted">
          Longest: <span className="font-mono tabular-nums">{overview.longestStreak}d</span>
        </span>
      ),
      help: 'Consecutive qualifying days meeting your daily completion target. In-progress today never breaks yesterday’s streak.',
    },
    {
      label: 'Longest Streak',
      value: `${overview.longestStreak}d`,
      icon: Trophy,
      iconTone: 'text-status-warning',
      subline: (
        <span className="text-[11px] text-content-muted">
          30d rate: <span className="font-mono tabular-nums">{overview.completionRate30d}%</span>
        </span>
      ),
      help: 'Best consecutive streak achieved since your earliest recorded Taskora activity.',
    },
    {
      label: 'Avg Daily Output',
      value: `${overview.averageDailyCompletions.toFixed(1)}`,
      icon: TrendingUp,
      iconTone: 'text-accent-secondary',
      subline: <DeltaIndicator delta={overview.averageDelta} />,
      help: 'Mean daily task completions across the last 30 days (or active history window).',
    },
    {
      label: 'Active Goals',
      value: `${overview.activeGoalsCount}`,
      icon: Target,
      iconTone: 'text-accent-primary',
      subline: (
        <span className="text-[11px] text-content-muted">
          Achieved: <span className="font-mono tabular-nums">{overview.completedGoalsCount}</span>
        </span>
      ),
      help: 'Currently active (unpaused) productivity goals being tracked across periods.',
    },
    {
      label: 'Overdue Tasks',
      value: `${overview.overdueTasksCount}`,
      icon: AlertTriangle,
      iconTone: overview.overdueTasksCount > 0 ? 'text-status-danger' : 'text-content-muted',
      subline: (
        <span className="text-[11px] text-content-muted">
          Open total:{' '}
          <span className="font-mono tabular-nums">{overview.totalActiveTasksCount}</span>
        </span>
      ),
      help: 'Active incomplete tasks whose due date is strictly earlier than today.',
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Card key={card.label}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-content-secondary">
                  <span>{card.label}</span>
                  <Tooltip delayDuration={150}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={`How ${card.label} is calculated`}
                        className="text-content-muted hover:text-content-main transition-colors cursor-help"
                      >
                        <HelpCircle className="h-3 w-3" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs leading-relaxed font-normal">
                      {card.help}
                    </TooltipContent>
                  </Tooltip>
                </div>
                <Icon className={cn('h-4 w-4 shrink-0', card.iconTone)} />
              </div>

              <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-content-main tabular-nums">
                {card.value}
              </div>

              <div className="mt-1.5 min-h-4 flex items-center">{card.subline}</div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
